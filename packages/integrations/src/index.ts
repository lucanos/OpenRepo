export type DesktopPlatform = "windows" | "macos" | "linux";

export interface ApplicationIntegration {
  id: string;
  name: string;
  capabilities: readonly ["open-repository"];
  executableCandidates: Record<DesktopPlatform, readonly string[]>;
  launchArguments(repositoryPath: string): string[];
}

export interface ClientDescriptor {
  id: string;
  name: string;
  fallbacks: readonly string[];
}

export interface ClientResolution {
  requested?: string;
  selected?: string;
  usedFallback: boolean;
}

export const clientRegistry: readonly ClientDescriptor[] = [
  { id: "smartgit", name: "SmartGit", fallbacks: [] },
  { id: "github-desktop", name: "GitHub Desktop", fallbacks: [] },
  { id: "gitkraken", name: "GitKraken", fallbacks: [] },
  { id: "tower", name: "Tower", fallbacks: [] },
  { id: "vscode", name: "Visual Studio Code", fallbacks: [] },
  { id: "copilot", name: "GitHub Copilot", fallbacks: [] },
  {
    id: "vscode-copilot",
    name: "GitHub Copilot in Visual Studio Code",
    fallbacks: ["copilot", "vscode"],
  },
];

export function resolveClientPreference(
  requested: string | undefined,
  available: readonly string[],
  defaultClient: string | undefined,
): ClientResolution {
  const availableSet = new Set(available);
  if (requested && availableSet.has(requested)) {
    return { requested, selected: requested, usedFallback: false };
  }

  if (requested) {
    const descriptor = clientRegistry.find((client) => client.id === requested);
    const fallback = descriptor?.fallbacks.find((client) =>
      availableSet.has(client),
    );
    if (fallback) {
      return { requested, selected: fallback, usedFallback: true };
    }
  }

  if (defaultClient && availableSet.has(defaultClient)) {
    return {
      ...(requested ? { requested } : {}),
      selected: defaultClient,
      usedFallback: Boolean(requested),
    };
  }
  return {
    ...(requested ? { requested } : {}),
    usedFallback: false,
  };
}

export const smartGitIntegration: ApplicationIntegration = {
  id: "smartgit",
  name: "SmartGit",
  capabilities: ["open-repository"],
  executableCandidates: {
    windows: [
      "C:\\Program Files\\SmartGit\\bin\\smartgit.exe",
      "C:\\Program Files (x86)\\SmartGit\\bin\\smartgit.exe",
      "smartgit.exe",
    ],
    macos: ["/Applications/SmartGit.app/Contents/MacOS/SmartGit", "smartgit"],
    linux: ["/usr/local/bin/smartgit", "/usr/bin/smartgit", "smartgit"],
  },
  launchArguments(repositoryPath: string): string[] {
    return [repositoryPath];
  },
};

export function smartGitLaunchPlan(
  executable: string,
  repositoryPath: string,
): { executable: string; args: string[] } {
  if (!executable.trim() || !repositoryPath.trim()) {
    throw new Error("Executable and repository path are required.");
  }
  return {
    executable,
    args: smartGitIntegration.launchArguments(repositoryPath),
  };
}
