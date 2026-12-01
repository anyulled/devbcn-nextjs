import { describe, expect, it } from "@jest/globals";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const runIgnoreBuildScript = (vercelEnvOverrides: Record<string, string | undefined>) => {
  return spawnSync("sh", ["scripts/vercel-ignore-build.sh"], {
    cwd: process.cwd(),
    env: {
      NODE_ENV: process.env.NODE_ENV,
      PATH: process.env.PATH,
      ...vercelEnvOverrides,
    },
    encoding: "utf8",
  });
};

describe("scripts/vercel-ignore-build.sh", () => {
  it("proceeds with production builds even without a PR or when authored by a bot", () => {
    const executionOutput = runIgnoreBuildScript({
      VERCEL_ENV: "production",
      VERCEL_GIT_COMMIT_REF: "main",
      VERCEL_GIT_COMMIT_AUTHOR_LOGIN: "dependabot[bot]",
    });

    expect(executionOutput.status).toBe(1);
    expect(executionOutput.stdout).toContain("Proceeding with production build");
  });

  it("proceeds with preview builds for feature branches in an open PR", () => {
    const executionOutput = runIgnoreBuildScript({
      VERCEL_ENV: "preview",
      VERCEL_GIT_PULL_REQUEST_ID: "513",
      VERCEL_GIT_COMMIT_REF: "codex/2027-edition-design",
      VERCEL_GIT_COMMIT_AUTHOR_LOGIN: "anyulled",
    });

    expect(executionOutput.status).toBe(1);
    expect(executionOutput.stdout).toContain("Proceeding with preview build for PR #513");
  });

  it("proceeds with preview builds for feat/* branches in an open PR", () => {
    const executionOutput = runIgnoreBuildScript({
      VERCEL_ENV: "preview",
      VERCEL_GIT_PULL_REQUEST_ID: "520",
      VERCEL_GIT_COMMIT_REF: "feat/new-page",
      VERCEL_GIT_COMMIT_AUTHOR_LOGIN: "anyulled",
    });

    expect(executionOutput.status).toBe(1);
    expect(executionOutput.stdout).toContain("Proceeding with preview build for PR #520");
  });

  it("skips preview builds for branch pushes without an open PR", () => {
    const executionOutput = runIgnoreBuildScript({
      VERCEL_ENV: "preview",
      VERCEL_GIT_PULL_REQUEST_ID: "",
      VERCEL_GIT_COMMIT_REF: "feat/wip",
      VERCEL_GIT_COMMIT_AUTHOR_LOGIN: "anyulled",
    });

    expect(executionOutput.status).toBe(0);
    expect(executionOutput.stdout).toContain("Skipping preview build: branch push is not associated with a pull request");
  });

  it.each(["dependabot/npm_and_yarn/eslint-123", "renovate/configure", "whitesource/configure", "scorecard"])(
    "skips preview builds for automated branch %s even with an open PR",
    (automatedBranch) => {
      const executionOutput = runIgnoreBuildScript({
        VERCEL_ENV: "preview",
        VERCEL_GIT_PULL_REQUEST_ID: "516",
        VERCEL_GIT_COMMIT_REF: automatedBranch,
        VERCEL_GIT_COMMIT_AUTHOR_LOGIN: "anyulled",
      });

      expect(executionOutput.status).toBe(0);
      expect(executionOutput.stdout).toContain(`Skipping preview build for automated branch: ${automatedBranch}`);
    }
  );

  it.each(["dependabot[bot]", "renovate[bot]", "github-actions[bot]"])(
    "skips preview builds for automated author %s on a non-bot branch in an open PR",
    (automatedAuthor) => {
      const executionOutput = runIgnoreBuildScript({
        VERCEL_ENV: "preview",
        VERCEL_GIT_PULL_REQUEST_ID: "518",
        VERCEL_GIT_COMMIT_REF: "chore/update-dependencies",
        VERCEL_GIT_COMMIT_AUTHOR_LOGIN: automatedAuthor,
      });

      expect(executionOutput.status).toBe(0);
      expect(executionOutput.stdout).toContain(`Skipping preview build for automated author: ${automatedAuthor}`);
    }
  );

  it("wires vercel.json ignoreCommand to scripts/vercel-ignore-build.sh", () => {
    const vercelConfigRaw = readFileSync(join(process.cwd(), "vercel.json"), "utf8");
    const parsedVercelConfig: unknown = JSON.parse(vercelConfigRaw);

    expect(parsedVercelConfig).toMatchObject({
      ignoreCommand: "sh scripts/vercel-ignore-build.sh",
    });
  });
});
