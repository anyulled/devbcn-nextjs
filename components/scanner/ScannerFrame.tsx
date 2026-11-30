"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { QrCode } from "lucide-react";
import IosUnsupportedBanner from "@/components/scanner/IosUnsupportedBanner";

export default function ScannerFrame({ children }: Readonly<{ children: React.ReactNode }>) {
  const pathname = usePathname();
  const isLoginPage = pathname === "/scanner/login";

  return (
    <div className="scanner-shell">
      <header className="scanner-topbar">
        <div className="scanner-brand">
          <QrCode size={20} aria-hidden="true" />
          <span>DevBcn Check-In</span>
        </div>

        {!isLoginPage ? (
          <nav className="scanner-nav" aria-label="Scanner navigation">
            <Link href="/scanner" className={`scanner-nav-link ${pathname === "/scanner" ? "scanner-nav-link--active" : ""}`}>
              Scanner
            </Link>
            <Link href="/scanner/attendees" className={`scanner-nav-link ${pathname === "/scanner/attendees" ? "scanner-nav-link--active" : ""}`}>
              Attendees
            </Link>
          </nav>
        ) : null}
      </header>

      <main className="scanner-main">
        {!isLoginPage ? <IosUnsupportedBanner /> : null}
        {children}
      </main>
    </div>
  );
}
