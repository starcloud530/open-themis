import { mkdir, readFile, writeFile, appendFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { homedir } from "node:os";
import type { MetisEvent } from "@themis/metis-protocol";

const DEFAULT_SESSIONS_DIR = join(homedir(), ".metis", "sessions");

export function getSessionsDir(): string {
  return process.env.METIS_SESSIONS_DIR ?? DEFAULT_SESSIONS_DIR;
}

export function sessionPath(sessionId: string): string {
  return join(getSessionsDir(), sessionId);
}

export function eventsLogPath(sessionId: string): string {
  return join(sessionPath(sessionId), "events.ndjson");
}

export async function ensureSessionDir(sessionId: string): Promise<string> {
  const dir = sessionPath(sessionId);
  await mkdir(dir, { recursive: true });
  return dir;
}

export async function appendEvent(sessionId: string, event: MetisEvent): Promise<void> {
  await ensureSessionDir(sessionId);
  await appendFile(eventsLogPath(sessionId), `${JSON.stringify(event)}\n`, "utf8");
}

export async function readEvents(sessionId: string): Promise<MetisEvent[]> {
  try {
    const raw = await readFile(eventsLogPath(sessionId), "utf8");
    return raw
      .split("\n")
      .filter((line) => line.trim())
      .map((line) => JSON.parse(line) as MetisEvent);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw err;
  }
}

export async function listSessions(): Promise<string[]> {
  try {
    const entries = await readdir(getSessionsDir(), { withFileTypes: true });
    return entries.filter((e) => e.isDirectory()).map((e) => e.name);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw err;
  }
}

export async function writeMeta(sessionId: string, meta: Record<string, unknown>): Promise<void> {
  await ensureSessionDir(sessionId);
  await writeFile(join(sessionPath(sessionId), "meta.json"), JSON.stringify(meta, null, 2), "utf8");
}

export async function readMeta(sessionId: string): Promise<Record<string, unknown> | null> {
  try {
    const raw = await readFile(join(sessionPath(sessionId), "meta.json"), "utf8");
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export function createSessionId(): string {
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 8);
  return `ses_${ts}_${rand}`;
}

export function createEventId(seq: number): string {
  return `evt_${String(seq).padStart(6, "0")}`;
}
