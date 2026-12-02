import "server-only";
import crypto from "node:crypto";
import { cookies } from "next/headers";
import { getUser } from "@/lib/auth/server";
import { getLiveStock, getProductsBySlugs, toCard, type ProductCardData } from "@/lib/catalog";
import * as carts from "@/lib/db/carts";
import { db, isDatabaseConfigured } from "@/lib/db/pool";
import { MAX_QUANTITY_PER_LINE, computeTotals, validateLines, type CartProblem, type OrderTotals, type PricedLine } from "@/lib/pricing";

type Entry = carts.CartEntry;

const CART_ID_COOKIE = "sh_cart_id";
const CART_DATA_COOKIE = "sh_cart"; // fallback when no database is configured
const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: 60 * 60 * 24 * 30,
};

function secret() {
  const s = process.env.CART_COOKIE_SECRET;
  if (!s && process.env.NODE_ENV === "production") throw new Error("CART_COOKIE_SECRET is not set");
  return s || "development-only-cart-secret";
}

function sign(value: string) {
  const mac = crypto.createHmac("sha256", secret()).update(value).digest("base64url");
  return `${Buffer.from(value).toString("base64url")}.${mac}`;
}

function unsign(signed: string | undefined): string | null {
  if (!signed) return null;
  const [payload, mac] = signed.split(".");
  if (!payload || !mac) return null;
  const value = Buffer.from(payload, "base64url").toString();
  const expected = crypto.createHmac("sha256", secret()).update(value).digest("base64url");
  const a = Buffer.from(mac);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b) ? value : null;
}

// ───────────── Storage: Neon Postgres ─────────────

/** Signed-in users have one cart; guests are identified by the signed cart cookie. */
async function findCartId(create: boolean): Promise<string | null> {
  const jar = await cookies();
  const cookieId = unsign(jar.get(CART_ID_COOKIE)?.value);
  const hasCookieCart = Boolean(jar.get(CART_DATA_COOKIE)?.value);
  const hasPossibleAuthCookie = jar.getAll().some((c) => /auth|session/i.test(c.name));

  // Fast path for ordinary first-time guests: no cart cookies and no auth
  // cookie means there is no cart to read, so skip the auth/session check and
  // database lookup that CartProvider would otherwise trigger on every page.
  if (!create && !cookieId && !hasCookieCart && !hasPossibleAuthCookie) return null;

  if (hasPossibleAuthCookie) {
    const user = await getUser();
    if (user) return carts.userCartId(db(), user.id, create);
  }
  if (cookieId && (await carts.guestCartExists(db(), cookieId))) return cookieId;
  if (!create) return null;
  const id = await carts.createGuestCart(db());
  jar.set(CART_ID_COOKIE, sign(id), COOKIE_OPTIONS);
  return id;
}

// ───────────── Storage: signed cookie fallback ─────────────

async function cookieEntries(): Promise<Entry[]> {
  const raw = unsign((await cookies()).get(CART_DATA_COOKIE)?.value);
  if (!raw) return [];
  try {
    return (JSON.parse(raw) as Entry[]).filter((e) => typeof e.slug === "string" && Number.isInteger(e.quantity)).slice(0, 50);
  } catch {
    return [];
  }
}

async function writeCookieEntry(slug: string, quantity: number) {
  const entries = (await cookieEntries()).filter((e) => e.slug !== slug);
  if (quantity > 0) entries.push({ slug, quantity });
  (await cookies()).set(CART_DATA_COOKIE, sign(JSON.stringify(entries)), COOKIE_OPTIONS);
}

/**
 * One-time migration: items saved in the cookie cart while the database was
 * unavailable move into the database cart once it works again, so a visitor
 * doesn't lose their cart when the database recovers. Failure-safe: if the
 * database is still unhappy, the cookie stays in place as the fallback.
 */
async function migrateCookieCart(cartId: string | null) {
  if (!cartId) return;
  const entries = await cookieEntries();
  if (entries.length === 0) return;
  try {
    const current = new Map((await carts.cartEntries(db(), cartId)).map((e) => [e.slug, e.quantity]));
    for (const e of entries) {
      await carts.setCartItem(db(), cartId, e.slug, Math.min((current.get(e.slug) ?? 0) + e.quantity, MAX_QUANTITY_PER_LINE));
    }
    (await cookies()).delete(CART_DATA_COOKIE);
  } catch {
    // Database still unavailable — the cookie remains the fallback.
  }
}

