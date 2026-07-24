import { describe, expect, it } from "vitest";
import { createRepoUri, parseRepoUri, RepoUriError } from "./index.js";

describe("parseRepoUri", () => {
  it("treats omitted and explicit open endpoint actions as synonymous", () => {
    const remote = encodeURIComponent("https://github.com/acme/project.git");
    expect(parseRepoUri(`repo:?remote=${remote}`)).toEqual(
      parseRepoUri(`repo:open?remote=${remote}`),
    );
  });

  it("parses a transport-neutral hierarchical locator", () => {
    expect(
      parseRepoUri(
        "repo://GitHub.com/acme/project.git?vcs=git&client=smartgit",
      ),
    ).toMatchObject({
      action: "open",
      locator: {
        host: "github.com",
        path: "acme/project.git",
      },
      vcs: "git",
      client: "smartgit",
      remoteName: "origin",
    });
  });

  it("allows an explicit endpoint alongside a locator", () => {
    expect(
      parseRepoUri(
        "repo://example.com/team/project?remote=svn%2Bssh%3A%2F%2Fexample.com%2Fteam%2Fproject&vcs=svn",
      ).remote,
    ).toBe("svn+ssh://example.com/team/project");
  });

  it("defaults the advisory remote name to origin", () => {
    expect(
      parseRepoUri(
        "repo:open?remote=https%3A%2F%2Fbitbucket.org%2Fteam%2Fproject.git",
      ).remoteName,
    ).toBe("origin");
  });

  it("preserves supported advisory parameters", () => {
    expect(
      parseRepoUri(
        "repo:open?remote=git%40bitbucket.org%3Ateam%2Fproject.git&remote-name=bitbucket&vcs=git&client=vscode-copilot&branch=main&path=src%2Findex.ts&line=42",
      ),
    ).toMatchObject({
      action: "open",
      remoteName: "bitbucket",
      vcs: "git",
      client: "vscode-copilot",
      branch: "main",
      path: "src/index.ts",
      line: 42,
    });
  });

  it("retains safe unknown parameters without interpreting them", () => {
    expect(
      parseRepoUri(
        "repo://example.com/team/project?client=smartgit&client.smartgit.view=log&future=value-a&future=value-b",
      ).extensions,
    ).toEqual([
      { name: "client.smartgit.view", values: ["log"] },
      { name: "future", values: ["value-a", "value-b"] },
    ]);
  });

  it.each([
    "repo://user:secret@example.com/a.git",
    "repo://example.com/",
    "repo://example.com/team/../secret",
    "repo:clone?remote=https%3A%2F%2Fexample.com%2Fa.git",
    "repo:open?remote=https%3A%2F%2Fuser%3Asecret%40example.com%2Fa.git",
    "repo:open?remote=file%3A%2F%2FC%3A%2Fsecret",
    "repo:open?remote=https%3A%2F%2Fexample.com%2Fa.git&path=..%2Fsecret",
    "repo:open?remote=https%3A%2F%2Fexample.com%2Fa.git&line=1",
    "repo:open?remote=https%3A%2F%2Fexample.com%2Fa.git&branch=main&tag=v1",
    "repo://example.com/team/project?client=SmartGit",
  ])("rejects unsafe or ambiguous input: %s", (uri) => {
    expect(() => parseRepoUri(uri)).toThrow(RepoUriError);
  });
});

describe("createRepoUri", () => {
  it("generates a hierarchical transport-neutral locator", () => {
    expect(
      createRepoUri({
        locator: {
          host: "github.com",
          path: "acme/project.git",
        },
        vcs: "git",
        client: "smartgit",
      }),
    ).toBe("repo://github.com/acme/project.git?vcs=git&client=smartgit");
  });

  it("continues to generate the explicit endpoint form", () => {
    expect(
      createRepoUri({
        remote: "https://github.com/acme/project.git",
        remoteName: "github",
      }),
    ).toBe(
      "repo:open?remote=https%3A%2F%2Fgithub.com%2Facme%2Fproject.git&remote-name=github",
    );
  });
});
