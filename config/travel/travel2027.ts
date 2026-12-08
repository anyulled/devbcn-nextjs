import { PARALLAX_PHOTOS, type ParallaxPhotoSource } from "@/config/parallax-photos";

export const TRAVEL_VENUE_ADDRESS = "1ª planta Edif. Este, Moll de Barcelona, s/n, 08039 Barcelona";
export const TRAVEL_VENUE_SHORT_ADDRESS = "Moll de Barcelona, s/n · 08039";
export const TRAVEL_VENUE_WEBSITE = "https://www.wtcbarcelona.com/";
export const TRAVEL_GOOGLE_MAPS_URL = "https://www.google.com/maps/search/?api=1&query=World+Trade+Center+Barcelona";

export interface TravelTransportLine {
  id: string;
  code: string;
  mode: string;
  title: string;
  detail: string;
  link?: {
    label: string;
    href: string;
  };
}

export const travelTransportLines: readonly TravelTransportLine[] = [
  {
    id: "metro-l3",
    code: "L3",
    mode: "Metro",
    title: "Drassanes",
    detail: "10 min walk to the venue.",
  },
  {
    id: "metro-l2",
    code: "L2",
    mode: "Metro",
    title: "Paral·lel",
    detail: "15 min walk to the venue.",
  },
  {
    id: "bus",
    code: "BUS",
    mode: "Bus",
    title: "Lines V11, D20, H14, V13",
    detail: "Stop: Moll de Barcelona.",
  },
  {
    id: "car",
    code: "B-10",
    mode: "Car & Parking",
    title: "Ronda Litoral",
    detail: "On-site parking available at World Trade Center Barcelona.",
    link: {
      label: "Parking details at WTC Barcelona",
      href: TRAVEL_VENUE_WEBSITE,
    },
  },
];

export interface TravelNeighbourhood {
  name: string;
  note: string;
  description: string;
}

export const travelNeighbourhoods: readonly TravelNeighbourhood[] = [
  {
    name: "Poble Sec",
    note: "Walking distance",
    description: "A local neighbourhood with restaurants and culture within walking distance of the venue.",
  },
  {
    name: "Paral·lel",
    note: "Walking distance",
    description: "Well connected by L2 metro and an easy walk down to the waterfront.",
  },
];

export const TRAVEL_VENUE_PHOTO: Readonly<{ photo: ParallaxPhotoSource; alt: string }> = {
  photo: PARALLAX_PHOTOS.venue,
  alt: "Aerial view of World Trade Center Barcelona on the waterfront",
};

export const TRAVEL_AUDITORIUM_PHOTO: Readonly<{ photo: ParallaxPhotoSource; alt: string }> = {
  photo: PARALLAX_PHOTOS.venueAuditorium,
  alt: "Conference auditorium inside World Trade Center Barcelona",
};
