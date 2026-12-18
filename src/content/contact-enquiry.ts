export const ENQUIRY_TYPES = [
  "network-site-survey",
  "network-rfq",
  "structured-cabling",
  "fibre-optic-solutions",
  "enterprise-wireless",
  "network-infrastructure",
  "network-security",
  "managed-it-maintenance",
  "technical-support",
  "aerospace-systems-components",
  "advanced-materials",
  "technology-r-and-d",
  "machinery-imports-exports",
  "global-partnership-programme",
  "media-corporate",
  "careers",
  "other",
] as const;

export type EnquiryType = (typeof ENQUIRY_TYPES)[number];

export const ENQUIRY_TYPE_LABELS: Record<EnquiryType, string> = {
  "aerospace-systems-components": "Aerospace systems & components",
  "advanced-materials": "Advanced materials",
  "technology-r-and-d": "Technology / R&D",
  "machinery-imports-exports": "Machinery imports & exports",
  "global-partnership-programme": "Global partnership / programme",
  "media-corporate": "Media / corporate",
  careers: "Careers",
  "network-site-survey": "Network site survey",
  "network-rfq": "Network request for quotation",
  "structured-cabling": "Structured cabling",
  "fibre-optic-solutions": "Fibre optic solutions",
  "enterprise-wireless": "Enterprise wireless",
  "network-infrastructure": "Network infrastructure",
  "network-security": "Network security",
  "managed-it-maintenance": "Managed IT and maintenance",
  "technical-support": "Technical support",
  other: "Other",
};

export function isEnquiryType(value: string | null): value is EnquiryType {
  return Boolean(value && (ENQUIRY_TYPES as readonly string[]).includes(value));
}
