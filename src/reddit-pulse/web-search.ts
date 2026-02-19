/**
 * Curated article search per topic — allowlisted sources, configurable day window.
 */

import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import type { Article, Topic } from "./types.js";
import { readSearchCache, writeSearchCache } from "./search-cache.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

export interface SearchResult {
  title: string;
  url: string;
  publisher?: string;
  published_at?: string;
  snippet?: string;
}

export interface SearchProvider {
  search(query: string, limit?: number): Promise<SearchResult[]>;
}

/** Allowlisted sources: primary (blogs) + reputable tech news. */
export const CURATED_DOMAINS = new Set([
  "openai.com",
  "anthropic.com",
  "deepmind.google",
  "ai.meta.com",
  "blog.google",
  "microsoft.com",
  "huggingface.co",
  "arxiv.org",
  "github.com",
  "techcrunch.com",
  "theverge.com",
  "arstechnica.com",
]);

function loadArticleDaysWindow(): number {
  try {
    const path = join(__dirname, "..", "..", "config", "reddit-pulse.json");
    const raw = readFileSync(path, "utf-8");
    const cfg = JSON.parse(raw) as { articleDaysWindow?: number };
    return cfg.articleDaysWindow ?? 14;
  } catch {
    return 14;
  }
}

/**
 * Parse Brave "age" string to days ago. Returns null if unparseable.
 * Examples: "2 days ago", "1 week ago", "20240115", "Jan 15, 2024"
 */
function parseAgeToDays(age: string | undefined): number | null {
  if (!age || typeof age !== "string") return null;
  const s = age.trim().toLowerCase();
  const dayMatch = s.match(/^(\d+)\s*day/);
  if (dayMatch) return Number(dayMatch[1]);
  const weekMatch = s.match(/^(\d+)\s*week/);
  if (weekMatch) return Number(weekMatch[1]) * 7;
  const monthMatch = s.match(/^(\d+)\s*month/);
  if (monthMatch) return Number(monthMatch[1]) * 30;
  const yearMatch = s.match(/^(\d+)\s*year/);
  if (yearMatch) return Number(yearMatch[1]) * 365;
  const isoMatch = s.match(/^(\d{4})-?(\d{2})-?(\d{2})/);
  if (isoMatch) {
    const t = new Date(Number(isoMatch[1]), Number(isoMatch[2]) - 1, Number(isoMatch[3])).getTime();
    return Math.floor((Date.now() - t) / 86400000);
  }
  const compactMatch = s.match(/^(\d{8})$/);
  if (compactMatch) {
    const y = Number(compactMatch[1].slice(0, 4));
    const m = Number(compactMatch[1].slice(4, 6)) - 1;
    const d = Number(compactMatch[1].slice(6, 8));
    const t = new Date(y, m, d).getTime();
    return Math.floor((Date.now() - t) / 86400000);
  }
  return null;
}

function toArticle(r: SearchResult): Article {
  return {
    title: r.title,
    publisher: r.publisher ?? new URL(r.url).hostname.replace(/^www\./, ""),
    url: r.url,
    published_at: r.published_at,
    snippet: r.snippet,
  };
}

/** Stub: returns empty when no API key. */
export class StubSearchProvider implements SearchProvider {
  async search(_query: string, _limit?: number): Promise<SearchResult[]> {
    return [];
  }
}

/** Brave Search — filter to curated domains, freshness=pm, then filter by day window. */
export class BraveSearchProvider implements SearchProvider {
  private key: string;

  constructor(apiKey?: string) {
    this.key = apiKey ?? process.env.BRAVE_SEARCH_API_KEY ?? "";
  }

  async search(query: string, limit = 8): Promise<SearchResult[]> {
    if (!this.key) return [];
    const res = await fetch(
      `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(query)}&count=${limit}&freshness=pm`,
      {
        headers: {
          Accept: "application/json",
          "X-Subscription-Token": this.key,
        },
      }
    );
    if (!res.ok) return [];
    const json = (await res.json()) as {
      web?: { results?: Array<{ title?: string; url?: string; description?: string; age?: string }> };
    };
    const web = json.web?.results ?? [];
    const results: SearchResult[] = [];
    for (const r of web) {
      if (!r.url || !r.title) continue;
      try {
        const host = new URL(r.url).hostname.replace(/^www\./, "").toLowerCase();
        const baseDomain = host.split(".").slice(-2).join(".");
        if (!CURATED_DOMAINS.has(host) && !CURATED_DOMAINS.has(baseDomain)) continue;
        results.push({
          title: r.title ?? "",
          url: r.url ?? "",
          publisher: host,
          published_at: r.age,
          snippet: r.description,
        });
      } catch {
        continue;
      }
    }
    return results;
  }
}

export function getSearchProvider(): SearchProvider {
  const key = process.env.BRAVE_SEARCH_API_KEY;
  return key ? new BraveSearchProvider(key) : new StubSearchProvider();
}

/**
 * Search for 0–5 curated articles per topic.
 * Query = topic label + keywords + model/company names from representative threads.
 * Filters to allowlisted domains and articleDaysWindow (14 days). Uses cache.
 */
export async function searchForTopic(
  topic: Topic,
  provider: SearchProvider,
  articleDays = 14
): Promise<Article[]> {
  const threadTitles = topic.reddit_threads.map((t) => t.title).join(" ");
  const keywords = [topic.title, ...topic.keywords.slice(0, 4), threadTitles.slice(0, 100)]
    .filter(Boolean)
    .join(" ");
  const query = `${keywords} AI machine learning`;
  const cached = readSearchCache(query);
  if (cached) return cached;
  const raw = await provider.search(query, 8);
  const filtered: SearchResult[] = [];
  for (const r of raw) {
    const daysAgo = parseAgeToDays(r.published_at);
    if (daysAgo !== null && daysAgo > articleDays) continue;
    filtered.push(r);
  }
  const articles = filtered.slice(0, 5).map(toArticle);
  writeSearchCache(query, articles);
  return articles;
}

export { loadArticleDaysWindow };
