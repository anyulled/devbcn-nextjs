import { afterEach, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { render, screen, within } from "@testing-library/react";
import { cfpData2027 } from "@/config/cfp/cfpData2027";
import { edition2027 } from "@/config/editions/2027";

const loadPage = () => import("@/app/2027/cfp/page");
const { startDay, endDay, link } = edition2027.cfp;

describe("2027 CFP page", () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("describes the edition without leaking objects into the metadata", async () => {
    const { metadata } = await loadPage();

    expect(metadata.title).toBe("Call for Papers - DevBcn 2027");
    expect(metadata.description).toContain(edition2027.theme);
    expect(metadata.description).toContain("6-7 July 2027");
    expect(metadata.description).toContain(edition2027.venue.name);
    expect(metadata.description).not.toContain("[object Object]");
  });

  it("renders every track and all committee members with accessible social links", async () => {
    jest.setSystemTime(startDay.getTime() - 1000);
    const { default: CfpPage } = await loadPage();
    render(<CfpPage />);

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Share what you’ve built.");
    const committeeRegion = screen.getByRole("region", { name: "Committee members by track" });

    cfpData2027.forEach((track) => {
      expect(within(committeeRegion).getByRole("heading", { level: 3, name: track.name })).toBeInTheDocument();
      track.members.forEach((member) => {
        expect(within(committeeRegion).getByRole("heading", { level: 4, name: member.name })).toBeInTheDocument();
        if (member.linkedIn) {
          expect(within(committeeRegion).getByRole("link", { name: `${member.name} on LinkedIn` })).toHaveAttribute("href", member.linkedIn);
        }
        if (member.twitter) {
          expect(within(committeeRegion).getByRole("link", { name: `${member.name} on X` })).toHaveAttribute("href", member.twitter);
        }
      });
    });
  });

  it("announces the opening date and countdown before the CFP opens", async () => {
    jest.setSystemTime(startDay.getTime() - 1000);
    const { default: CfpPage } = await loadPage();
    render(<CfpPage />);

    expect(screen.queryByRole("link", { name: "Submit a proposal" })).not.toBeInTheDocument();
    expect(screen.getByText("Opens in")).toBeInTheDocument();
    expect(screen.getAllByText(/Call for Papers opens/)[0]).toHaveTextContent("Call for Papers opens 1 January 2027.");
  });

  it("shows the proposal link and closing countdown while the CFP is open", async () => {
    jest.setSystemTime(startDay.getTime() + 60_000);
    const { default: CfpPage } = await loadPage();
    render(<CfpPage />);

    expect(screen.getByText("Closes in")).toBeInTheDocument();
    const submitLinks = screen.getAllByRole("link", { name: "Submit a proposal" });
    expect(submitLinks.length).toBeGreaterThan(0);
    submitLinks.forEach((submitLink) => {
      expect(submitLink).toHaveAttribute("href", link);
    });
  });

  it("announces that submissions have closed after the deadline", async () => {
    jest.setSystemTime(endDay.getTime() + 1);
    const { default: CfpPage } = await loadPage();
    render(<CfpPage />);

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
