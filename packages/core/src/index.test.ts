import { describe, expect, it } from "vitest";
import {
  connectionCandidates,
  findMatchingRepositories,
  normalizeRemote,
  normalizeRepositoryLocator,
  remotesMatch,
  suggestedRepositoryName,
} from "./index.js";

describe("repository identity normalization", () => {
  it.each([
    "https://github.com/acme/project.git",
    "ssh://git@github.com/acme/project.git",
    "git@github.com:acme/project.git",
    "git://github.com/acme/project.git",
  ])("normalizes %s to one identity", (remote) => {
    expect(normalizeRemote(remote).identity).toBe("github.com/acme/project");
  });

  it("normalizes a transport-neutral locator to the same identity", () => {
    expect(
      normalizeRepositoryLocator({
        host: "GitHub.com",
        path: "Acme/Project.git",
      }).identity,
    ).toBe("github.com/acme/project");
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

describe("connection candidates", () => {
  it("uses the user's preferred order for a known Git provider", () => {
    expect(
      connectionCandidates(
        { host: "github.com", path: "acme/project.git" },
        { vcs: "git", preferredTransports: ["https", "ssh"] },
      ),
    ).toEqual([
      {
        transport: "https",
        endpoint: "https://github.com/acme/project.git",
      },
      { transport: "ssh", endpoint: "git@github.com:acme/project.git" },
    ]);
  });

  it("does not invent generic SSH details for an unknown host", () => {
    expect(
      connectionCandidates({
        host: "code.example.com",
        path: "acme/project",
      }),
    ).toEqual([
      {
        transport: "https",
        endpoint: "https://code.example.com/acme/project",
      },
    ]);
  });

  it("requires a future VCS adapter for non-Git acquisition", () => {
    expect(
      connectionCandidates(
        { host: "hg.example.com", path: "acme/project" },
        { vcs: "hg" },
      ),
    ).toEqual([]);
  });
});

describe("repository matching", () => {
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

  it("returns every local clone matching an endpoint", () => {
    expect(
      findMatchingRepositories(
        "git://github.com/acme/project.git",
        repositories,
      ),
    ).toHaveLength(2);
  });

  it("returns every local clone matching a neutral locator", () => {
    expect(
      findMatchingRepositories(
        { host: "github.com", path: "acme/project" },
        repositories,
      ),
    ).toHaveLength(2);
  });

  it("derives a display folder name from either form", () => {
    expect(suggestedRepositoryName("https://example.com/team/widget.git")).toBe(
      "widget",
    );
    expect(
      suggestedRepositoryName({
        host: "example.com",
        path: "team/widget.git",
      }),
    ).toBe("widget");
  });
});