// ───────────── Public API ─────────────

export async function readEntries(): Promise<Entry[]> {
  if (!isDatabaseConfigured()) return cookieEntries();
  try {
    const id = await findCartId(false);
    if (id) await migrateCookieCart(id);
    // No database cart for this visitor: a cookie cart may still exist
    // (written while the database was down), so read it instead of
    // reporting an empty cart.
    return id ? carts.cartEntries(db(), id) : cookieEntries();
  } catch (error) {
    // Database unavailable (quota exceeded, outage) → serve the cookie cart
    // instead of failing the whole cart. The next read retries the database.
    console.error("Cart database read failed, falling back to cookie cart:", error);
    return cookieEntries();
  }
}

/** Sets the quantity for a product (0 removes it). `mode: "add"` adds to the existing quantity. */
export async function setQuantity(slug: string, quantity: number, mode: "set" | "add" = "set") {
  const [product] = await getProductsBySlugs([slug]);
  if (!product) throw new CartError("That product is no longer available.");
  const current = (await readEntries()).find((e) => e.slug === slug)?.quantity ?? 0;
  const stock = (await getLiveStock([slug])).get(slug) ?? 0;
  let next = Math.min(mode === "add" ? current + quantity : quantity, MAX_QUANTITY_PER_LINE);
  if (next > 0 && stock <= 0) throw new CartError(`${product.name} is sold out.`);
  let notice: string | undefined;
  if (next > stock) {
    next = stock;
    notice = `Only ${stock} available — we've added the maximum.`;
  }

  if (isDatabaseConfigured()) {
    try {
      const cartId = await findCartId(next > 0);
      if (cartId) await carts.setCartItem(db(), cartId, slug, next);
      await migrateCookieCart(cartId);
    } catch (error) {
      // Database unavailable → keep the cart in the signed cookie instead.
      console.error("Cart database write failed, falling back to cookie cart:", error);
      await writeCookieEntry(slug, next);
    }
  } else {
    await writeCookieEntry(slug, next);
  }
  return { notice };
}

/** The current visitor's cart id (stored on the order). */
export async function currentCartId() {
  if (!isDatabaseConfigured()) return null;
  try {
    return await findCartId(false);
  } catch (error) {
    console.error("Cart id lookup failed, treating as no cart:", error);
    return null;
  }
}

/** Empties a cart by id. Used after an order is placed. */
export async function clearCartById(cartId: string) {
  await carts.clearCart(db(), cartId);
}

/** Empties the signed-cookie cart. Used after an order placed while the database was down. */
export async function clearCookieCart() {
  (await cookies()).delete(CART_DATA_COOKIE);
}

/** After sign-in, move items from the guest cart into the user's cart. */
export async function mergeGuestCart(userId: string) {
  if (!isDatabaseConfigured()) return;
  const jar = await cookies();
  const guestId = unsign(jar.get(CART_ID_COOKIE)?.value);
  if (!guestId) return;
  await carts.mergeGuestCart(db(), guestId, userId);
  jar.delete(CART_ID_COOKIE);
}

export class CartError extends Error {}

export type CartLine = PricedLine & { product: ProductCardData; lineTotalCents: number };
export type Cart = { lines: CartLine[]; totals: OrderTotals; problems: CartProblem[]; count: number };

/** The cart with prices and stock taken from the catalog (never from the client). */
export async function getCart(): Promise<Cart> {
  const entries = await readEntries();
  if (entries.length === 0) return { lines: [], totals: computeTotals([]), problems: [], count: 0 };
  const products = await getProductsBySlugs(entries.map((e) => e.slug));
  const stock = await getLiveStock(products.map((p) => p.slug));
  const bySlug = new Map(products.map((p) => [p.slug, p]));
  const lines: CartLine[] = entries.flatMap((e) => {
    const p = bySlug.get(e.slug);
    if (!p) return [];
    const line: PricedLine = {
      productId: p.id,
      slug: p.slug,
      name: p.name,
      sku: p.sku,
      unitPriceCents: p.price_cents,
      quantity: e.quantity,
      stock: stock.get(p.slug) ?? p.stock_quantity,
      isLiveAnimal: p.is_live_animal,
    };
    return [{ ...line, product: toCard(p), lineTotalCents: line.unitPriceCents * line.quantity }];
  });
  return {
    lines,
    totals: computeTotals(lines),
    problems: validateLines(lines),
    count: lines.reduce((n, l) => n + l.quantity, 0),
  };
}
