#!/usr/bin/env node
/**
 * Product quick start: seed G-themis, then one real CLI turn.
 * Requires BYO LLM + embedding — Themis is a framework, not a model host.
 * CLI `--mock` is for CI / contributor gates only; not this script.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function readProvider(block, yaml) {
  const start = yaml.search(new RegExp(`^${block}:`, "m"));
  if (start < 0) return null;
  const rest = yaml.slice(start);
  const next = rest.slice(1).search(/^\w+:/m);
  const section = next >= 0 ? rest.slice(0, next + 1) : rest;
  const m = section.match(/^\s*provider:\s*["']?(\w+)/m);
  return m?.[1] ?? null;
}

function printConfigHelp(reason) {
  console.error(`pnpm demo aborted: ${reason}

Themis is a framework — local quick start uses YOUR OpenAI-compatible model endpoint
(same as other agent frameworks). We do not ship a demo LLM or fake embeddings.

  cp config.example.yaml config.local.yaml
  # set at least:
  #   llm.provider: openai          # or oneapi / ollama / anthropic
  #   llm.base_url / llm.api_key / llm.model
  #   embedding.provider: openai    # same endpoint family is fine
  #   embedding.model + dimension   # must match the embedding model

Then:
  pnpm demo

CI / contributor mechanism gate (not product try-it):
  pnpm eval:p0 --deps mock --allow-known-failures
`);
}

function assertByoModels() {
  const localPath = join(root, "config.local.yaml");
  const envKey = process.env.THEMIS_LLM_API_KEY?.trim();
  const envBase = process.env.THEMIS_LLM_BASE_URL?.trim();

  if (!existsSync(localPath) && !envKey && !envBase) {
    printConfigHelp("missing config.local.yaml (and no THEMIS_LLM_* env)");
    process.exit(1);
  }

  let llmProvider = "mock";
  let embedProvider = "mock";
  if (existsSync(localPath)) {
    const yaml = readFileSync(localPath, "utf8");
    llmProvider = readProvider("llm", yaml) ?? llmProvider;
    embedProvider = readProvider("embedding", yaml) ?? embedProvider;
  }
  // Env overrides typically mean a real OpenAI-compatible endpoint is in use
  if (envKey || envBase) {
    llmProvider = process.env.THEMIS_LLM_PROVIDER?.trim() || (llmProvider === "mock" ? "openai" : llmProvider);
  }
  if (process.env.THEMIS_EMBED_API_KEY || process.env.THEMIS_EMBED_BASE_URL) {
    embedProvider =
      process.env.THEMIS_EMBED_PROVIDER?.trim() || (embedProvider === "mock" ? "openai" : embedProvider);
  }

  if (llmProvider === "mock") {
    printConfigHelp("llm.provider is still mock — set a real OpenAI-compatible provider");
    process.exit(1);
  }
  if (embedProvider === "mock") {
    printConfigHelp(
      "embedding.provider is still mock — set openai or byteplus (api_key may fall back to llm.api_key)",
    );
    process.exit(1);
  }
}

const setup = spawnSync(process.execPath, [join(root, "scripts/demo-setup.mjs")], {
  cwd: root,
  stdio: "inherit",
});
if (setup.status !== 0) process.exit(setup.status ?? 1);

assertByoModels();

const cli = spawnSync(
  "pnpm",
  [
    "--filter",
    "@themis/cli",
    "start",
    "--",
    "--group",
    "G-themis",
    "--message",
    "How do I get started with Themis?",
  ],
  { cwd: root, stdio: "inherit", shell: process.platform === "win32" },
);
process.exit(cli.status ?? 1);
