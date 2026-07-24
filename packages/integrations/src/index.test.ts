import { describe, expect, it } from "vitest";
import { smartGitLaunchPlan } from "./index.js";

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
