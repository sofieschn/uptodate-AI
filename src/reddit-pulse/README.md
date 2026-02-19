# Reddit Pulse — Module layout

## Where each module lives

| Module           | File                   | Purpose                                      |
|------------------|------------------------|----------------------------------------------|
| reddit_fetcher   | `reddit-fetcher.ts`   | Fetch top/hot from subreddits, rate-limited  |
| reddit_cache     | `reddit-cache.ts`     | Filesystem cache for Reddit data             |
| topic_extractor  | `topic-extractor.ts`  | Keyword clustering → 5–10 topics            |
| web_search       | `web-search.ts`       | (step 4) Find external sources per topic    |
| summarizer       | `summarizer.ts`        | (step 5) GPT pulse + topic summaries         |
| API routes       | `server.ts` (root)    | `GET /api/reddit-pulse`                      |
| UI components    | `frontend/src/`       | RedditPulse page                             |

## Config

- `config/reddit-pulse.json` — subreddits, time window, cache TTL

## Data flow

1. **fetch** → `RedditPost[]` (cached)
2. **extract** → `Topic[]` (reddit_posts filled, external_sources/summary empty)
3. **search** (TBD) → fill `external_sources` per topic
4. **summarize** (TBD) → fill `summary` + `pulseParagraph`
5. **serve** → `GET /api/reddit-pulse`
