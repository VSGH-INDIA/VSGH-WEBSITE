import { describe, it, expect } from "vitest";
import { networkEntries, networkHome } from "@/content/network";
import { contentSchema, validateEntry } from "./model";
import { menuSchema } from "./navigation";
import { blocks } from "./blocks";
import { validateFields } from "./structured";
describe("V2 publication validation", () => {
  it("validates each proposed canonical page and keeps advanced services gated", () => {
    networkEntries.forEach(validateEntry);
    expect(new Set(networkEntries.map((e) => e.path)).size).toBe(
      networkEntries.length,
    );
    for (const slug of [
      "sd-wan",
      "industrial-networking",
      "cloud-networking",
    ]) {
      expect(
        networkEntries.find((e) => e.path === "/it-solutions/" + slug)?.content,
      ).toMatchObject({ readiness: "PLANNED", listed: false });
    }
  });
  it("requires an owner, coverage and claim evidence for available services", () =>
    expect(
      contentSchema.safeParse({
        ...networkHome.content,
        readiness: "AVAILABLE",
      }).success,
    ).toBe(false));
  it("requires hero alt text and network-first section order", () => {
    expect(
      contentSchema.safeParse({ ...networkHome.content, alt: "" }).success,
    ).toBe(false);
    expect(() =>
      validateEntry({
        ...networkHome,
        content: {
          ...networkHome.content,
          sections: ["portfolio", "services"],
        },
      }),
    ).toThrow();
  });
  it("requires matching table columns and rejects unsupported block types", () => {
    expect(
      blocks.safeParse([
        {
          type: "table",
          title: "Schedule",
          columns: ["A", "B"],
          rows: [["A"]],
        },
      ]).success,
    ).toBe(false);
    expect(
      blocks.safeParse([{ type: "custom", title: "Unsupported" }]).success,
    ).toBe(false);
  });
  it("restricts navigation and structured links and prevents changing the canonical path in legacy payloads", () => {
    expect(
      menuSchema.safeParse({
        primary: [{ label: "Link", href: "https://example.invalid" }],
        footer: [],
      }).success,
    ).toBe(false);
    expect(() =>
      validateFields({ path: "/other" }, { path: "/original" }),
    ).toThrow();
    expect(() =>
      validateFields({ href: "https://example.invalid" }, { href: "/contact" }),
    ).toThrow();
  });
});

describe("SEC-01 content and role boundaries", () => {
  it("disallows external origins, protocol-relative links and traversal in menus and page blocks", () => {
    for (const href of [
      "//example.invalid",
      "/../outside",
      "/%2e%2e/other",
      "https://example.invalid",
      "javascript:void(0)",
    ]) {
      const links = [{ label: "Link", href }];
      expect(menuSchema.safeParse({ primary: links, footer: [] }).success).toBe(
        false,
      );
      expect(
        blocks.safeParse([{ type: "links", title: "Links", links }]).success,
      ).toBe(false);
    }
  });
  it("rejects privilege fields, arbitrary markup block types and remotely fetched images", () => {
    const content = networkHome.content;
    for (const change of [
      { role: "administrator" },
      { published: 1 },
      { image: "https://example.invalid/image.webp" },
      { blocks: [{ type: "html", body: "Unreviewed markup" }] },
    ]) {
      expect(contentSchema.safeParse({ ...content, ...change }).success).toBe(
        false,
      );
    }
  });
});
