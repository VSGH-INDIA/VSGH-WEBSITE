import { processSteps } from "./network";
const nodes = [
  [
    "Provider handoff",
    "The carrier circuit enters the site at an agreed handoff.",
    "lan-wan",
  ],
  [
    "Firewall",
    "Traffic passes between defined network zones according to an agreed policy.",
    "network-security",
  ],
  [
    "Core & distribution",
    "Shared switching connects floors and buildings to central resources.",
    "lan-wan",
  ],
  [
    "Access switch",
    "Local switches connect work areas, access points and shared equipment.",
    "structured-cabling",
  ],
  [
    "Wired LAN",
    "Labelled outlets connect fixed devices back to the communications room.",
    "structured-cabling",
  ],
  [
    "Wireless access point",
    "An access point extends the wired network to mobile devices.",
    "enterprise-wireless",
  ],
  [
    "Servers",
    "Rack-mounted systems host local applications and shared resources.",
    "it-infrastructure",
  ],
];
const portfolio: [string, string][] = [
  ["Aerospace & defence", "/business/aerospace-systems-components"],
  ["Advanced materials & research", "/materials/overview"],
  ["Industrial trade", "/business/imports-exports"],
  ["Global programmes", "/business/global-programmes"],
];

export const homeControls = {
  intro: "VSGH Network & Infrastructure Solutions",
  primaryLabel: "Request a Site Survey",
  secondaryLabel: "Explore Network Solutions",
  secondaryPath: "/it-solutions/network-services",
  serviceHeading: "Networking & IT solutions",
  industryHeading: "Infrastructure by industry",
  processHeading: "From first survey to handover",
  steps: [...processSteps],
  explorerHeading: "Explore an example network",
  explorerIntro: "Select a connection to see its role.",
  connections: nodes.map(([label, body, slug]) => ({
    label: label!,
    body: body!,
    servicePath: "/it-solutions/" + slug,
  })),
  divisionHeading: "Engineering across divisions",
  divisionSummary:
    "VSGH India Pvt Ltd connects industrial manufacturers, research interests and international business programmes.",
  divisions: [
    { label: "Enterprise IT infrastructure", href: "/it-solutions" },
    ...portfolio.map(([label, href]) => ({ label, href })),
  ],
  insightsHeading: "Research and engineering insights",
  projectHeading: "Projects",
  consultHeading: "Discuss your network project",
  surveyLabel: "Request a site survey",
  quoteLabel: "Request a quote",
  corporateLabel: "Corporate enquiries",
  projectPaths: [] as string[],
  articlePaths: [] as string[],
};
