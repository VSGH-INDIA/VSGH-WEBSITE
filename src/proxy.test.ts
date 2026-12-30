import { NextRequest } from "next/server";
import { afterEach, expect, it, vi } from "vitest";
import { proxy } from "./proxy";

afterEach(() => vi.unstubAllEnvs());

function preview() {
  vi.stubEnv("VERCEL", "1");
  vi.stubEnv("VERCEL_ENV", "preview");
  vi.stubEnv("DATABASE_URL", undefined);
  vi.stubEnv("VSGH_PUBLIC_RELEASE_20261218", undefined);
}

const get = (path: string) =>
  proxy(new NextRequest(new URL(path, "https://preview.example.invalid")));

it("closes unprovisioned previews without exposing demo identities or rendering incomplete content", async () => {
  preview();
  for (const path of ["/", "/contact", "/api/contact"]) {
    const response = get(path);
    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(response.headers.get("x-robots-tag")).toContain("noindex");
    expect(await response.text()).toMatch(/waiting for staging configuration/);
  }
  for (const path of [
    "/admin/login",
    "/admin/signup",
    "/mail/signup",
    "/mail",
    "/employee",
    "/portal",
    "/api/auth/signin",
    "/demo/pair",
    "/demo/inbox",
    "/demo/authorize",
    "/.well-known/openid-configuration",
  ]) {
    const response = get(path);
    expect(response.status).toBe(404);
    expect(await response.text()).toBe("");
  }
});

it("passes configured previews and explicit snapshots through to existing handlers", () => {
  preview();
  vi.stubEnv("DATABASE_URL", "postgres://db.invalid/example");
  expect(get("/").headers.get("x-middleware-next")).toBe("1");
  vi.stubEnv("DATABASE_URL", undefined);
  vi.stubEnv("VSGH_PUBLIC_RELEASE_20261218", "false");
  expect(get("/").headers.get("x-middleware-next")).toBe("1");
  expect(get("/admin").status).toBe(404);
  vi.stubEnv("VERCEL_ENV", "production");
  expect(get("/").headers.get("x-middleware-next")).toBe("1");
  expect(get("/mail/login").status).toBe(404);
});
