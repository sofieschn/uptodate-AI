# Reddit AI Pulse — Architecture

## Goal

En app som hjälper dig hålla koll på det senaste inom AI — inte överväldigande, utan fokuserad. Fetchar trenderande Reddit-trådar, väljer ut de 5 mest populära ämnena, förstärker med kuraterade artiklar och genererar en sammanfattande paragraf: "Here's what the AI Reddit community is talking about right now."

---

## Architecture

```
┌─────────────┐
│  Frontend   │  React app (Vite)
│  (React)    │  http://localhost:5173
└──────┬──────┘
       │ HTTP GET /api/reddit-pulse
       ▼
┌─────────────────┐
│  Express API    │  Backend server
│  (src/server.ts)│  http://localhost:3300
└──────┬──────────┘
       │
       ▼
┌─────────────────────────┐
│  MCP Client Manager     │  lib/mcp/client.ts
│  - Manages connections  │  - Single entry point
│  - Lists tools          │  - Unified interface
│  - Calls tools          │
└──────┬──────────┬───────┘
       │          │
       ▼          ▼
┌─────────────┐ ┌──────────────┐
│ Stdio       │ │ HTTP        │
│ Transport   │ │ Transport   │
│ (Python)    │ │ (Remote)    │
└──────┬──────┘ └──────┬───────┘
       │               │
       ▼               ▼
┌─────────────┐ ┌──────────────────┐
│ Reddit      │ │ DevBrain        │
│ MCP Server  │ │ MCP Server      │
│ (Hawstein)  │ │ (Remote HTTP)   │
└─────────────┘ └──────────────────┘
```

---

## MCP (Model Context Protocol) Architecture

### What is MCP?

**MCP (Model Context Protocol)** är ett protokoll som låter applikationer kommunicera med externa datakällor och verktyg via standardiserade gränssnitt. Istället för att göra direkta API-anrop, använder vi MCP-servrar som abstraherar bort detaljerna.

### MCP Client (Our Backend)

**Vår Express-server är MCP-klienten** (`lib/mcp/client.ts`):

- **MCP Client Manager** (`MCPClientManager`): Hanterar anslutningar till alla MCP-servrar
- **Unified Interface**: `callTool(serverName, toolName, args)` — samma API för alla servrar
- **Transport Abstraction**: Döljer skillnaden mellan stdio och HTTP transports

**Hur det fungerar:**

1. Vid serverstart: `mcpManager.connectAll()` ansluter till alla MCP-servrar
2. Vid tool call: `mcpManager.callTool('reddit', 'get_subreddit_top_posts', {...})`
3. Intern hantering:
   - Identifierar vilken transport som behövs (stdio/HTTP)
   - Skickar JSON-RPC request till rätt server
   - Returnerar resultatet

### MCP Servers We Use

#### 1. Reddit MCP Server (Hawstein/mcp-server-reddit)

**Transport:** Stdio (spawnar Python-process)

**Hur det fungerar:**
- Spawnar process: `uvx mcp-server-reddit` (Python-paket)
- Kommunikation: JSON-RPC över stdin/stdout
- Processen körs som child process av vår Node.js-server
- Environment variables skickas till processen vid spawn

**Tillgängliga Tools:**
- `get_subreddit_top_posts` — Top posts från en subreddit (med time filter)
- `get_subreddit_hot_posts` — Hot posts från en subreddit
- `get_subreddit_new_posts` — Nya posts från en subreddit
- `get_subreddit_rising_posts` — Rising posts från en subreddit
- `get_subreddit_info` — Information om en subreddit
- `get_frontpage_posts` — Frontpage posts
- `get_post_content` — Hämta innehåll från en specifik post
- `get_post_comments` — Hämta kommentarer från en post

**Environment Variables:**
- `REDDIT_CLIENT_ID` (optional) — Reddit API client ID
- `REDDIT_CLIENT_SECRET` (optional) — Reddit API client secret
- `REDDIT_USER_AGENT` (optional) — User agent string

**Exempel tool call:**
```typescript
await mcpManager.callTool('reddit', 'get_subreddit_top_posts', {
  subreddit_name: 'MachineLearning',
  time: 'week',
  limit: 50
});
```

#### 2. DevBrain MCP Server

**Transport:** HTTP (remote server)

**Hur det fungerar:**
- Ansluter till: `https://devbrain.svenai.com/mcp`
- Kommunikation: JSON-RPC över HTTP POST requests
- Server-Sent Events (SSE) för att ta emot responses
- Ingen lokal process — allt körs på remote server

**Tillgängliga Tools:**
- `retrieve_knowledge` — Sök efter artiklar/blog posts relaterade till en query
- `read_full_article` — Läs fullständigt innehåll från en artikel-URL

**Exempel tool call:**
```typescript
await mcpManager.callTool('devbrain', 'retrieve_knowledge', {
  query: 'AI machine learning',
  tags: 'ai,machine-learning'
});
```

### Tool Discovery

**Hur vi upptäcker tillgängliga tools:**

