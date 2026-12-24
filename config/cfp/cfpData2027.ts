import type { CfpMember, CfpTrack } from "./cfpTypes";

export const CFP_2027_FORMATS = ["50-minute talks (including Q&A)", "20-minute lightning talks (including Q&A)"] as const;
export const CFP_2027_MAX_PROPOSALS = 2;

const aiCommitteeMembers: CfpMember[] = [
  {
    name: "Mary Grygleski",
    photo: "/assets/img/all-images/cfp/mary-grygleski.jpg",
    twitter: "https://x.com/mgrygles",
    linkedIn: "https://www.linkedin.com/in/mary-grygleski/",
  },
  {
    name: "Nicolas Grenié",
    photo: "/assets/img/all-images/cfp/nicolas-grenie.png",
    linkedIn: "https://linkedin.com/in/nicolasgrenie",
    twitter: "https://x.com/picsoung",
  },
  {
    name: "Santiago Rincón Martínez",
    linkedIn: "https://www.linkedin.com/in/santiago-rincon-martinez",
    photo: "/assets/img/all-images/cfp/santiago-rincon.jpg",
  },
];

export const cfpData2027: CfpTrack[] = [
  {
    name: "Backend (Java & JVM)",
    id: "656fece2-9447-4dbe-8a78-8dc6aa7124f2",
    members: [
      {
        name: "Ana Maria Mihalceanu",
        photo: "https://sessionize.com/image/076f-400o400o2-Lawur2AKGny32MmkpG69jQ.JPG",
        twitter: "https://twitter.com/ammbra1508",
        linkedIn: "https://www.linkedin.com/in/ana-maria-mihalceanu-1508",
      },
      {
        name: "Ixchel Ruiz",
        photo: "/assets/img/all-images/cfp/ixchel.png",
        twitter: "https://twitter.com/ixchelruiz",
        linkedIn: "https://www.linkedin.com/in/ixchelruiz",
      },
      {
        name: "David Gomez",
        photo: "https://sessionize.com/image/0c32-400o400o2-DP6mds9ahD7Qz7P5zWwcjy.jpg",
        twitter: "https://twitter.com/dgomezg",
        linkedIn: "https://www.linkedin.com/in/dgomezg",
      },
      {
        name: "François Martin",
        linkedIn: "https://www.linkedin.com/in/frlan%C3%A7oismartin/",
        twitter: "https://x.com/fmartin_",
        photo: "/assets/img/all-images/cfp/francois_martin.jpg",
      },
    ],
  },
  {
    name: "Frontend (JavaScript, TypeScript, WASM)",
    id: "2684b568-2836-4713-99af-643f8a4d7972",
    members: [
      {
        name: "Carles Nuñez",
        twitter: "https://twitter.com/carlesnunez",
        linkedIn: "https://www.linkedin.com/in/carles-nunez-tomeo/",
        photo: "/assets/img/all-images/cfp/carles_nunez.jpg",
      },
      {
        name: "Iago Lastra",
        photo: "/assets/img/all-images/cfp/iago.png",
        twitter: "https://twitter.com/iagolast",
        linkedIn: "https://www.linkedin.com/in/iagolast/",
      },
      {
        name: "Montse Ortega",
        photo: "/assets/img/all-images/cfp/montse.jpg",
        linkedIn: "https://www.linkedin.com/in/montse-ortega-73061369/",
      },
    ],
  },
  {
    name: "AI Engineering",
    id: "c1ec728d-03c1-4d8d-9f56-637bc97f5a5b",
    members: aiCommitteeMembers,
  },
  {
    name: "AI Product Building",
    id: "ai-product-building",
    members: aiCommitteeMembers,
  },
  {
    name: "Cloud (AWS, GCP, Azure)",
    id: "504cf03b-130d-4b70-a98c-c4faeb553b5e",
    members: [
      {
        name: "Rael Garcia",
        photo: "/assets/img/all-images/cfp/rael-garcia.png",
        linkedIn: "https://www.linkedin.com/in/rael/",
        twitter: "https://x.com/raelga",
      },
      {
        name: "Ana Carmona",
        photo: "/assets/img/all-images/cfp/ana_carmona.jpg",
        twitter: "https://twitter.com/nhan_bcn",
        linkedIn: "https://www.linkedin.com/in/ana-carmona-ag?utm_source=share&utm_campaign=share_via&utm_content=profile&utm_medium=ios_app",
      },
      {
        name: "Aurelie Vache",
        linkedIn: "https://www.linkedin.com/in/aurelievache/",
        photo: "/assets/img/all-images/cfp/aurelie_vache.jpg",
      },
      {
        name: "Diana Todea",
        linkedIn: "https://www.linkedin.com/in/diana-todea-b2a79968/",
        photo: "/assets/img/all-images/cfp/diana_todea.jpg",
      },
    ],
  },
  {
    name: "Leadership",
    id: "1d04d5bf-4b94-4e56-b0c6-ee93b3bb8c1f",
    members: [
      {
        name: "Toni Tassani",
        photo: "/assets/img/all-images/cfp/toni.jpg",
        twitter: "https://twitter.com/atassani",
        linkedIn: "https://www.linkedin.com/in/tonitassani/en",
      },
      {
        name: "Raquel Dominguez",
        photo: "/assets/img/all-images/cfp/raquel-andujar.jpg",
        linkedIn: "https://www.linkedin.com/in/raqueldominguezandujar/",
      },
      {
        name: "Angels Gilabert",
        linkedIn: "https://www.linkedin.com/in/angelsgilabertviciana/",
        photo: "/assets/img/all-images/cfp/angels-gilabert.jpg",
      },
      {
        name: "Julio Cesar",
        photo: "/assets/img/all-images/cfp/julio_cesar.jpg",
        linkedIn: "https://www.linkedin.com/in/juliocesarperezarques/",
        twitter: "https://twitter.com/jcesarperez",
      },
    ],
  },
];

export function countUniqueCfpMembers(tracks: readonly CfpTrack[]): number {
  return new Set(tracks.flatMap((track) => track.members.map((member) => member.name.trim().toLowerCase()))).size;
}
