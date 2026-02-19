/**
 * Topic extraction — cluster posts by theme, score by popularity,
 * select top 5 topics (each with >= 3 threads). Output exactly 3 threads per topic.
 */

import type { RedditPost, RedditThread, Topic } from "./types.js";

const STOPWORDS = new Set([
  "the", "a", "an", "and", "or", "but", "in", "on", "at", "to", "for", "of", "with",
  "by", "from", "as", "is", "are", "was", "were", "be", "been", "being", "have", "has",
  "had", "do", "does", "did", "will", "would", "could", "should", "may", "might",
  "must", "can", "this", "that", "these", "those", "it", "its", "what", "which",
  "how", "why", "when", "where", "who", "whom", "into", "about", "like", "just",
  "my", "i", "me", "so", "if", "any", "all", "new", "get", "got", "go", "use", "used",
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\w\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 3 && !STOPWORDS.has(w) && !/^\d+$/.test(w));
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter);
}

function postToThread(p: RedditPost): RedditThread {
  return {
    title: p.title,
    subreddit: p.subreddit,
    score: p.score,
    num_comments: p.num_comments,
    url: p.url,
    permalink: p.permalink,
    created_utc: p.created_utc,
  };
}

interface Cluster {
  posts: RedditPost[];
  words: Set<string>;
}

/**
 * Popularity score: weighted score + comments + recency.
 * Higher = more trending right now.
 */
function clusterPopularityScore(cluster: Cluster): number {
  const now = Date.now() / 1000;
  let total = 0;
  for (const p of cluster.posts) {
    const ageDays = (now - p.created_utc) / 86400;
    const recencyBoost = Math.max(0, 1 - ageDays / 7);
    total += p.score * (1 + recencyBoost * 0.5) + p.num_comments * 2;
  }
  return total / Math.max(1, cluster.posts.length);
}

const SIM_THRESHOLD = 0.12;
const MIN_THREADS_PER_TOPIC = 3;
const MAX_TOPICS = 5;

/**
 * 1) Cluster posts by keyword overlap (Jaccard)
 * 2) Merge until no pair above similarity threshold
 * 3) Keep only clusters with >= MIN_THREADS_PER_TOPIC posts
 * 4) Score by popularity, select top MAX_TOPICS
 * 5) Each topic: exactly 3 threads (or fewer if cluster has < 3)
 */
export function extractTopics(posts: RedditPost[], maxTopics = MAX_TOPICS): Topic[] {
  if (posts.length === 0) return [];

  const postWords = posts.map((p) => ({
    post: p,
    words: new Set(tokenize(p.title + " " + (p.selftext || ""))),
  }));

  let clusters: Cluster[] = postWords.map(({ post, words }) => ({
    posts: [post],
    words: new Set(words),
  }));

  // Merge most similar pairs until no pair above threshold
  while (true) {
    let bestI = -1;
    let bestJ = -1;
    let bestSim = SIM_THRESHOLD;

    for (let i = 0; i < clusters.length; i++) {
      for (let j = i + 1; j < clusters.length; j++) {
        const sim = jaccard(clusters[i].words, clusters[j].words);
        if (sim > bestSim) {
          bestSim = sim;
          bestI = i;
          bestJ = j;
        }
      }
    }

    if (bestI < 0) break;

    const c1 = clusters[bestI];
    const c2 = clusters[bestJ];
    const merged: Cluster = {
      posts: [...c1.posts, ...c2.posts],
      words: new Set([...c1.words, ...c2.words]),
    };
    clusters.splice(bestJ, 1);
    clusters.splice(bestI, 1);
    clusters.push(merged);
  }

  // Only topics with >= 3 threads
  const valid = clusters.filter((c) => c.posts.length >= MIN_THREADS_PER_TOPIC);

  const scored = valid
    .map((c) => ({ cluster: c, score: clusterPopularityScore(c) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, maxTopics);

  return scored.map(({ cluster }, idx) => {
    cluster.posts.sort((a, b) => {
      const sa = a.score + a.num_comments * 2;
      const sb = b.score + b.num_comments * 2;
      return sb - sa;
    });
    const topThreads = cluster.posts.slice(0, MIN_THREADS_PER_TOPIC).map(postToThread);
    const topWords = [...cluster.words].filter((w) => w.length > 2).slice(0, 8);
    const title =
      topWords.slice(0, 3).join(" ").replace(/\b\w/g, (x) => x.toUpperCase()) || `Topic ${idx + 1}`;
    return {
      id: `topic-${idx + 1}`,
      title,
      keywords: topWords,
      topicScore: clusterPopularityScore(cluster),
      redditThreads: topThreads, // Changed to camelCase to match API spec
      articles: [],
      summary: "",
    } satisfies Topic;
  });
}
