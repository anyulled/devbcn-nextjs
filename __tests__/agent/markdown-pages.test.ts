import { expect } from "@jest/globals";
import { GET as privacy } from "@/app/privacy.md/route";
import { GET as edition2026 } from "@/app/2026.md/route";
import { GET as conduct } from "@/app/code-of-conduct.md/route";
import { GET as conditions } from "@/app/conditions.md/route";
import { GET as about } from "@/app/about-us.md/route";
import { GET as contact } from "@/app/contact-us.md/route";
import { GET as ama2026 } from "@/app/2026/ama.md/route";
import { GET as mentoring2026 } from "@/app/2026/mentoring.md/route";
import { GET as historicDiversity } from "@/app/markdown-historic/[year]/diversity/route";
import { GET as historicTravel } from "@/app/markdown-historic/[year]/travel/route";
import { GET as historicCfp } from "@/app/markdown-historic/[year]/cfp/route";
import { cfpData } from "@/config/cfp";
import { GET as historicSponsorship } from "@/app/markdown-historic/[year]/sponsorship/route";
import { GET as cfp2027Markdown } from "@/app/2027/cfp.md/route";
import { GET as mentoring2027Markdown } from "@/app/2027/mentoring.md/route";
import { GET as aboutDevbcnMarkdown } from "@/app/about-devbcn.md/route";
import { GET as kcd } from "@/app/kcd.md/route";

describe("Markdown page representations", () => {
  it("includes the legal policy text, controller details, and analytics consent disclosures", async () => {
    const response = privacy();
    const body = await response.text();
    expect(response.headers.get("content-type")).toContain("text/markdown");
    expect(body).toContain("B72617129");
    expect(body).toContain("What rights do you have");
    expect(body).toContain("customers@devbcn.com");
    expect(body).toContain("G-0BG1LNPT11");
    expect(body).toContain("Cookie Preferences");
  });

  it("describes past editions in the past and links to their programme", async () => {
    const body = await edition2026().text();
    expect(body).toContain("DevBcn 2026 took place");
    expect(body).toContain("/2026/speakers.md");
  });

  it("includes the full code of conduct and its contact link", async () => {
    const body = await conduct().text();
    expect(body).toContain("Expected Behavior");
    expect(body).toContain("Licensing and Attribution");
    expect(body).toContain("mailto:privacy@devbcn.com");
  });

  it("includes ticket conditions and the privacy policy", async () => {
    const body = await conditions().text();
    expect(body).toContain("Once the ticket/sponsorship has been bought");
    expect(body).toContain("B72617129");
  });

  it("includes the published team and conference email", async () => {
    expect(await about().text()).toContain("Jonathan Vila");
    expect(await contact().text()).toContain("mailto:info@devbcn.com");
  });

  it("includes the archived experience descriptions and their schedules", async () => {
    expect(await ama2026().text()).toContain("Interactive Q&A");
    const body = await mentoring2026().text();
    expect(body).toContain("Master Your Message");
    expect(body).toContain("## Schedule");
  });

  it("includes the historical diversity policy and preserves its links", async () => {
    const response = await historicDiversity(new Request("https://www.devbcn.com/2026/diversity.md"), { params: Promise.resolve({ year: "2026" }) });
    const body = await response.text();
    expect(body).toContain("Who can apply?");
    expect(body).toContain("[Code of Conduct](/code-of-conduct)");
    expect(body).toContain("past edition");
  });

  it("uses the venue for each archived edition", async () => {
    const request = new Request("https://www.devbcn.com/2024/travel.md");
    const oldVenue = await historicTravel(request, { params: Promise.resolve({ year: "2024" }) });
    const newerVenue = await historicTravel(request, { params: Promise.resolve({ year: "2026" }) });
    expect(await oldVenue.text()).toContain("La Farga");
    expect(await newerVenue.text()).toContain("World Trade Center Barcelona");
  });

  it("includes the tracks of the archived CFP committee", async () => {
    const request = new Request("https://www.devbcn.com/2026/cfp.md");
    const response = await historicCfp(request, { params: Promise.resolve({ year: "2026" }) });
    const body = await response.text();
    expect(body).toContain(cfpData["2026"][0].name);
    expect(body).toContain("past edition");
  });

  it("includes the archived sponsorship information and video link", async () => {
    const request = new Request("https://www.devbcn.com/2026/sponsorship.md");
    const response = await historicSponsorship(request, { params: Promise.resolve({ year: "2026" }) });
    const body = await response.text();
    expect(body).toContain("Tailored Sponsorship Opportunities");
    expect(body).toContain("https://www.youtube.com/embed/-zo2Bc1W8oU");
  });

  it("includes the KCD description and official community links", async () => {
    const body = await kcd().text();
    expect(body).toContain("Kubernetes Community Days");
    expect(body).toContain("https://www.linkedin.com/company/kcdspain/");
  });

  it("publishes the 2027 CFP tracks, shared AI committee, formats, and exclusive closing date in markdown", async () => {
    const body = await cfp2027Markdown().text();
    expect(body).toContain("opens 1 January 2027 at 00:00 CET and closes 1 March 2027 at 00:00 CET");
    expect(body).toContain("last full day to submit proposals is 28 February 2027");
    expect(body).toContain("[Sessionize](https://sessionize.com/devbcn-2027/)");
    expect(body).toContain("50-minute talks (including Q&A)");
    expect(body).toContain("20-minute lightning talks (including Q&A)");
    expect(body).toContain("Maximum 2 proposals per speaker");
    expect(body).toContain("18 unique reviewers across 6 tracks");
    expect(body).toContain("### AI Engineering");
    expect(body).toContain("### AI Product Building");
    expect(body).not.toContain("workshop");
  });

  it("clarifies July timing on the 2027 Speaking Mentoring markdown and six tracks in About DevBcn", async () => {
    const mentoringBody = await mentoring2027Markdown().text();
    expect(mentoringBody).toContain("during DevBcn 2027 (6–7 July)");
    expect(mentoringBody).toContain("not before the 2027 CFP closes");

    const aboutResponse = await aboutDevbcnMarkdown();
    const aboutBody = await aboutResponse.text();
    expect(aboutBody).toContain("two days and 6 tracks");
    expect(aboutBody).toContain("- AI Engineering");
    expect(aboutBody).toContain("- AI Product Building");
    expect(aboutBody).toContain("Six technical tracks");
  });
});
