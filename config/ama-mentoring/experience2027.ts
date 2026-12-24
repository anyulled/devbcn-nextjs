import type { SessionType } from "@/config/ama-mentoring/types";
import { PARALLAX_PHOTOS, type ParallaxPhotoSource } from "@/config/parallax-photos";

export interface ExperienceStep {
  title: string;
  description: string;
}

export interface ExperienceHighlight {
  label: string;
  detail: string;
}

export interface ExperienceFaq {
  question: string;
  answer: string;
  link?: {
    label: string;
    href: string;
  };
}

export interface ExperiencePhoto {
  photo: ParallaxPhotoSource;
  alt: string;
  photoClassName?: string;
}

export interface Experience2027Content {
  sessionType: SessionType;
  kicker: string;
  headlineBefore: string;
  headlineAccent: string;
  lead: string;
  heroPhoto: ExperiencePhoto;
  secondaryPhoto: ExperiencePhoto;
  facts: readonly [ExperienceHighlight, ExperienceHighlight];
  stepsIntro: string;
  steps: readonly ExperienceStep[];
  formatHeading: string;
  highlights: readonly ExperienceHighlight[];
  scheduleTitle: string;
  scheduleDescription: string;
  schedulePendingNote: string;
  faqHeading: string;
  faqs: readonly ExperienceFaq[];
  closingHeading: string;
  closingCopy: string;
  siblingLink: {
    label: string;
    href: string;
  };
}

export const amaExperience2027: Experience2027Content = {
  sessionType: "ama",
  kicker: "AMA Sessions",
  headlineBefore: "Keep the conversation",
  headlineAccent: "going",
  lead: "1-hour Ask Me Anything sessions right after selected talks at World Trade Center, Barcelona, in small groups of up to 6 attendees.",
  heroPhoto: {
    photo: PARALLAX_PHOTOS.ama,
    alt: "A small group in conversation around a table at DevBcn",
  },
  secondaryPhoto: {
    photo: PARALLAX_PHOTOS.amaTable,
    alt: "DevBcn AMA and mentoring table session",
  },
  facts: [
    { label: "Capacity", detail: "Up to 6 attendees" },
    { label: "Duration", detail: "1 hour" },
  ],
  stepsIntro: "Three steps from the main stage to a table conversation.",
  steps: [
    {
      title: "Pick a talk and bring your questions",
      description: "Clarify a point from the talk, ask about industry trends, or discuss career advice directly with the speaker.",
    },
    {
      title: "Check in to secure your seat",
      description: "Up to 6 attendees per session so everyone gets time to talk; additional seats may open upon room availability.",
    },
    {
      title: "Spend an hour in open Q&A",
      description: "Join the speaker right after selected talks for a focused, interactive discussion.",
    },
  ],
  formatHeading: "Built for real Q&A",
  highlights: [
    { label: "Limited capacity", detail: "Up to 6 attendees per session" },
    { label: "Duration", detail: "1-hour focused discussion" },
    { label: "Guaranteed seat", detail: "Check-in to secure your spot" },
    { label: "Availability", detail: "Additional seats upon room availability" },
  ],
  scheduleTitle: "AMA Schedule",
  scheduleDescription: "Live speaker assignments for each Ask Me Anything slot.",
  schedulePendingNote: "The 2027 AMA speaker schedule will be published here once the 2027 speaker lineup is announced.",
  faqHeading: "Before you join",
  faqs: [
    {
      question: "How many people can join each AMA session?",
      answer: "Each session has a guaranteed capacity of up to 6 attendees after check-in, with additional seats upon room availability.",
    },
    {
      question: "When and how long are AMA sessions?",
      answer: "Each AMA runs for 1 hour right after selected talks during the conference.",
    },
    {
      question: "When will the 2027 AMA schedule be published?",
      answer: "The live slot assignments will appear on this page once the 2027 speaker lineup is announced.",
    },
  ],
  closingHeading: "Save your seat at DevBcn 2027.",
  closingCopy: "AMA sessions are part of the DevBcn 2027 experience. Explore ticket phases or check out Speaking Mentoring.",
  siblingLink: {
    label: "Speaking mentoring",
    href: "/2027/mentoring",
  },
};

export const mentoringExperience2027: Experience2027Content = {
  sessionType: "mentoring",
  kicker: "Speaking Mentoring",
  headlineBefore: "Sharpen your talk",
  headlineAccent: "idea",
  lead: "1-hour small-group mentoring sessions held during DevBcn 2027 (6–7 July) in Barcelona — not before the 2027 CFP closes — to refine abstracts, talk structure, and stage confidence for future talks.",
  heroPhoto: {
    photo: PARALLAX_PHOTOS.mentoring,
    alt: "Participants discussing public speaking at DevBcn",
    photoClassName: "home-2027__photo--mentoring",
  },
  secondaryPhoto: {
    photo: PARALLAX_PHOTOS.mentoringBanner,
    alt: "DevBcn public speaking mentoring session",
  },
  facts: [
    { label: "Group size", detail: "Up to 10 attendees" },
    { label: "Duration", detail: "1 hour" },
  ],
  stepsIntro: "Bring a rough idea, a draft abstract, or a talk you want to polish.",
  steps: [
    {
      title: "Bring an idea or draft abstract",
      description: "Whether it is your first conference proposal or your next keynote, bring something concrete to work on.",
    },
    {
      title: "Join a small-group session",
      description: "Up to 10 attendees per 1-hour session, with multiple daily slots in a supportive environment.",
    },
    {
      title: "Leave with practical feedback",
      description: "Get actionable guidance on abstract clarity, talk structure, and overcoming public speaking anxiety.",
    },
  ],
  formatHeading: "Practical speaker support",
  highlights: [
    { label: "Small groups", detail: "Up to 10 attendees per session" },
    { label: "Public speaking", detail: "Master confidence and impact" },
    { label: "Abstract prep", detail: "Learn how to get your talks accepted" },
    { label: "Daily slots", detail: "Multiple opportunities during the day" },
  ],
  scheduleTitle: "Public Speaking Mentoring Schedule",
  scheduleDescription: "Live mentor assignments for each public speaking mentoring slot.",
  schedulePendingNote: "The 2027 Speaking Mentoring schedule will be published here once the 2027 mentor lineup is announced.",
  faqHeading: "Before you join",
  faqs: [
    {
      question: "Do I need prior speaking experience?",
      answer: "No. Speaking Mentoring supports both first-time speakers and experienced presenters looking to refine their abstracts and stage presence.",
    },
    {
      question: "How large are the mentoring groups?",
      answer: "Up to 10 attendees join each 1-hour session, with multiple slots available throughout the day.",
    },
    {
      question: "Where do I submit a talk proposal once my abstract is ready?",
      answer:
        "Speaking Mentoring runs during DevBcn in July (6–7 July 2027), after the 2027 CFP closes on 1 March 2027 (00:00 CET; last full day 28 February), so mentoring helps prepare future talks. Check 2027 CFP dates and tracks on our",
      link: {
        label: "Call for Papers page",
        href: "/2027/cfp",
      },
    },
  ],
  closingHeading: "Ready to take the stage?",
  closingCopy: "Join Speaking Mentoring at DevBcn 2027, explore ticket phases, or check out the AMA sessions.",
  siblingLink: {
    label: "AMA sessions",
    href: "/2027/ama",
  },
};
