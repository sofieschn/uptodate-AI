/**
 * Reddit Pulse — Data models.
 * Exactly 5 topics, 3 Reddit threads per topic, 0–5 articles per topic.
 */

export interface RedditThread {
  title: string;
  subreddit: string;
  score: number;
  num_comments: number;
  url: string;
  permalink: string;
  created_utc: number;
}

export interface Article {
  title: string;
  publisher: string;
  url: string;
  published_at?: string;
  snippet?: string;
}

export interface Topic {
  id: string;
  title: string;
  keywords: string[];
  topicScore: number;
  redditThreads: RedditThread[]; // Changed from reddit_threads to match API spec
  articles: Article[];
  summary?: string; // Made optional since we'll add it later
}

export interface RedditPulseResponse {
  summaryParagraph: string;
  topics: Topic[];
  updatedAt?: string; // Made optional for now
}

/** Internal: raw Reddit post from fetcher (used before selection). */
export interface RedditPost {
  id: string;
  title: string;
  url: string;
  permalink: string;
  subreddit: string;
  score: number;
  num_comments: number;
  created_utc: number;
  selftext: string;
}
