/**
 * Filesystem cache for article search results (avoids rate limits).
 */

import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import type { Article } from "./types.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const cacheDir = join(__dirname, "..", "..", "data", "search-cache");
const TTL_MINUTES = 60;

function hashQuery(query: string): string {
  let h = 0;
  for (let i = 0; i < query.length; i++) {
    h = ((h << 5) - h + query.charCodeAt(i)) | 0;
  }
  return Math.abs(h).toString(36) + query.slice(0, 20).replace(/\W/g, "").slice(0, 10);
}

function cachePath(query: string): string {
  return join(cacheDir, `${hashQuery(query)}.json`);
}

export interface SearchCacheEntry {
  articles: Article[];
  fetchedAt: string;
}

function ensureCacheDir(): void {
  mkdirSync(cacheDir, { recursive: true });
}

export function readSearchCache(query: string): Article[] | null {
  const path = cachePath(query);
  if (!existsSync(path)) return null;
  try {
    const raw = readFileSync(path, "utf-8");
    const entry = JSON.parse(raw) as SearchCacheEntry;
    const ageMs = Date.now() - new Date(entry.fetchedAt).getTime();
    if (ageMs > TTL_MINUTES * 60 * 1000) return null;
    return entry.articles;
  } catch {
    return null;
  }
}

export function writeSearchCache(query: string, articles: Article[]): void {
  ensureCacheDir();
  const entry: SearchCacheEntry = {
    articles,
    fetchedAt: new Date().toISOString(),
  };
  writeFileSync(cachePath(query), JSON.stringify(entry, null, 2), "utf-8");
}
