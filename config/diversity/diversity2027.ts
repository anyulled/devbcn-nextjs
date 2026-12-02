import { SPONSORSHIP_EMAIL } from "@/config/sponsorship/sponsorship2027";

export const DIVERSITY_SPONSOR_EMAIL = SPONSORSHIP_EMAIL;
export const DIVERSITY_SPONSOR_HREF = `mailto:${SPONSORSHIP_EMAIL}?subject=${encodeURIComponent("DevBcn 2027 diversity sponsorship")}`;

export function hasValidApplicationForm(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export const diversityStoryParagraphs = [
  "DevBcn, its volunteers, and staff consider that understanding, respecting, valuing and promoting differences is an essential part of our core values.",
  "Since we believe that everyone is unique, in our events we actively encourage collaborative environments where individuals can confidently share their different ideas.",
  "We are also committed to embrace the rich diversity of our society and the world around us. People who are diverse in nationality, age, race, ethnic origin, spiritual beliefs and practices, gender, gender identity, sexual orientation, work and life status are critical for constant improvement and innovation in our profession.",
] as const;

export interface DiversityProcessStep {
  title: string;
  description: string;
}

export const diversityProcessSteps: readonly DiversityProcessStep[] = [
  {
    title: "Who can apply",
    description:
      "We strongly encourage applications from women, people with disabilities, people of color, economically disadvantaged people, LGBTQ or any other underrepresented group. Applicants must be 18 or older and available to attend the main days of the event.",
  },
  {
    title: "How to apply",
    description:
      "Introduce yourself and tell us about your expectations for the event. Limited sponsorships are awarded based on a combination of need and impact, and all applications are kept confidential and used exclusively for this campaign.",
  },
  {
    title: "Notification & ticket",
    description:
      "Selected attendees are notified via email at the contact provided. Awarded tickets are free and include admission to all talks during the event plus catering across both days of the conference.",
  },
];

export interface DiversityTerm {
  text: string;
  link?: {
    label: string;
    href: string;
  };
  suffix?: string;
}

export const diversityTerms: readonly DiversityTerm[] = [
  {
    text: "Follow the conference",
    link: { label: "Code of Conduct", href: "/code-of-conduct" },
  },
  {
    text: "Find additional funding for transportation and accommodation. These costs are not included.",
  },
  {
    text: "Agree to conference and ticket",
    link: { label: "terms and conditions", href: "/conditions" },
    suffix: "in case of being awarded with a ticket.",
  },
];
