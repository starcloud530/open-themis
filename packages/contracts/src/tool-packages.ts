/**
 * Open-source harness tool package names (stable order).
 * Shared by `@themis/harness` (`knownToolPackages` / PACKAGES) and Settings validation.
 * `submit_reply` is always mounted and must not appear here.
 */
export const OPEN_TOOL_PACKAGES = ["templates", "kb", "escalate", "image2text"] as const;

export type OpenToolPackage = (typeof OPEN_TOOL_PACKAGES)[number];

/** Returns the open-source known tool package list (copy-safe readonly view). */
export function knownOpenToolPackages(): readonly OpenToolPackage[] {
  return OPEN_TOOL_PACKAGES;
}
