/**
 * Filesystem cache for Reddit data (avoids rate limits).
 */

import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import type { RedditPost } from "./types.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const cacheDir = join(__dirname, "..", "..", "data", "reddit-cache");
const cacheFile = join(cacheDir, "posts.json");

export interface CacheEntry {
  posts: RedditPost[];
  fetchedAt: string; // ISO
}

function ensureCacheDir(): void {
  mkdirSync(cacheDir, { recursive: true });
}

export function readCache(ttlMinutes: number): RedditPost[] | null {
  if (!existsSync(cacheFile)) return null;
  try {
    const raw = readFileSync(cacheFile, "utf-8");
    const entry = JSON.parse(raw) as CacheEntry;
    const ageMs = Date.now() - new Date(entry.fetchedAt).getTime();
    if (ageMs > ttlMinutes * 60 * 1000) return null;
    return entry.posts;
  } catch {
    return null;
  }
}

export function writeCache(posts: RedditPost[]): void {
  ensureCacheDir();
  const entry: CacheEntry = {
    posts,
    fetchedAt: new Date().toISOString(),
  };
  writeFileSync(cacheFile, JSON.stringify(entry, null, 2), "utf-8");
}
