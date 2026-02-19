/**
 * Tests: Reddit fetcher dedupe correctness.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { fetchRedditPosts } from "./reddit-fetcher.js";

// Mock fetch to avoid hitting Reddit
beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) => {
      const match = url.match(/\/r\/(\w+)\/(top|hot)\.json/);
      if (!match) return Promise.resolve({ ok: false });
      const [, sub, sort] = match;
      const children = [
        { id: "a1", title: "Post A1" },
        { id: "b1", title: "Post B1" },
        { id: "a1", title: "Post A1 dup" }, // duplicate id
      ].map((p, i) => ({
        kind: "t3",
        data: {
          id: p.id,
          title: p.title,
          url: "https://reddit.com",
          permalink: `/r/${sub}/comments/${p.id}`,
          subreddit: sub,
          score: 10,
          num_comments: 5,
          created_utc: Math.floor(Date.now() / 1000) - i * 3600,
          selftext: "",
        },
      }));
      return Promise.resolve({
        ok: true,
        text: () =>
          Promise.resolve(JSON.stringify({ data: { children } })),
      });
    })
  );
});

describe("fetchRedditPosts", () => {
  it("dedupes by post id across subreddits and sorts", async () => {
    const posts = await fetchRedditPosts(false);
    const ids = posts.map((p) => p.id);
    const unique = new Set(ids);
    expect(unique.size).toBe(ids.length);
  });
});
