"use client";
import { useEffect, useState } from "react";

export default function BackToTop({ target }: Readonly<{ target: string }>) {
  const [hasScrolled, setHasScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setHasScrolled(window.scrollY > 100);
    };

    window.addEventListener("scroll", onScroll);
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const handleClick = () => {
    const element = document.querySelector(target);
    if (element instanceof HTMLElement) {
      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      window.scrollTo({
        top: element.offsetTop,
        behavior: reduceMotion ? "instant" : "smooth",
      });
    }
  };

  return (
    <>
      {hasScrolled && (
        <button type="button" className="paginacontainer" aria-label="Back to top" onClick={handleClick}>
          <div className="progress-wrap">
            <svg className="progress-circle svg-content" width="100%" height="100%" viewBox="-1 -1 102 102" aria-hidden="true" focusable="false">
              <path d="M50,1 a49,49 0 0,1 0,98 a49,49 0 0,1 0,-98" />
            </svg>
          </div>
        </button>
      )}
    </>
  );
}
