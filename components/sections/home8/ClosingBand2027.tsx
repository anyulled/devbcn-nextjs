import type { ReactNode } from "react";

interface ClosingBand2027Props {
  title: ReactNode;
  description: ReactNode;
  actions: ReactNode;
  footerLink?: ReactNode;
  titleId?: string;
}

export default function ClosingBand2027({ title, description, actions, footerLink, titleId = "closing-title" }: Readonly<ClosingBand2027Props>) {
  return (
    <section aria-labelledby={titleId} className="home-2027__closing">
      <div className="home-2027__inner">
        <h2 id={titleId}>{title}</h2>
        <p className="home-2027__closing-copy">{description}</p>
        <div className="home-2027__closing-actions">{actions}</div>
        {footerLink}
      </div>
    </section>
  );
}