1. Efter anslutning: `mcpManager.listTools('reddit')`
2. Skickar JSON-RPC request: `{ method: "tools/list", params: {} }`
3. Server svarar med lista över tools + deras input schemas
4. Vi kan verifiera att tools finns innan vi anropar dem

**Exempel:**
```typescript
const tools = await mcpManager.listTools('reddit');
// Returns: [
//   { name: 'get_subreddit_top_posts', description: '...', inputSchema: {...} },
//   ...
// ]
```

---

## Data Flow

1. **Frontend Request**: React-app gör HTTP GET till `/api/reddit-pulse`
2. **Backend Processing**:
   - Express-servern tar emot request
   - Anropar `runMCPPipeline()` från `lib/redditPulse/mcp-pipeline.ts`
3. **MCP Reddit Fetching**:
   - Hämtar från flera AI-subreddits parallellt (MachineLearning, LocalLLaMA, artificial, OpenAI, etc.)
   - Använder `get_subreddit_top_posts` med `time='week'` och `limit=50` per subreddit
   - Kombinerar alla posts (150–300 totalt)
4. **Normalization**: Konverterar MCP-respons till `RedditPost[]` format
5. **Topic Clustering**:
   - Använder Jaccard similarity för att klustra posts
   - Poängsätter topics baserat på popularitet + recency
   - Väljer top 5 topics (varje med >= 3 threads)
   - Väljer top 3 threads per topic
6. **Article Fetching** (DevBrain):
   - För varje topic: anropar `retrieve_knowledge` med topic title + keywords
   - Filtrerar på 14-dagars fönster
   - Returnerar 0–5 artiklar per topic
7. **Summarization** (GPT):
   - Genererar `summaryParagraph` som nämner alla 5 topics
   - Genererar 1–2 meningar per topic summary
   - Använder endast faktisk data från threads + artiklar (ingen fabrikation)
8. **Response**: Returnerar JSON med `summaryParagraph`, `topics[]` (exakt 5), varje topic med 3 threads + 0–5 artiklar

---

## Data Model

| Type | Fält |
|------|------|
| **Topic** | `id`, `title`, `keywords[]`, `topicScore`, `redditThreads[3]`, `articles[0–5]`, `summary` |
| **RedditThread** | `title`, `subreddit`, `score`, `num_comments`, `url`, `permalink`, `created_utc` |
| **Article** | `title`, `publisher`, `url`, `published_at`, `snippet` |
| **RedditPulseResponse** | `summaryParagraph`, `topics[]`, `updatedAt` |

---

## Tech Stack

| Layer | Choice |
|-------|--------|
| Language | TypeScript |
| Runtime | Node.js |
| API Framework | Express |
| Frontend | Vite + React + TS |
| MCP SDK | @modelcontextprotocol/sdk |
| LLM | OpenAI GPT-4o-mini |

---

## Project Structure

```
uptodate-AI/
├── lib/
│   ├── mcp/                    # MCP Client Infrastructure
│   │   ├── config.ts          # Server configurations (Reddit, DevBrain)
│   │   ├── client.ts           # MCP Client Manager (main entry point)
│   │   ├── stdio-transport.ts  # Stdio transport (spawns Python process)
│   │   ├── http-transport.ts   # HTTP transport (remote server)
│   │   ├── types.ts           # TypeScript types
│   │   └── ARCHITECTURE.md     # Detailed MCP explanation
│   └── redditPulse/
│       └── mcp-pipeline.ts     # Full pipeline using MCP
├── src/
│   ├── server.ts              # Express API endpoints
│   └── reddit-pulse/
│       ├── types.ts           # Data models
│       ├── topic-extractor.ts # Topic clustering logic
│       └── summarizer.ts      # GPT summarization
├── frontend/
│   └── src/
│       ├── App.tsx            # Main app component
│       ├── RedditPulse.tsx    # Topic cards UI
│       └── index.css
├── config/
│   └── reddit-pulse.json      # Config (subreddits, etc.)
└── package.json
```

---

## API Endpoints

- `GET /api/mcp-health` — Check MCP connections, list available tools
- `GET /api/pulse-poc` — POC endpoint (test fetching from one subreddit)
- `GET /api/pulse?redditDays=7&articleDays=14` — Full pipeline (MCP-based)
- `GET /api/reddit-pulse?days=7&articleDays=14` — Legacy endpoint (uses MCP pipeline)

---

## Environment Variables

**Required:**
- `OPENAI_API_KEY` — OpenAI API key för GPT summarization

**Optional:**
- `REDDIT_CLIENT_ID` — Reddit API client ID (för Reddit MCP server)
- `REDDIT_CLIENT_SECRET` — Reddit API client secret
- `REDDIT_USER_AGENT` — User agent string för Reddit API
- `PORT` — Server port (default: 3300)

---

## Curated Sources (Articles)

Artiklar hämtas via DevBrain MCP och filtreras på:
- **14-dagars fönster**: Endast artiklar från senaste 14 dagarna (om datum finns)
- **Relevans**: Endast artiklar som matchar topic title + keywords
- **Max 5 artiklar** per topic

DevBrain returnerar artiklar från kuraterade källor som OpenAI blog, Anthropic, DeepMind, arXiv, och andra tekniska nyhetskällor.
