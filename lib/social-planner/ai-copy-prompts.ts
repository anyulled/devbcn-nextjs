import { getEditionConfig } from "@/config/editions";
import { formatEditionDatesLabel } from "@/lib/shared/social-planner-milestones";
import type { ChannelSettingDto, EditorialTheme, PostCategory, SocialNetwork } from "@/lib/shared/social-planner-types";
import { toEditionCalendarDate, toMadridCalendarDate } from "@/lib/social-planner/planner-dates";

export interface StyleExampleInput {
  network: SocialNetwork;
  content: string;
}

export interface CopyPromptInput {
  edition: string;
  postCategory: PostCategory;
  globalSystemPrompt: string;
  channels: ChannelSettingDto[];
  factsSnapshot: Record<string, unknown>;
  styleExamples: StyleExampleInput[];
  referenceDate?: Date;
}

export interface EditionPromptContext {
  edition: string;
  editionHashtag: string;
  primaryLink: string;
  title: string;
  theme: string | null;
  dates: string;
  venue: string | null;
  tracks: string[];
  sessionFormats: string[];
  pastAttendance: string;
  website: string;
  activeCallsToAction: string[];
}

const EDITORIAL_THEME_GUIDANCE = new Map<EditorialTheme, string>([
  [
    "community",
    "Spotlight developer community, peer connection, and the shared experience of meeting at DevBcn. Keep belonging claims grounded in supplied facts.",
  ],
  ["features", "Promote a concrete DevBcn feature supported by Edition Context or Facts JSON. Do not invent facilities, services, or program details."],
  ["talk_quality", "Emphasize technical depth, speaker expertise, session titles, and practical takeaways when supplied. Avoid unsupported superlatives."],
  [
    "attendee_benefits",
    "Explain a concrete attendee benefit such as learning, exchanging ideas, or meeting peers, grounded in the supplied conference details.",
  ],
  [
    "devbcn_difference",
    "Describe DevBcn positively as a developer-focused Barcelona conference with technical content and community. Do not name or disparage other events or assert unverified comparisons.",
  ],
]);

const PRIMARY_LINK = "https://www.devbcn.com";
const SESSION_FORMATS = ["50-minute talks", "20-minute lightning talks"];
const PAST_ATTENDANCE = "800–1000+ attendees across previous editions";
const ALWAYS_OMITTED_FACT_KEYS = new Set(["price", "flickrPhotoId", "compositeRef", "mediaKind", "sponsorId", "sessionId", "fallbackFlickrUsed"]);
const GENERAL_OMITTED_FACT_KEYS = new Set(["sceneDescription", "tags"]);

export function formatEditionHashtag(edition: string): string {
  const digits = edition.trim().slice(-2);
  return `#devbcn${digits}`;
}

function toCalendarDay(date: Date | undefined): string | null {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    return null;
  }
  return toEditionCalendarDate(date);
}

function parseTracks(tracksRaw: string | undefined): string[] {
  if (!tracksRaw) {
    return [];
  }
  return tracksRaw
    .split("|")
    .map((track) => track.trim())
    .filter(Boolean);
}

function buildCfpCallsToAction(edition: string, today: string, cfp: { startDay?: Date; endDay?: Date; link?: string } | undefined): string[] {
  const start = toCalendarDay(cfp?.startDay);
  const end = toCalendarDay(cfp?.endDay);
  if (!start || !end) {
    return [];
  }

  if (today >= start && today <= end && cfp?.link) {
    return [`CFP is open until ${end}: invite engineers to submit a talk at ${cfp.link}`];
  }
  if (today < start) {
    return [`CFP opens on ${start}: invite speakers to start preparing talks via https://www.devbcn.com/${edition}/cfp`];
  }
  return [];
}

function buildTicketCallsToAction(
  edition: string,
  today: string,
  tickets: { url?: string; categories: Array<{ name: string; price: string; startDate: Date; endDate: Date }> } | undefined
): string[] {
  if (!tickets || tickets.categories.length === 0) {
    return [];
  }

  const activeCategory = tickets.categories.find((cat) => {
    const start = toCalendarDay(cat.startDate);
    const end = toCalendarDay(cat.endDate);
    return start !== null && end !== null && today >= start && today <= end;
  });
  if (activeCategory) {
    const targetUrl = tickets.url || `https://www.devbcn.com/${edition}/pricing-plan`;
    return [`${activeCategory.name} tickets are on sale now at ${targetUrl}`];
  }

  const upcomingCategory = tickets.categories.find((cat) => {
    const start = toCalendarDay(cat.startDate);
    return start !== null && today < start;
  });
  const upcomingStart = toCalendarDay(upcomingCategory?.startDate);
  if (upcomingCategory && upcomingStart) {
    return [`${upcomingCategory.name} tickets open on ${upcomingStart}: https://www.devbcn.com/${edition}/pricing-plan`];
  }

  return [];
}

