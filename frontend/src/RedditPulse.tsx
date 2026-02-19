interface RedditThread {
  title: string;
  subreddit: string;
  score: number;
  num_comments: number;
  permalink: string;
}

interface Article {
  title: string;
  publisher: string;
  url: string;
  published_at?: string;
}

interface Topic {
  id: string;
  title: string;
  summary: string;
  redditThreads?: RedditThread[]; // New API format (camelCase)
  reddit_threads?: RedditThread[]; // Legacy format
  reddit_posts?: RedditThread[]; // Legacy format
  articles?: Article[];
  external_sources?: Article[]; // Legacy format
  keywords?: string[];
}

export interface RedditPulseData {
  summaryParagraph?: string;
  pulseParagraph?: string; // backward compat
  topics: Topic[];
  updatedAt: string;
}

interface Props {
  data: RedditPulseData | null;
  loading: boolean;
  error: string | null;
}

export default function RedditPulse({ data, loading, error }: Props) {
  if (loading) return <div className="layout"><p className="muted">Loading…</p></div>;
  if (error) return <div className="layout"><p className="error">Error: {error}</p></div>;
  if (!data)
    return (
      <div className="layout no-brief">
        <p className="muted">Ingen Reddit-puls ännu. Sätt <code>OPENAI_API_KEY</code> och kör <code>npm run reddit-pulse</code>.</p>
      </div>
    );

  const summary = data.summaryParagraph ?? data.pulseParagraph ?? "";
  const updatedStr = data.updatedAt ? new Date(data.updatedAt).toLocaleString() : "—";

  return (
    <div className="layout reddit-pulse">
      <header className="header">
        <h1>Reddit AI Pulse</h1>
        <p className="muted">Here’s what the AI Reddit community is talking about · Last 7 days · Updated {updatedStr}</p>
      </header>

      <section className="pulse-intro">
        <p>{summary}</p>
      </section>

      <h2>Top 5 Topics</h2>
      <div className="topic-cards">
        {data.topics.map((topic) => (
          <article key={topic.id} className="topic-card card">
            <h3 className="topic-title">{topic.title}</h3>
            <p className="topic-summary">{topic.summary}</p>

            <div className="topic-links">
              <h4>Top Reddit threads</h4>
              <ul>
                {(topic.redditThreads ?? topic.reddit_threads ?? topic.reddit_posts ?? []).slice(0, 3).map((p, i) => (
                  <li key={i}>
                    <a href={p.permalink || p.url} target="_blank" rel="noopener noreferrer" className="topic-link">
                      r/{p.subreddit}: {p.title.length > 60 ? p.title.slice(0, 60) + "…" : p.title}
                    </a>
                    <span className="muted"> ({p.score} ↑ · {p.num_comments} 💬)</span>
                  </li>
                ))}
              </ul>
            </div>

            {(topic.articles ?? topic.external_sources ?? []).length > 0 && (
              <div className="topic-links">
                <h4>Associated articles</h4>
                <ul>
                  {(topic.articles ?? topic.external_sources ?? []).map((s, i) => (
                    <li key={i}>
                      <a href={s.url} target="_blank" rel="noopener noreferrer" className="topic-link">
                        {s.title}
                      </a>
                      <span className="muted"> — {s.publisher}{s.published_at ? ` · ${s.published_at}` : ""}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {topic.keywords && topic.keywords.length > 0 && (
              <div className="topic-tags">
                {topic.keywords.slice(0, 5).map((k) => (
                  <span key={k} className="tag">{k}</span>
                ))}
              </div>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}
