/**
 * Reddit Pulse pipeline — fetch → extract (top 5 topics, 3 threads each) → search → summarize.
 */

import { fetchRedditPosts } from "./reddit-fetcher.js";
import { extractTopics } from "./topic-extractor.js";
import { getSearchProvider, searchForTopic, loadArticleDaysWindow } from "./web-search.js";
import { summarize } from "./summarizer.js";
import type { RedditPost, Topic, RedditPulseResponse } from "./types.js";

export type {
  RedditPost,
  RedditThread,
  Article,
  Topic,
  RedditPulseResponse,
} from "./types.js";
export { fetchRedditPosts } from "./reddit-fetcher.js";
export { extractTopics } from "./topic-extractor.js";
export { getSearchProvider, searchForTopic } from "./web-search.js";
export { summarize } from "./summarizer.js";
export { readCache, writeCache } from "./reddit-cache.js";

const MAX_TOPICS = 5;

export interface PipelineStats {
  threadsFetched: number;
  topicsExtracted: number;
}

/**
 * Run the full pipeline.
 * - Fetch 150–300 Reddit threads (cached)
 * - Cluster → top 5 topics, 3 threads each
 * - Search curated articles per topic (14-day window)
 * - Summarize with GPT
 */
export async function runRedditPulsePipeline(useCache = true): Promise<RedditPulseResponse & { _stats?: PipelineStats }> {
  const posts = await fetchRedditPosts(useCache);
  if (posts.length === 0) {
    return {
      summaryParagraph:
        "Inga Reddit-poster kunde hämtas. Kontrollera nätverk (t.ex. REDDIT_INSECURE_SSL=1 vid corporate proxy).",
      topics: [],
      updatedAt: new Date().toISOString(),
    };
  }

  const topics = extractTopics(posts, MAX_TOPICS);
  const provider = getSearchProvider();
  const articleDays = loadArticleDaysWindow();

  for (const topic of topics) {
    topic.articles = await searchForTopic(topic, provider, articleDays);
  }

  const result = await summarize(topics);
  (result as RedditPulseResponse & { _stats?: PipelineStats })._stats = {
    threadsFetched: posts.length,
    topicsExtracted: topics.length,
  };
  return result;
}
