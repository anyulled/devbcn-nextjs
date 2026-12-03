"use client";

import { Fragment, useEffect, useRef, useState, type CSSProperties } from "react";

type RevealState = "static" | "armed" | "shown";

const ARM_BELOW_VIEWPORT_RATIO = 0.85;

export default function ScrollHeading2027({ id, children }: Readonly<{ id: string; children: string }>) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [reveal, setReveal] = useState<RevealState>("static");

  useEffect(() => {
    const heading = headingRef.current;
    const reducedMotion = globalThis.window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!heading || reducedMotion || !("IntersectionObserver" in globalThis.window)) {
      return undefined;
    }
    // Headings already on screen at hydration stay visible; hiding them would flash content the reader is looking at.
    if (heading.getBoundingClientRect().top < globalThis.window.innerHeight * ARM_BELOW_VIEWPORT_RATIO) {
      return undefined;
    }

    setReveal("armed");
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setReveal("shown");
          observer.disconnect();
        }
      },
      { rootMargin: "0px 0px -18% 0px" }
    );
    observer.observe(heading);
    return () => observer.disconnect();
  }, []);

  return (
    <h2 ref={headingRef} id={id} className="home-2027__scroll-heading" data-reveal={reveal}>
      {children.split(" ").map((word, index) => (
        <Fragment key={`${word}-${index}`}>
          {index > 0 ? " " : null}
          <span className="home-2027__word">
            <span className="home-2027__word-inner" style={{ "--word-index": index } as CSSProperties}>
              {word}
            </span>
          </span>
        </Fragment>
      ))}
    </h2>
  );
}
