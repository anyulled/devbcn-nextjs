import { describe, expect, it } from "@jest/globals";

import { getBufferTagForSlot, getStyleExamplesForSlot, groupEditorialStyleExamples } from "@/lib/social-planner/editorial-theme-routing";

describe("editorial theme routing", () => {
  it("routes general filler tags and examples through the slot's deterministic theme", () => {
    const tags = { general: "tag-general", features: "tag-features" };
    const examples = groupEditorialStyleExamples([
      { network: "linkedin", post_category: "general", editorial_theme: null, content: "General example" },
      { network: "linkedin", post_category: "general", editorial_theme: "features", content: "Features example" },
    ]);
    const facts = { editorialTheme: "features" };

    expect(getBufferTagForSlot(tags, "general", facts)).toBe("tag-features");
    expect(getStyleExamplesForSlot(examples, "general", facts)).toEqual([{ network: "linkedin", content: "Features example" }]);
  });

  it("falls back to category tags and examples for legacy slots or missing theme history", () => {
    const tags = { general: "tag-general", features: "tag-features" };
    const examples = groupEditorialStyleExamples([{ network: "linkedin", post_category: "general", editorial_theme: null, content: "General example" }]);

    expect(getBufferTagForSlot(tags, "general", {})).toBe("tag-general");
    expect(getStyleExamplesForSlot(examples, "general", { editorialTheme: "talk_quality" })).toEqual([{ network: "linkedin", content: "General example" }]);
  });
});
