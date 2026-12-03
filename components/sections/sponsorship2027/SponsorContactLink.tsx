"use client";

import { trackSponsorshipClick } from "@/lib/shared/analytics";
import type { ReactNode } from "react";

interface SponsorContactLinkProps {
  href: string;
  location: string;
  className: string;
  children: ReactNode;
  external?: boolean;
}

export default function SponsorContactLink({ href, location, className, children, external = false }: Readonly<SponsorContactLinkProps>) {
  return (
    <a
      href={href}
      className={className}
      onClick={() => trackSponsorshipClick(location, "2027")}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
    >
      {children}
    </a>
  );
}
