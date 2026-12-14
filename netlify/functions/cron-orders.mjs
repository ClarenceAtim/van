// Netlify Scheduled Function replacing the Vercel cron in vercel.json
// (daily 14:00 UTC: payment reminders + releasing unpaid orders).
// Scheduled functions only run on the production deploy.
// Requires CRON_SECRET in Netlify env (same value as the app uses).
export const config = { schedule: "0 14 * * *" };

export default async () => {
  const base = process.env.URL; // Netlify-provided production URL
  const secret = process.env.CRON_SECRET;
  if (!base || !secret) {
    console.error("cron-orders: URL or CRON_SECRET missing");
    return new Response("not configured", { status: 500 });
  }
  const res = await fetch(`${base}/api/cron/orders`, {
    headers: { authorization: `Bearer ${secret}` },
  });
  console.log("cron-orders:", res.status, await res.text());
  return new Response("ok", { status: res.ok ? 200 : 502 });
};
