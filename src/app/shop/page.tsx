import { Breadcrumbs } from "@/components/breadcrumbs";
import { JsonLd } from "@/components/json-ld";
import { ProductBrowser } from "@/components/product-browser";
import { getCategories, getListingCards } from "@/lib/catalog";
import { parseListingParams } from "@/lib/listing";
import { itemListJsonLd, pageMetadata } from "@/lib/seo";

export const revalidate = 604800; // 7 days: cut ISR reads; admin changes still go live via on-demand revalidation (CATALOG_TAG / /api/revalidate)

export const metadata = pageMetadata({
  title: "Shop All Reptiles & Reptile Supplies",
  description: "Browse captive-bred reptiles, enclosures, UVB lighting, heating, substrate, food and supplements. Filter by category, price and care level.",
  path: "/shop",
});

export default async function ShopPage() {
  const [initial, categories] = await Promise.all([getListingCards(null, parseListingParams({})), getCategories()]);
  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <Breadcrumbs items={[{ name: "Shop", href: "/shop" }]} />
      <h1 className="mt-4 mb-2 text-4xl font-semibold">Shop all</h1>
      <p className="mb-8 max-w-2xl text-muted-foreground">Everything we sell, from hatchling geckos to the UVB tubes and thermostats we trust in our own animal rooms.</p>
      <ProductBrowser initial={initial} scopeCategory={null} categories={categories.map((c) => ({ slug: c.slug, name: c.name }))} />
      <JsonLd data={itemListJsonLd(initial.cards)} />
    </div>
  );
}
