/**
 * Reddit Pulse pipeline — MCP-based implementation.
 * 
 * NOTE: This file is kept for backwards compatibility but the old pipeline
 * has been replaced by MCP-based implementation in src/server.ts (/api/pulse endpoint).
 * 
 * The old pipeline functions (fetchRedditPosts, web-search) have been removed
 * in favor of MCP servers (Reddit Insights MCP, DevBrain MCP).
 */

import { extractTopics } from "./topic-extractor.js";
import { summarize } from "./summarizer.js";
import type { RedditPost, Topic, RedditPulseResponse } from "./types.js";

export type {
  RedditPost,
  RedditThread,
  Article,
  Topic,
  RedditPulseResponse,
} from "./types.js";
export { extractTopics } from "./topic-extractor.js";
export { summarize } from "./summarizer.js";

const MAX_TOPICS = 5;

export interface PipelineStats {
  threadsFetched: number;
  topicsExtracted: number;
}

/**
 * DEPRECATED: Old pipeline function.
 * 
 * This function has been replaced by the MCP-based implementation.
 * Use the /api/pulse endpoint instead, which uses:
 * - Reddit Insights MCP server (for Reddit data)
 * - DevBrain MCP server (for articles)
 * 
 * This function is kept for backwards compatibility but will throw an error.
 */
export async function runRedditPulsePipeline(useCache = true): Promise<RedditPulseResponse & { _stats?: PipelineStats }> {
  throw new Error(
    "runRedditPulsePipeline is deprecated. " +
    "Use the MCP-based /api/pulse endpoint instead. " +
    "The old Reddit API and Brave Search implementations have been removed."
  );
}
