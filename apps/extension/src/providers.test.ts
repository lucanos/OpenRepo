import { describe, expect, it, vi } from "vitest";
import { providerContextForUrl } from "./providers.js";

describe("provider adapters", () => {
  it("extracts a GitHub repository from nested repository pages", () => {
    expect(
      providerContextForUrl(
        new URL("https://github.com/acme/widget/blob/main/README.md"),
      ),
    ).toEqual({
      provider: "github",
      locator: {
        host: "github.com",
        path: "acme/widget.git",
      },
      remote: "https://github.com/acme/widget.git",
      remoteName: "github",
      owner: "acme",
      repository: "widget",
    });
  });

  it("extracts a Bitbucket repository", () => {
    expect(
      providerContextForUrl(
        new URL("https://bitbucket.org/acme/widget/src/main/"),
      ),
    ).toMatchObject({
      provider: "bitbucket",
      locator: {
        host: "bitbucket.org",
        path: "acme/widget.git",
      },
      remote: "https://bitbucket.org/acme/widget.git",
      remoteName: "bitbucket",
    });
  });

  it("does not require an anonymous reachability check", () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    try {
      expect(
        providerContextForUrl(
          new URL("https://github.com/private-company/private-repository"),
        ),
      ).toMatchObject({
        remote: "https://github.com/private-company/private-repository.git",
      });
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("ignores unsupported hosts and non-repository pages", () => {
    expect(
      providerContextForUrl(new URL("https://example.com/acme/widget")),
    ).toBeNull();
    expect(
      providerContextForUrl(new URL("https://github.com/settings/profile")),
    ).toBeNull();
  });
});
