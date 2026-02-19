# Reddit AI Pulse

Stay on top of the latest in AI — focused, not overwhelming. Fetches 150–300 trending Reddit threads, clusters them into 5 topics (3 threads each), enriches with curated blogs and articles, and generates a summary paragraph.

## Quick start

```cmd
npm install
npm run reddit-pulse   # fetch → cluster → search articles → GPT summarization
npm run serve
```

In another terminal:

```cmd
npm run dev
```

Open http://localhost:5173.

## Env

1. Copy `.env.example` to `.env`
2. Set `OPENAI_API_KEY` (required for summarization)
3. Optional: `BRAVE_SEARCH_API_KEY` for curated articles. Without Brave, "Associated articles" will be empty.

For corporate networks with proxy (`SELF_SIGNED_CERT_IN_CHAIN`):

```
REDDIT_INSECURE_SSL=1
```

Or run:

```cmd
set REDDIT_INSECURE_SSL=1
npm run reddit-pulse
```

## Pipeline

1. **Fetch** — Fetches 150–300 Reddit threads from r/MachineLearning, r/LocalLLaMA, r/artificial, r/OpenAI, r/singularity, r/MLQuestions (top + hot)
2. **Extract** — Clusters threads by theme, selects top 5 topics (each with at least 3 threads)
3. **Search** — Searches for 0–5 curated articles per topic (Brave Search, 14-day window, allowlist)
4. **Summarize** — GPT writes a summary paragraph + 1–2 sentences per topic

Output: summary + 5 topic cards with 3 Reddit threads and optional articles each.

## External sources (articles)

Requires `BRAVE_SEARCH_API_KEY` ([Brave Search API](https://api.search.brave.com/)).

Allowed domains: OpenAI, Anthropic, DeepMind, arXiv, Hugging Face, TechCrunch, The Verge, Ars Technica, etc. Search filters to these domains and results max 14 days old. Cached in `data/search-cache/`.

## Scripts

| Command | Description |
|---------|-------------|
| `npm run reddit-pulse` | Run full pipeline, writes `data/reddit-pulse.json` |
| `npm run serve` | Express API (port 3000) |
| `npm run dev` | Vite frontend (port 5173) + API |
| `npm run build` | Build frontend |
| `npm run test` | Run tests |

## Config

`config/reddit-pulse.json` — subreddits, `timeWindowDays` (7), `articleDaysWindow` (14), `postsPerListing` (100), cache TTL.

## API

`GET /api/reddit-pulse?days=7&articleDays=14` — returns `{ summaryParagraph, topics, updatedAt }`.

## Architecture

See [ARCHITECTURE.md](./ARCHITECTURE.md).
