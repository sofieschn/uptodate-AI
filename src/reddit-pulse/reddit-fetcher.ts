/**
 * Reddit ingestion — fetches top + hot posts from configured subreddits.
 * Uses Reddit JSON API with proper User-Agent. Caches to avoid rate limits.
 * Set REDDIT_INSECURE_SSL=1 to allow self-signed certs (e.g. corporate proxy).
 */

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { RedditPost } from "./types.js";
import { readCache, writeCache } from "./reddit-cache.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

const USER_AGENT = "UpToDateAI:reddit-pulse:v0.1 (by /u/uptodate-ai; local dev)";
const REDDIT_BASE = "https://www.reddit.com";
const REQUEST_DELAY_MS = 2500; // Reddit allows ~10/min without OAuth; be conservative

interface RedditPulseConfig {
  subreddits: string[];
  timeWindowDays: number;
  postsPerListing: number;
  cacheTTLMinutes: number;
}

function loadConfig(): RedditPulseConfig {
  const path = join(__dirname, "..", "..", "config", "reddit-pulse.json");
  const raw = readFileSync(path, "utf-8");
  return JSON.parse(raw) as RedditPulseConfig;
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function toRedditPost(child: RedditListingChild): RedditPost {
  const data = child.data;
  const selftext = typeof data.selftext === "string" ? data.selftext.slice(0, 500) : "";
  return {
    id: data.id,
    title: data.title ?? "",
    url: data.url ?? "",
    permalink: data.permalink ? `https://www.reddit.com${data.permalink}` : "",
    subreddit: data.subreddit ?? "",
    score: data.score ?? 0,
    num_comments: data.num_comments ?? 0,
    created_utc: data.created_utc ?? 0,
    selftext,
  };
}

interface RedditListingChild {
  kind: string;
  data: {
    id: string;
    title?: string;
    url?: string;
    permalink?: string;
    subreddit?: string;
    score?: number;
    num_comments?: number;
    created_utc?: number;
    selftext?: string;
  };
}

async function fetchListing(subreddit: string, sort: "top" | "hot", limit: number): Promise<RedditPost[]> {
  const url = sort === "top"
    ? `${REDDIT_BASE}/r/${subreddit}/top.json?t=week&limit=${limit}`
    : `${REDDIT_BASE}/r/${subreddit}/hot.json?limit=${limit}`;

  const res = await fetch(url, { headers: { "User-Agent": USER_AGENT } });
  if (!res.ok) throw new Error(`Reddit API ${res.status} for r/${subreddit}/${sort}`);
  const body = await res.text();
  const json = JSON.parse(body) as { data?: { children?: RedditListingChild[] }; error?: number };
  if (json.error) throw new Error(`Reddit API ${json.error} for r/${subreddit}/${sort}`);
  const children = json.data?.children ?? [];
  return children.map(toRedditPost);
}

/**
 * Fetch Reddit posts from configured subreddits (top of week + hot).
 * Uses cache when valid; otherwise fetches with rate-limited requests.
 */
export async function fetchRedditPosts(useCache = true): Promise<RedditPost[]> {
  const config = loadConfig();

  if (useCache) {
    const cached = readCache(config.cacheTTLMinutes);
    if (cached && cached.length > 0) return cached;
  }

  const seen = new Set<string>();
  const all: RedditPost[] = [];

  for (const sub of config.subreddits) {
    try {
      for (const sort of ["top", "hot"] as const) {
        const posts = await fetchListing(sub, sort, config.postsPerListing);
        for (const p of posts) {
          if (!seen.has(p.id)) {
            seen.add(p.id);
            all.push(p);
          }
        }
        await sleep(REQUEST_DELAY_MS);
      }
    } catch (err) {
      console.warn(`Reddit fetch failed for r/${sub}:`, err);
    }
  }

  const cutoff = Date.now() / 1000 - config.timeWindowDays * 86400;
  const filtered = all.filter((p) => p.created_utc >= cutoff);
  filtered.sort((a, b) => b.score - a.score);

  writeCache(filtered);
  return filtered;
}
