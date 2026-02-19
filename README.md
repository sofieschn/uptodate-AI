# Reddit AI Pulse

Stay on top of the latest in AI — focused, not overwhelming. Fetches 150–300 trending Reddit threads from AI subreddits, clusters them into 5 topics (3 threads each), enriches with curated articles, and generates a summary paragraph.

## Quick Start

```bash
npm install
npm run dev  # Starts API server (port 3300) + Vite frontend (port 5173)
```

Open http://localhost:5173 in your browser.

## Environment Variables

Create a `.env` file in the root directory:

```env
OPENAI_API_KEY=sk-...          # Required: For GPT summarization
REDDIT_CLIENT_ID=...           # Optional: Reddit API credentials
REDDIT_CLIENT_SECRET=...       # Optional: Reddit API credentials
REDDIT_USER_AGENT=...         # Optional: User agent for Reddit API
```

## How It Works

### MCP (Model Context Protocol) Architecture

This app uses **MCP servers** instead of direct API calls. MCP provides a standardized way to connect to external data sources and tools.

#### MCP Client (Our Backend)

**Our Express server (`src/server.ts`) acts as the MCP client:**

- **MCP Client Manager** (`lib/mcp/client.ts`): Manages connections to all MCP servers
- **Unified Interface**: `callTool(serverName, toolName, args)` — same API for all servers
- **Transport Handling**: Automatically handles stdio (local processes) and HTTP (remote servers)

**How tool calls work:**

1. **Connection**: On server startup, `mcpManager.connectAll()` connects to all MCP servers
2. **Tool Call**: `await mcpManager.callTool('reddit', 'get_subreddit_top_posts', {...})`
3. **Internal Process**:
   - Identifies which transport to use (stdio or HTTP)
   - Sends JSON-RPC request: `{ method: "tools/call", params: { name, arguments } }`
   - Receives JSON-RPC response with results
   - Returns parsed data

#### MCP Servers We Use

##### 1. Reddit MCP Server (Hawstein/mcp-server-reddit)

**Type:** Stdio transport (spawns Python process)

**What it does:**
- Provides access to Reddit data via Reddit's public API
- Runs as a Python process: `uvx mcp-server-reddit`
- Communicates via stdin/stdout using JSON-RPC protocol

**How stdio transport works:**

```
Our Node.js Server          Python MCP Server
─────────────────────────────────────────────
stdin  ────────────────►  (reads JSON-RPC request)
stdout ◄────────────────  (writes JSON-RPC response)
```

1. **Process Spawning**: When we connect, `StdioClientTransport` spawns `uvx mcp-server-reddit`
2. **Environment Variables**: Passed to the child process (REDDIT_CLIENT_ID, etc.)
3. **Communication**: We write JSON-RPC requests to stdin, read responses from stdout
4. **Lifecycle**: Process runs until we disconnect

**Available Tools:**
- `get_subreddit_top_posts` — Top posts from a subreddit (supports time filter: hour/day/week/month/year/all)
- `get_subreddit_hot_posts` — Hot posts from a subreddit
- `get_subreddit_new_posts` — New posts from a subreddit
- `get_subreddit_rising_posts` — Rising posts from a subreddit
- `get_subreddit_info` — Get subreddit information
- `get_frontpage_posts` — Get frontpage posts
- `get_post_content` — Get content from a specific post
- `get_post_comments` — Get comments from a post

**Example:**
```typescript
// Fetch top posts from r/MachineLearning from the past week
const response = await mcpManager.callTool('reddit', 'get_subreddit_top_posts', {
  subreddit_name: 'MachineLearning',
  time: 'week',
  limit: 50
});
```

##### 2. DevBrain MCP Server

**Type:** HTTP transport (remote server)

**What it does:**
- Provides access to curated developer articles and blog posts
- Remote server: `https://devbrain.svenai.com/mcp`
- No local process needed — all communication over HTTP

**How HTTP transport works:**

```
Our Node.js Server          Remote DevBrain Server
───────────────────────────────────────────────────
HTTP POST /mcp ──────────►  (JSON-RPC request)
HTTP GET /mcp (SSE) ◄──────  (JSON-RPC response stream)
```

