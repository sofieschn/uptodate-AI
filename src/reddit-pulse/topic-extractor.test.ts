/**
 * Unit tests: topic extraction — clustering, top 5 topics, >= 3 threads per topic.
 */

import { describe, it, expect } from "vitest";
import { extractTopics } from "./topic-extractor.js";
import type { RedditPost } from "./types.js";

function makePost(id: string, title: string, subreddit = "ML", score = 10): RedditPost {
  return {
    id,
    title,
    url: `https://reddit.com/r/${subreddit}/comments/${id}`,
    permalink: `https://reddit.com/r/${subreddit}/comments/${id}`,
    subreddit,
    score,
    num_comments: 5,
    created_utc: Date.now() / 1000,
    selftext: "",
  };
}

describe("extractTopics", () => {
  it("returns empty array for no posts", () => {
    expect(extractTopics([], 10)).toEqual([]);
  });

  it("returns empty when no cluster has >= 3 threads", () => {
    const posts = [
      makePost("1", "Claude 3 release", "OpenAI", 100),
      makePost("2", "GPT-4 updates", "OpenAI", 90),
    ];
    const topics = extractTopics(posts, 5);
    expect(topics).toEqual([]);
  });

  it("groups similar posts and returns topics with >= 3 threads each", () => {
    const posts = [
      makePost("1", "Claude 3 Opus release from Anthropic", "OpenAI", 200),
      makePost("2", "Claude 3 Sonnet benchmark results", "LocalLLaMA", 150),
      makePost("3", "Anthropic Claude 3 API pricing", "MLQuestions", 80),
    ];
    const topics = extractTopics(posts, 5);
    expect(topics.length).toBe(1);
    expect(topics[0].reddit_threads.length).toBe(3);
  });

  it("each topic has exactly 3 reddit threads when cluster has >= 3", () => {
    const posts = [
      makePost("a", "LLM fine-tuning guide", "MachineLearning", 50),
      makePost("b", "Fine-tuning LLaMA locally", "LocalLLaMA", 40),
      makePost("c", "Fine-tuning small models", "LocalLLaMA", 35),
      makePost("d", "RLHF and alignment", "singularity", 30),
      makePost("e", "Alignment research", "MLQuestions", 25),
      makePost("f", "AI alignment concerns", "singularity", 20),
    ];
    const topics = extractTopics(posts, 5);
    for (const t of topics) {
      expect(t.reddit_threads.length).toBe(3);
    }
  });

  it("returns at most 5 topics", () => {
    const posts = Array.from({ length: 50 }, (_, i) =>
      makePost(`p${i}`, `Topic ${Math.floor(i / 3)} machine learning AI transformers`, "ML", 10 + i)
    );
    const topics = extractTopics(posts, 5);
    expect(topics.length).toBeLessThanOrEqual(5);
  });

  it("exactly 5 topics and exactly 3 threads per topic when sufficient data", () => {
    const posts: RedditPost[] = [];
    const themes = [
      "Claude Anthropic model",
      "GPT OpenAI model",
      "LLaMA fine-tuning local",
      "Transformer architecture",
      "AI alignment safety",
    ];
    for (let t = 0; t < themes.length; t++) {
      for (let i = 0; i < 5; i++) {
        posts.push(
          makePost(
            `t${t}-${i}`,
            `${themes[t]} discussion thread ${i} machine learning`,
            "ML",
            50 - i
          )
        );
      }
    }
    const topics = extractTopics(posts, 5);
    expect(topics.length).toBe(5);
    for (const t of topics) {
      expect(t.reddit_threads.length).toBe(3);
    }
  });

  it("outputs valid Topic shape with keywords and articles", () => {
    const posts = [
      makePost("1", "Test machine learning", "test", 1),
      makePost("2", "Test learning models", "test", 1),
      makePost("3", "Test ML algorithms", "test", 1),
    ];
    const topics = extractTopics(posts, 5);
    expect(topics.length).toBe(1);
    expect(topics[0]).toMatchObject({
      id: expect.stringMatching(/^topic-\d+$/),
      title: expect.any(String),
      keywords: expect.any(Array),
      reddit_threads: expect.any(Array),
      articles: [],
      summary: "",
    });
  });

  it("dedupes: each post in at most one topic", () => {
    const posts = [
      makePost("a", "LLM fine-tuning guide", "MachineLearning", 50),
      makePost("b", "Fine-tuning LLaMA locally", "LocalLLaMA", 40),
      makePost("c", "Fine-tuning small models", "LocalLLaMA", 35),
      makePost("d", "RLHF and alignment", "singularity", 30),
      makePost("e", "Alignment research", "MLQuestions", 25),
      makePost("f", "AI alignment concerns", "singularity", 20),
    ];
    const topics = extractTopics(posts, 5);
    const allTitles = topics.flatMap((t) => t.reddit_threads.map((th) => th.title));
    const unique = new Set(allTitles);
    expect(unique.size).toBe(allTitles.length);
  });
});
