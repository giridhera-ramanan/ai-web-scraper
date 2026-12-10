import dns from "node:dns/promises";
import net from "node:net";
import * as cheerio from "cheerio";

const MAX_BYTES = 2 * 1024 * 1024; // stop reading after 2 MB of HTML
const MAX_CHARS = 12000; // text sent to the AI
const MAX_REDIRECTS = 5;
const TIMEOUT_MS = 10000;

export class ScrapeError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

/** True for loopback, private, link-local and other non-public addresses. */
export function isPrivateAddress(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      a >= 224
    );
  }
  if (net.isIPv6(ip)) {
    const v = ip.toLowerCase();
    if (v === "::1" || v === "::") return true;
    if (v.startsWith("fc") || v.startsWith("fd")) return true; // unique local
    if (v.startsWith("fe8") || v.startsWith("fe9") || v.startsWith("fea") || v.startsWith("feb")) return true; // link-local
    const mapped = v.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPrivateAddress(mapped[1]);
    return false;
  }
  return true;
}

/** Validates the URL and makes sure it does not point at an internal address (SSRF guard). */
export async function assertPublicUrl(raw) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new ScrapeError("That doesn't look like a valid URL. Include http:// or https://");
  }
  if (!["http:", "https:"].includes(url.protocol)) {
    throw new ScrapeError("Only http and https URLs are supported.");
  }
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (net.isIP(host)) {
    if (isPrivateAddress(host)) throw new ScrapeError("That address isn't allowed.");
    return url;
  }
  let addrs;
  try {
    addrs = await dns.lookup(host, { all: true });
  } catch {
    throw new ScrapeError("Couldn't resolve that domain.");
  }
  if (!addrs.length || addrs.some((a) => isPrivateAddress(a.address))) {
    throw new ScrapeError("That address isn't allowed.");
  }
  return url;
}

async function readLimited(res) {
  const reader = res.body.getReader();
  const chunks = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    chunks.push(value);
    if (total >= MAX_BYTES) {
      await reader.cancel();
      break;
    }
  }
  return Buffer.concat(chunks).toString("utf-8");
}

async function fetchHtml(startUrl) {
  let current = await assertPublicUrl(startUrl);
  for (let i = 0; i <= MAX_REDIRECTS; i++) {
    let res;
    try {
      res = await fetch(current, {
        redirect: "manual", // follow redirects ourselves so each hop is re-validated
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; AISummarizerBot/1.0)",
          Accept: "text/html,application/xhtml+xml",
        },
      });
    } catch (err) {
      if (err.name === "TimeoutError") throw new ScrapeError("The page took too long to respond.", 504);
      throw new ScrapeError("Couldn't reach that page.", 502);
    }

    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      current = await assertPublicUrl(new URL(res.headers.get("location"), current).toString());
      continue;
    }
    if (!res.ok) throw new ScrapeError(`The page returned HTTP ${res.status}.`, 502);

    const type = res.headers.get("content-type") || "";
    if (!/text\/html|application\/xhtml/i.test(type)) {
      throw new ScrapeError("That URL isn't an HTML page.", 415);
    }
    return { html: await readLimited(res), finalUrl: current.toString() };
  }
  throw new ScrapeError("Too many redirects.", 508);
}

/** Pulls the main readable text out of an HTML string. */
export function extractText(html) {
  const $ = cheerio.load(html);
  const title = ($("title").first().text() || $("h1").first().text() || "").replace(/\s+/g, " ").trim();

  $("script, style, noscript, svg, iframe, nav, footer, header, aside, form, button, [role=navigation], [aria-hidden=true]").remove();

  const root = ["article", "main", "[role=main]", "body"]
    .map((sel) => $(sel).first())
    .find((el) => el.length && el.text().trim().length > 200);

  const raw = (root ?? $("body")).text();
  const text = raw.replace(/\s+/g, " ").trim();
  return { title, text };
}

export async function scrapePage(url) {
  const { html, finalUrl } = await fetchHtml(url);
  const { title, text } = extractText(html);
  if (text.length < 50) {
    throw new ScrapeError(
      "Couldn't find readable text on that page (it may need JavaScript to render).",
      422
    );
  }
  return {
    url: finalUrl,
    title,
    text: text.slice(0, MAX_CHARS),
    truncated: text.length > MAX_CHARS,
    charCount: text.length,
  };
}
