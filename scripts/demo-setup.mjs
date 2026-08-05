#!/usr/bin/env node
/**
 * Copy dogfooding demo assets into gitignored assets/.
 * Idempotent: skips if assets/G-themis already exists unless --force.
 */
import { cpSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = join(root, "examples", "G-themis");
const dest = join(root, "assets", "G-themis");
const force = process.argv.includes("--force");

if (!existsSync(src)) {
  console.error("missing examples/G-themis — cannot seed demo assets");
  process.exit(1);
}

if (existsSync(dest) && !force) {
  console.log(`assets/G-themis already present (pass --force to overwrite)`);
  process.exit(0);
}

mkdirSync(join(root, "assets"), { recursive: true });
cpSync(src, dest, { recursive: true, force: true });
console.log("seeded assets/G-themis from examples/G-themis");
console.log('next: configure config.local.yaml (llm + embedding), then pnpm demo');
