export type DesktopPlatform = "windows" | "macos" | "linux";

export interface ApplicationIntegration {
  id: string;
  name: string;
  capabilities: readonly ["open-repository"];
  executableCandidates: Record<DesktopPlatform, readonly string[]>;
  launchArguments(repositoryPath: string): string[];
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
