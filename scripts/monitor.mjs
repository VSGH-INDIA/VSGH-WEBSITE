import assert from "node:assert/strict";
const {
  VSGH_ENV,
  STAGING_ORIGIN,
  CRON_SECRET,
  MONITOR_WEBHOOK,
  VERCEL_AUTOMATION_BYPASS_SECRET,
} = process.env;
const privateStage =
  /^https:\/\/[a-z0-9.-]+$/.test(STAGING_ORIGIN) &&
  !STAGING_ORIGIN.endsWith("vsghindia.com") &&
  process.env.STAGING_ACCESS_TOKEN?.length >= 32;
const stage = VSGH_ENV === "staging";
assert(
  (stage && privateStage) ||
    (stage &&
      /^https:\/\/[a-z0-9.-]+\.vercel\.app$/.test(STAGING_ORIGIN) &&
      VERCEL_AUTOMATION_BYPASS_SECRET) ||
    VSGH_ENV === "production",
);
assert(CRON_SECRET?.length >= 32 && MONITOR_WEBHOOK?.startsWith("https://"));
const target = stage ? STAGING_ORIGIN : "https://vsghindia.com";
const request = (url, options) =>
  fetch(url, {
    ...options,
    redirect: "error",
    signal: AbortSignal.timeout(12000),
  }).catch(() => null);
const headers = stage
  ? privateStage
    ? { "x-vsgh-stage": process.env.STAGING_ACCESS_TOKEN }
    : { "x-vercel-protection-bypass": VERCEL_AUTOMATION_BYPASS_SECRET }
  : {};
const [website, health] = await Promise.all([
  request(target, { headers }),
  request(target + "/api/health", {
    headers: { ...headers, authorization: "Bearer " + CRON_SECRET },
  }),
]);
if (!website?.ok || health?.status !== 204) {
  const alert = await request(MONITOR_WEBHOOK, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      event: "vsgh.health.failed",
      environment: VSGH_ENV,
      website: website?.status ?? 0,
      operations: health?.status ?? 0,
    }),
  });
  console.error(
    alert?.ok
      ? "Unhealthy. Operator notified."
      : "Unhealthy. Independent alert failed.",
  );
  process.exitCode = 1;
} else console.log("Healthy", VSGH_ENV);
