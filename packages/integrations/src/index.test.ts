import { describe, expect, it } from "vitest";
import { resolveClientPreference, smartGitLaunchPlan } from "./index.js";

describe("SmartGit integration", () => {
  it("uses an argument array and preserves spaces as one path argument", () => {
    expect(
      smartGitLaunchPlan(
        "C:\\Program Files\\SmartGit\\bin\\smartgit.exe",
        "C:\\Work Projects\\widget",
      ),
    ).toEqual({
      executable: "C:\\Program Files\\SmartGit\\bin\\smartgit.exe",
      args: ["C:\\Work Projects\\widget"],
    });
  });
});

describe("client preference resolution", () => {
  it("uses explicit registered fallbacks for compound client slugs", () => {
    expect(
      resolveClientPreference(
        "vscode-copilot",
        ["vscode", "smartgit"],
        "smartgit",
      ),
    ).toEqual({
      requested: "vscode-copilot",
      selected: "vscode",
      usedFallback: true,
    });
  });

  it("does not infer fallbacks by splitting a hyphenated slug", () => {
    expect(
      resolveClientPreference(
        "github-desktop",
        ["github", "desktop", "smartgit"],
        "smartgit",
      ),
    ).toEqual({
      requested: "github-desktop",
      selected: "smartgit",
      usedFallback: true,
    });
  });

  it("silently selects the default when no preference was supplied", () => {
    expect(
      resolveClientPreference(undefined, ["smartgit"], "smartgit"),
    ).toEqual({
      selected: "smartgit",
      usedFallback: false,
    });
  });
});
