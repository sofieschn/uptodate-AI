import { useEffect, useState } from "react";
import RedditPulse, { type RedditPulseData } from "./RedditPulse";

export default function App() {
  const [data, setData] = useState<RedditPulseData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/reddit-pulse?days=7&articleDays=14")
      .then((r) => (r.ok ? r.json() : null))
      .then(setData)
      .catch((e) => {
        const msg = e.message?.includes("Failed to fetch") || e.message?.includes("ECONNREFUSED")
          ? "API-servern svarar inte. Starta den med: npm run serve"
          : e.message;
        setError(msg);
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <RedditPulse
      data={data}
      loading={loading}
      error={error}
    />
  );
}
