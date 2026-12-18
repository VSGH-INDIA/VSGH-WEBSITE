import { networkEntries } from "./network";

const approvedPaths = new Set([
  "/",
  "/it-solutions",
  "/it-solutions/network-services",
  "/industries",
  "/it-solutions/structured-cabling",
  "/it-solutions/fibre-optic-solutions",
  "/it-solutions/lan-wan",
  "/it-solutions/enterprise-wireless",
  "/it-solutions/it-infrastructure",
  "/it-solutions/network-security",
  "/it-solutions/maintenance-support",
  "/it-solutions/managed-services",
  "/it-solutions/data-centre-solutions",
  "/industries/corporate-offices",
  "/industries/manufacturing",
  "/industries/healthcare",
  "/industries/education",
  "/industries/logistics",
  "/industries/engineering-research",
]);

export const launchEntries = networkEntries.filter(
  (e) =>
    approvedPaths.has(e.path) &&
    e.content.listed &&
    e.content.readiness === "ENQUIRY_ONLY",
);
