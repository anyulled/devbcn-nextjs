import { formatEventDateRange } from "@/config/editions";
import { edition2027 } from "@/config/editions/2027";
import { PARALLAX_PHOTOS, type ParallaxPhotoSource } from "@/config/parallax-photos";
import type { Metadata } from "next";

export interface AgenticConcept {
  id: string;
  title: string;
  detail?: string;
}

export interface HomeExperience {
  title: string;
  description: string;
  path: string;
  photo: ParallaxPhotoSource;
  alt: string;
}

export interface HomeFaqItem {
  id: string;
  question: string;
  prefix: string;
  linkLabel: string;
  href: string;
  suffix: string;
  isExternal?: boolean;
}

export const AGENTIC_THESIS = "AI across the entire software lifecycle";

export const agenticConcepts: readonly AgenticConcept[] = [
  { id: "coding-process", title: "Coding Process", detail: "Java · JavaScript · TypeScript · Python · Go · Rust · …" },
  { id: "harness", title: "Harness", detail: "Workflows · Guardrails · Agentic Engineering · …" },
  { id: "cloud", title: "Cloud", detail: "AWS · Azure · GCP · Kubernetes · DevOps · …" },
  { id: "product-building", title: "Product Building", detail: "Cost Optimization · AI-Native Strategy · AI Discovery · AI UX/UI · …" },
  { id: "leadership", title: "Leadership", detail: "AI Enablement · Governance · Talent & Skills · Diversity · …" },
];

export const homeExperiences: readonly HomeExperience[] = [
  {
    title: "AMA Sessions",
    description: "Keep the conversation going after a talk. Ask a speaker your questions in a one-hour session with up to six attendees.",
    path: "ama",
    photo: PARALLAX_PHOTOS.ama,
    alt: "A small group in conversation around a table at DevBcn",
  },
  {
    title: "Speaking Mentoring",
    description: "Held during DevBcn in July — not before the CFP closes. Bring a talk idea or an abstract for practical small-group feedback on future talks.",
    path: "mentoring",
    photo: PARALLAX_PHOTOS.mentoring,
    alt: "Attendees work on speaking and talk proposals together",
  },
];

const editionPath = `/${edition2027.edition}`;

export const homeFaqItems: readonly HomeFaqItem[] = [
  {
    id: "boss",
    question: "Can I get help with my employer’s approval?",
    prefix: "Use our ",
    linkLabel: "Convince your Boss",
    href: `${editionPath}/convince-your-boss`,
    suffix: " template to explain what you’ll learn and bring back to your team.",
  },
  {
    id: "diversity",
    question: "Can my company sponsor diversity tickets?",
    prefix: "Yes. Read about our ",
    linkLabel: "diversity sponsorship programme",
    href: `${editionPath}/diversity`,
    suffix: " and how sponsors help underrepresented groups in tech attend DevBcn 2027.",
  },
  {
    id: "youtube",
    question: "Can I watch talks from previous editions?",
    prefix: "Find recordings on ",
    linkLabel: "DevBcn’s YouTube channel",
    href: edition2027.socialLinks.youtube ?? "https://www.youtube.com/dev_bcn",
    suffix: ".",
    isExternal: true,
  },
  {
    id: "contact",
    question: "Who can I contact with a question?",
    prefix: "Email the organizers at ",
    linkLabel: edition2027.email,
    href: `mailto:${edition2027.email}`,
    suffix: ".",
    isExternal: true,
  },
];

const eventDates = formatEventDateRange(edition2027.event.startDay, edition2027.event.endDay);

export function buildHome2027Metadata(canonicalUrl: string): Metadata {
  const title = `DevBcn 2027: ${edition2027.theme} — Barcelona Developers Conference`;
  const description = `DevBcn 2027, ${edition2027.theme}, returns to ${edition2027.venue.name} on ${eventDates}. Six tracks cover Backend, Frontend, AI Engineering, AI Product Building, Cloud, and Leadership.`;

  return {
    title: { absolute: title },
    description,
    keywords: [
      "DevBcn 2027",
      "The Agentic Edition",
      "Barcelona developers conference",
      "software engineering conference",
      "AI Engineering",
      "Java",
      "Frontend",
      "Cloud",
      "Kubernetes",
    ],
    alternates: { canonical: canonicalUrl },
    openGraph: {
      title,
      description,
      url: canonicalUrl,
      type: "website",
      locale: "en_GB",
      siteName: "devbcn.com",
      images: [{ url: "/2027/opengraph-image", alt: "DevBcn 2027" }],
    },
    twitter: {
      card: "summary_large_image",
      site: "@dev_bcn",
      creator: "@dev_bcn",
      title,
      description,
    },
  };
}
