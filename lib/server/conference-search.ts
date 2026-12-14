import { CURRENT_EDITION, isValidEditionYear } from "@/config/editions";
import { getConferenceData, type ConferenceDataSection } from "@/lib/server/conference-information";

const TOPICS: Array<{ section: ConferenceDataSection; pattern: RegExp }> = [
  { section: "speakers", pattern: /\b(speakers?|speaks?|ponentes?|speaking|conferenciantes?|qui[eé]n(?:es)?\s+hablan?)\b/i },
  { section: "talks", pattern: /\b(talks?|sessions?|charlas?|sesiones?|schedule|agenda|programa)\b/i },
  { section: "sponsors", pattern: /\b(sponsors?|sponsorship|patrocinadores?|patrocinio|patrocina|patrocinan)\b/i },
  { section: "tickets", pattern: /\b(tickets?|entradas?|prices?|precios?|coste|cost|pricing|cuesta|cuestan)\b/i },
  { section: "event", pattern: /\b(event|conference|conferencia|dates?|fechas?|where|d[oó]nde|when|cu[aá]ndo|venue|lugar|devbcn)\b/i },
];

const QUERY_WORDS = new Set(
  "a about and are at barcelona charlas charla conferenciante conferenciantes conference conferencia cost coste cuesta cuestan cuales cuando dates de del devbcn donde el en entradas entrada es estan estara estaran event evento fecha fechas for from habla hablan hay in is la las lista listar los me of on para patrocina patrocinan ponente ponentes precio precios programa que quien quienes se son sobre acerca sesiones sesion session sessions show speaker speakers speak speaks speaking sponsor sponsors sponsorship patrocinador patrocinadores patrocinio talk talks the ticket tickets un una what when where which who with y".split(
    " "
  )
);

function normalize(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function searchTerms(query: string): string[] {
  return normalize(query)
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length > 2 && !/^20\d{2}$/.test(word) && !QUERY_WORDS.has(word));
}

function filterItems(value: unknown, terms: string[]): unknown {
  if (!Array.isArray(value)) return null;
  const matching = value.filter((item: unknown) => terms.every((term) => normalize(JSON.stringify(item)).includes(term)));
  return matching.length ? matching : null;
}

export async function searchConference(query: string) {
  const match = /\b20\d{2}\b/.exec(query);
  const year = match?.[0] ?? CURRENT_EDITION;
  if (!isValidEditionYear(year)) return [];
  const sections = TOPICS.filter(({ pattern }) => pattern.test(query)).map(({ section }) => section);
  const terms = searchTerms(query);
  if (sections.length === 0) return [];
  const results = await Promise.all(
    sections.map(async (section) => {
      const data = await getConferenceData(section, year);
      if (terms.length && (section === "speakers" || section === "talks") && typeof data === "object" && data !== null) {
        const record = data as Record<string, unknown>;
        if (record.published !== false) {
          const matching = filterItems(record[section], terms);
          if (!matching) return null;
          return { section, data: { ...record, [section]: matching } };
        }
      }
      return { section, data };
    })
  );
  return results
    .filter((result) => result !== null)
    .map(({ section, data }) => ({
      "@context": "https://schema.org",
      "@type": "WebPage",
      name: `DevBcn ${year} ${section}`,
      url: `https://www.devbcn.com/${year}`,
      description: JSON.stringify(data),
    }));
}
