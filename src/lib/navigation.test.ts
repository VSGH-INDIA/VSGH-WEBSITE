import { describe, expect, it } from "vitest";
import {
  CORPORATE_NAV,
  ABOUT_NAV,
  APPLICATIONS_NAV,
  isPrimaryNavCurrent,
  isPublishedPath,
  MATERIALS_NAV,
  PRIMARY_NAV,
  RESEARCH_NAV,
  TECHNOLOGY_NAV,
} from "./navigation";

describe("WEB-081 primary navigation", () => {
  it("uses the approved primary labels", () => {
    expect(PRIMARY_NAV.map((item) => item.label)).toEqual([
      "IT Solutions",
      "Aerospace & Defence",
      "Advanced Materials",
      "Industrial Trade",
      "About",
      "Insights",
    ]);
    expect(CORPORATE_NAV.map((item) => item.label)).toEqual([
      "About",
      "Business",
      "Materials",
      "Technology",
      "Applications",
      "Research",
      "Sustainability",
      "Insights",
      "Careers",
      "Contact",
    ]);
  });

  it("lands implemented domains on first published children", () => {
    expect(CORPORATE_NAV[0]?.href).toBe("/about/company");
    expect(CORPORATE_NAV[1]?.href).toBe("/business");
    expect(CORPORATE_NAV[2]?.href).toBe("/materials/overview");
    expect(CORPORATE_NAV[3]?.href).toBe("/technology/resource-recovery");
    expect(CORPORATE_NAV[4]?.href).toBe("/applications/aerospace");
    expect(CORPORATE_NAV[5]?.href).toBe("/research/overview");
  });
});

describe("WEB-081 domain trees", () => {
  it("lists implemented domain children", () => {
    expect(ABOUT_NAV).toHaveLength(7);
    expect(MATERIALS_NAV).toHaveLength(5);
    expect(TECHNOLOGY_NAV).toHaveLength(5);
    expect(APPLICATIONS_NAV.map((item) => item.href)).toEqual([
      "/applications/aerospace",
      "/applications/defense",
      "/applications/space",
      "/applications/advanced-industrial",
    ]);
    expect(RESEARCH_NAV.map((item) => item.href)).toEqual([
      "/research/overview",
      "/research/research-areas",
      "/research/publications",
    ]);
  });
});

describe("nav helpers", () => {
  it("treats published domain children as current and prefetchable", () => {
    expect(isPublishedPath("/applications/aerospace")).toBe(true);
    expect(isPublishedPath("/research/publications")).toBe(true);
    expect(isPublishedPath("/sustainability")).toBe(true);
    expect(isPublishedPath("/business")).toBe(true);
    expect(isPublishedPath("/insights")).toBe(true);
    expect(isPublishedPath("/careers")).toBe(true);
    expect(isPublishedPath("/contact")).toBe(true);
    expect(isPublishedPath("/insights/news")).toBe(false);
    expect(isPublishedPath("/applications")).toBe(false);
    expect(
      isPrimaryNavCurrent("/applications/aerospace", "/applications/space"),
    ).toBe(true);
    expect(
      isPrimaryNavCurrent("/research/overview", "/applications/aerospace"),
    ).toBe(false);
  });
});
