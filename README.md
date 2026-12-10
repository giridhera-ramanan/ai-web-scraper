# AI Web Summarizer

Paste a webpage URL, click **Summarize**, and get a short AI-generated summary.

- **Frontend:** React + Vite (`client/`)
- **Backend:** Node.js + Express (`server/`)
- **Scraping:** `fetch` + [Cheerio](https://cheerio.js.org/) — strips scripts, nav, footers etc. and keeps the main text
- **AI:** [Groq](https://console.groq.com) free tier (`llama-3.3-70b-versatile`)

```
Browser ──POST /api/summarize {url}──▶ Express ──▶ scrape page ──▶ Groq API
   ▲                                                                  │
   └──────────────── { title, url, summary } ◀────────────────────────┘
```

## Prerequisites

- Node.js 18 or newer (`node -v`)
- A free Groq API key: <https://console.groq.com/keys> (no credit card needed)

## Run locally

### 1. Install dependencies

From the repo root:

```bash
npm run install:all
```

(or run `npm install` inside both `server/` and `client/`)

### 2. Add your API key (`.env` file)

The `.env` file goes **inside the `server/` folder** — `server/.env`:

```bash
cp server/.env.example server/.env
```

Then open `server/.env` and set:

```
GROQ_API_KEY=your_groq_api_key_here
```

`.env` is git-ignored, so your key is never committed.

### 3. Start the backend (terminal 1)

```bash
cd server
npm run dev        # or: npm start
```

Runs on <http://localhost:5000>. Health check: <http://localhost:5000/api/health>

### 4. Start the frontend (terminal 2)

```bash
cd client
npm run dev
```

Open <http://localhost:5173>. Vite proxies `/api/*` to the backend on port 5000, so no extra config is needed.

### Optional: run it like production (single server)

```bash
npm run build      # installs deps and builds client/dist
npm start          # Express serves the API and the built frontend on :5000
```

## API

`POST /api/summarize`

```json
{ "url": "https://example.com/article" }
```

Success (`200`):

```json
{
  "summary": "2-sentence overview...\n- key point\n- key point",
  "title": "Page title",
  "url": "https://example.com/article",
  "charCount": 5421,
  "truncated": false
}
```

Errors return `{ "error": "message" }` with an appropriate status (`400` bad URL, `415` not HTML, `422` no readable text, `429` rate limit, `502` page/AI unreachable).

## How it works

1. **Frontend** sends the URL to `/api/summarize` and shows a "Loading..." state until the response arrives.
2. **Scraper** (`server/scrape.js`) downloads the HTML (10s timeout, 2 MB cap), removes noise (scripts, nav, footer, ads-like elements), prefers `<article>` / `<main>` and trims the text to ~12,000 characters.
3. **AI** (`server/summarize.js`) sends the text to Groq and gets back an overview plus key bullet points.
4. **Frontend** renders the title, source link, overview and bullets.

### Safety notes

- URLs pointing at localhost / private networks are rejected (SSRF protection), including after redirects.
- `/api/summarize` is rate limited to 10 requests per minute per IP.
- Only server-rendered HTML is scraped; pages that require JavaScript to render won't have readable text.

## Deploy (Render — free)

This repo includes a `render.yaml`, so the whole app (API + built frontend) deploys as one web service.

1. Push this repo to GitHub.
2. In Render: **New → Blueprint** (or **New → Web Service**) and select the repo.
   - If creating a Web Service manually: Build command `npm run build`, Start command `npm start`.
3. Add the environment variable `GROQ_API_KEY` in the Render dashboard.
4. Deploy. Your live URL will look like `https://ai-web-summarizer.onrender.com`.

> On Render's free plan the service sleeps after inactivity, so the first request can take ~30–60 seconds.

## Project structure

```
.
├── client/            # React + Vite frontend
│   └── src/App.jsx
├── server/            # Express backend
│   ├── index.js       # routes, rate limiting, static hosting
│   ├── scrape.js      # fetch + extract text (with SSRF guard)
│   ├── summarize.js   # Groq API call
│   └── .env.example   # copy to server/.env
├── render.yaml
└── package.json
```
