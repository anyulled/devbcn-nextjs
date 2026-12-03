import { PARALLAX_PHOTOS, type ParallaxPhotoSource } from "@/config/parallax-photos";

export const SPONSORSHIP_EMAIL = "sponsors@devbcn.com";

export const SPONSORSHIP_SUMMARY_VIDEO = {
  id: "-zo2Bc1W8oU",
  title: "DevBcn 2026 summary",
};

export interface SponsorshipPhoto {
  photo: ParallaxPhotoSource;
  alt: string;
}

export const sponsorshipPhotos: readonly SponsorshipPhoto[] = [
  { photo: PARALLAX_PHOTOS.boothConversation, alt: "A sponsor team talks with attendees at their booth" },
  { photo: PARALLAX_PHOTOS.boothCrowd, alt: "Attendees gather around a sponsor booth in the exhibition area" },
  { photo: PARALLAX_PHOTOS.boothDemo, alt: "A sponsor shows a demo to developers" },
  { photo: PARALLAX_PHOTOS.sponsorArea, alt: "Developers visit the sponsor area between sessions" },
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

export const sponsorshipTiers = ["Top", "Premium", "Regular", "Basic"] as const;

export interface SponsorshipPackageRow {
  feature: string;
  note?: string;
  values: readonly [PackageCell, PackageCell, PackageCell, PackageCell];
}

export interface SponsorshipPackageGroup {
  name: string;
  rows: readonly SponsorshipPackageRow[];
}

// Taken from the 2027 sponsorship brochure; prices stay in the brochure on purpose.
export const sponsorshipPackageGroups: readonly SponsorshipPackageGroup[] = [
  {
    name: "Booth",
    rows: [
      { feature: "Booth size", note: "Approximate", values: ["6×4", "6×2", "4×2", "2×2"] },
      { feature: "Booth chairs", values: ["4", "3", "2", "2"] },
    ],
  },
  {
    name: "Tickets",
    rows: [
      { feature: "Conference passes", note: "Sponsors of the last edition get 2 extra passes", values: ["15", "10", "6", "4"] },
      { feature: "Ticket discount", note: "From the Regular ticket phase onwards", values: ["20%", "15%", "10%", "5%"] },
    ],
  },
  {
    name: "Brand visibility",
    rows: [
      { feature: "Logo on roll-ups and the website", values: [true, true, true, true] },
      { feature: "Logo in videos", values: [true, true, false, false] },
      { feature: "Logo on the T-shirt", values: [true, false, false, false] },
      { feature: "Welcome keynote", values: [true, false, false, false] },
    ],
  },
  {
    name: "Social media",
    rows: [{ feature: "Posts on X (Twitter)", note: "Up to 2 a day", values: [true, true, false, false] }],
  },
  {
    name: "Recruiting",
    rows: [
      { feature: "Offers on the job board", values: ["7", "3", "1", false] },
      { feature: "Scan attendee badges", values: [true, true, true, true] },
    ],
  },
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
    question: "When is a sponsorship confirmed?",
    answer: "When the contract is signed or the payment is made. Payment is due within 30 days of the invoice date, and by 21 June 2027 at the latest.",
  },
  {
    question: "Is stand customisation included?",
    answer: "No. Graphics, extra furniture, screens and other equipment for your stand are contracted separately.",
  },
];

export const pastEditionPlaylists = [
  { edition: "2026", url: "https://www.youtube.com/playlist?list=PLzJFNZtyAbyzlUsubhbfVo5t4ntQZPVyc" },
  { edition: "2025", url: "https://www.youtube.com/playlist?list=PLzJFNZtyAbyyfUadLCuSc-8CdHct8NeSa" },
  { edition: "2024", url: "https://www.youtube.com/playlist?list=PLzJFNZtyAbyxg4LfdyFbcANJXDbilXjBB" },
  { edition: "2023", url: "https://www.youtube.com/playlist?list=PLzJFNZtyAbyzmAAKzx1COeIBEGFgPA_og" },
] as const;
