/**
 * Contract test: GPT JSON output parsing.
 */

import { describe, it, expect } from "vitest";
import type { Topic } from "./types.js";

const validGptOutput = `{"summaryParagraph":"The AI Reddit community is focused on model releases and alignment this week.","topics":[{"topicId":"topic-1","summary":"Claude 3 discussions dominate."},{"topicId":"topic-2","summary":"Local LLM fine-tuning continues."}]}`;

const invalidGptOutputs = [
  "",
  "not json",
  "{}",
  '{"summaryParagraph":"ok"}',
  '{"summaryParagraph":"ok","topics":"not array"}',
  '{"summaryParagraph":"ok","topics":[{"topicId":"t1"}]}',
];

describe("GPT JSON parsing contract", () => {
  it("parses valid JSON output", () => {
    const parsed = JSON.parse(validGptOutput) as {
      summaryParagraph: string;
      topics: Array<{ topicId: string; summary: string }>;
    };
    expect(parsed.summaryParagraph).toBeTruthy();
    expect(Array.isArray(parsed.topics)).toBe(true);
    for (const t of parsed.topics) {
      expect(t).toHaveProperty("topicId");
      expect(t).toHaveProperty("summary");
    }
  });

  it("rejects invalid JSON shapes", () => {
    for (const raw of invalidGptOutputs) {
      let parsed: unknown;
      try {
        parsed = JSON.parse(raw);
      } catch {
        continue;
      }
      const p = parsed as Record<string, unknown>;
      const hasSummary = typeof p?.summaryParagraph === "string";
      const hasTopics = Array.isArray(p?.topics);
      const topicsValid =
        hasTopics &&
        (p.topics as Array<unknown>).every(
          (t: unknown) =>
            typeof (t as Record<string, unknown>)?.topicId === "string" &&
            typeof (t as Record<string, unknown>)?.summary === "string"
        );
      expect(hasSummary && hasTopics && topicsValid).toBe(false);
    }
  });

  it("topicId matches topic id in topics array", () => {
    const topics: Topic[] = [
      {
        id: "topic-1",
        title: "T1",
        keywords: [],
        reddit_threads: [],
        articles: [],
        summary: "",
      },
      {
        id: "topic-2",
        title: "T2",
        keywords: [],
        reddit_threads: [],
        articles: [],
        summary: "",
      },
    ];
    const byId = new Map(topics.map((t) => [t.id, t]));
    const gptTopics = [
      { topicId: "topic-1", summary: "S1" },
      { topicId: "topic-2", summary: "S2" },
    ];
    for (const gt of gptTopics) {
      const topic = byId.get(gt.topicId);
      expect(topic).toBeDefined();
      if (topic) topic.summary = gt.summary;
    }
    expect(topics[0].summary).toBe("S1");
    expect(topics[1].summary).toBe("S2");
  });
});
