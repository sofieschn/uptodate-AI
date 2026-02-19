import "dotenv/config"; // Load .env file into process.env
import { readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import cors from "cors";
import { getMCPManager } from "../lib/mcp/client.js";
import { runMCPPipeline } from "../lib/redditPulse/mcp-pipeline.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");
const redditPulsePath = join(root, "data", "reddit-pulse.json");

const app = express();
app.use(cors());
app.use(express.json());

// Initialize MCP manager on startup
const mcpManager = getMCPManager();
let mcpInitialized = false;

async function ensureMCPInitialized() {
  if (!mcpInitialized) {
    try {
      await mcpManager.connectAll();
      mcpInitialized = true;
    } catch (error) {
      console.error('[MCP] Failed to initialize:', error);
      throw error;
    }
  }
}

// MCP Health endpoint - checks connections and lists available tools
// HOW IT WORKS:
// 1. Connects to both MCP servers (Reddit via stdio, DevBrain via HTTP)
// 2. Calls listTools() on each server (sends JSON-RPC "tools/list" request)
// 3. Returns connection status and available tools for debugging
app.get("/api/mcp-health", async (_req, res) => {
  try {
    await ensureMCPInitialized();
    
    console.log('[API] /api/mcp-health: Checking MCP connections...');
    
    const health = await mcpManager.checkHealth();
    
    console.log('[API] /api/mcp-health: Health check complete');
    console.log('[API] Reddit tools:', health.find(h => h.server === 'reddit')?.tools?.length || 0);
    console.log('[API] DevBrain tools:', health.find(h => h.server === 'devbrain')?.tools?.length || 0);
    
    res.json({
      status: "ok",
      timestamp: new Date().toISOString(),
      mcp: health,
    });
  } catch (error) {
    console.error('[API] MCP health check failed:', error);
    res.status(500).json({
      status: "error",
      error: error instanceof Error ? error.message : String(error),
      timestamp: new Date().toISOString(),
    });
  }
});

// Legacy health endpoint (kept for backwards compatibility)
app.get("/api/health", async (_req, res) => {
  try {
    await ensureMCPInitialized();
    const health = await mcpManager.checkHealth();
    res.json({
      status: "ok",
      mcp: health,
    });
  } catch (error) {
    console.error('[API] Health check failed:', error);
    res.status(500).json({
      status: "error",
      error: error instanceof Error ? error.message : String(error),
    });
  }
});

// POC endpoint - test fetching from one subreddit
// HOW IT WORKS:
// 1. Connects to Reddit MCP server (stdio transport)
// 2. Calls get_subreddit_top_posts tool with subreddit name and time filter
// 3. Returns raw response so we can see the data structure
app.get("/api/pulse-poc", async (req, res) => {
  const subreddit = (req.query.subreddit as string) || 'MachineLearning';
  const time = (req.query.time as string) || 'week';
  const limit = Number(req.query.limit) || 25;

  try {
    await ensureMCPInitialized();
    
    console.log(`[API] /api/pulse-poc: Fetching from r/${subreddit}, time=${time}, limit=${limit}`);
    
    // TOOL CALL EXPLANATION:
    // - Server name: 'reddit' (the MCP server we connected to)
    // - Tool name: 'get_subreddit_top_posts' (must match exactly what the server exposes)
    // - Arguments: JSON object matching the tool's input schema
    // - The MCP SDK sends a JSON-RPC request: { method: "tools/call", params: { name, arguments } }
    // - The server executes the tool and returns results via JSON-RPC response
    console.log(`[MCP] Calling tool get_subreddit_top_posts on reddit server...`);
    console.log(`[MCP] Tool arguments:`, JSON.stringify({ subreddit, time, limit }, null, 2));
    
    const response = await mcpManager.callTool(
      'reddit',
      'get_subreddit_top_posts',
      { 
        subreddit_name: subreddit, // MCP server expects 'subreddit_name', not 'subreddit'
        time, // hour/day/week/month/year/all
        limit,
      }
    );
    
    console.log(`[MCP] Tool response received:`, JSON.stringify(response, null, 2).substring(0, 500));
    
    res.json({
      _meta: {
        subreddit,
        time,
        limit,
        timestamp: new Date().toISOString(),
        note: 'POC endpoint - returns raw MCP response',
      },
      response,
    });
  } catch (error) {
    console.error('[API] /api/pulse-poc failed:', error);
    res.status(500).json({
      error: error instanceof Error ? error.message : String(error),
      note: 'Check /api/mcp-health to verify MCP connections and available tools',
    });
  }
});

// New MCP-based pulse endpoint (full implementation)
app.get("/api/pulse", async (req, res) => {
  const redditDays = Number(req.query.redditDays) || 7;
  const articleDays = Number(req.query.articleDays) || 14;

  try {
    await ensureMCPInitialized();
    
    console.log(`[API] /api/pulse called with redditDays=${redditDays}, articleDays=${articleDays}`);
    
    // TODO: Implement full pipeline
    // For now, return placeholder
    res.json({
      summaryParagraph: "Full pipeline implementation coming soon. Use /api/pulse-poc to test Reddit MCP.",
      topics: [],
      _meta: {
        redditDays,
        articleDays,
        timestamp: new Date().toISOString(),
      },
    });
  } catch (error) {
    console.error('[API] /api/pulse failed:', error);
    res.status(500).json({
      error: error instanceof Error ? error.message : String(error),
    });
  }
});

// Legacy endpoint - now uses full MCP-based pipeline
app.get("/api/reddit-pulse", async (req, res) => {
  // Map old query params to new ones
  const redditWindow = Number(req.query.days) || 7;
  const articleWindow = Number(req.query.articleDays) || 14;
  
  try {
    await ensureMCPInitialized();
    
    console.log(`[API] /api/reddit-pulse called with days=${redditWindow}, articleDays=${articleWindow}`);
    
    // Run the full MCP-based pipeline
    const result = await runMCPPipeline(redditWindow, articleWindow);
    
    // Return in the expected format
    res.json({
      ...result,
      _meta: { 
        days: redditWindow, 
        articleDays: articleWindow,
      },
    });
  } catch (error) {
    console.error('[API] /api/reddit-pulse failed:', error);
    res.status(500).json({
      error: error instanceof Error ? error.message : String(error),
      note: "This endpoint uses MCP servers. Check /api/health for connection status.",
    });
  }
});

const frontendDist = join(root, "frontend", "dist");
if (existsSync(frontendDist)) {
  app.use(express.static(frontendDist));
  app.get("*", (_req, res) => {
    res.sendFile(join(frontendDist, "index.html"));
  });
}

const port = Number(process.env.PORT) || 3300;
app.listen(port, () => {
  console.log(`Server at http://localhost:${port}`);
  console.log(`API: http://localhost:${port}/api/reddit-pulse`);
  console.log(`API: http://localhost:${port}/api/pulse (new MCP-based)`);
  console.log(`API: http://localhost:${port}/api/health (MCP health check)`);
});

// Graceful shutdown
process.on('SIGTERM', async () => {
  console.log('[Server] SIGTERM received, disconnecting MCP...');
  await mcpManager.disconnectAll();
  process.exit(0);
});

process.on('SIGINT', async () => {
  console.log('[Server] SIGINT received, disconnecting MCP...');
  await mcpManager.disconnectAll();
  process.exit(0);
});
