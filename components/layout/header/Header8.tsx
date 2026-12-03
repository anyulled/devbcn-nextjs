"use client";
import { getEditionConfig, getEditionYearFromPathname } from "@/config/editions";
import { EditionNavigation } from "@/config/editions/types";
import { editionLinks } from "@/config/navigation";
import type { NavItem } from "@/config/navigation/types";
import { trackTicketClick } from "@/lib/shared/analytics";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

interface HeaderProps {
  scroll: boolean;
  isSearch: boolean;
  handleSearch: () => void;
  navigation: EditionNavigation;
}

interface HeaderDropdownProps {
  id: string;
  label: string;
  items: NavItem[];
  isOpen: boolean;
  onToggle: () => void;
  onClose: () => void;
}

function HeaderDropdown({ id, label, items, isOpen, onToggle, onClose }: Readonly<HeaderDropdownProps>) {
  return (
    <li className={isOpen ? "is-open" : undefined}>
      <button type="button" className="nav-dropdown-trigger" aria-expanded={isOpen} aria-haspopup="true" aria-controls={id} onClick={onToggle}>
        {label} <i className="fa-solid fa-angle-down" aria-hidden="true" />
      </button>
      <ul id={id} className="dropdown-padding">
        {items.map((link) => (
          <li key={link.href}>
            <Link href={link.href} onClick={onClose}>
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </li>
  );
}

export default function Header8({ scroll, navigation }: Readonly<HeaderProps>) {
  const yearFromPath = getEditionYearFromPathname(usePathname());
  const isUpcomingEdition = yearFromPath === "2027";
  const edition = getEditionConfig(yearFromPath);
  const ticketUrl = edition.tickets.url;
  const [openMenu, setOpenMenu] = useState<"home" | "info" | null>(null);
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!openMenu) {
      return undefined;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenMenu(null);
      }
    };

    const handlePointerDown = (event: PointerEvent) => {
      if (navRef.current && event.target instanceof Node && !navRef.current.contains(event.target)) {
        setOpenMenu(null);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("pointerdown", handlePointerDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [openMenu]);

  return (
    <header>
      <div className={`header-area homepage8 header header-sticky d-none d-lg-block ${scroll ? "sticky" : ""}`} id="header">
        <div className="container">
          <div className="row">
            <div className="col-lg-12">
              {!isUpcomingEdition && (
                <div className="menu-top-area">
                  <div className="top-menu-area">
                    <p>
                      Are you Ready to DevBcn?
                      <Link href={ticketUrl} onClick={() => trackTicketClick("header_top", yearFromPath)}>
                        Buy Ticket
                      </Link>
                    </p>
                    <ul>
                      <li>
                        <a href={`mailto:${edition.email}`}>
                          <Image src="/assets/img/icons/mail1.svg" alt="" width={16} height={16} />
                          {edition.email}
                        </a>
                      </li>
                    </ul>
                  </div>
                </div>
              )}
              <div className="header-elements">
                <div className="site-logo">
                  <Link href="/">
                    <Image src="/assets/img/logo/devBcn.webp" alt="devBcn" width={96} height={49} priority />
                  </Link>
                </div>
                <nav ref={navRef} className="main-menu" aria-label="Primary">
                  <ul>
                    <HeaderDropdown
                      id="nav-home-dropdown"
                      label="Home"
                      items={editionLinks}
                      isOpen={openMenu === "home"}
                      onToggle={() => setOpenMenu((prev) => (prev === "home" ? null : "home"))}
                      onClose={() => setOpenMenu(null)}
                    />
                    {navigation.main.map((link) => (
                      <li key={link.href}>
                        <Link href={link.href}>{link.label}</Link>
                      </li>
                    ))}
                    {navigation.yearSpecific.map((link) => (
                      <li key={link.href}>
                        <Link href={link.href}>{link.label}</Link>
                      </li>
                    ))}
                    <HeaderDropdown
                      id="nav-info-dropdown"
                      label="+Info"
                      items={navigation.news}
                      isOpen={openMenu === "info"}
                      onToggle={() => setOpenMenu((prev) => (prev === "info" ? null : "info"))}
                      onClose={() => setOpenMenu(null)}
                    />
                  </ul>
                </nav>
                {!isUpcomingEdition && (
                  <div className="btn-area">
                    <div className="btn-area1">
                      <Link className="vl-btn8" href={ticketUrl} onClick={() => trackTicketClick("header_button", yearFromPath)}>
                        <span className="demo">Buy Ticket</span>
                      </Link>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
