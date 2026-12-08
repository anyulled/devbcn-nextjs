"use client";

import { TRAVEL_VENUE_PHOTO } from "@/config/travel/travel2027";
import { MapPin } from "lucide-react";
import Image from "next/image";
import { useState } from "react";

interface MapFacade2027Props {
  mapUrl: string;
  venueName: string;
  address: string;
}

// Google Maps embeds pull third-party scripts and tiles, so load the iframe only when requested.
export default function MapFacade2027({ mapUrl, venueName, address }: Readonly<MapFacade2027Props>) {
  const [isLoaded, setIsLoaded] = useState(false);

  if (isLoaded) {
    return (
      <div className="map-2027">
        <iframe src={mapUrl} title={`${venueName} map`} allowFullScreen referrerPolicy="no-referrer-when-downgrade" />
      </div>
    );
  }

  return (
    <div className="map-2027 map-2027--facade">
      <Image src={TRAVEL_VENUE_PHOTO.photo.src} alt="" fill sizes="(max-width: 767px) 100vw, 90vw" />
      <div className="map-2027__overlay">
        <p className="map-2027__label">{venueName}</p>
        <p className="map-2027__address">{address}</p>
        <button type="button" className="button-2027 button-2027--primary" onClick={() => setIsLoaded(true)}>
          <MapPin aria-hidden="true" />
          Load interactive map
        </button>
      </div>
    </div>
  );
}
