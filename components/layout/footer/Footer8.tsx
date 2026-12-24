"use client";

import CookiePreferencesButton from "@/components/consent/CookiePreferencesButton";
import { CURRENT_EDITION, getEditionConfig } from "@/config/editions";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

interface FooterLink {
  label: string;
  href: string;
}

function getQuickLinks(currentYear: string, basePath: string, hideSpeakers: boolean, hideTalks: boolean): FooterLink[] {
  if (hideSpeakers && hideTalks) {
    return [
      { label: "Tickets", href: `${basePath}/pricing-plan` },
      { label: "Travel to Barcelona", href: `${basePath}/travel` },
      { label: `Sponsorship ${currentYear}`, href: `${basePath}/sponsorship` },
      { label: "About DevBcn", href: "/about-devbcn" },
      { label: "Code of Conduct", href: "/code-of-conduct" },
      { label: "Developer API", href: "/developers" },
      { label: "Privacy Policy", href: "/privacy" },
    ];
  }

  const links: FooterLink[] = [{ label: "Travel to Barcelona", href: `${basePath}/travel` }];

  if (!hideSpeakers) {
    links.push({ label: "Speakers", href: `${basePath}/speakers` });
  }
  if (!hideTalks) {
    links.push({ label: "Talks", href: `${basePath}/talks` });
  }

  links.push(
    { label: `Sponsorship ${currentYear}`, href: `${basePath}/sponsorship` },
    { label: "About Us", href: "/about-us" },
    { label: "Developer API", href: "/developers" },
    { label: "Privacy Policy", href: "/privacy" }
  );
  return links;
}

export default function Footer8() {
  const pathname = usePathname() ?? "";
  const [copyrightYear, setCopyrightYear] = useState<number>();

  useEffect(() => {
    setCopyrightYear(new Date().getFullYear());
  }, []);

  const is2027Route = pathname === "/" || pathname.startsWith("/2027") || pathname === "/about-devbcn";
  const yearMatch = /^\/(\d{4})/.exec(pathname);
  const currentYear = yearMatch ? yearMatch[1] : CURRENT_EDITION;
  const basePath = `/${currentYear}`;
  const editionConfig = getEditionConfig(currentYear);
  const quickLinks = getQuickLinks(currentYear, basePath, editionConfig.hideSpeakers, editionConfig.hideTalks);

  return (
    <footer className={`footer8-sertion-area${is2027Route ? " edition-2027 footer8-sertion-area--compact" : ""}`}>
      <div className="container">
        <div className="row">
          <div className="col-lg-3 col-md-12">
            <div className="footer-logo-area">
              <Image src="/assets/img/logo/devBcn.webp" alt="devBcn" width={150} height={76} />
              <div className="space16" />
              <p>Barcelona Developers Conference</p>
              <div className="space24" />
              <ul>
                <li>
                  <a href="https://twitter.com/dev_bcn" className="m-0" target="_blank" rel="noopener noreferrer" aria-label="DevBcn on X (Twitter)">
                    <i className="fa-brands fa-twitter" aria-hidden="true"></i>
                  </a>
                </li>
                <li>
                  <a href="https://www.instagram.com/devbcn.conf/" className="m-0" target="_blank" rel="noopener noreferrer" aria-label="DevBcn on Instagram">
                    <i className="fa-brands fa-instagram" aria-hidden="true"></i>
                  </a>
                </li>
                <li>
                  <a href="https://www.linkedin.com/company/devbcn/" className="m-0" target="_blank" rel="noopener noreferrer" aria-label="DevBcn on LinkedIn">
                    <i className="fa-brands fa-linkedin-in" aria-hidden="true"></i>
                  </a>
                </li>
                <li>
                  <a
                    href="https://bsky.app/profile/devbcn.bsky.social"
                    className="m-0"
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="DevBcn on Bluesky"
                  >
                    <i className="fa-brands fa-bluesky" aria-hidden="true"></i>
                  </a>
                </li>
                <li>
                  <a href="https://www.youtube.com/@DevBcn" className="m-0" target="_blank" rel="noopener noreferrer" aria-label="DevBcn on YouTube">
                    <i className="fa-brands fa-youtube" aria-hidden="true"></i>
                  </a>
                </li>
                <li>
                  <a href="https://www.flickr.com/photos/devbcn" className="m-0" target="_blank" rel="noopener noreferrer" aria-label="DevBcn on Flickr">
                    <i className="fa-brands fa-flickr" aria-hidden="true"></i>
                  </a>
                </li>
              </ul>
            </div>
          </div>
          <div className="col-lg-3 col-md-6">
            <div className="link-content">
              <h3>Quick Links</h3>
              <ul>
                {quickLinks.map((link) => (
                  <li key={link.href}>
                    <Link href={link.href}>{link.label}</Link>
                  </li>
                ))}
                <li>
                  <CookiePreferencesButton className="footer-cookie-preferences-btn" />
                </li>
              </ul>
            </div>
          </div>
          <div className="col-lg-6 col-md-6">
            <div className="link-content2">
              <h3>Contact Us</h3>
              <ul>
                <li>
                  <Link href={`${basePath}/travel`}>
                    <Image src="/assets/img/icons/location1.svg" alt="" width={16} height={16} />
                    World Trade Center, Barcelona
                  </Link>
                </li>
                <li>
                  <Link href="mailto:info@devbcn.com">
                    <Image src="/assets/img/icons/mail1.svg" alt="" width={16} height={16} />
                    info@devbcn.com
                  </Link>
                </li>
                <li>
                  <Link href="https://devbcn.com" target="_blank" rel="noopener noreferrer">
                    <Image src="/assets/img/icons/world1.svg" alt="" width={16} height={16} />
                    devbcn.com
                  </Link>
                </li>
              </ul>
            </div>
          </div>
        </div>
        <div className="space60" />
        <div className="row">
          <div className="col-lg-12">
            <div className="copyright">
              <p>© Copyright {copyrightYear ?? ""} - DevBcn. All Rights Reserved</p>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
