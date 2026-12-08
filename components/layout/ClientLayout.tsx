"use client";
import BackToTop from "@/components/elements/BackToTop";
import Footer8 from "@/components/layout/footer/Footer8";
import { Suspense, useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import AddClassBody from "../elements/AddClassBody";

const FONTAWESOME_CSS_URL = "https://cdn.jsdelivr.net/npm/@fortawesome/fontawesome-free@7.1.0/css/all.min.css";
const DEFERRED_2027_CSS_URL = "/assets/css/home-2027-deferred.css";

function injectDeferredStylesheet(href: string) {
  if (document.querySelector(`link[href="${href}"]`)) {
    return;
  }
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = href;
  link.media = "print";
  link.onload = () => {
    link.media = "all";
  };
  document.head.appendChild(link);
}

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

// ClientLayout stays mounted across client navigation, so the [data-aos] check must run again for every route.
function AosLoader() {
  const pathname = usePathname();
  const initialized = useRef(false);

  useEffect(() => {
    if (!document.querySelector("[data-aos]")) {
      return undefined;
    }

    const status = { mounted: true };
    Promise.all([import("aos"), import("@/styles/vendor/aos.css")])
      .then(([aosModule]) => {
        if (!status.mounted) {
          return;
        }
        if (initialized.current) {
          aosModule.default.refreshHard();
          return;
        }
        aosModule.default.init();
        initialized.current = true;
      })
      .catch((error: unknown) => {
        console.error("Failed to initialize AOS", error);
      });

    return () => {
      status.mounted = false;
    };
  }, [pathname]);

  return null;
}

export default function ClientLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  useEffect(() => {
    if (document.querySelector(".edition-2027")) {
      injectDeferredStylesheet(DEFERRED_2027_CSS_URL);
    }
  }, []);

  useEffect(() => {
    // Load FontAwesome asynchronously after window load using media=print swap so it never blocks paint or shifts layout.
    const injectFontAwesome = () => {
      injectDeferredStylesheet(FONTAWESOME_CSS_URL);
    };

    if (document.readyState === "complete") {
      injectFontAwesome();
      return undefined;
    }

    window.addEventListener("load", injectFontAwesome, { once: true });
    return () => {
      window.removeEventListener("load", injectFontAwesome);
    };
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
      {children}
      <Suspense fallback={null}>
        <AosLoader />
        <ClientChrome />
      </Suspense>
    </>
  );
}
