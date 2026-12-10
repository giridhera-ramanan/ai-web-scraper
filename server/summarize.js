const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";

export class AIError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.status = status;
  }
}

/** Sends scraped text to Groq (free tier) and returns a short summary. */
export async function summarize({ title, text }) {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    throw new AIError("Server is missing GROQ_API_KEY. Add it to server/.env (see README).", 500);
  }
  const model = process.env.GROQ_MODEL;

  let res;
  try {
    res = await fetch(GROQ_URL, {
      method: "POST",
      signal: AbortSignal.timeout(30000),
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.3,
        max_tokens: 500,
        messages: [
          {
            role: "system",
            content:
              "You summarize web pages. Reply with a 2-sentence overview followed by 3-5 bullet points of the key takeaways (each starting with '- '). Be factual and use only the provided content. Do not mention that you are summarizing.",
          },
          {
            role: "user",
            content: `Page title: ${title || "(none)"}\n\nPage content:\n${text}`,
          },
        ],
      }),
    });
  } catch {
    throw new AIError("Couldn't reach the AI service. Try again in a moment.");
  }

  if (res.status === 429) throw new AIError("AI rate limit reached (free tier). Wait a minute and retry.", 429);
  if (res.status === 401) throw new AIError("The AI API key was rejected. Check GROQ_API_KEY.", 500);
  if (!res.ok) throw new AIError(`AI service error (HTTP ${res.status}).`);

  const data = await res.json();
  const summary = data?.choices?.[0]?.message?.content?.trim();
  if (!summary) throw new AIError("The AI returned an empty response.");
  return summary;
}
