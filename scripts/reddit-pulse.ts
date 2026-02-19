#!/usr/bin/env tsx
/**
 * CLI to run full Reddit Pulse pipeline.
 * Usage: npm run reddit-pulse
 * Env: OPENAI_API_KEY (required for summary), BRAVE_SEARCH_API_KEY (optional, for external sources)
 */

import "dotenv/config";

// Vid corporate proxy (SELF_SIGNED_CERT_IN_CHAIN): inaktivera TLS-verifiering
const insecure = process.env.REDDIT_INSECURE_SSL === "1" || process.env.REDDIT_INSECURE_SSL === "true";
if (insecure) {
  process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";
  console.log("REDDIT_INSECURE_SSL: TLS verification disabled\n");
}

import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { runRedditPulsePipeline } from "../src/reddit-pulse/index.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const dataDir = join(__dirname, "..", "data");
const outPath = join(dataDir, "reddit-pulse.json");

async function main() {
  console.log("Reddit Pulse — full pipeline...\n");
  const result = await runRedditPulsePipeline(true);
  mkdirSync(dataDir, { recursive: true });
  const { _stats, ...toWrite } = result as typeof result & { _stats?: { threadsFetched: number; topicsExtracted: number } };
  writeFileSync(outPath, JSON.stringify(toWrite, null, 2), "utf-8");
  console.log(`Wrote ${outPath}`);
  if (_stats) {
    console.log(`\nFetched: ${_stats.threadsFetched} Reddit threads → ${_stats.topicsExtracted} topics (3 threads each)`);
  }
  const para = result.summaryParagraph ?? (result as { pulseParagraph?: string }).pulseParagraph ?? "";
  console.log(`Summary: ${para.slice(0, 100)}...`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
