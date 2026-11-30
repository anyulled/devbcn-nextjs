"use client";
import { EditionNavigation } from "@/config/editions/types";
import { editionLinks, socialLinks } from "@/config/navigation";
import { getEditionConfig, getEditionYearFromPathname } from "@/config/editions";
import { Menu, X } from "lucide-react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useState } from "react";

interface MobileMenuProps {
  isMobileMenu: boolean;
  handleMobileMenu: () => void;
  navigation: EditionNavigation;
}

export default function MobileMenu({ isMobileMenu, handleMobileMenu, navigation }: MobileMenuProps) {
  const [isAccordion, setIsAccordion] = useState<number | null>(null);
  const yearFromPath = getEditionYearFromPathname(usePathname());
  const isUpcomingEdition = yearFromPath === "2027";

  const handleAccordion = (key: number) => {
    setIsAccordion((prevState) => (prevState === key ? null : key));
  };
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
          <div className="menu-close" onClick={handleMobileMenu}>
            <X size={25} aria-hidden="true" />
          </div>
        </div>
        <div className="mobile-nav mobile-nav1">
          <ul className="mobile-nav-list nav-list1">
            {/* Home with Past Editions submenu */}
            <li className={isAccordion === 1 ? "has-sub hash-has-sub active" : "has-sub hash-has-sub"}>
              <span className="submenu-button" onClick={() => handleAccordion(1)}>
                <em />
              </span>
              <a className="hash-nav">Home</a>
              <ul className="sub-menu" style={{ display: isAccordion === 1 ? "block" : "none" }}>
                {editionLinks.map((link) => (
                  <li key={link.href}>
                    <Link href={link.href}>{link.label}</Link>
                  </li>
                ))}
              </ul>
            </li>

            {/* Main Nav Links */}
            {navigation.main.map((link) => (
              <li key={link.href} className="hash-has-sub">
                <Link href={link.href} className="hash-nav">
                  {link.label}
                </Link>
              </li>
            ))}

            {/* Year-specific Nav Links */}
            {navigation.yearSpecific.map((link) => (
              <li key={link.href} className="hash-has-sub">
                <Link href={link.href} className="hash-nav">
                  {link.label}
                </Link>
              </li>
            ))}

            {/* +Info with submenu */}
            <li className={isAccordion === 2 ? "has-sub hash-has-sub active" : "has-sub hash-has-sub"}>
              <span className="submenu-button" onClick={() => handleAccordion(2)}>
                <em />
              </span>
              <a className="hash-nav">+Info</a>
              <ul className="sub-menu" style={{ display: isAccordion === 2 ? "block" : "none" }}>
                {navigation.news.map((link) => (
                  <li key={link.href}>
                    <Link href={link.href}>{link.label}</Link>
                  </li>
                ))}
              </ul>
            </li>
          </ul>

          <div className="allmobilesection">
            {!isUpcomingEdition && (
              <Link href={getEditionConfig(yearFromPath).tickets.url} className="vl-btn1">
                Reserve your spot
              </Link>
            )}
            <div className="single-footer">
              <h3>Contact Info</h3>
              <div className="footer1-contact-info">
                <div className="contact-info-single">
                  <div className="contact-info-icon">
                    <span>
                      <i className="fa-solid fa-envelope" />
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
                        <i className="fa-solid fa-location-dot" />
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
                          <Link href={social.url} target="_blank" rel="noopener noreferrer">
                            <i className={social.icon} />
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
