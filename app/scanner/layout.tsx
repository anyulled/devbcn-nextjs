"use client";

import "@/styles/vendor/bootstrap.min.css";
import "@/styles/main.scss";
import "@/styles/scanner.scss";
import ScannerFrame from "@/components/scanner/ScannerFrame";
import { TsplPrinterProvider } from "@/hooks/scanner/useTsplPrinter";

export default function ScannerLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <TsplPrinterProvider>
      <ScannerFrame>{children}</ScannerFrame>
    </TsplPrinterProvider>
  );
}
