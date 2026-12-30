import { describe, expect, it } from "@jest/globals";

import { getContactDefaults, parseQuotaOverride } from "@/lib/shared/admin-sponsor-form";
import type { AdminSponsorRecord } from "@/lib/admin/sponsors";

describe("getContactDefaults", () => {
  it("drops contacts without an email and trims stored values", () => {
    const contacts: AdminSponsorRecord["contacts"] = [
      {
        email: "  anyul+jetbrains@devbcn.com  ",
        name: " anyul ",
      },
      {
        email: null,
        name: "ignored",
      },
    ];

    expect(getContactDefaults(contacts)).toEqual([
      {
        email: "anyul+jetbrains@devbcn.com",
        name: "anyul",
      },
    ]);
  });
});

describe("parseQuotaOverride", () => {
  it("keeps an untouched or empty override unset while accepting zero", () => {
    expect(parseQuotaOverride(null)).toBeNull();
    expect(parseQuotaOverride(undefined)).toBeNull();
    expect(parseQuotaOverride("")).toBeNull();
    expect(parseQuotaOverride("0")).toBe(0);
  });
});
