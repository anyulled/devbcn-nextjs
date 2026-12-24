import TrackedLink from "@/components/elements/TrackedLink";
import type { EditionConfig } from "@/config/editions/types";
import { ATTENDEE_COUNT } from "@/config/past-edition-figures";
import { format } from "date-fns";
import Link from "next/link";

export default function ArchivedSponsorshipContent({ year, config }: Readonly<{ year: string; config: Pick<EditionConfig, "event" | "venue" | "brochure"> }>) {
  return (
    <>
      <h3>Mark Your Calendars!</h3>
      <div className="space16" />
      <p>
        DevBcn <strong>{year}</strong> is set for{" "}
        <strong>
          {format(config.event.startDay, "MMMM do")} —{" ".concat(format(config.event.endDay, "do"))}
        </strong>{" "}
        at the iconic {config.venue.name}. This year, we're diving deep into the realms of Java, JVM, Cloud, DevOps, Frontend technologies, Leadership
        strategies, and groundbreaking advancements in Big Data and AI.
      </p>

      <div className="space40" />
      <h4>A New Era of Tech Innovation</h4>
      <div className="space16" />
      <p>
        Dive into tracks covering Java, JVM, Cloud, DevOps, Frontend technologies, Leadership, Big Data, AI, and more. DevBcn {year} is the perfect stage to
        connect with tech professionals, thought leaders, and innovators.
      </p>

      <div className="space40" />
      <h4>Tailored Sponsorship Opportunities</h4>
      <div className="space16" />
      {config.brochure ? (
        <>
          <p>Explore the sponsorship packages and ways to meet developers at DevBcn {year}.</p>
          <div className="space24" />
          <div className="btn-area1">
            <TrackedLink
              href={config.brochure}
              external
              className="vl-btn1"
              eventName="sponsorship_contact_click"
              eventParams={{ location: "archived_brochure", year }}
            >
              <span className="demo">Get the Brochure</span>
            </TrackedLink>
          </div>
        </>
      ) : (
        <p>Contact the sponsorship team for DevBcn {year} packages and availability.</p>
      )}

      <div className="space40" />
      <h4>Why Partner with DevBcn?</h4>
      <div className="space16" />
      <ul>
        <li>
          <strong>Expand Your Reach:</strong> Engage with a diverse, tech-savvy audience. Our latest edition held more than {ATTENDEE_COUNT} attendees.
        </li>
        <li>
          <strong>Elevate Your Brand:</strong> Showcase your products and innovations in a dynamic environment.
        </li>
        <li>
          <strong>Network with the Best:</strong> Connect with industry leaders and potential collaborators. Nearly 30 companies have pledged their trust in
          DevBcn.
        </li>
        <li>
          <strong>Showcase Thought Leadership:</strong> Share your expertise and insights with a global audience.
        </li>
      </ul>

      <div className="space40" />
      <div className="space40" />
      <h4>Join us on this exciting journey</h4>
      <div className="space16" />
      <p>To discuss how we can align our sponsorship opportunities with your brand's vision, reach out to us:</p>

      <div className="space24" />
      <div className="btn-area1">
        <Link href="mailto:sponsors@devbcn.com" className="vl-btn1">
          <span className="demo">Contact Us</span>
          <i className="fa-solid fa-envelope" style={{ marginLeft: "8px" }} />
        </Link>
      </div>

      <div className="space40" />
      <p>Let's make DevBcn {year} an unforgettable experience together! Stay updated and spread the excitement using:</p>

      <div className="space24" />
      <div className="btn-area1">
        <Link href={`https://twitter.com/hashtag/devbcn${year.substring(2)}?src=hashtag_click`} target="_blank" rel="noreferrer" className="vl-btn1">
          <span className="demo">#devbcn{year.substring(2)}</span>
          <i className="fa-brands fa-twitter" style={{ marginLeft: "8px" }} />
        </Link>
      </div>

      <div className="space40" />
      <p>We eagerly await the opportunity to collaborate with you once more for an extraordinary event!</p>

      <div className="space40" />
      <h4>Take a look at our latest edition summary</h4>
      <div className="space24" />
      <div className="mapouter">
        <div className="gmap_canvas">
          <iframe
            width="100%"
            height="450"
            src="https://www.youtube.com/embed/-zo2Bc1W8oU"
            title="YouTube video player"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            style={{ border: 0 }}
          />
        </div>
      </div>

      <div className="space40" />
      <h4>Explore DevBcn Talks Online!</h4>
      <div className="space16" />
      <p>Access our curated playlists from previous editions:</p>
      <div className="space24" />
      <div className="row g-4">
        <div className="col-md-6 col-lg-3">
          <Link
            rel="noreferrer"
            target="_blank"
            href="https://www.youtube.com/playlist?list=PLzJFNZtyAbyzlUsubhbfVo5t4ntQZPVyc"
            className="vl-btn1 w-100 text-center"
            style={{ padding: "14px 10px" }}
          >
            <span className="demo" style={{ fontSize: "16px" }}>
              DevBcn 2026 Sessions
            </span>
          </Link>
        </div>
        <div className="col-md-6 col-lg-3">
          <Link
            rel="noreferrer"
            target="_blank"
            href="https://youtube.com/playlist?list=PLzJFNZtyAbyyfUadLCuSc-8CdHct8NeSa&si=7lgKQAtEncL-332O"
            className="vl-btn1 w-100 text-center"
            style={{ padding: "14px 10px" }}
          >
            <span className="demo" style={{ fontSize: "16px" }}>
              DevBcn 2025 Sessions
            </span>
          </Link>
        </div>
        <div className="col-md-6 col-lg-3">
          <Link
            rel="noreferrer"
            target="_blank"
            href="https://www.youtube.com/playlist?list=PLzJFNZtyAbyxg4LfdyFbcANJXDbilXjBB"
            className="vl-btn1 w-100 text-center"
            style={{ padding: "14px 10px" }}
          >
            <span className="demo" style={{ fontSize: "16px" }}>
              DevBcn 2024 Sessions
            </span>
          </Link>
        </div>
        <div className="col-md-6 col-lg-3">
          <Link
            href="https://www.youtube.com/playlist?list=PLzJFNZtyAbyzmAAKzx1COeIBEGFgPA_og"
            rel="noreferrer"
            target="_blank"
            className="vl-btn1 w-100 text-center"
            style={{ padding: "14px 10px" }}
          >
            <span className="demo" style={{ fontSize: "16px" }}>
              DevBcn 2023 Sessions
            </span>
          </Link>
        </div>
      </div>
      <div className="space50" />
    </>
  );
}
