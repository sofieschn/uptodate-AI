#!/usr/bin/env tsx
/**
 * DEPRECATED: Old CLI script for Reddit Pulse pipeline.
 * 
 * This script has been replaced by the MCP-based implementation.
 * The old Reddit API and Brave Search implementations have been removed.
 * 
 * Use the /api/pulse endpoint instead, which uses:
 * - Reddit Insights MCP server (for Reddit data)
 * - DevBrain MCP server (for articles)
 * 
 * To run the server: npm run serve
 * Then call: curl http://localhost:3001/api/pulse
 */

import "dotenv/config";

console.error("ERROR: This script is deprecated.");
console.error("The old pipeline has been replaced by MCP-based implementation.");
console.error("\nUse the /api/pulse endpoint instead:");
console.error("  1. Start server: npm run serve");
console.error("  2. Call endpoint: curl http://localhost:3001/api/pulse");
console.error("\nOr use the health endpoint to check MCP connections:");
console.error("  curl http://localhost:3001/api/health");

process.exit(1);
