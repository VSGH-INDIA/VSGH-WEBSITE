import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { overlayPublishedContent } from "@/content/sanitize-cms";
import { PUBLIC_INDEXING_ENABLED } from "@/lib/indexing";
import {
  previewSecurityHeaders,
  securityHeaders,
} from "@/lib/security-headers";
import { validateEntry } from "@/cms/model";
import { networkHome } from "@/content/network";

describe("security headers", () => {
  it("sets nosniff, frame denial, CSP, and production HSTS", () => {
    const local = Object.fromEntries(
      securityHeaders(false).map((header) => [header.key, header.value]),
    );
    const production = Object.fromEntries(
      securityHeaders(true).map((header) => [header.key, header.value]),
    );
    const development = Object.fromEntries(
      securityHeaders(false, true).map((header) => [header.key, header.value]),
    );
    const withTurnstile = Object.fromEntries(
      securityHeaders(false, false, true).map((header) => [
        header.key,
        header.value,
      ]),
    );
    expect(local["X-Content-Type-Options"]).toBe("nosniff");
    expect(local["X-Frame-Options"]).toBe("DENY");
    expect(local["Content-Security-Policy"]).toContain(
      "frame-ancestors 'none'",
    );
    expect(local["Content-Security-Policy"]).not.toContain(
      "https://cdn.sanity.io",
    );
    expect(local["Content-Security-Policy"]).not.toContain("unsafe-eval");
    expect(development["Content-Security-Policy"]).toContain("unsafe-eval");
    expect(production["Content-Security-Policy"]).not.toContain("unsafe-eval");
    expect(local["Strict-Transport-Security"]).toBeUndefined();
    expect(withTurnstile["Content-Security-Policy"]).toContain(
      "https://challenges.cloudflare.com",
    );
    expect(production["Strict-Transport-Security"]).toContain("max-age=");
    expect(local["Permissions-Policy"]).toContain("camera=()");
    if (PUBLIC_INDEXING_ENABLED) {
      expect(production["X-Robots-Tag"]).toBeUndefined();
    } else {
      expect(production["X-Robots-Tag"]).toBe("noindex, nofollow, noarchive");
    }
  });

  it("relaxes framing only for a caller-supplied Studio preview origin", () => {
    const previewCsp = previewSecurityHeaders(
      "https://vsgh-india-cms.sanity.studio",
    );
    expect(previewCsp).toContain(
      "frame-ancestors https://vsgh-india-cms.sanity.studio",
    );
    expect(previewCsp).toContain("default-src 'self'");
    expect(
      securityHeaders(false).find(({ key }) => key === "X-Frame-Options"),
    ).toMatchObject({ value: "DENY" });
  });
});

describe("controlled V2 route registry", () => {
  it("accepts the root singleton and rejects reserved or external content paths", () => {
    expect(validateEntry(networkHome).path).toBe("/");
    for (const path of [
      "/admin",
      "/api/contact",
      "/portal",
      "//outside.invalid",
      "/it-solutions/..",
    ])
      expect(() => validateEntry({ ...networkHome, path })).toThrow();
  });
});

describe("CMS overlay URL sanitization", () => {
  it("does not keep javascript: CTA destinations", () => {
    const fallback = {
      headline: "Fallback",
      path: "/contact",
      cta: {
        title: "Next",
        body: "Body",
        primary: { href: "/about/company", label: "Company" },
        secondary: { href: "/careers", label: "Careers" },
      },
      related: [{ href: "/insights", label: "Insights", body: "Public" }],
    };
    const page = overlayPublishedContent(fallback, {
      headline: "From CMS",
      cta: {
        title: "Next",
        body: "Body",
        primary: { href: "javascript:alert(1)", label: "X" },
        secondary: { href: "//evil.example", label: "Y" },
      },
      related: [{ href: "javascript:alert(1)", label: "Bad", body: "No" }],
    });
    expect(page.cta.primary.href).toBe("/about/company");
    expect(page.cta.secondary.href).toBe("/careers");
    expect(page.related[0]?.href).toBe("/insights");
    expect(page.headline).toBe("From CMS");
  });
});

describe("V2 secret and publication boundaries", () => {
  it("keeps privileged variables server-only", () => {
    const env = readFileSync(".env.example", "utf8");
    expect(env).not.toMatch(
      /NEXT_PUBLIC_(?:AUTH|DATABASE|OIDC|RESEND|SANITY|.*SECRET)/,
    );
  });
  it("has no legacy CMS package in the application dependency tree", () => {
    const manifest = JSON.parse(readFileSync("package.json", "utf8"));
    expect(
      Object.keys({
        ...manifest.dependencies,
        ...manifest.devDependencies,
      }).filter((k) => k === "sanity" || k.startsWith("@sanity/")),
    ).toEqual([]);
  });
});
