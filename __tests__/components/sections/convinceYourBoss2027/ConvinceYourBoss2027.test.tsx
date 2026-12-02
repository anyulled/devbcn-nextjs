import { describe, expect, it } from "@jest/globals";
import { render, screen } from "@testing-library/react";
import { edition2027 } from "@/config/editions/2027";

const loadPage = () => import("@/app/2027/convince-your-boss/page");

describe("2027 convince your boss page", () => {
  it("describes the edition without leaking objects into the metadata", async () => {
    const { metadata } = await loadPage();

    expect(metadata.title).toBe("Convince Your Boss - DevBcn 2027");
    expect(metadata.description).toContain(edition2027.theme);
    expect(metadata.description).toContain("6-7 July 2027");
    expect(metadata.description).toContain(edition2027.venue.name);
    expect(metadata.description).not.toContain("[object Object]");
  });

  it("renders the approval letter form, back link, and 2027 event details", async () => {
    const { default: ConvinceYourBossPage } = await loadPage();
    render(<ConvinceYourBossPage />);

    expect(screen.getByRole("heading", { level: 2, name: "Convince Your Boss" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Back to DevBcn 2027 Home/i })).toHaveAttribute("href", "/2027");
    expect(screen.getByText(/Subject: Request to attend DevBcn 2027/)).toBeInTheDocument();
    expect(screen.getByText(/6-7 July 2027/)).toBeInTheDocument();
    expect(screen.getByText(edition2027.venue.name)).toBeInTheDocument();
  });
});

describe("shared convince your boss route", () => {
  it("pre-renders only archived editions because 2027 has its own route", async () => {
    const { generateStaticParams } = await import("@/app/[year]/convince-your-boss/page");
    const params = await generateStaticParams();

    expect(params).not.toContainEqual({ year: "2027" });
    expect(params.length).toBeGreaterThan(0);
  });
});
