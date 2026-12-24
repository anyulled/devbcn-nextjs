import { PARALLAX_PHOTOS, type ParallaxPhotoSource } from "@/config/parallax-photos";

export const ABOUT_HERO_PHOTO: Readonly<{ photo: ParallaxPhotoSource; alt: string }> = {
  photo: PARALLAX_PHOTOS.venueAuditorium,
  alt: "Auditorium at World Trade Center Barcelona",
};

export interface AboutGalleryPhoto {
  src: string;
  alt: string;
}

export const aboutGalleryPhotos: readonly AboutGalleryPhoto[] = [
  {
    src: "/assets/img/all-images/about/about-img2.png",
    alt: "Speaker presenting at DevBcn",
  },
  {
    src: "/assets/img/all-images/about/about-img3.png",
    alt: "Developers in conversation at DevBcn",
  },
];

export interface AboutPillar {
  title: string;
  description: string;
  href: string;
  linkLabel: string;
}

export const aboutPillars: readonly AboutPillar[] = [
  {
    title: "Six technical tracks",
    description:
      "Two days of talks across Backend (Java & JVM), Frontend (JavaScript, TypeScript, WASM), AI Engineering, AI Product Building, Cloud (AWS, GCP, Azure), and Leadership.",
    href: "/2027/cfp",
    linkLabel: "Explore the CFP",
  },
  {
    title: "Beyond the main stage",
    description: "Join 1-hour small-group AMA sessions with speakers and Speaking Mentoring sessions to refine your own talks.",
    href: "/2027/ama",
    linkLabel: "Explore AMA sessions",
  },
  {
    title: "Built for community",
    description: "Backed by a diversity sponsorship programme that supports underrepresented groups in tech and fosters an inclusive developer community.",
    href: "/2027/diversity",
    linkLabel: "Read about diversity",
  },
  {
    title: "Barcelona’s waterfront",
    description: "Held at World Trade Center Barcelona, easy to reach by metro or bus and within walking distance of Poble Sec and Paral·lel.",
    href: "/2027/travel",
    linkLabel: "Plan your visit",
  },
];
