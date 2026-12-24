import { describe, expect, it } from "@jest/globals";
import { render, screen } from "@testing-library/react";
import { amaExperience2027, mentoringExperience2027 } from "@/config/ama-mentoring/experience2027";
import { edition2027 } from "@/config/editions/2027";

const loadAmaPage = () => import("@/app/2027/ama/page");
const loadMentoringPage = () => import("@/app/2027/mentoring/page");

describe("2027 AMA and Speaking Mentoring pages", () => {
  it("exposes clean edition metadata for AMA and Mentoring", async () => {
    const [{ metadata: amaMeta }, { metadata: mentoringMeta }] = await Promise.all([loadAmaPage(), loadMentoringPage()]);

    expect(amaMeta.title).toBe("AMA Sessions - DevBcn 2027");
    expect(amaMeta.description).toContain(edition2027.theme);
    expect(amaMeta.description).toContain("6-7 July 2027");
    expect(amaMeta.description).toContain(edition2027.venue.name);
    expect(amaMeta.description).not.toContain("[object Object]");

    expect(mentoringMeta.title).toBe("Speaking Mentoring - DevBcn 2027");
    expect(mentoringMeta.description).toContain(edition2027.theme);
    expect(mentoringMeta.description).toContain("6-7 July 2027");
    expect(mentoringMeta.description).toContain(edition2027.venue.name);
    expect(mentoringMeta.description).not.toContain("[object Object]");
  });

  it("renders the AMA page steps, highlights, schedule status, FAQs, and cross-links", async () => {
    const { default: AmaPage } = await loadAmaPage();
    render(<AmaPage />);

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Keep the conversation going.");
    expect(screen.getByText("Up to 6 attendees")).toBeInTheDocument();
    amaExperience2027.steps.forEach(({ title }) => {
      expect(screen.getByRole("heading", { level: 3, name: title })).toBeInTheDocument();
    });
    amaExperience2027.highlights.forEach(({ label }) => {
      expect(screen.getByRole("heading", { level: 3, name: label })).toBeInTheDocument();
    });
    expect(screen.getByText(amaExperience2027.schedulePendingNote)).toBeInTheDocument();
    amaExperience2027.faqs.forEach(({ question }) => {
      expect(screen.getByText(question)).toBeInTheDocument();
    });
    expect(screen.getByRole("link", { name: "Speaking mentoring" })).toHaveAttribute("href", "/2027/mentoring");
    expect(screen.getByRole("link", { name: /Back to DevBcn 2027/i })).toHaveAttribute("href", "/2027");
  });

  it("renders the Speaking Mentoring page steps, highlights, schedule status, FAQs, and cross-links", async () => {
    const { default: MentoringPage } = await loadMentoringPage();
    render(<MentoringPage />);

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Sharpen your talk idea.");
    expect(screen.getByText(/during DevBcn 2027 \(6–7 July\)/i)).toBeInTheDocument();
    expect(screen.getByText(/not before the 2027 CFP closes/i)).toBeInTheDocument();
    expect(screen.getByText("Up to 10 attendees")).toBeInTheDocument();
    mentoringExperience2027.steps.forEach(({ title }) => {
      expect(screen.getByRole("heading", { level: 3, name: title })).toBeInTheDocument();
    });
    mentoringExperience2027.highlights.forEach(({ label }) => {
      expect(screen.getByRole("heading", { level: 3, name: label })).toBeInTheDocument();
    });
    expect(screen.getByText(mentoringExperience2027.schedulePendingNote)).toBeInTheDocument();
    mentoringExperience2027.faqs.forEach(({ question }) => {
      expect(screen.getByText(question)).toBeInTheDocument();
    });
    expect(screen.getByRole("link", { name: "Call for Papers page" })).toHaveAttribute("href", "/2027/cfp");
    expect(screen.getByRole("link", { name: "AMA sessions" })).toHaveAttribute("href", "/2027/ama");
    expect(screen.getByRole("link", { name: /Back to DevBcn 2027/i })).toHaveAttribute("href", "/2027");
  });
});
