import { useState } from "react";

// Splits the AI reply into an intro paragraph and "- " bullet lines.
function parseSummary(text) {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const bullets = lines.filter((l) => /^[-*•]\s+/.test(l)).map((l) => l.replace(/^[-*•]\s+/, ""));
  const intro = lines.filter((l) => !/^[-*•]\s+/.test(l)).join(" ");
  return { intro, bullets };
}

export default function App() {
  const [url, setUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!url.trim() || loading) return;
    setLoading(true);
    setError("");
    setResult(null);

    try {
      const res = await fetch("/api/summarize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Request failed.");
      setResult(data);
    } catch (err) {
      setError(err.message || "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  const parsed = result ? parseSummary(result.summary) : null;

  return (
    <main className="container">
      <h1>AI Web Summarizer</h1>
      <p className="subtitle">Paste a link and get a short AI summary of the page.</p>

      <form onSubmit={handleSubmit} className="form">
        <input
          type="url"
          placeholder="https://example.com/article"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          disabled={loading}
          required
          aria-label="Webpage URL"
        />
        <button type="submit" disabled={loading || !url.trim()}>
          {loading ? "Loading..." : "Summarize"}
        </button>
      </form>

      {loading && (
        <div className="status" role="status">
          <span className="spinner" /> Loading... scraping the page and generating a summary
        </div>
      )}

      {error && (
        <div className="error" role="alert">
          {error}
        </div>
      )}

      {result && (
        <section className="card">
          <h2>{result.title || "Summary"}</h2>
          <a className="source" href={result.url} target="_blank" rel="noreferrer">
            {result.url}
          </a>
          {parsed.intro && <p className="intro">{parsed.intro}</p>}
          {parsed.bullets.length > 0 && (
            <ul>
              {parsed.bullets.map((b, i) => (
                <li key={i}>{b}</li>
              ))}
            </ul>
          )}
          <p className="meta">
            Based on {result.charCount.toLocaleString()} characters of page text
            {result.truncated ? " (long page — first part summarized)" : ""}
          </p>
        </section>
      )}
    </main>
  );
}
