/**
 * GPT summarization — one summary paragraph mentioning all 5 topics,
 * plus 1–2 sentence summary per topic. No fabrication; grounded in threads + articles.
 */

import type { RedditPulseResponse, Topic } from "./types.js";

function buildPrompt(topics: Topic[]): string {
  const topicBlocks = topics.map((t) => {
    const threadSnippets = t.reddit_threads.map(
      (p) => `- [r/${p.subreddit}] ${p.title} (score: ${p.score}, comments: ${p.num_comments})`
    ).join("\n");
    const articleSnippets = t.articles.map(
      (a) => `- ${a.title} (${a.publisher}): ${a.snippet || a.url}`
    ).join("\n");
    return `## Topic: ${t.title} (id: ${t.id})
Reddit threads:
${threadSnippets}
Articles:
${articleSnippets || "(none)"}`;
  }).join("\n\n");

  return `You summarize Reddit AI community discussion. Be factual. Only state what can be supported by the Reddit threads and articles below. No hype. No speculation.

## Input

${topicBlocks}

## Output (valid JSON only, no markdown)

1. summaryParagraph: ONE concise paragraph that mentions all ${topics.length} topics. Should read like "Here's what the AI Reddit community is talking about right now." High-signal, no hype.
2. topics: For each topic, output { "topicId": "<id>", "summary": "1–2 sentence summary of what the community is discussing and why it matters." }

Format:
{"summaryParagraph":"...","topics":[{"topicId":"topic-1","summary":"..."},...]}`;
}

interface GptOutput {
  summaryParagraph: string;
  topics: Array<{ topicId: string; summary: string }>;
}

async function callOpenAI(prompt: string, retries = 2): Promise<GptOutput> {
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new Error("OPENAI_API_KEY is not set");

  let lastError: Error | null = null;
  for (let i = 0; i <= retries; i++) {
    try {
      const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${key}`,
        },
        body: JSON.stringify({
          model: "gpt-4o-mini",
          messages: [{ role: "user", content: prompt }],
          response_format: { type: "json_object" },
          temperature: 0.2,
        }),
      });
      if (!res.ok) throw new Error(`OpenAI ${res.status}: ${await res.text()}`);
      const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
      const content = data.choices?.[0]?.message?.content;
      if (!content) throw new Error("Empty response");
      const parsed = JSON.parse(content) as GptOutput;
      if (!parsed.summaryParagraph || !Array.isArray(parsed.topics)) throw new Error("Invalid schema");
      return parsed;
    } catch (e) {
      lastError = e instanceof Error ? e : new Error(String(e));
    }
  }
  throw lastError ?? new Error("GPT summarization failed");
}

/**
 * Generate summary paragraph and per-topic summaries.
 */
export async function summarize(topics: Topic[]): Promise<RedditPulseResponse> {
  if (topics.length === 0) {
    return {
      summaryParagraph: "No topics available.",
      topics: [],
      updatedAt: new Date().toISOString(),
    };
  }

  const prompt = buildPrompt(topics);
  const out = await callOpenAI(prompt);

  const byId = new Map(topics.map((t) => [t.id, t]));
  for (const t of out.topics) {
    const topic = byId.get(t.topicId);
    if (topic) topic.summary = t.summary;
  }

  for (const t of topics) {
    if (!t.summary) t.summary = `Community discussion around ${t.title}.`;
  }

  return {
    summaryParagraph: out.summaryParagraph,
    topics,
    updatedAt: new Date().toISOString(),
  };
}
