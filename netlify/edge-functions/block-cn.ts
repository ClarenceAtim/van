// China geo-block for Netlify (owner decision 2026-12-13: no clients from
// China; repeated bot sessions from CN IPs). CN only: HK and TW are not
// blocked. The Vercel middleware/proxy block (x-vercel-ip-country) does not
// run on Netlify, so this Edge Function runs before the page (and tawk.to)
// loads and returns 403 for CN visitors. Non-CN requests return undefined,
// which continues the normal chain untouched: pages, assets, API routes,
// cart/checkout and Netlify Forms POST handling are unaffected, as is
// Googlebot (crawls from non-CN IPs).
//
// Test override: a visitor who explicitly sends Cookie: nf_country=CN is
// also blocked. This can only add a block, never remove one: the real
// geo country from context.geo is checked independently, so setting
// nf_country to any other value does not bypass the CN block.
export default async (request: Request, context: { geo?: { country?: { code?: string } } }) => {
  const geoCountry = context.geo?.country?.code;
  const cookie = request.headers.get("cookie") ?? "";
  const cookieCountry = cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith("nf_country="))
    ?.slice("nf_country=".length)
    .toUpperCase();

  if (geoCountry === "CN" || cookieCountry === "CN") {
    return new Response("This site is not available in your region.", {
      status: 403,
      headers: {
        "content-type": "text/plain; charset=utf-8",
        "cache-control": "no-store",
        "x-robots-tag": "noindex",
      },
    });
  }

  return undefined;
};

export const config = {
  path: "/*",
};
