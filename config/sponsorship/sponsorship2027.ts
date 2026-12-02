export const SPONSORSHIP_EMAIL = "sponsors@devbcn.com";

export const SPONSORSHIP_SUMMARY_VIDEO = {
  id: "-zo2Bc1W8oU",
  title: "DevBcn 2026 summary",
};

export interface SponsorshipPhoto {
  src: string;
  alt: string;
}

export const sponsorshipPhotos: readonly SponsorshipPhoto[] = [
  { src: "https://live.staticflickr.com/65535/53799782744_e5f0e2ba22_c_d.jpg", alt: "A sponsor team talks with attendees at their booth" },
  { src: "https://live.staticflickr.com/65535/53799461711_097dea1753_c_d.jpg", alt: "Attendees gather around a sponsor booth in the exhibition area" },
  { src: "https://live.staticflickr.com/65535/53799462836_14bebbe191_c_d.jpg", alt: "A sponsor shows a demo to developers" },
  { src: "https://live.staticflickr.com/65535/53799696478_dce254ec4d_c_d.jpg", alt: "Developers visit the sponsor area between sessions" },
];

export const sponsorshipReasons = [
  {
    title: "Meet the people who choose the tools",
    description: "Talk to engineers, architects, and tech leads who build and run production software, and who shape what their teams adopt.",
  },
  {
    title: "Be part of the agentic conversation",
    description: "The 2027 edition centres on agents in real engineering work. Show how your product fits into that change, with people who are trying it now.",
  },
  {
    title: "Hire from a focused audience",
    description: "Two days in one venue with experienced developers, and time between sessions to talk properly.",
  },
] as const;

export type PackageCell = boolean | string;

export interface SponsorshipPackageRow {
  feature: string;
  values: readonly [PackageCell, PackageCell, PackageCell, PackageCell];
}

export const sponsorshipTiers = ["Top", "Premium", "Regular", "Basic"] as const;

export const limitedTiers: ReadonlySet<(typeof sponsorshipTiers)[number]> = new Set(["Top", "Premium"]);

// Indicative contents until the 2027 brochure is final; the sponsorship team must confirm them before this page goes live.
export const sponsorshipPackageRows: readonly SponsorshipPackageRow[] = [
  { feature: "Logo on the website and venue screens", values: [true, true, true, true] },
  { feature: "Booth in the exhibition area", values: ["Large", "Medium", "Small", false] },
  { feature: "Conference passes", values: ["6", "4", "2", "1"] },
  { feature: "Sponsored session", values: [true, true, false, false] },
  { feature: "Job offers on the DevBcn job board", values: [true, true, true, false] },
  { feature: "Social media announcement", values: [true, true, true, true] },
];

export interface SponsorshipQuestion {
  question: string;
  answer: string;
}

export const sponsorshipQuestions: readonly SponsorshipQuestion[] = [
  {
    question: "Can we build a custom package?",
    answer: "Yes. Tell us what you want to achieve, such as hiring, product feedback, or brand awareness, and we’ll suggest a combination that fits.",
  },
  {
    question: "When do we need to confirm?",
    answer: "As early as you can. Booth spaces and sponsored sessions are limited, so getting in touch early gives you more choice.",
  },
];

export const pastEditionPlaylists = [
  { edition: "2026", url: "https://www.youtube.com/playlist?list=PLzJFNZtyAbyzlUsubhbfVo5t4ntQZPVyc" },
  { edition: "2025", url: "https://www.youtube.com/playlist?list=PLzJFNZtyAbyyfUadLCuSc-8CdHct8NeSa" },
  { edition: "2024", url: "https://www.youtube.com/playlist?list=PLzJFNZtyAbyxg4LfdyFbcANJXDbilXjBB" },
  { edition: "2023", url: "https://www.youtube.com/playlist?list=PLzJFNZtyAbyzmAAKzx1COeIBEGFgPA_og" },
] as const;
