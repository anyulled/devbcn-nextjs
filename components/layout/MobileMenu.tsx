"use client";
import { getEditionConfig, getEditionYearFromPathname } from "@/config/editions";
import { EditionNavigation } from "@/config/editions/types";
import { editionLinks, socialLinks } from "@/config/navigation";
import type { NavItem } from "@/config/navigation/types";
import { trackTicketClick } from "@/lib/shared/analytics";
import { Menu, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

interface MobileMenuProps {
  isMobileMenu: boolean;
  handleMobileMenu: () => void;
  navigation: EditionNavigation;
}

interface MobileAccordionItemProps {
  label: string;
  items: NavItem[];
  isOpen: boolean;
  onToggle: () => void;
  onNavigate: () => void;
}

function MobileAccordionItem({ label, items, isOpen, onToggle, onNavigate }: Readonly<MobileAccordionItemProps>) {
  return (
    <li className={isOpen ? "has-sub hash-has-sub active" : "has-sub hash-has-sub"}>
      <button type="button" className="submenu-button" aria-label={label} aria-expanded={isOpen} onClick={onToggle}>
        <em aria-hidden="true" />
      </button>
      <span className="hash-nav" aria-hidden="true">
        {label}
      </span>
      <ul className="sub-menu" style={{ display: isOpen ? "block" : "none" }}>
        {items.map((link) => (
          <li key={link.href}>
            <Link href={link.href} onClick={onNavigate}>
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </li>
  );
}

export default function MobileMenu({ isMobileMenu, handleMobileMenu, navigation }: Readonly<MobileMenuProps>) {
  const [isAccordion, setIsAccordion] = useState<number | null>(null);
  const yearFromPath = getEditionYearFromPathname(usePathname());
  const isUpcomingEdition = yearFromPath === "2027";

  const handleAccordion = (key: number) => {
    setIsAccordion((prevState) => (prevState === key ? null : key));
  };

  useEffect(() => {
    if (!isMobileMenu) {
      return undefined;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        handleMobileMenu();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isMobileMenu, handleMobileMenu]);

  return (
    <>
      <div className="mobile-header mobile-haeder1 d-block d-lg-none">
        <div className="container-fluid">
          <div className="col-12">
            <div className="mobile-header-elements">
              <div className="mobile-logo">
                <Link href="/">
                  <Image src="/assets/img/logo/devBcn.webp" alt="devBcn" width={75} height={38} />
                </Link>
              </div>
              <button
                className="mobile-nav-icon dots-menu"
                type="button"
                aria-label="Open navigation"
                aria-expanded={isMobileMenu}
                aria-controls="mobile-navigation"
                onClick={handleMobileMenu}
              >
                <Menu size={23} aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </div>
      <div id="mobile-navigation" className={`mobile-sidebar mobile-sidebar1 ${isMobileMenu ? "mobile-menu-active" : ""}`}>
        <div className="logosicon-area">
          <div className="logos">
            <Image src="/assets/img/logo/logo.png" alt="DevBcn" width={100} height={41} />
          </div>
          <button type="button" className="menu-close" aria-label="Close navigation" onClick={handleMobileMenu}>
            <X size={25} aria-hidden="true" />
          </button>
        </div>
        <nav className="mobile-nav mobile-nav1" aria-label="Mobile navigation">
          <ul className="mobile-nav-list nav-list1">
            <MobileAccordionItem
              label="Home"
              items={editionLinks}
              isOpen={isAccordion === 1}
              onToggle={() => handleAccordion(1)}
              onNavigate={handleMobileMenu}
            />

            {navigation.main.map((link) => (
              <li key={link.href} className="hash-has-sub">
                <Link href={link.href} className="hash-nav" onClick={handleMobileMenu}>
                  {link.label}
                </Link>
              </li>
            ))}

            {navigation.yearSpecific.map((link) => (
              <li key={link.href} className="hash-has-sub">
                <Link href={link.href} className="hash-nav" onClick={handleMobileMenu}>
                  {link.label}
                </Link>
              </li>
            ))}

            <MobileAccordionItem
              label="+Info"
              items={navigation.news}
              isOpen={isAccordion === 2}
              onToggle={() => handleAccordion(2)}
              onNavigate={handleMobileMenu}
            />
          </ul>

          <div className="allmobilesection">
            {!isUpcomingEdition && (
              <Link
                href={getEditionConfig(yearFromPath).tickets.url}
                className="vl-btn1"
                onClick={() => {
                  trackTicketClick("mobile_menu", yearFromPath);
                  handleMobileMenu();
                }}
              >
                Reserve your spot
              </Link>
            )}
            <div className="single-footer">
              <h3>Contact Info</h3>
              <div className="footer1-contact-info">
                <div className="contact-info-single">
                  <div className="contact-info-icon">
                    <span>
                      <i className="fa-solid fa-envelope" aria-hidden="true" />
                    </span>
                  </div>
                  <div className="contact-info-text">
                    <a href="mailto:info@devbcn.com">info@devbcn.com</a>
                  </div>
                </div>
                <div className="single-footer">
                  <h3>Venue</h3>
                  <div className="contact-info-single">
                    <div className="contact-info-icon">
                      <span>
                        <i className="fa-solid fa-location-dot" aria-hidden="true" />
                      </span>
                    </div>
                    <div className="contact-info-text">
                      <a href="https://wtcbarcelona.com" target="_blank" rel="noopener noreferrer">
                        World Trade Center, Barcelona
                      </a>
                    </div>
                  </div>
                </div>
                <div className="single-footer">
                  <h3>Social Links</h3>
                  <div className="social-links-mobile-menu">
                    <ul>
                      {socialLinks.map((social) => (
                        <li key={social.platform}>
                          <a href={social.url} target="_blank" rel="noopener noreferrer" aria-label={`DevBcn on ${social.platform}`}>
                            <i className={social.icon} aria-hidden="true" />
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </nav>
      </div>
    </>
  );
}
