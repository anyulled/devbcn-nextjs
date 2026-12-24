import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { act, render, screen, within } from "@testing-library/react";
import { cfpData2027, countUniqueCfpMembers } from "@/config/cfp/cfpData2027";
import { edition2027 } from "@/config/editions/2027";

const loadPage = () => import("@/app/2027/cfp/page");
const { startDay, endDay, link } = edition2027.cfp;

const EXPECTED_TRACKS = [
  "Backend (Java & JVM)",
  "Frontend (JavaScript, TypeScript, WASM)",
  "AI Engineering",
  "AI Product Building",
  "Cloud (AWS, GCP, Azure)",
  "Leadership",
];

describe("2027 CFP page", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("describes the edition and formats without leaking objects into the metadata", async () => {
    const { metadata } = await loadPage();

    expect(metadata.title).toBe("Call for Papers - DevBcn 2027");
    expect(metadata.description).toContain(edition2027.theme);
    expect(metadata.description).toContain("6-7 July 2027");
    expect(metadata.description).toContain(edition2027.venue.name);
    expect(metadata.description).toContain("50-minute talks");
    expect(metadata.description).toContain("20-minute lightning talks");
    expect(metadata.description).not.toContain("[object Object]");
  });

  it("unifies the six tracks across config, route line, and committee without inventing Sessionize IDs", async () => {
    expect(cfpData2027.map((track) => track.name)).toEqual(EXPECTED_TRACKS);
    expect(edition2027.trackNumber).toBe(6);
    expect(edition2027.tracks).toBe(EXPECTED_TRACKS.join(" | "));
    expect(cfpData2027[2].members).toBe(cfpData2027[3].members);
    expect(cfpData2027[3].id).toBe("ai-product-building");
    expect(countUniqueCfpMembers(cfpData2027)).toBe(18);

    jest.setSystemTime(startDay.getTime() - 1000);
    const { default: CfpPage } = await loadPage();
    render(<CfpPage />);

    const tracksRegion = screen.getByRole("region", { name: "Pick your line" });
    const trackRouteItems = within(tracksRegion).getAllByRole("listitem");
    expect(trackRouteItems).toHaveLength(6);
    EXPECTED_TRACKS.forEach((trackName, index) => {
      expect(trackRouteItems.at(index)).toHaveTextContent(`L${index + 1}${trackName}`);
    });

    const committeeRegion = screen.getByRole("region", { name: "Committee members by track" });
    const cloudHeading = within(committeeRegion).getByRole("heading", { level: 3, name: "Cloud (AWS, GCP, Azure)" });
    const leadershipHeading = within(committeeRegion).getByRole("heading", { level: 3, name: "Leadership" });
    expect(cloudHeading.closest("li")).toHaveTextContent("L5");
    expect(leadershipHeading.closest("li")).toHaveTextContent("L6");
    expect(screen.getByText("18 reviewers")).toBeInTheDocument();
  });

  it("renders every track and all committee members with shared AI reviewers and accessible social links", async () => {
    jest.setSystemTime(startDay.getTime() - 1000);
    const { default: CfpPage } = await loadPage();
    render(<CfpPage />);

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Share what you’ve built.");
    const committeeRegion = screen.getByRole("region", { name: "Committee members by track" });

    cfpData2027.forEach((track, index) => {
      const trackHeading = within(committeeRegion).getByRole("heading", { level: 3, name: track.name });
      const trackContainer = trackHeading.closest("li");
      expect(trackContainer).not.toBeNull();
      if (!trackContainer) return;

      expect(trackContainer).toHaveTextContent(`L${index + 1}`);
      track.members.forEach((member) => {
        expect(within(trackContainer).getByRole("heading", { level: 4, name: member.name })).toBeInTheDocument();
        if (member.linkedIn) {
          expect(within(trackContainer).getByRole("link", { name: `${member.name} on LinkedIn` })).toHaveAttribute("href", member.linkedIn);
        }
        if (member.twitter) {
          expect(within(trackContainer).getByRole("link", { name: `${member.name} on X` })).toHaveAttribute("href", member.twitter);
        }
      });
    });

    const aiEngContainer = within(committeeRegion).getByRole("heading", { level: 3, name: "AI Engineering" }).closest("li");
    const aiProdContainer = within(committeeRegion).getByRole("heading", { level: 3, name: "AI Product Building" }).closest("li");
    expect(aiEngContainer).not.toBeNull();
    expect(aiProdContainer).not.toBeNull();
    if (aiEngContainer && aiProdContainer) {
      for (const reviewer of ["Mary Grygleski", "Nicolas Grenié", "Santiago Rincón Martínez"]) {
        expect(within(aiEngContainer).getByRole("heading", { level: 4, name: reviewer })).toBeInTheDocument();
        expect(within(aiProdContainer).getByRole("heading", { level: 4, name: reviewer })).toBeInTheDocument();
      }
    }
  });

  it("documents talk and lightning talk formats with Q&A, speaker limits, and July Speaking Mentoring timing", async () => {
    jest.setSystemTime(startDay.getTime() - 1000);
    const { default: CfpPage } = await loadPage();
    render(<CfpPage />);

    expect(screen.queryByText(/five tracks/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/workshop/i)).not.toBeInTheDocument();
    expect(screen.getAllByText(/50-minute talks \(including Q&A\)/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/20-minute lightning talks \(including Q&A\)/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/up to 2 proposals per speaker/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/28 February 2027/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Speaking Mentoring takes place during DevBcn in July \(6-7 July 2027\), not before this CFP closes/i)).toBeInTheDocument();
  });

  it("announces the opening date and countdown before the CFP opens", async () => {
    jest.setSystemTime(startDay.getTime() - 1000);
    const { default: CfpPage } = await loadPage();
    render(<CfpPage />);

    expect(screen.queryByRole("link", { name: "Submit a proposal" })).not.toBeInTheDocument();
    expect(screen.getByText("Opens in")).toBeInTheDocument();
    expect(screen.getAllByText(/Call for Papers opens/)[0]).toHaveTextContent("Call for Papers opens 1 January 2027.");
  });

  it("shows the proposal link while open and removes it at the exact exclusive closing boundary", async () => {
    jest.setSystemTime(endDay.getTime() - 1000);
    const { default: CfpPage } = await loadPage();
    render(<CfpPage />);

    expect(screen.getByText("Closes in")).toBeInTheDocument();
    const submitLinks = screen.getAllByRole("link", { name: "Submit a proposal" });
    expect(submitLinks.length).toBeGreaterThan(0);
    submitLinks.forEach((submitLink) => {
      expect(submitLink).toHaveAttribute("href", link);
    });

    act(() => {
      jest.advanceTimersByTime(1000);
    });

    expect(screen.queryByRole("link", { name: "Submit a proposal" })).not.toBeInTheDocument();
    expect(screen.getByText("Submissions closed")).toBeInTheDocument();
    expect(screen.getAllByText("The 2027 Call for Papers has closed.")).toHaveLength(2);
  });
});

describe("shared CFP route", () => {
  it("pre-renders only archived editions because 2027 has its own route", async () => {
    const { generateStaticParams } = await import("@/app/[year]/cfp/page");
    const params = await generateStaticParams();

    expect(params).not.toContainEqual({ year: "2027" });
    expect(params.length).toBeGreaterThan(0);
  });
});