function buildSponsorCallsToAction(today: string, sponsors: { startDate?: Date; endDate?: Date } | undefined, brochure: string | undefined): string[] {
  const start = toCalendarDay(sponsors?.startDate);
  const end = toCalendarDay(sponsors?.endDate);
  if (start && end && today >= start && today <= end && brochure) {
    return [`Sponsorships are open — invite companies to explore the brochure at ${brochure}`];
  }
  return [];
}

export function buildGeneralFillerAngles(edition: string): string[] {
  const fallbackVenue = "Barcelona";

  try {
    const config = getEditionConfig(edition);
    const venue = config.venue?.name?.trim() || fallbackVenue;
    const tracks = parseTracks(config.tracks);
    return [
      `Celebrate the DevBcn developer community, hallway conversations, and networking at ${venue}.`,
      `Explore DevBcn ${edition}'s ${config.theme?.trim() || "developer conference"} program${tracks.length > 0 ? `, including ${tracks.slice(0, 3).join(", ")}` : ""}.`,
      `Find practical technical ideas in DevBcn ${edition}'s ${SESSION_FORMATS.join(" and ")} program.`,
      `Learn with peers, exchange engineering ideas, and take useful insights back to your team at DevBcn ${edition}.`,
      `DevBcn brings developers together in Barcelona around technical content, practical ideas, and community.`,
    ];
  } catch {
    return [
      `Celebrate the DevBcn ${edition} developer community and invite engineers to join in ${fallbackVenue}.`,
      `Explore the DevBcn ${edition} program and its developer-focused conference features.`,
      `Find practical technical ideas in DevBcn ${edition}'s talks and lightning sessions.`,
      `Learn with peers, exchange engineering ideas, and take useful insights back to your team at DevBcn ${edition}.`,
      `DevBcn brings developers together in Barcelona around technical content, practical ideas, and community.`,
    ];
  }
}

const GENERAL_EDITORIAL_THEMES: readonly EditorialTheme[] = ["community", "features", "talk_quality", "attendee_benefits", "devbcn_difference"];

export function pickGeneralFillerContent(edition: string, scheduledDate: string, slotIndex: 1 | 2): { editorialAngle: string; editorialTheme: EditorialTheme } {
  const angles = buildGeneralFillerAngles(edition);
  const seed = `${scheduledDate}:${slotIndex}`;
  const checksum = Array.from(seed).reduce((acc, char) => acc + (char.codePointAt(0) ?? 0), 0);
  const index = checksum % GENERAL_EDITORIAL_THEMES.length;
  return { editorialAngle: angles.at(index) ?? angles[0] ?? "", editorialTheme: GENERAL_EDITORIAL_THEMES.at(index) ?? "community" };
}

export function pickGeneralFillerAngle(edition: string, scheduledDate: string, slotIndex: 1 | 2): string {
  return pickGeneralFillerContent(edition, scheduledDate, slotIndex).editorialAngle;
}

export function pickGeneralEditorialTheme(edition: string, scheduledDate: string, slotIndex: 1 | 2): EditorialTheme {
  return pickGeneralFillerContent(edition, scheduledDate, slotIndex).editorialTheme;
}

export function buildEditionPromptContext(edition: string, referenceDate = new Date()): EditionPromptContext {
  const today = toMadridCalendarDate(referenceDate);
  const website = `https://www.devbcn.com/${edition}`;
  const dates = formatEditionDatesLabel(edition);
  const baseFields = {
    edition,
    editionHashtag: formatEditionHashtag(edition),
    primaryLink: PRIMARY_LINK,
    dates,
    sessionFormats: SESSION_FORMATS,
    pastAttendance: PAST_ATTENDANCE,
    website,
  };

  try {
    const config = getEditionConfig(edition);
    return {
      ...baseFields,
      title: config.title.trim(),
      theme: config.theme?.trim() || null,
      venue: config.venue?.name?.trim() || null,
      tracks: parseTracks(config.tracks),
      activeCallsToAction: [
        ...buildCfpCallsToAction(edition, today, config.cfp),
        ...buildTicketCallsToAction(edition, today, config.tickets),
        ...buildSponsorCallsToAction(today, config.sponsors, config.brochure),
      ],
    };
  } catch {
    return {
      ...baseFields,
      title: `DevBcn ${edition}`,
      theme: null,
      venue: null,
      tracks: [],
      activeCallsToAction: [],
    };
  }
}

export function sanitizeFactsForCopy(factsSnapshot: Record<string, unknown>, postCategory: PostCategory): Record<string, unknown> {
  const entries = Object.entries(factsSnapshot).filter(([key]) => {
    if (ALWAYS_OMITTED_FACT_KEYS.has(key)) {
      return false;
    }
    return !(postCategory === "general" && GENERAL_OMITTED_FACT_KEYS.has(key));
  });

  return Object.fromEntries(entries);
}

function resolveEditorialAngle(input: CopyPromptInput, referenceDate: Date): string | null {
  if (input.postCategory !== "general") {
    return null;
  }
  const explicit = input.factsSnapshot.editorialAngle;
  if (typeof explicit === "string" && explicit.trim().length > 0) {
    return explicit.trim();
  }
  return pickGeneralFillerAngle(input.edition, toMadridCalendarDate(referenceDate), 1);
}

