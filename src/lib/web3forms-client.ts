/**
 * Posts a message to the store inbox via Web3Forms from the customer's browser — the checkout,
 * contact and newsletter forms all send through here when the database is down. The endpoint
 * must be in the CSP connect-src list (next.config.ts), or the browser blocks the post.
 */
export async function postToWeb3Forms(endpoint: string, fields: Record<string, string>): Promise<boolean> {
  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(fields),
    });
    const data = (await res.json().catch(() => null)) as { success?: boolean } | null;
    return data?.success === true;
  } catch {
    return false;
  }
}
