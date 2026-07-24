import { describe, expect, it } from "vitest";
import { createRepoUri, parseRepoUri, RepoUriError } from "./index.js";

describe("parseRepoUri", () => {
  it("treats omitted and explicit open actions as synonymous", () => {
    const remote = encodeURIComponent("https://github.com/acme/project.git");
    expect(parseRepoUri(`repo:?remote=${remote}`)).toEqual(
      parseRepoUri(`repo:open?remote=${remote}`),
    );
  });

  it("defaults the advisory remote name to origin", () => {
    expect(
      parseRepoUri(
        "repo:open?remote=https%3A%2F%2Fbitbucket.org%2Fteam%2Fproject.git",
      ).remoteName,
    ).toBe("origin");
  });

  it("preserves all supported advisory parameters", () => {
    expect(
      parseRepoUri(
        "repo:open?remote=git%40bitbucket.org%3Ateam%2Fproject.git&remote-name=bitbucket&branch=main&path=src%2Findex.ts&line=42",
      ),
    ).toMatchObject({
      action: "open",
      remoteName: "bitbucket",
      branch: "main",
      path: "src/index.ts",
      line: 42,
    });
  });

  it.each([
    "repo://open?remote=https%3A%2F%2Fexample.com%2Fa.git",
    "repo:clone?remote=https%3A%2F%2Fexample.com%2Fa.git",
    "repo:open?remote=https%3A%2F%2Fuser%3Asecret%40example.com%2Fa.git",
    "repo:open?remote=https%3A%2F%2Fexample.com%2Fa.git&path=..%2Fsecret",
    "repo:open?remote=https%3A%2F%2Fexample.com%2Fa.git&line=1",
    "repo:open?remote=https%3A%2F%2Fexample.com%2Fa.git&branch=main&tag=v1",
  ])("rejects unsafe or ambiguous input: %s", (uri) => {
    expect(() => parseRepoUri(uri)).toThrow(RepoUriError);
  });
});

describe("createRepoUri", () => {
  it("generates an explicit canonical URI", () => {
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
