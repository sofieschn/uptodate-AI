# Reddit AI Pulse — Architecture

## Goal

En app som hjälper dig hålla koll på det senaste inom AI — inte överväldigande, utan fokuserad. Fetchar trenderande Reddit-trådar, väljer ut de 5 mest populära ämnena, förstärker med kuraterade artiklar och genererar en sammanfattande paragraf: "Here's what the AI Reddit community is talking about right now."

---

## Architecture

```
┌─────────────────┐      ┌─────────────────┐     ┌─────────────────┐
│  Reddit API     │────▶│ Reddit Fetcher  │────▶│ Topic Extractor │
│  (top/hot)      │      │ + Cache         │     │ Top 5, 3 threads│
└─────────────────┘      └─────────────────┘     └────────┬────────┘
                                                          │
                                                          ▼
┌─────────────────┐     ┌─────────────────┐     ┌─────────────────┐
│    Frontend      │◀──│   API Server    │◀────│ Curated Search  │
│  Reddit Pulse   │     │ /api/reddit-    │     │ (14d window)    │
│                 │     │ pulse           │     │ + GPT Summarizer│
└─────────────────┘     └─────────────────┘     └─────────────────┘
```

- **Storage**: Filbaserad (`data/reddit-cache/`, `data/reddit-pulse.json`)
- **API**: `GET /api/reddit-pulse?days=7&articleDays=14` — läser förgenererad JSON
- **Pipeline**: Körs manuellt med `npm run reddit-pulse` → skriver `reddit-pulse.json`
- **Stabilitet**: Exakt 5 topics, exakt 3 Reddit-trådar per topic, 0–5 artiklar per topic

---

## Data Model

| Type | Fält |
|------|------|
| **Topic** | `id`, `title`, `keywords[]`, `reddit_threads[3]`, `articles[0–5]`, `summary` |
| **RedditThread** | `title`, `subreddit`, `score`, `num_comments`, `url`, `permalink`, `created_utc` |
| **Article** | `title`, `publisher`, `url`, `published_at`, `snippet` |
| **RedditPulseResponse** | `summaryParagraph`, `topics[]`, `updatedAt` |

---

## Config

`config/reddit-pulse.json`:

| Fält | Beskrivning |
|------|-------------|
| `subreddits` | r/MachineLearning, r/LocalLLaMA, r/artificial, r/OpenAI, r/singularity, r/MLQuestions |
| `timeWindowDays` | Reddit: tidsfönster (7 dagar) |
| `articleDaysWindow` | Artiklar: max 14 dagar bakåt |
| `postsPerListing` | Poster per subreddit/sort (50) |
| `cacheTTLMinutes` | Reddit-cache TTL (60 min) |

---

## Tech Stack

| Layer | Choice |
|-------|--------|
| Language | TypeScript |
| Runtime | Node.js |
| API | Express |
| Frontend | Vite + React + TS |
| Storage | JSON-filer |
| Search | Brave Search (valfritt) |
| LLM | OpenAI GPT-4o-mini |

---

## Data Flow

1. **Config** laddas från `config/reddit-pulse.json` (fetcher, web-search).
2. **Fetch**: Reddit fetcher hämtar top/hot från subreddits, filtrerar på `timeWindowDays`, cachar till `data/reddit-cache/`.
3. **Extract**: Topic extractor klustrar poster (Jaccard), poängsätter med popularitet (score + kommentarer + recency), väljer **top 5** topics, **3 trådar per topic**.
4. **Search**: Brave Search per topic (`freshness=pm`), query = title + keywords. Filtrerar till kuraterade domäner + `articleDaysWindow` (parse av Brave `age`).
5. **Summarize**: GPT genererar `summaryParagraph` (nämner alla 5 topics) + 1–2 meningar per topic.
6. **Serve**: API läser `data/reddit-pulse.json`, returnerar med `_meta: { days, articleDays }`.

---

## Curated Sources

Tillåtna domäner för artiklar: openai.com, anthropic.com, deepmind.google, arxiv.org, techcrunch.com, theverge.com, arstechnica.com m.fl. Inga fabricerade länkar — endast sökresultat från dessa källor. Filtrering på publikationsdatum enligt `articleDaysWindow`.

---

## Project Structure

```
uptodate-AI/
├── config/
│   └── reddit-pulse.json     # Subreddits, timeWindowDays, articleDaysWindow, cache
├── data/
│   ├── reddit-cache/         # Cachade Reddit-poster (posts.json)
│   └── reddit-pulse.json     # Pipeline output
├── src/
│   ├── server.ts             # Express, GET /api/reddit-pulse
│   └── reddit-pulse/
│       ├── types.ts          # RedditThread, Article, Topic, RedditPulseResponse
│       ├── reddit-fetcher.ts # Fetch top/hot, cache
│       ├── reddit-cache.ts   # Filesystem cache
│       ├── topic-extractor.ts # Jaccard clustering, top 5, 3 threads
│       ├── web-search.ts     # Brave + curated domains + date filter
│       ├── summarizer.ts     # GPT summaryParagraph + topic summaries
│       └── index.ts          # runRedditPulsePipeline()
├── frontend/
│   └── src/
│       ├── App.tsx           # Fetch /api/reddit-pulse
│       ├── RedditPulse.tsx    # Summary + 5 topic cards
│       └── index.css
├── scripts/
│   └── reddit-pulse.ts       # CLI: kör pipeline, skriver reddit-pulse.json
└── package.json
```
