import { edition2023 } from "@/config/editions/2023";
import { edition2024 } from "@/config/editions/2024";
import { edition2025 } from "@/config/editions/2025";
import { edition2026 } from "@/config/editions/2026";
import type { Sponsor } from "@/config/editions/types";
import Image from "next/image";

function getPastSponsors(): Sponsor[] {
  const editions = [edition2023, edition2024, edition2025, edition2026];
  const uniqueSponsors = new Map<string, Sponsor>();

  editions.forEach((edition) => {
    const featured = [...(edition.sponsorsData?.top ?? []), ...(edition.sponsorsData?.premium ?? [])];

    featured.forEach((sponsor) => {
      if (sponsor.name && sponsor.image) {
        uniqueSponsors.set(sponsor.name, sponsor);
      }
    });
  });

  return Array.from(uniqueSponsors.values());
}

const pastSponsors = getPastSponsors();

export default function PastSponsors2027() {
  return (
    <ul className="home-2027__sponsor-wall" aria-label="Past sponsors">
      {pastSponsors.map((sponsor) => (
        <li key={sponsor.name} className="home-2027__sponsor-tile">
          <div className="home-2027__sponsor-logo">
            <Image src={sponsor.image} alt={sponsor.name} fill sizes="(max-width: 575px) 44vw, (max-width: 991px) 30vw, 220px" />
          </div>
        </li>
      ))}
    </ul>
  );
}
