"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { ProductCard } from "@/components/product-card";
import { Button } from "@/components/ui/button";
import type { ProductCardData } from "@/lib/catalog";
import { PRICE_BUCKETS, SORTS, parseListingParams, type ListingParams } from "@/lib/listing";
import { cn } from "@/lib/utils";

type ListingData = { cards: ProductCardData[]; total: number; pages: number; current: number; showCare: boolean };

type Props = {
  /** Server-rendered first page; later filter/sort/page changes load /api/listing. */
  initial: ListingData;
  scopeCategory: string | null;
  categories?: { slug: string; name: string }[];
};

const DEFAULT_PARAMS: ListingParams = { category: "", price: "", care: [], inStock: false, sort: "featured", page: 1 };

function paramsFromLocation(): ListingParams {
  const q = new URLSearchParams(window.location.search);
  return parseListingParams({
    category: q.get("category") ?? undefined,
    price: q.get("price") ?? undefined,
    care: q.getAll("care"),
    instock: q.get("instock") ?? undefined,
    sort: q.get("sort") ?? undefined,
    page: q.get("page") ?? undefined,
  });
}

function sameParams(a: ListingParams, b: ListingParams) {
  return a.category === b.category && a.price === b.price && a.inStock === b.inStock && a.sort === b.sort && a.page === b.page && a.care.join(",") === b.care.join(",");
}

