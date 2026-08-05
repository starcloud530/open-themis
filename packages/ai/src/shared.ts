export type FetchImpl = (input: string, init?: RequestInit) => Promise<Response>;

export interface ClientOptions {
  fetchImpl?: FetchImpl;
  retries?: number;
  timeoutMs?: number;
  baseUrl?: string;
  apiKey?: string;
}

export function endpoint(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/+$/, "")}${path}`;
}

export function resolveCredential(
  configValue: string,
  optionValue: string | undefined,
  envKeys: string[],
  fallback = "",
): string {
  if (optionValue) return optionValue;
  if (configValue) return configValue;
  for (const key of envKeys) {
    const value = process.env[key];
    if (value) return value;
  }
  return fallback;
}
