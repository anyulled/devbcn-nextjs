"use client";
import { usePathname } from "next/navigation";
import { useEffect } from "react";

export default function AddClassBody() {
  const pathname = usePathname();

  useEffect(() => {
    const bodyElement = document.querySelector("body");

    if (bodyElement) {
      bodyElement.classList.remove(
        "homepage1-body",
        "homepage2-body",
        "homepage3-body",
        "homepage4-body",
        "homepage5-body",
        "homepage6-body",
        "homepage7-body",
        "homepage8-body",
        "homepage9-body",
        "homepage10-body"
      );

      const className = "homepage8-body";
      bodyElement.classList.add(className);

      const is2027Edition = pathname === "/" || pathname === "/2027" || Boolean(pathname?.startsWith("/2027/"));
      bodyElement.classList.toggle("edition-2027", is2027Edition);
      bodyElement.classList.toggle("about-devbcn", pathname === "/about-devbcn");
    }

    if (window.location.hash) {
      return undefined;
    }

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timeoutId = setTimeout(() => {
      window.scrollTo({
        top: 0,
        left: 0,
        behavior: reduceMotion ? "instant" : "smooth",
      });
    }, 0);

    return () => clearTimeout(timeoutId);
  }, [pathname]);

  return null;
}
