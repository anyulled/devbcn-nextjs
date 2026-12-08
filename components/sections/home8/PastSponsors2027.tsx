import type { Sponsor } from "@/config/editions/types";
import { getStaticPastSponsors } from "@/lib/shared/past-sponsors";
import Image from "next/image";

const defaultPastSponsors = getStaticPastSponsors();

export default function PastSponsors2027({ sponsors = defaultPastSponsors }: Readonly<{ sponsors?: ReadonlyArray<Sponsor> }>) {
  return (
    <ul className="home-2027__sponsor-wall" aria-label="Past sponsors">
      {sponsors.map((sponsor) => (
        <li key={sponsor.name} className="home-2027__sponsor-tile">
          <div className="home-2027__sponsor-logo">
            <Image src={sponsor.image} alt={sponsor.name} width={220} height={72} />
          </div>
        </li>
      ))}
    </ul>
  );
}
