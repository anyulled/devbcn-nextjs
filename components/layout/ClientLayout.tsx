"use client";
import BackToTop from "@/components/elements/BackToTop";
import Footer8 from "@/components/layout/footer/Footer8";
import AOS from "aos";
import { Suspense, useEffect } from "react";
import { usePathname } from "next/navigation";
import AddClassBody from "../elements/AddClassBody";

const FONTAWESOME_CSS_URL = "https://cdn.jsdelivr.net/npm/@fortawesome/fontawesome-free@7.1.0/css/all.min.css";

function ClientChrome() {
  const pathname = usePathname();
  const isPortalLayout = pathname?.startsWith("/admin") || pathname?.startsWith("/sponsor") || pathname?.startsWith("/scanner");
  const isMinimalLayout = isPortalLayout || pathname?.includes("/convince-your-boss") || pathname === "/sw-reset";

  useEffect(() => {
    const handleHashScroll = () => {
      const { hash } = window.location;
      if (hash) {
        const id = hash.replace("#", "");
        setTimeout(() => {
          const element = document.getElementById(id);
          if (element) {
            const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
            element.scrollIntoView({ behavior: reduceMotion ? "instant" : "smooth" });
          }
        }, 300);
      }
    };

    handleHashScroll();
    window.addEventListener("hashchange", handleHashScroll);
    return () => window.removeEventListener("hashchange", handleHashScroll);
  }, [pathname]);

  if (isMinimalLayout) {
    return null;
  }

  return (
    <>
      <Footer8 />
      <BackToTop target="#top" />
    </>
  );
}

function EditionShell({ children }: Readonly<{ children: React.ReactNode }>) {
  const pathname = usePathname();
  const is2027Edition = pathname === "/" || pathname === "/2027" || pathname?.startsWith("/2027/");

  const aboutClass = pathname === "/about-devbcn" ? "about-devbcn" : undefined;

  return (
    <div className={is2027Edition ? "edition-2027" : aboutClass}>
      {children}
      <ClientChrome />
    </div>
  );
}

export default function ClientLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  useEffect(() => {
    AOS.init();
    void import("@/styles/vendor/aos.css");

    // Load FontAwesome asynchronously after window load using media=print swap so it never blocks paint or shifts layout.
    const injectFontAwesome = () => {
      if (document.querySelector(`link[href="${FONTAWESOME_CSS_URL}"]`)) {
        return;
      }
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = FONTAWESOME_CSS_URL;
      link.media = "print";
      link.onload = () => {
        link.media = "all";
      };
      document.head.appendChild(link);
    };

    if (document.readyState === "complete") {
      injectFontAwesome();
      return undefined;
    }

    window.addEventListener("load", injectFontAwesome, { once: true });
    return () => window.removeEventListener("load", injectFontAwesome);
  }, []);

  useEffect(() => {
    const url = new URL(window.location.href);

    if (!url.searchParams.has("devbcn-sw-cleanup")) {
      return;
    }

    url.searchParams.delete("devbcn-sw-cleanup");
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  }, []);

  return (
    <>
      <div id="top" />
      <Suspense fallback={null}>
        <AddClassBody />
      </Suspense>
      <Suspense fallback={null}>
        <EditionShell>{children}</EditionShell>
      </Suspense>
    </>
  );
}