export function ProductBrowser({ initial, scopeCategory, categories }: Props) {
  const [data, setData] = useState<ListingData>(initial);
  const [params, setParams] = useState<ListingParams>(DEFAULT_PARAMS);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestRef = useRef(0);

  const { category, price, care, inStock, sort } = params;
  const { cards: products, total, pages, current, showCare } = data;

  function buildHref(p: ListingParams) {
    const q = new URLSearchParams();
    if (p.category) q.set("category", p.category);
    if (p.price) q.set("price", p.price);
    p.care.forEach((c) => q.append("care", c));
    if (p.inStock) q.set("instock", "1");
    if (p.sort !== "featured") q.set("sort", p.sort);
    if (p.page > 1) q.set("page", String(p.page));
    const qs = q.toString();
    const pathname = typeof window === "undefined" ? "/shop" : window.location.pathname;
    return qs ? `${pathname}?${qs}` : pathname;
  }

  const load = useCallback(
    async (next: ListingParams) => {
      const requestId = ++requestRef.current;
      setParams(next);
      if (sameParams(next, DEFAULT_PARAMS)) {
        setData(initial);
        setError(null);
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const q = new URLSearchParams({ scope: scopeCategory ?? "all" });
        if (next.category) q.set("category", next.category);
        if (next.price) q.set("price", next.price);
        next.care.forEach((c) => q.append("care", c));
        if (next.inStock) q.set("instock", "1");
        if (next.sort !== "featured") q.set("sort", next.sort);
        if (next.page > 1) q.set("page", String(next.page));
        const res = await fetch(`/api/listing?${q.toString()}`);
        if (!res.ok) throw new Error("listing request failed");
        const listing = (await res.json()) as ListingData;
        if (requestRef.current === requestId) {
          setData(listing);
          setError(null);
        }
      } catch {
        if (requestRef.current === requestId) setError("Could not load those products. Please try again.");
      } finally {
        if (requestRef.current === requestId) setLoading(false);
      }
    },
    [initial, scopeCategory],
  );

  // The static page ships the default first page. If the visitor arrived on a
  // filtered/paginated URL, swap in that listing after mount.
  useEffect(() => {
    const fromUrl = paramsFromLocation();
    if (!sameParams(fromUrl, DEFAULT_PARAMS)) void load(fromUrl);
    const onPopState = () => void load(paramsFromLocation());
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [load]);

  function navigate(next: ListingParams) {
    window.history.replaceState(null, "", buildHref(next));
    void load(next);
  }

  function setParam(mutator: (p: ListingParams) => ListingParams) {
    navigate({ ...mutator({ ...params, care: [...params.care] }), page: 1 });
  }

  const activeFilters = Number(!!category) + Number(!!price) + care.length + Number(inStock);

  const filters = (
    <div className="space-y-6">
      {categories && (
        <fieldset>
          <legend className="mb-2 text-sm font-semibold">Category</legend>
          <div className="space-y-1.5">
            {[{ slug: "", name: "All products" }, ...categories].map((c) => (
              <label key={c.slug || "all"} className="flex cursor-pointer items-center gap-2 text-sm">
                <input type="radio" name="category" className="size-4 accent-primary" checked={category === c.slug} onChange={() => setParam((p) => ({ ...p, category: c.slug }))} />
                {c.name}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <fieldset>
        <legend className="mb-2 text-sm font-semibold">Price</legend>
        <div className="space-y-1.5">
          {[{ id: "", label: "Any price" }, ...PRICE_BUCKETS].map((b) => (
            <label key={b.id || "any"} className="flex cursor-pointer items-center gap-2 text-sm">
              <input type="radio" name="price" className="size-4 accent-primary" checked={price === b.id} onChange={() => setParam((p) => ({ ...p, price: b.id }))} />
              {b.label}
            </label>
          ))}
        </div>
      </fieldset>
      {showCare && (
        <fieldset>
          <legend className="mb-2 text-sm font-semibold">Care level</legend>
          <div className="space-y-1.5">
            {(["beginner", "intermediate", "advanced"] as const).map((level) => (
              <label key={level} className="flex cursor-pointer items-center gap-2 text-sm capitalize">
                <input
                  type="checkbox"
                  className="size-4 accent-primary"
                  checked={care.includes(level)}
                  onChange={(e) => setParam((p) => ({ ...p, care: e.target.checked ? [...p.care, level] : p.care.filter((c) => c !== level) }))}
                />
                {level}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
        <input type="checkbox" className="size-4 accent-primary" checked={inStock} onChange={(e) => setParam((p) => ({ ...p, inStock: e.target.checked }))} />
        In stock only
      </label>
      {activeFilters > 0 && (
        <Button variant="outline" size="sm" onClick={() => navigate(DEFAULT_PARAMS)}>
          Clear filters
        </Button>
      )}
    </div>
  );

  return (
    <div className="grid gap-8 lg:grid-cols-[220px_1fr]">
      <aside aria-label="Filters">
        <details className="rounded-xl border p-4 lg:hidden">
          <summary className="flex cursor-pointer items-center gap-2 font-medium">
            <SlidersHorizontal className="size-4" aria-hidden /> Filters {activeFilters > 0 && `(${activeFilters})`}
          </summary>
          <div className="pt-4">{filters}</div>
        </details>
        <div className="hidden lg:block">{filters}</div>
      </aside>

      <div aria-busy={loading}>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {total} {total === 1 ? "product" : "products"}
            {loading ? " · Loading…" : ""}
          </p>
          <label className="flex items-center gap-2 text-sm">
            Sort by
            <select
              value={sort}
              onChange={(e) => setParam((p) => ({ ...p, sort: e.target.value as ListingParams["sort"] }))}
              className="h-10 rounded-lg border border-input bg-background px-3"
            >
              {SORTS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        {error && <p className="mb-4 rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}

        {products.length === 0 ? (
          <p className="rounded-xl border border-dashed p-10 text-center text-muted-foreground">No products match these filters.</p>
        ) : (
          <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {products.map((p, i) => (
              <li key={p.id} className="relative">
                <ProductCard product={p} priority={i < 2 && current === 1} headingLevel="h2" />
              </li>
            ))}
          </ul>
        )}

        {pages > 1 && (
          <nav aria-label="Pagination" className="mt-10 flex flex-wrap items-center justify-center gap-2">
            {current > 1 && (
              <a
                href={buildHref({ ...params, page: current - 1 })}
                rel="prev"
                onClick={(e) => {
                  e.preventDefault();
                  navigate({ ...params, page: current - 1 });
                }}
                className="inline-flex h-10 items-center rounded-lg border px-4 text-sm font-medium hover:bg-muted"
              >
                Previous
              </a>
            )}
            {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
              <a
                key={n}
                href={buildHref({ ...params, page: n })}
                aria-current={n === current ? "page" : undefined}
                aria-label={`Page ${n}`}
                onClick={(e) => {
                  e.preventDefault();
                  navigate({ ...params, page: n });
                }}
                className={cn("inline-flex size-10 items-center justify-center rounded-lg border text-sm font-medium", n === current ? "border-forest bg-forest text-primary-foreground" : "hover:bg-muted")}
              >
                {n}
              </a>
            ))}
            {current < pages && (
              <a
                href={buildHref({ ...params, page: current + 1 })}
                rel="next"
                onClick={(e) => {
                  e.preventDefault();
                  navigate({ ...params, page: current + 1 });
                }}
                className="inline-flex h-10 items-center rounded-lg border px-4 text-sm font-medium hover:bg-muted"
              >
                Next
              </a>
            )}
          </nav>
        )}
      </div>
    </div>
  );
}
