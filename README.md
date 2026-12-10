# AI Web Summarizer

Paste a webpage URL, click **Summarize**, and get a short AI-generated summary.

**Live demo:** <https://YOUR-APP.vercel.app>
**GitHub:** <https://github.com/giridhera-ramanan/ai-web-scraper>

- **Frontend:** React + Vite (`client/`)
- **Backend:** Node.js + Express (`server/`)
- **Scraping:** `fetch` + [Cheerio](https://cheerio.js.org/). Strips scripts, nav, footers etc. and keeps the main text
- **AI:** [Groq](https://console.groq.com) free tier (`llama-3.3-70b-versatile`)
- **Deployment:** Vercel (also includes a `render.yaml` for Render)

```
Browser ──POST /api/summarize {url}──▶ Express ──▶ scrape page ──▶ Groq API
   ▲                                                                  │
   └──────────────── { title, url, summary } ◀────────────────────────┘
```

## Features

- Simple UI: URL input + **Summarize** button
- "Loading..." state while the backend scrapes and summarizes
- Summary shown as a short overview plus key bullet points
- Clear error messages (invalid URL, non-HTML page, no readable text, rate limit)
- SSRF protection and per-IP rate limiting

## Prerequisites

- Node.js 18 or newer (`node -v`)
- A free Groq API key: <https://console.groq.com/keys> (no credit card needed)

## Run locally

### 1. Clone and install

```bash
git clone https://github.com/giridhera-ramanan/ai-web-scraper.git
cd ai-web-scraper
npm run install:all
```

(or run `npm install` inside both `server/` and `client/`)

### 2. Add your API key (`.env` file)

The `.env` file goes **inside the `server/` folder**, i.e. `server/.env`.

macOS / Linux:

```bash
cp server/.env.example server/.env
```

Windows (PowerShell):

```powershell
copy server\.env.example server\.env
```

Open `server/.env` and set your key:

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

## Environment variables

| Variable       | Where                                           | Required | Description                 |
| -------------- | ----------------------------------------------- | -------- | --------------------------- |
| `GROQ_API_KEY` | `server/.env` locally, hosting dashboard in prod | Yes      | Free API key from Groq      |
| `PORT`         | `server/.env`                                   | No       | Backend port (default 5000) |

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

`GET /api/health` returns `{ "ok": true }`.

## How it works

1. **Frontend** sends the URL to `/api/summarize` and shows a "Loading..." state until the response arrives.
2. **Scraper** (`server/scrape.js`) downloads the HTML (10s timeout, 2 MB cap), removes noise (scripts, nav, footer, ad-like elements), prefers `<article>` / `<main>` and trims the text to ~12,000 characters.
3. **AI** (`server/summarize.js`) sends the text to Groq and gets back an overview plus key bullet points.
4. **Frontend** renders the title, source link, overview and bullets.

### Safety notes

- URLs pointing at localhost / private networks are rejected (SSRF protection), including after redirects.
- `/api/summarize` is rate limited to 10 requests per minute per IP.
- Only server-rendered HTML is scraped; pages that require JavaScript to render won't have readable text.

## Deploy on Vercel (free)

The repo includes `vercel.json` and `api/index.js`, so the React app and the Express API deploy together as one Vercel project.

1. Push this repo to GitHub.
2. Go to <https://vercel.com/new> and import the repository.
3. Leave **Root Directory** as `./` (the settings come from `vercel.json`).
4. Under **Environment Variables**, add `GROQ_API_KEY` with your Groq key.
5. Click **Deploy**. Your live URL will look like `https://ai-web-scraper.vercel.app`.

If you change an environment variable later, redeploy so it takes effect.

## Deploy on Render (alternative)

This repo also includes a `render.yaml`, so the whole app deploys as one web service.

1. In Render: **New → Blueprint** (or **New → Web Service**) and select the repo.
   - Manual setup: Build command `npm run build`, Start command `npm start`.
2. Add the environment variable `GROQ_API_KEY`.
3. Deploy.

> On Render's free plan the service sleeps after inactivity, so the first request can take ~30–60 seconds.

## Troubleshooting

| Problem                                   | Fix                                                                      |
| ----------------------------------------- | ------------------------------------------------------------------------ |
| `server/.env.example` not found           | Create `server/.env` manually with `GROQ_API_KEY=...`                    |
| "AI service" / 502 error                  | Check that `GROQ_API_KEY` is set correctly and has not expired           |
| Works locally, fails after deploy         | Add `GROQ_API_KEY` in the hosting dashboard, then redeploy               |
| "No readable text" on some sites          | The page renders with JavaScript; only plain HTML pages are supported    |
| `429 Too many requests`                   | Wait a minute (limit is 10 requests/min per IP)                          |

## Project structure

```
.
├── api/
│   └── index.js       # Vercel serverless entry (re-exports the Express app)
├── client/            # React + Vite frontend
│   └── src/App.jsx
├── server/            # Express backend
│   ├── index.js       # routes, rate limiting, static hosting
│   ├── scrape.js      # fetch + extract text (with SSRF guard)
│   ├── summarize.js   # Groq API call
│   └── .env.example   # copy to server/.env
├── render.yaml
├── vercel.json
└── package.json
```