import { NextResponse } from "next/server";
import { getListingCards } from "@/lib/catalog";
import { parseListingParams } from "@/lib/listing";
import { jsonError } from "@/lib/http";
import { rateLimit } from "@/lib/rate-limit";

/**
 * Public, CDN-cacheable shop listing data. The shop pages themselves are
 * static; filter/sort/pagination changes fetch this endpoint instead of
 * re-rendering the whole page on the server for every variant.
 */
export async function GET(request: Request) {
  if (!(await rateLimit("search"))) return jsonError("Too many requests. Please wait a moment.", 429);
  const url = new URL(request.url);
  const scope = url.searchParams.get("scope");
  const params = parseListingParams({
    category: url.searchParams.get("category") ?? undefined,
    price: url.searchParams.get("price") ?? undefined,
    care: url.searchParams.getAll("care"),
    instock: url.searchParams.get("instock") ?? undefined,
    sort: url.searchParams.get("sort") ?? undefined,
    page: url.searchParams.get("page") ?? undefined,
  });
  const listing = await getListingCards(scope && scope !== "all" ? scope : null, params);
  return NextResponse.json(listing, {
    headers: { "Cache-Control": "public, max-age=60, s-maxage=3600, stale-while-revalidate=86400" },
  });
}
