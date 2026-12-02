"use client";

import type { ParallaxPhotoSource } from "@/config/parallax-photos";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";

interface ParallaxPhotoProps {
  photo: ParallaxPhotoSource;
  alt: string;
  sizes: string;
}

const VIEWPORT_MARGIN = "200px";

function canRunParallax(): boolean {
  const reducedMotion = globalThis.window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  return !reducedMotion && "gpu" in globalThis.navigator && "IntersectionObserver" in globalThis.window;
}

export default function ParallaxPhoto({ photo, alt, sizes }: Readonly<ParallaxPhotoProps>) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const [parallaxSrc, setParallaxSrc] = useState<string | null>(null);

  useEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper || !canRunParallax()) {
      return undefined;
    }

    const lifecycle = { cancelled: false };
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) {
          return;
        }
        observer.disconnect();
        import("img-auto-parallax/define")
          .then(() => {
            if (!lifecycle.cancelled) {
              // Reuse the URL next/image already fetched for this viewport so the photo is not downloaded twice.
              setParallaxSrc(imageRef.current?.currentSrc || photo.src);
            }
          })
          .catch((error: unknown) => {
            console.warn("Parallax photo effect unavailable:", error);
          });
      },
      { rootMargin: VIEWPORT_MARGIN }
    );

    observer.observe(wrapper);
    return () => {
      lifecycle.cancelled = true;
      observer.disconnect();
    };
  }, [photo.src]);

  return (
    <div ref={wrapperRef} className="parallax-photo">
      <Image ref={imageRef} src={photo.src} alt={alt} fill sizes={sizes} />
      {parallaxSrc && (
        <img-auto-parallax
          className="parallax-photo__layer"
          src={parallaxSrc}
          src-depth={photo.depthSrc}
          alt=""
          aria-hidden="true"
          trigger="hover scroll"
          strength={0.05}
        />
      )}
    </div>
  );
}
