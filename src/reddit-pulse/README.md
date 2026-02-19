# Reddit Pulse — Module layout

## Where each module lives

| Module           | File                   | Purpose                                      |
|------------------|------------------------|----------------------------------------------|
| MCP Client       | `lib/mcp/`             | MCP server connections (Reddit Insights, DevBrain) |
| topic_extractor  | `topic-extractor.ts`  | Keyword clustering → 5 topics               |
| summarizer       | `summarizer.ts`        | GPT pulse + topic summaries                  |
| types            | `types.ts`             | Data models (RedditThread, Article, Topic)  |
| API routes       | `server.ts` (root)     | `GET /api/pulse` (MCP-based)                 |
| UI components    | `frontend/src/`        | RedditPulse page                             |

## MCP Servers

- **Reddit Insights** (stdio): `npx reddit-insights-mcp`
  - Tools: `reddit_search`, `reddit_get_trends`, `reddit_list_subreddits`, `reddit_get_subreddit`
- **DevBrain** (HTTP): `https://devbrain.svenai.com/mcp`
  - Tools: `retrieve_knowledge`, `read_full_article`

## Data flow

1. **MCP fetch** → Reddit threads via Reddit Insights MCP
2. **extract** → `Topic[]` (clustered, top 5 topics, 3 threads each)
3. **MCP search** → Articles via DevBrain MCP (0–5 per topic, 14-day window)
4. **summarize** → GPT generates `summaryParagraph` + per-topic summaries
5. **serve** → `GET /api/pulse` returns JSON response
