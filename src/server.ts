import { readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import cors from "cors";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");
const redditPulsePath = join(root, "data", "reddit-pulse.json");

const app = express();
app.use(cors());

app.get("/api/reddit-pulse", (req, res) => {
  const days = Number(req.query.days) || 7;
  const articleDays = Number(req.query.articleDays) || 14;
  if (!existsSync(redditPulsePath)) {
    return res.status(404).json({
      error: "No Reddit pulse yet. Run npm run reddit-pulse with OPENAI_API_KEY set.",
    });
  }
  try {
    const raw = readFileSync(redditPulsePath, "utf-8");
    const data = JSON.parse(raw);
    res.json({ ...data, _meta: { days, articleDays } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to read reddit pulse" });
  }
});

const frontendDist = join(root, "frontend", "dist");
if (existsSync(frontendDist)) {
  app.use(express.static(frontendDist));
  app.get("*", (_req, res) => {
    res.sendFile(join(frontendDist, "index.html"));
  });
}

const port = Number(process.env.PORT) || 3000;
app.listen(port, () => {
  console.log(`Server at http://localhost:${port}`);
  console.log(`API: http://localhost:${port}/api/reddit-pulse`);
});
