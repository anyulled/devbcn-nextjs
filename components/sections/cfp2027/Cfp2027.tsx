import Eyebrow2027 from "@/components/sections/home8/Eyebrow2027";
import ClosingBand2027 from "@/components/sections/home8/ClosingBand2027";
import ScrollHeading2027 from "@/components/sections/home8/ScrollHeading2027";
import TrackRoute2027 from "@/components/sections/home8/TrackRoute2027";
import ParallaxPhoto from "@/components/ui/ParallaxPhoto";
import { CFP_2027_FORMATS, CFP_2027_MAX_PROPOSALS, cfpData2027, countUniqueCfpMembers } from "@/config/cfp/cfpData2027";
import { formatEventDateRange } from "@/config/editions";
import { edition2027 } from "@/config/editions/2027";
import { PARALLAX_PHOTOS } from "@/config/parallax-photos";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { formatCfpDate, formatCfpShortDate, getLastFullCfpDay } from "./cfpWindow";
import CfpCountdown2027 from "./CfpCountdown2027";
import CfpStatus2027 from "./CfpStatus2027";
import CommitteeByTrack2027 from "./CommitteeByTrack2027";

const editionPath = `/${edition2027.edition}`;
const eventDates = formatEventDateRange(edition2027.event.startDay, edition2027.event.endDay);
const { startDay, endDay } = edition2027.cfp;
const lastFullDay = getLastFullCfpDay(endDay);
const totalMembers = countUniqueCfpMembers(cfpData2027);

export default function Cfp2027() {
  return (
    <main className="home-2027 cfp-2027">
      <div className="home-2027__progress" aria-hidden="true" />

      <section aria-labelledby="cfp-title" className="cfp-2027__hero">
        <div className="home-2027__inner cfp-2027__hero-inner">
          <div>
            <p className="cfp-2027__kicker">Call for Papers · {edition2027.theme}</p>
            <h1 id="cfp-title">
              Share what you’ve <em>built</em>.
            </h1>
            <p className="cfp-2027__lead">
              DevBcn 2027 runs on {eventDates} at {edition2027.venue.name} across {cfpData2027.length} tracks. Submit {CFP_2027_FORMATS[0]} or{" "}
              {CFP_2027_FORMATS[1]} — up to {CFP_2027_MAX_PROPOSALS} proposals per speaker — to be reviewed by the programme committee.
            </p>
            <div className="cfp-2027__actions">
              <CfpStatus2027 />
              <a href="#committee-title" className="home-2027__text-link">
                Meet the committee <ArrowRight aria-hidden="true" />
              </a>
            </div>
          </div>

          <CfpCountdown2027 />

          <dl className="cfp-2027__facts">
            <div>
              <dt>CFP window</dt>
              <dd>
                {formatCfpShortDate(startDay)} – {formatCfpShortDate(endDay)} 2027
                <span className="cfp-2027__fact-note">00:00 CET · last full day {formatCfpShortDate(lastFullDay)}</span>
              </dd>
            </div>
            <div>
              <dt>Tracks</dt>
              <dd>{cfpData2027.length}</dd>
            </div>
            <div>
              <dt>Committee</dt>
              <dd>{totalMembers} reviewers</dd>
            </div>
          </dl>
        </div>
      </section>

      <section aria-labelledby="review-title" className="home-2027__section cfp-2027__prep">
        <div className="home-2027__inner cfp-2027__prep-grid">
          <div>
            <Eyebrow2027 index="01">The review</Eyebrow2027>
            <ScrollHeading2027 id="review-title">Reviewed by practitioners</ScrollHeading2027>
            <p className="cfp-2027__prep-copy">
              Each track is curated by experienced professionals who review submissions for DevBcn 2027. We accept {CFP_2027_FORMATS.join(" and ")}, with up to{" "}
              {CFP_2027_MAX_PROPOSALS} proposals per speaker. Last full day to submit: {formatCfpDate(lastFullDay)}.
            </p>
            <div className="cfp-2027__mentoring-callout">
              <h3>Speaking Mentoring</h3>
              <p>
                Speaking Mentoring takes place during DevBcn in July ({eventDates}), not before this CFP closes. Bring a talk idea or draft abstract for
                small-group feedback on future talks.
              </p>
              <Link href={`${editionPath}/mentoring`} className="home-2027__text-link">
                Explore speaking mentoring <ArrowRight aria-hidden="true" />
              </Link>
            </div>
          </div>
          <div className="home-2027__photo home-2027__photo--mentoring cfp-2027__prep-photo">
            <ParallaxPhoto
              photo={PARALLAX_PHOTOS.mentoring}
              alt="Attendees work on speaking and talk proposals together"
              sizes="(max-width: 767px) 100vw, 45vw"
            />
          </div>
        </div>
      </section>

      <section aria-labelledby="tracks-title" className="home-2027__section home-2027__tracks">
        <div className="home-2027__inner">
          <div className="home-2027__tracks-intro">
            <Eyebrow2027 index="02">Six tracks</Eyebrow2027>
            <ScrollHeading2027 id="tracks-title">Pick your line</ScrollHeading2027>
            <p>{cfpData2027.length} tracks spanning Backend, Frontend, AI Engineering, AI Product Building, Cloud, and Leadership.</p>
          </div>
          <TrackRoute2027 />
        </div>
      </section>

      <section aria-labelledby="committee-title" className="home-2027__section cfp-2027__committee-section">
        <div className="home-2027__inner">
          <div className="home-2027__intro">
            <div>
              <Eyebrow2027 index="03">The committee</Eyebrow2027>
              <ScrollHeading2027 id="committee-title">Committee members by track</ScrollHeading2027>
            </div>
            <p>Meet the engineers, architects, and community leads reviewing proposals for each track.</p>
          </div>
          <CommitteeByTrack2027 />
        </div>
      </section>

      <ClosingBand2027
        title="Bring your story to Barcelona."
        description={`Submit ${CFP_2027_FORMATS[0]} or ${CFP_2027_FORMATS[1]} (up to ${CFP_2027_MAX_PROPOSALS} proposals per speaker). Last full day: ${formatCfpDate(lastFullDay)}. Speaking Mentoring takes place during DevBcn in July for future talks.`}
        actions={
          <>
            <CfpStatus2027 />
            <Link href={`${editionPath}/mentoring`} className="button-2027">
              Speaking mentoring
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