1. **Connection**: `StreamableHTTPClientTransport` opens HTTP connection
2. **Requests**: Sends JSON-RPC requests via HTTP POST
3. **Responses**: Receives responses via Server-Sent Events (SSE) over HTTP GET
4. **Session Management**: Handles reconnection and session lifecycle automatically

**Available Tools:**
- `retrieve_knowledge` — Search for articles/blog posts related to a query
- `read_full_article` — Read full content from an article URL

**Example:**
```typescript
// Search for articles about AI machine learning
const response = await mcpManager.callTool('devbrain', 'retrieve_knowledge', {
  query: 'AI machine learning',
  tags: 'ai,machine-learning'
});
```

### Pipeline Flow

1. **Fetch Reddit Data** (MCP):
   - Fetches from multiple AI subreddits: MachineLearning, LocalLLaMA, artificial, OpenAI, singularity, MLQuestions, ClaudeAI
   - Uses `get_subreddit_top_posts` with `time='week'` and `limit=50` per subreddit
   - Combines all posts (150–300 total)

2. **Normalize Data**:
   - Converts MCP response format to internal `RedditPost[]` format
   - Handles different response structures from Reddit MCP server

3. **Topic Clustering**:
   - Uses Jaccard similarity to cluster posts by semantic similarity
   - Scores topics by popularity (score + comments) and recency
   - Selects top 5 topics (each with >= 3 threads)
   - Selects top 3 threads per topic

4. **Fetch Articles** (MCP):
   - For each topic: calls `retrieve_knowledge` with topic title + keywords
   - Filters to 14-day window (if publish date exists)
   - Returns 0–5 articles per topic

5. **Summarization** (GPT):
   - Generates `summaryParagraph` mentioning all 5 topics
   - Generates 1–2 sentence summary per topic
   - Uses only factual data from threads + articles (no fabrication)

6. **Response**:
   - Returns JSON with `summaryParagraph`, `topics[]` (exactly 5)
   - Each topic has 3 `redditThreads` + 0–5 `articles`

## API Endpoints

- `GET /api/mcp-health` — Check MCP connections and list available tools
- `GET /api/pulse-poc?subreddit=MachineLearning&time=week&limit=25` — POC endpoint (test one subreddit)
- `GET /api/pulse?redditDays=7&articleDays=14` — Full pipeline (MCP-based)
- `GET /api/reddit-pulse?days=7&articleDays=14` — Legacy endpoint (uses MCP pipeline)

## Scripts

| Command | Description |
|---------|-------------|
| `npm run serve` | Express API server (port 3300) |
| `npm run dev` | Vite frontend (port 5173) + API server |
| `npm run build` | Build frontend for production |
| `npm run test` | Run tests |

## Project Structure

```
uptodate-AI/
├── lib/
│   ├── mcp/                    # MCP Client Infrastructure
│   │   ├── config.ts          # Server configurations
│   │   ├── client.ts           # MCP Client Manager
│   │   ├── stdio-transport.ts  # Stdio transport
│   │   ├── http-transport.ts   # HTTP transport
│   │   └── types.ts           # TypeScript types
│   └── redditPulse/
│       └── mcp-pipeline.ts     # Full pipeline implementation
├── src/
│   ├── server.ts              # Express API endpoints
│   └── reddit-pulse/
│       ├── types.ts           # Data models
│       ├── topic-extractor.ts # Topic clustering
│       └── summarizer.ts      # GPT summarization
└── frontend/
    └── src/
        ├── App.tsx            # Main app
        └── RedditPulse.tsx    # Topic cards UI
```

## Debugging MCP Connections

**Check connections:**
```bash
curl http://localhost:3300/api/mcp-health
```

**View server logs:**
All MCP operations are logged with `[MCP]` prefix:
- `[MCP] Starting stdio server: ...` — Process spawning
- `[MCP] Connected to reddit via stdio` — Connection established
- `[MCP] Calling tool ...` — Tool call initiated
- `[MCP] Tool ... returned: ...` — Tool result received

## Architecture

See [ARCHITECTURE.md](./ARCHITECTURE.md) for detailed architecture documentation.