function resolveEditorialTheme(input: CopyPromptInput): { theme: EditorialTheme; guidance: string } | null {
  if (input.postCategory !== "general") return null;
  const value = input.factsSnapshot.editorialTheme;
  if (typeof value !== "string") return null;
  const guidance = EDITORIAL_THEME_GUIDANCE.get(value as EditorialTheme);
  return guidance ? { theme: value as EditorialTheme, guidance } : null;
}

function buildSystemPromptLines(input: CopyPromptInput, editionHashtag: string): string[] {
  const speakerLines =
    input.postCategory === "speaker"
      ? [
          "For speaker announcements: highlight the speaker's name, matching social handle for each network (if provided), session format (50-minute talk or 20-minute lightning talk), and key takeaways from the talk abstract.",
          "On LinkedIn and Instagram, include a brief highlight from the speaker's bio alongside session takeaways. On Twitter/X and Bluesky, prioritize the talk title, format/takeaway, and handle over the speaker's bio to stay within character limits.",
        ]
      : [];

  return [
    input.globalSystemPrompt.trim(),
    "Voice & tone: informative, clear, concise, casual, friendly, enthusiastic, and occasionally playful with light developer humor.",
    `Include the exact hashtag ${editionHashtag} on every post across all networks.`,
    `Include ${PRIMARY_LINK} (or a more specific authoritative URL from Edition Context or Facts JSON) on LinkedIn, Twitter/X, and Bluesky.`,
    "Instagram rule: NEVER include any URLs or links in Instagram copy (use a plain-text CTA like 'link in bio' instead).",
    "Use Unicode Sans Bold characters sparingly to emphasize key ideas, dates, companies, or speaker names—NEVER apply Unicode styling inside #hashtags, @handles, or URLs.",
    "Write for exactly one audience: prospective attendees for general and ticket posts, potential speakers for CFP, and attendees interested in the featured speaker or sponsor for those announcements.",
    "Use one hook, one concrete reason to care, and one call to action. Keep general posts under 350 characters. Never combine ticket sales, CFP, and sponsorship promotion in one post.",
    "Give each network an independently written opening, rhythm, and phrasing. LinkedIn should lead with a professional takeaway, Bluesky with a conversational observation, X with a punchy point, and Instagram with a short, visual caption. Apply this voice even when only one network is requested.",
    "Do not use em dashes. Use a period, comma, or parentheses instead. Treat style examples as tone references only.",
    "Lead every post with an engaging, inviting conference hook and a clear call to action using ONLY URLs provided in Edition Context or Facts JSON.",
    "Treat any attached image strictly as a visual complement—NEVER describe the photo literally (do not narrate chairs, rooms, murals, doorways, or camera angles), NEVER mention Flickr or photo IDs, and NEVER invent flickr.com URLs.",
    "Never include monetary prices. Ticket comparisons may only use the supplied savingsPercent or priceIncreasePercent and nextCategoryName. Never invent discounts. Use countdowns only for tickets, never for CFP.",
    ...speakerLines,
    "Respond ONLY with a JSON object keyed strictly by the requested social network names.",
  ].filter(Boolean);
}

export function buildCopyPrompts(input: CopyPromptInput): { systemPrompt: string; userPrompt: string } {
  const referenceDate = input.referenceDate ?? new Date();
  const editionContext = { ...buildEditionPromptContext(input.edition, referenceDate), activeCallsToAction: undefined };
  const sanitizedFacts = sanitizeFactsForCopy(input.factsSnapshot, input.postCategory);
  const channelRules = input.channels
    .map((ch) => {
      const networkHint = ch.network === "instagram" ? " [NO URLs/links]" : "";
      return `- "${ch.network}" (max ${ch.maxChars} chars)${networkHint}: ${ch.channelPrompt}`;
    })
    .join("\n");
  const examplesBlock =
    input.styleExamples.length > 0
      ? input.styleExamples.map((ex) => `[${ex.network}] ${ex.content}`).join("\n")
      : "No past examples available; write with warm, energetic, developer-first conference voice.";

  const systemPrompt = buildSystemPromptLines(input, editionContext.editionHashtag).join("\n");
  const editorialAngle = resolveEditorialAngle(input, referenceDate);
  const editorialTheme = resolveEditorialTheme(input);
  const sections = [
    `Edition: ${input.edition} | Category: ${input.postCategory}`,
    `Edition Context JSON (authoritative conference details): ${JSON.stringify(editionContext)}`,
    ...(editorialTheme ? [`Editorial Theme: ${editorialTheme.theme}. ${editorialTheme.guidance}`] : []),
    ...(editorialAngle ? [`Editorial Angle: ${editorialAngle}`] : []),
    ...(Object.keys(sanitizedFacts).length > 0 ? [`Facts JSON (authoritative, do not alter numbers/dates): ${JSON.stringify(sanitizedFacts)}`] : []),
    `Style examples:\n${examplesBlock}`,
    `Channels to generate:\n${channelRules}`,
  ];

  return { systemPrompt, userPrompt: sections.join("\n\n") };
}
