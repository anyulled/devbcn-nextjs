import {
  areTicketsOnSale,
  CURRENT_EDITION,
  formatEventDateRange,
  getAvailableEditions,
  getCurrentEditionConfig,
  getEditionConfig,
  isCFPOpen,
  isValidEditionYear,
  shouldShowSponsors,
} from "@/config/editions";
import { edition2025 } from "@/config/editions/2025";
import { edition2026 } from "@/config/editions/2026";
import { edition2027 } from "@/config/editions/2027";
import { describe, expect, it } from "@jest/globals";
import "@testing-library/jest-dom";
import "@testing-library/jest-dom/jest-globals";

describe("Edition Configuration", () => {
  describe("getEditionConfig", () => {
    it("returns correct config for valid year string", () => {
      const config = getEditionConfig("2025");
      expect(config.edition).toBe("2025");
    });

    it("returns correct config for valid year number", () => {
      const config = getEditionConfig(2024);
      expect(config.edition).toBe("2024");
    });

    it("returns current edition for invalid year", () => {
      const config = getEditionConfig("2030");
      expect(config.edition).toBe(CURRENT_EDITION);
    });

    it("returns current edition for non-year string", () => {
      const config = getEditionConfig("invalid");
      expect(config.edition).toBe(CURRENT_EDITION);
    });

    it("returns current edition for 'default' string", () => {
      const config = getEditionConfig("default");
      expect(config.edition).toBe(CURRENT_EDITION);
    });
  });

  describe("getCurrentEditionConfig", () => {
    it("returns the current edition config", () => {
      const config = getCurrentEditionConfig();
      expect(config.edition).toBe(CURRENT_EDITION);
      expect(config).toBe(edition2027);
    });
  });

  describe("getAvailableEditions", () => {
    it("returns all available edition years", () => {
      const editions = getAvailableEditions();
      expect(editions).toContain("2023");
      expect(editions).toContain("2024");
      expect(editions).toContain("2025");
      expect(editions).toContain("2026");
      expect(editions).toContain("2027");
      expect(editions).toHaveLength(5);
    });
  });

  describe("isValidEditionYear", () => {
    it("returns true for valid years", () => {
      expect(isValidEditionYear("2023")).toBe(true);
      expect(isValidEditionYear("2024")).toBe(true);
      expect(isValidEditionYear("2025")).toBe(true);
      expect(isValidEditionYear("2026")).toBe(true);
      expect(isValidEditionYear("2027")).toBe(true);
    });

    it("returns false for invalid years", () => {
      expect(isValidEditionYear("2022")).toBe(false);
      expect(isValidEditionYear("2030")).toBe(false);
      expect(isValidEditionYear("invalid")).toBe(false);
    });
  });

  describe("isCFPOpen", () => {
    it("returns true when current date is within CFP period", () => {
      const testDate = new Date("2025-02-01T12:00:00+01:00");
      expect(isCFPOpen(edition2025, testDate)).toBe(true);
    });

    it("returns false when current date is before CFP start", () => {
      const testDate = new Date("2024-12-01T12:00:00+01:00");
      expect(isCFPOpen(edition2025, testDate)).toBe(false);
    });

    it("returns false at and after the exclusive CFP closing boundary", () => {
      expect(isCFPOpen(edition2025, new Date(edition2025.cfp.endDay.getTime() - 1))).toBe(true);
      expect(isCFPOpen(edition2025, edition2025.cfp.endDay)).toBe(false);
      const testDate = new Date("2025-04-01T12:00:00+01:00");
      expect(isCFPOpen(edition2025, testDate)).toBe(false);
    });
  });

  describe("areTicketsOnSale", () => {
    it("returns true when current date is within ticket sale period", () => {
      const testDate = new Date("2025-05-01T12:00:00+01:00");
      expect(areTicketsOnSale(edition2025, testDate)).toBe(true);
    });

    it("returns false when current date is before ticket sale start", () => {
      const testDate = new Date("2025-01-15T12:00:00+01:00");
      expect(areTicketsOnSale(edition2025, testDate)).toBe(false);
    });

    it("returns false when current date is after ticket sale end", () => {
      const testDate = new Date("2025-08-01T12:00:00+01:00");
      expect(areTicketsOnSale(edition2025, testDate)).toBe(false);
    });
  });

  describe("shouldShowSponsors", () => {
    it("returns true when current date is within sponsor visibility period", () => {
      const testDate = new Date("2025-06-01T12:00:00+01:00");
      expect(shouldShowSponsors(edition2025, testDate)).toBe(true);
    });

    it("returns false when current date is after sponsor visibility period", () => {
      const testDate = new Date("2025-08-01T12:00:00+01:00");
      expect(shouldShowSponsors(edition2025, testDate)).toBe(false);
    });
  });

  describe("Edition Config Properties", () => {
    it("2025 edition has correct sessionize URL", () => {
      expect(edition2025.sessionizeUrl).toBe("https://sessionize.com/api/v2/xhudniix");
    });

    it("2026 edition has sessionize URL configured", () => {
      expect(edition2026.sessionizeUrl).toBe("https://sessionize.com/api/v2/prcjw6ue/");
    });

    it("all editions have required social links", () => {
      const config = getEditionConfig("2025");
      expect(config.socialLinks.twitter).toBeDefined();
      expect(config.socialLinks.linkedin).toBeDefined();
    });

    it("edition dates are Date objects", () => {
      expect(edition2025.event.startDay).toBeInstanceOf(Date);
      expect(edition2025.event.endDay).toBeInstanceOf(Date);
      expect(edition2025.cfp.startDay).toBeInstanceOf(Date);
    });

    it("2026 edition includes Preply and JetBrains as regular sponsors", () => {
      expect(edition2026.sponsorsData.regular).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            name: "Preply",
            website: "https://preply.com/en/careers",
            image: "/assets/img/all-images/sponsors/preply.svg",
          }),
          expect.objectContaining({
            name: "JetBrains",
            website: "https://www.jetbrains.com",
            image: "/assets/img/all-images/sponsors/jetbrains.png",
          }),
        ])
      );
    });

    it("2026 edition includes Step4ward and Barcelona JUG as community sponsors", () => {
      expect(edition2026.sponsorsData.communities).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            name: "Step4ward",
            website: "https://bit.ly/step4wardhome",
            image: "/assets/img/all-images/sponsors/step.webp",
          }),
          expect.objectContaining({
            name: "Barcelona JUG",
            website: "https://www.meetup.com/barcelonajug/",
            image: "/assets/img/all-images/sponsors/bcn-jug.png",
          }),
        ])
      );
    });
  });

  describe("formatEventDateRange", () => {
    it("formats date range within same month correctly", () => {
      const startDate = new Date("2026-06-16");
      const endDate = new Date("2026-06-17");
      const formatted = formatEventDateRange(startDate, endDate);
      expect(formatted).toBe("16-17 June 2026");
    });

    it("formats date range across different months correctly", () => {
      const startDate = new Date("2026-06-28");
      const endDate = new Date("2026-07-01");
      const formatted = formatEventDateRange(startDate, endDate);
      expect(formatted).toBe("28 June - 1 July 2026");
    });

    it("formats single day event correctly", () => {
      const startDate = new Date("2026-06-16");
      const endDate = new Date("2026-06-16");
      const formatted = formatEventDateRange(startDate, endDate);
      expect(formatted).toBe("16-16 June 2026");
    });

    it("formats 2027 event range consistently in Europe/Madrid", () => {
      const formatted = formatEventDateRange(edition2027.event.startDay, edition2027.event.endDay);
      expect(formatted).toBe("6-7 July 2027");
    });

    it("unifies the six 2027 tracks and exclusive CFP closing boundary", () => {
      expect(edition2027.trackNumber).toBe(6);
      expect(edition2027.tracks).toBe(
        "Backend (Java & JVM) | Frontend (JavaScript, TypeScript, WASM) | AI Engineering | AI Product Building | Cloud (AWS, GCP, Azure) | Leadership"
      );
      expect(isCFPOpen(edition2027, new Date(edition2027.cfp.endDay.getTime() - 1))).toBe(true);
      expect(isCFPOpen(edition2027, edition2027.cfp.endDay)).toBe(false);
    });
  });
});
