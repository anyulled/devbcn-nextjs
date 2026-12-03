import { cfpData2027 } from "@/config/cfp/cfpData2027";
import { ArrowUpRight } from "lucide-react";
import Image from "next/image";
import type { CSSProperties } from "react";

const FALLBACK_AVATAR = "/assets/img/all-images/team/team-img39.png";

export default function CommitteeByTrack2027() {
  return (
    <ol className="cfp-2027__committee">
      {cfpData2027.map((track, index) => (
        <li key={track.id} id={`track-${track.id}`} className="cfp-2027__track" style={{ "--track-color": `var(--track-${(index % 5) + 1})` } as CSSProperties}>
          <div className="cfp-2027__track-head">
            <span className="cfp-2027__station" aria-hidden="true" />
            <span className="cfp-2027__line-code" aria-hidden="true">
              L{index + 1}
            </span>
            <h3>{track.name}</h3>
            <span className="cfp-2027__track-count">{track.members.length} reviewers</span>
          </div>

          <ul className="cfp-2027__members">
            {track.members.map((member) => (
              <li key={`${track.id}-${member.name}`} className="cfp-2027__member">
                <div className="cfp-2027__avatar">
                  <Image src={member.photo || FALLBACK_AVATAR} alt={member.name} fill sizes="(max-width: 767px) 44vw, 220px" />
                </div>
                <h4>{member.name}</h4>
                {(member.linkedIn || member.twitter) && (
                  <div className="cfp-2027__socials">
                    {member.linkedIn && (
                      <a href={member.linkedIn} target="_blank" rel="noopener noreferrer" aria-label={`${member.name} on LinkedIn`}>
                        LinkedIn <ArrowUpRight aria-hidden="true" />
                      </a>
                    )}
                    {member.twitter && (
                      <a href={member.twitter} target="_blank" rel="noopener noreferrer" aria-label={`${member.name} on X`}>
                        X <ArrowUpRight aria-hidden="true" />
                      </a>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}
