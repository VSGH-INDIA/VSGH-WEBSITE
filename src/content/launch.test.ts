import { expect, it, vi, afterEach } from "vitest";
import { publicRelease } from "@/lib/public-release";
import { launchEntries } from "./launch";
import { IMPLEMENTED_ROUTES } from "@/lib/navigation";
import { POST } from "@/app/api/contact/route";
afterEach(() => vi.unstubAllEnvs());
it("lists only approved enquiry services alongside preserved corporate pages", () => {
  const paths = new Set([
    ...IMPLEMENTED_ROUTES,
    ...launchEntries.map((e) => e.path),
  ]);
  expect(paths.size).toBe(51);
  expect(launchEntries.filter((e) => e.kind === "service")).toHaveLength(9);
  expect(launchEntries.filter((e) => e.kind === "industry")).toHaveLength(6);
  for (const e of launchEntries) {
    expect(e.content.readiness).toBe("ENQUIRY_ONLY");
    expect(e.content.listed).toBe(true);
    for (const url of e.content.featured) expect(paths.has(url)).toBe(true);
  }
});
it("does not activate a snapshot on database failure", () => {
  vi.stubEnv("DATABASE_URL", undefined);
  vi.stubEnv("VSGH_PUBLIC_RELEASE_20261218", undefined);
  expect(publicRelease()).toBe(false);
});
it("declines intake before reading personal information during the public release", async () => {
  vi.stubEnv("VSGH_PUBLIC_RELEASE_20261218", "test");
  const request = new Request("https://vsghindia.com/api/contact", {
    method: "POST",
    body: "{}",
  });
  const res = await POST(request);
  expect(request.bodyUsed).toBe(false);
  expect(res.status).toBe(503);
  expect(await res.json()).toMatchObject({ ok: false });
});
