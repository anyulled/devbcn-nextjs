"use client";

import { type AnalyticsPayload, trackEvent } from "@/lib/shared/analytics";
import Link from "next/link";
import type { ReactNode } from "react";

interface TrackedLinkProps {
  readonly href: string;
  readonly eventName: string;
  readonly eventParams?: AnalyticsPayload;
  readonly className?: string;
  readonly external?: boolean;
  readonly children: ReactNode;
}

export default function TrackedLink({ href, eventName, eventParams, className, external = false, children }: Readonly<TrackedLinkProps>) {
  const handleClick = () => {
    trackEvent(eventName, eventParams);
  };

  if (external) {
    return (
      <a href={href} className={className} target="_blank" rel="noopener noreferrer" onClick={handleClick}>
        {children}
      </a>
    );
  }

  return (
    <Link href={href} className={className} onClick={handleClick}>
      {children}
    </Link>
  );
}
