import SessionScheduleSection from "@/components/sections/ama-mentoring/SessionScheduleSection";
import ScrollHeading2027 from "@/components/sections/home8/ScrollHeading2027";
import ParallaxPhoto from "@/components/ui/ParallaxPhoto";
import type { Experience2027Content } from "@/config/ama-mentoring/experience2027";
import type { SessionScheduleSlot } from "@/config/ama-mentoring/types";
import { formatEventDateRange } from "@/config/editions";
import { edition2027 } from "@/config/editions/2027";
import { ArrowRight, Ticket } from "lucide-react";
import Link from "next/link";
import type { CSSProperties } from "react";

interface Experience2027Props {
  content: Experience2027Content;
  schedule: SessionScheduleSlot[];
}

const editionPath = `/${edition2027.edition}`;
const eventDates = formatEventDateRange(edition2027.event.startDay, edition2027.event.endDay);

function Eyebrow({ index, children }: Readonly<{ index: string; children: string }>) {
  return (
    <p className="home-2027__eyebrow">
      <span aria-hidden="true">{index}</span>
      {children}
    </p>
  );
}

export default function Experience2027({ content, schedule }: Readonly<Experience2027Props>) {
  const heroPhotoClass = content.heroPhoto.photoClassName
    ? `home-2027__photo experience-2027__hero-photo ${content.heroPhoto.photoClassName}`
    : "home-2027__photo experience-2027__hero-photo";

  return (
    <main className="home-2027 experience-2027">
      <div className="home-2027__progress" aria-hidden="true" />

      <section aria-labelledby="experience-title" className="experience-2027__hero">
        <div className="home-2027__inner experience-2027__hero-inner">
          <div>
            <p className="experience-2027__kicker">
              {content.kicker} · {edition2027.theme}
            </p>
            <h1 id="experience-title">
              {content.headlineBefore} <em>{content.headlineAccent}</em>.
            </h1>
            <p className="experience-2027__lead">{content.lead}</p>
            <div className="experience-2027__actions">
              <Link href={`${editionPath}/pricing-plan`} className="button-2027 button-2027--primary">
                <Ticket aria-hidden="true" />
                See ticket prices
              </Link>
              <a href="#how-it-works-title" className="home-2027__text-link">
                How it works <ArrowRight aria-hidden="true" />
              </a>
            </div>
          </div>

          <div className={heroPhotoClass}>
            <ParallaxPhoto photo={content.heroPhoto.photo} alt={content.heroPhoto.alt} sizes="(max-width: 767px) 100vw, 44vw" />
          </div>

          <dl className="experience-2027__facts">
            {content.facts.map(({ label, detail }) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{detail}</dd>
              </div>
            ))}
            <div>
              <dt>Dates</dt>
              <dd>{eventDates}</dd>
            </div>
          </dl>
        </div>
      </section>

      <section aria-labelledby="how-it-works-title" className="home-2027__section experience-2027__steps">
        <div className="home-2027__inner experience-2027__steps-grid">
          <div>
            <Eyebrow index="01">How it works</Eyebrow>
            <ScrollHeading2027 id="how-it-works-title">How a session runs</ScrollHeading2027>
            <p className="experience-2027__steps-intro">{content.stepsIntro}</p>
          </div>
          <ol>
            {content.steps.map(({ title, description }) => (
              <li key={title}>
                <h3>{title}</h3>
                <p>{description}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section aria-labelledby="format-title" className="home-2027__section experience-2027__format">
        <div className="home-2027__inner experience-2027__format-grid">
          <div className="home-2027__photo experience-2027__secondary-photo">
            <ParallaxPhoto photo={content.secondaryPhoto.photo} alt={content.secondaryPhoto.alt} sizes="(max-width: 767px) 100vw, 50vw" />
          </div>
          <div>
            <Eyebrow index="02">The format</Eyebrow>
            <ScrollHeading2027 id="format-title">{content.formatHeading}</ScrollHeading2027>
            <ul className="experience-2027__highlights">
              {content.highlights.map(({ label, detail }, index) => (
                <li key={label} style={{ "--track-color": `var(--track-${(index % 5) + 1})` } as CSSProperties}>
                  <span className="experience-2027__marker" aria-hidden="true" />
                  <div>
                    <h3>{label}</h3>
                    <p>{detail}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {schedule.length > 0 && (
        <SessionScheduleSection
          year={edition2027.edition}
          schedule={schedule}
          title={content.scheduleTitle}
          description={content.scheduleDescription}
          sessionType={content.sessionType}
        />
      )}

      <section aria-labelledby="faq-title" className="home-2027__section experience-2027__faq-section">
        <div className="home-2027__inner home-2027__faq">
          <div className="home-2027__faq-heading">
            <Eyebrow index="03">Questions</Eyebrow>
            <ScrollHeading2027 id="faq-title">{content.faqHeading}</ScrollHeading2027>
            {schedule.length === 0 && <p className="experience-2027__schedule-note">{content.schedulePendingNote}</p>}
          </div>
          <div>
            {content.faqs.map(({ question, answer, link }) => (
              <details key={question}>
                <summary>{question}</summary>
                <p>
                  {answer}
                  {link && (
                    <>
                      {" "}
                      <Link href={link.href}>{link.label}</Link>.
                    </>
                  )}
                </p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section aria-labelledby="closing-title" className="experience-2027__closing">
        <div className="home-2027__inner">
          <h2 id="closing-title">{content.closingHeading}</h2>
          <p>{content.closingCopy}</p>
          <div className="experience-2027__actions">
            <Link href={`${editionPath}/pricing-plan`} className="button-2027 button-2027--primary">
              <Ticket aria-hidden="true" />
              See ticket prices
            </Link>
            <Link href={content.siblingLink.href} className="button-2027">
              {content.siblingLink.label}
            </Link>
          </div>
          <Link href={editionPath} className="home-2027__text-link">
            Back to DevBcn 2027 <ArrowRight aria-hidden="true" />
          </Link>
        </div>
      </section>
    </main>
  );
}
