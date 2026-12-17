import { aboutPageList } from "@/content/about";
import { materialsPageList } from "@/content/materials";
import { technologyPageList } from "@/content/technology";
import { applicationsPageList } from "@/content/applications";
import { researchPageList } from "@/content/research";
import { businessLines } from "@/content/business-lines";
import { businessPage } from "@/content/business";
import { contactPage } from "@/content/contact";
import { careersPage } from "@/content/careers";
import { insightsPage } from "@/content/insights";
import { sustainabilityPage } from "@/content/sustainability";
import { siteSettings } from "@/content/site-settings";
import { homeContent } from "@/content/home";
import { menuDefaults } from "./navigation";
export const legacySeeds = [
  ...[
    ...aboutPageList,
    ...materialsPageList,
    ...technologyPageList,
    ...applicationsPageList,
    ...researchPageList,
    ...businessLines,
    businessPage,
    contactPage,
    careersPage,
    insightsPage,
    sustainabilityPage,
  ].map((payload) => ({ path: payload.path, kind: "corporate", payload })),
  { path: "settings/navigation", kind: "navigation", payload: menuDefaults },
  { path: "settings/site", kind: "settings", payload: siteSettings },
  { path: "archive/home-v1", kind: "legacy-home", payload: homeContent },
];
