import TrackedLink from "@/components/elements/TrackedLink";
import ClosingBand2027 from "@/components/sections/home8/ClosingBand2027";
import Eyebrow2027 from "@/components/sections/home8/Eyebrow2027";
import ScrollHeading2027 from "@/components/sections/home8/ScrollHeading2027";
import SponsorContactLink from "@/components/sections/sponsorship2027/SponsorContactLink";
import {
  DIVERSITY_SPONSOR_EMAIL,
  DIVERSITY_SPONSOR_HREF,
  diversityProcessSteps,
  diversityStoryParagraphs,
  diversityTerms,
  hasValidApplicationForm,
} from "@/config/diversity/diversity2027";
import { formatEventDateRange } from "@/config/editions";
import { edition2027 } from "@/config/editions/2027";
import { ArrowRight, ArrowUpRight, HeartHandshake, Mail } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { CSSProperties } from "react";

const editionPath = `/${edition2027.edition}`;
const eventDates = formatEventDateRange(edition2027.event.startDay, edition2027.event.endDay);

export default function Diversity2027() {
  const { applicationForm, sponsors } = edition2027.diversity;
  const canApply = hasValidApplicationForm(applicationForm);

  return (
    <main className="home-2027 diversity-2027">
      <div className="home-2027__progress" aria-hidden="true" />

      <section aria-labelledby="diversity-title" className="diversity-2027__hero">
        <div className="home-2027__inner">
          <p className="diversity-2027__kicker">Diversity Sponsorship · {edition2027.theme}</p>
          <h1 id="diversity-title">
            A conference for <em>everyone</em> in tech.
          </h1>
          <p className="diversity-2027__lead">
            The DevBcn 2027 diversity sponsorship supports underrepresented groups in tech with free tickets to join us on {eventDates} at{" "}
            {edition2027.venue.name}.
          </p>
          <div className="diversity-2027__actions">
            {canApply ? (
              <>
                <TrackedLink
                  href={applicationForm}
                  external
                  eventName="diversity_apply_click"
                  eventParams={{ location: "diversity_hero", year: edition2027.edition }}
                  className="button-2027 button-2027--primary"
                >
                  <ArrowUpRight aria-hidden="true" />
                  Apply for a diversity ticket
                </TrackedLink>
                <SponsorContactLink href={DIVERSITY_SPONSOR_HREF} location="diversity_hero_sponsor" className="button-2027">
                  <HeartHandshake aria-hidden="true" />
                  Sponsor diversity tickets
                </SponsorContactLink>
              </>
            ) : (
              <>
                <SponsorContactLink href={DIVERSITY_SPONSOR_HREF} location="diversity_hero_sponsor" className="button-2027 button-2027--primary">
                  <HeartHandshake aria-hidden="true" />
                  Sponsor diversity tickets
                </SponsorContactLink>
                <a href="#eligibility-title" className="home-2027__text-link">
                  Who can apply <ArrowRight aria-hidden="true" />
                </a>
              </>
            )}
          </div>

          <dl className="diversity-2027__facts">
            <div>
              <dt>Dates</dt>
              <dd>{eventDates}</dd>
            </div>
            <div>
              <dt>Included</dt>
              <dd>All talks &amp; catering</dd>
            </div>
            <div>
              <dt>Applications</dt>
              <dd>{canApply ? "Open now" : "Opening soon"}</dd>
            </div>
          </dl>
        </div>
      </section>

      <section aria-labelledby="story-title" className="home-2027__section diversity-2027__story">
        <div className="home-2027__inner diversity-2027__story-grid">
          <div>
            <Eyebrow2027 index="01">Our values</Eyebrow2027>
            <ScrollHeading2027 id="story-title">Different perspectives build better software</ScrollHeading2027>
            <p className="diversity-2027__pull-note">
              All applications are kept confidential and used exclusively for the DevBcn 2027 diversity sponsorship campaign.
            </p>
          </div>
          <div className="diversity-2027__story-copy">
            {diversityStoryParagraphs.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
          </div>
        </div>
      </section>

      <section aria-labelledby="eligibility-title" className="home-2027__section diversity-2027__process">
        <div className="home-2027__inner">
          <div className="home-2027__intro">
            <div>
              <Eyebrow2027 index="02">How it works</Eyebrow2027>
              <ScrollHeading2027 id="eligibility-title">Who can apply and what happens next</ScrollHeading2027>
            </div>
            <p>A limited number of diversity sponsorships are awarded based on need and impact.</p>
          </div>

          <ol className="diversity-2027__steps">
            {diversityProcessSteps.map(({ title, description }, index) => (
              <li key={title} style={{ "--track-color": `var(--track-${(index % 5) + 1})` } as CSSProperties}>
                <div className="diversity-2027__step-head">
                  <span className="diversity-2027__marker" aria-hidden="true" />
                  <span className="diversity-2027__step-index" aria-hidden="true">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                </div>
                <h3>{title}</h3>
                <p>{description}</p>
                {index === 1 &&
                  (canApply ? (
                    <TrackedLink
                      href={applicationForm}
                      external
                      eventName="diversity_apply_click"
                      eventParams={{ location: "diversity_process", year: edition2027.edition }}
                      className="home-2027__text-link"
                    >
                      Open application form <ArrowUpRight aria-hidden="true" />
                    </TrackedLink>
                  ) : (
                    <p className="diversity-2027__form-status">The 2027 application form will open soon.</p>
                  ))}
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section aria-labelledby="terms-title" className="home-2027__section diversity-2027__terms">
        <div className="home-2027__inner diversity-2027__terms-grid">
          <div>
            <Eyebrow2027 index="03">Conditions</Eyebrow2027>
            <ScrollHeading2027 id="terms-title">Terms for awarded tickets</ScrollHeading2027>
            <p className="diversity-2027__terms-intro">All awarded attendees must:</p>
            <ul className="diversity-2027__terms-list">
              {diversityTerms.map(({ text, link, suffix }) => (
                <li key={text}>
                  {text}
                  {link && (
                    <>
                      {" "}
                      <Link href={link.href}>{link.label}</Link>
                    </>
                  )}
                  {suffix ? ` ${suffix}` : ""}
                </li>
              ))}
            </ul>
          </div>

          <aside aria-label="Diversity sponsors" className="diversity-2027__sponsors-card">
            {sponsors.length > 0 ? (
              <>
                <h3>Thank you to our diversity sponsors</h3>
                <p>Our diversity sponsors make these free tickets possible for underrepresented members of the community.</p>
                <div className="diversity-2027__sponsors-logos">
                  {sponsors.map((sponsor) => (
                    <a key={sponsor.name} href={sponsor.website} target="_blank" rel="noopener noreferrer">
                      <Image src={sponsor.image} alt={sponsor.name} width={180} height={80} />
                    </a>
                  ))}
                </div>
              </>
            ) : (
              <>
                <h3>Make diversity tickets possible</h3>
                <p>
                  Diversity sponsorships are funded by companies who want a more inclusive developer community in Barcelona. Write to us to fund tickets for
                  DevBcn 2027.
                </p>
                <div className="diversity-2027__sponsors-actions">
                  <SponsorContactLink href={DIVERSITY_SPONSOR_HREF} location="diversity_sponsors_card" className="button-2027 button-2027--primary">
                    <Mail aria-hidden="true" />
                    Become a diversity sponsor
                  </SponsorContactLink>
                  <Link href={`${editionPath}/sponsorship`} className="home-2027__text-link">
                    Explore sponsorship <ArrowRight aria-hidden="true" />
                  </Link>
                </div>
              </>
            )}
          </aside>
        </div>
      </section>

      <ClosingBand2027
        title="Help open the doors to DevBcn 2027."
        description={
          <>
            Want to fund diversity tickets for DevBcn 2027? Write to <a href={DIVERSITY_SPONSOR_HREF}>{DIVERSITY_SPONSOR_EMAIL}</a> or explore our sponsorship
            packages.
          </>
        }
        actions={
          <>
            <SponsorContactLink href={DIVERSITY_SPONSOR_HREF} location="diversity_closing_sponsor" className="button-2027 button-2027--primary">
              <Mail aria-hidden="true" />
              Sponsor diversity tickets
            </SponsorContactLink>
            <Link href={`${editionPath}/sponsorship`} className="button-2027">
              Explore sponsorship
            </Link>
          </>
        }
        footerLink={
          <Link href={editionPath} className="home-2027__text-link">
            Back to DevBcn 2027 <ArrowRight aria-hidden="true" />
          </Link>
        }
      />
    </main>
  );
}
