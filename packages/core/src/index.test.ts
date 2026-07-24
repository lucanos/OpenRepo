import { describe, expect, it } from "vitest";
import {
  findMatchingRepositories,
  normalizeRemote,
  remotesMatch,
  suggestedRepositoryName,
} from "./index.js";

describe("normalizeRemote", () => {
  it.each([
    "https://github.com/acme/project.git",
    "ssh://git@github.com/acme/project.git",
    "git@github.com:acme/project.git",
    "git://github.com/acme/project.git",
  ])("normalizes %s to one identity", (remote) => {
    expect(normalizeRemote(remote).identity).toBe("github.com/acme/project");
  });

  it("normalizes host and tolerates provider path casing for matching", () => {
    expect(
      remotesMatch(
        "https://GITHUB.com/Acme/Project.git",
        "git@github.com:acme/project.git",
      ),
    ).toBe(true);
  });
});

describe("repository matching", () => {
  it("returns every local clone with a matching remote", () => {
    const repositories = [
      {
        path: "C:/src/one",
        remotes: [{ name: "origin", url: "git@github.com:acme/project.git" }],
      },
      {
        path: "C:/src/two",
        remotes: [
          {
            name: "upstream",
            url: "https://github.com/acme/project.git",
          },
        ],
      },
      {
        path: "C:/src/other",
        remotes: [{ name: "origin", url: "https://github.com/acme/other" }],
      },
    ];
    expect(
      findMatchingRepositories(
        "git://github.com/acme/project.git",
        repositories,
      ),
    ).toHaveLength(2);
  });

  it("derives a safe display folder name", () => {
    expect(suggestedRepositoryName("https://example.com/team/widget.git")).toBe(
      "widget",
    );
  });
});
