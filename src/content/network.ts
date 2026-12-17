import type { Content, Entry } from "@/cms/model";

export const serviceBriefs = [
  [
    "structured-cabling",
    "Structured cabling",
    "Plan copper outlets, patch panels and cable pathways for work areas.",
    "Identify outlet locations, pathway access and rack termination space.",
    "Outlet schedule, labelling plan and agreed acceptance checks.",
    "Building alterations and electrical work require separate scoping.",
  ],
  [
    "fibre-optic-solutions",
    "Fibre optics",
    "Connect floors and buildings with a documented optical backbone.",
    "Review link distances, routes, termination locations and available ducts.",
    "Fibre link schedule, termination map and test-record requirements.",
    "Civil works, permits and carrier circuits require separate agreement.",
  ],
  [
    "lan-wan",
    "LAN & WAN",
    "Connect users, sites and shared applications across the enterprise.",
    "Map routing boundaries, uplinks and provider handoffs.",
    "Logical topology, equipment requirements and transition checklist.",
    "Carrier bandwidth and circuit availability depend on the provider.",
  ],
  [
    "enterprise-wireless",
    "Enterprise Wi-Fi",
    "Plan wireless coverage around how people and devices use each space.",
    "Discuss walls, occupancy, roaming patterns and mounting access.",
    "Survey brief, access-point layout and coverage validation plan.",
    "Final access-point counts depend on site measurements.",
  ],
  [
    "it-infrastructure",
    "IT infrastructure",
    "Organise racks, patching, power dependencies and equipment access.",
    "Assess rack space, cable management, ventilation and power interfaces.",
    "Rack elevation, patch schedule and handover inventory.",
    "Power design and cooling modifications require specialist review.",
  ],
  [
    "network-security",
    "Network security",
    "Define boundaries between business, guest and management networks.",
    "Identify access requirements, remote working needs and firewall ownership.",
    "Segmentation brief, policy review scope and change acceptance criteria.",
    "Security certification and managed incident response require separate scope.",
  ],
  [
    "maintenance-support",
    "Maintenance & support",
    "Define maintenance coverage around site needs and equipment ownership.",
    "Review equipment inventory, maintenance windows and escalation contacts.",
    "Proposed visit schedule, responsibility matrix and service exclusions.",
    "Response times and spare holdings depend on a signed agreement.",
  ],
  [
    "managed-services",
    "Managed IT",
    "Discuss ongoing visibility, change management and support responsibilities.",
    "Identify monitored assets, notification owners and escalation windows.",
    "Monitoring scope, reporting requirements and access responsibilities.",
    "Continuous staffing and response commitments require contractual approval.",
  ],
  [
    "data-centre-solutions",
    "Data centre solutions",
    "Coordinate rack connectivity, interconnects and infrastructure changes.",
    "Review physical separation, uplink diversity and planned change windows.",
    "Interconnect schedule, migration scope and validation checklist.",
    "Facility design, redundancy ratings and certification are separate services.",
  ],
  [
    "sd-wan",
    "SD-WAN",
    "Discuss policy-based connectivity between distributed sites.",
    "Record branch link types, dependencies and failover requirements.",
    "Site inventory and pilot evaluation criteria.",
    "Carrier provisioning and licensing are outside the initial assessment.",
  ],
  [
    "cloud-networking",
    "Cloud networking",
    "Map connectivity between enterprise locations and cloud environments.",
    "Identify environments, availability requirements and ownership boundaries.",
    "Connectivity options and dependency inventory.",
    "Cloud usage charges and managed platform operations require separate approval.",
  ],
  [
    "industrial-networking",
    "Industrial networking",
    "Assess connectivity needs across operational and business environments.",
    "Discuss facility zones, change windows and equipment-owner restrictions.",
    "Interface register and assessment scope.",
    "Industrial safety approval and control-system modification are excluded.",
  ],
] as const;
export const industryBriefs = [
  [
    "corporate-offices",
    "Corporate offices",
    "Coordinate meeting rooms, desks and guest access around occupancy, floor layout and working hours.",
    "enterprise-wireless",
  ],
  [
    "manufacturing",
    "Manufacturing",
    "Identify production-area interfaces, shift windows and environmental constraints with the plant owner.",
    "it-infrastructure",
  ],
  [
    "healthcare",
    "Healthcare",
    "Separate visitor and staff access while planning around occupied clinical areas and equipment-owner restrictions.",
    "network-security",
  ],
  [
    "education",
    "Education",
    "Review classroom density, laboratories, term dates and shared campus links.",
    "enterprise-wireless",
  ],
  [
    "logistics",
    "Logistics & warehousing",
    "Discuss aisle coverage, handheld mobility, loading areas and access at height.",
    "fibre-optic-solutions",
  ],
  [
    "engineering-research",
    "Engineering & research",
    "Identify lab access boundaries, large data transfers and shared engineering workspaces.",
    "lan-wan",
  ],
] as const;
export const processSteps = [
  "Assess the site and requirements",
  "Design the topology",
  "Agree proposal and procurement",
  "Install and integrate",
  "Test and commission",
  "Document and hand over",
  "Maintain and review",
];
const base = (title: string, summary: string): Content => ({
  title,
  summary,
  seoTitle: title,
  description: summary,
  scope: [],
  deliverables: [],
  exclusions: [],
  faq: [],
  readiness: "ENQUIRY_ONLY",
  listed: true,
  evidence: "",
  owner: "",
  coverage: "",
  image: "",
  alt: "",
  cta: "network-site-survey",
  sections: [],
  featured: [],
});
export const networkHome: Entry = {
  path: "/",
  kind: "homepage",
  content: {
    ...base(
      "Enterprise Networking & IT Infrastructure",
      "Discuss network design, installation and connectivity for your workplace, campus or multi-site operation.",
    ),
    seoTitle:
      "VSGH India | Enterprise Networking, IT Infrastructure & Engineering",
    image: "/images/network-hero.webp",
    alt: "Illustration of blue patch leads connected to an enterprise switch rack",
    sections: [
      "services",
      "industries",
      "process",
      "explorer",
      "portfolio",
      "projects",
      "insights",
    ],
    featured: serviceBriefs.slice(0, 8).map((s) => "/it-solutions/" + s[0]),
  },
};
export const networkEntries: Entry[] = [
  networkHome,
  ...(
    [
      [
        "/privacy",
        "Business enquiry privacy notice",
        "VSGH uses the business contact and project details you submit to assess your enquiry, respond and follow up.",
        "Your enquiry receives a reference. Authorized staff can review it and record progress. Email notifications support internal follow-up. Keep passwords, sensitive site drawings and confidential network configurations out of the form.",
        "Use the corporate contact form and quote your reference to ask about access, correction or deletion of an enquiry.",
      ],
      [
        "/terms",
        "Website terms",
        "The website describes areas of business and invites discussion of project requirements.",
        "Submitting an enquiry requests a response. Commercial scope, coverage, timings and delivery terms depend on a separately agreed proposal.",
        "Illustrative networking diagrams and images explain possible configurations. Each project requires a site-specific assessment.",
      ],
    ] as const
  ).map(([path, title, summary, information, contact]): Entry => ({
    path,
    kind: "landing",
    content: {
      ...base(title, summary),
      listed: false,
      blocks: [
        {
          type: "paragraph",
          title:
            path === "/privacy"
              ? "How we handle your enquiry"
              : "Project scope",
          body: information,
        },
        {
          type: "paragraph",
          title:
            path === "/privacy"
              ? "Contact about your information"
              : "Technical information",
          body: contact,
        },
      ],
    },
  })),
  ...(
    [
      [
        "/it-solutions",
        "IT solutions",
        "Scope the physical infrastructure, connectivity and support your organisation needs.",
      ],
      [
        "/it-solutions/network-services",
        "Enterprise network services",
        "Explore how cabling, wireless, switching and security fit together in a network project.",
      ],
      [
        "/industries",
        "Industries",
        "Explore network planning considerations for different facilities and working environments.",
      ],
      [
        "/projects",
        "Projects",
        "Discuss your proposed project with the infrastructure team.",
      ],
    ] as const
  ).map(([path, title, summary]): Entry => ({
    path,
    kind: path.startsWith("/it-solutions") ? "division" : "landing",
    content: {
      ...base(title, summary),
      listed: path !== "/projects",
      faq: [
        {
          question: "What should a project enquiry include?",
          answer:
            "Share the type of facility, broad location, number of sites and your target timeline. Keep credentials and private drawings out of the enquiry.",
        },
      ],
    },
  })),
  ...serviceBriefs.map(
    ([slug, title, summary, scope, deliverable, exclusion], i): Entry => ({
      kind: "service",
      path: "/it-solutions/" + slug,
      content: {
        ...base(title, summary),
        scope: [scope],
        deliverables: [deliverable],
        exclusions: [exclusion],
        listed: i < 9,
        readiness: i < 9 ? "ENQUIRY_ONLY" : "PLANNED",
        faq: [
          {
            question: "What determines the final scope?",
            answer:
              scope +
              " The site owner and delivery team agree the scope before work is commissioned.",
          },
        ],
      },
    }),
  ),
  ...industryBriefs.map(([slug, title, summary, service]): Entry => ({
    kind: "industry",
    path: "/industries/" + slug,
    content: {
      ...base(title, summary),
      scope: [summary],
      featured: ["/it-solutions/" + service],
      deliverables: [
        "An initial brief covering sites, access, operating hours and project priorities.",
      ],
    },
  })),
];
