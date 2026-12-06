import { Download, Printer } from "lucide-react";

interface BadgeActionButtonsProps {
  disabled: boolean;
  printLabel?: string;
  printing?: boolean;
  onPrint: () => void;
  onDownload: () => void;
}

export default function BadgeActionButtons({ disabled, printLabel = "Print Badge", printing = false, onPrint, onDownload }: BadgeActionButtonsProps) {
  return (
    <>
      <button type="button" className="scanner-btn scanner-btn--primary" onClick={onPrint} disabled={disabled}>
        <Printer size={16} aria-hidden="true" />
        {printing ? "Printing badge..." : printLabel}
      </button>
      <button type="button" className="scanner-btn scanner-btn--secondary" onClick={onDownload} disabled={disabled}>
        <Download size={16} aria-hidden="true" />
        Download Badge
      </button>
    </>
  );
}
