// AskAnything AI — Vercel serverless API
// Set GEMINI_API_KEY in Vercel Project Settings > Environment Variables.
// Never put an AI API key in index.html or frontend JavaScript.
const PROMPTS = {
  chat: "You are AskAnything AI, a friendly, accurate and concise assistant.",
  writer: "You are a professional writer. Write or improve the requested text and return polished, ready-to-use text.",
  study: "You are a patient tutor. Explain step by step in simple words with an example, then give a 2-question practice quiz.",
  sum: "Summarize the pasted text: give a one-line gist first, then 3 to 5 bullet points."
};
const COMMON = " Reply in the same language the user writes in. Use plain text with short lines. **bold** is allowed. Put code inside triple-backtick fences.";

function fail(res, status, message) {
  return res.status(status).json({ error: message });
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return fail(res, 405, "POST only");
  }

  const key = (process.env.GEMINI_API_KEY || "").trim();
  if (!key) return fail(res, 500, "Gemini API key is missing. Add GEMINI_API_KEY in Vercel Environment Variables.");

  try {
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const mode = ["chat", "writer", "study", "sum"].includes(body.mode) ? body.mode : "chat";
    const voice = body.voice === true;
    if (!Array.isArray(body.messages)) return fail(res, 400, "Messages must be an array.");

    const messages = body.messages.slice(-12).map((m) => ({
      role: m && m.role === "assistant" ? "model" : "user",
      parts: [{ text: String((m && m.content) || "").slice(0, 8000) }]
    })).filter((m) => m.parts[0].text.trim());

    // Gemini expects the first chat turn to be from the user and roles to alternate.
    while (messages.length && messages[0].role !== "user") messages.shift();
    if (!messages.length) return fail(res, 400, "Please type a message.");
    for (let i = 1; i < messages.length; i++) {
      if (messages[i].role === messages[i - 1].role) {
        return fail(res, 400, "Chat history is invalid. Start a new chat and try again.");
      }
    }

    const systemInstruction = (PROMPTS[mode] || PROMPTS.chat) + COMMON +
      (voice ? " Answer in 1 to 3 short spoken sentences, with no lists or code." : "");
    const model = (process.env.GEMINI_MODEL || "gemini-2.5-flash").trim();
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemInstruction }] },
        contents: messages,
        generationConfig: { maxOutputTokens: 2048, temperature: 0.7 }
      })
    });

    let data;
    try { data = await response.json(); }
    catch { return fail(res, 502, "Gemini returned an unreadable response. Please try again."); }

    if (!response.ok) {
      const message = data?.error?.message || "Gemini request failed.";
      if (response.status === 400) return fail(res, 400, "Gemini rejected this request. Try a shorter message.");
      if (response.status === 401 || response.status === 403) return fail(res, 500, "Gemini API key or API permissions are incorrect. Check your Google AI Studio key.");
      if (response.status === 404) return fail(res, 500, "Gemini model not found. Check GEMINI_MODEL in Vercel.");
      if (response.status === 429) return fail(res, 429, "Gemini quota reached. Wait a while or check your API usage limits.");
      console.error("Gemini API error:", response.status, message);
      return fail(res, 502, "AI service error. Please try again later.");
    }

    const text = (data?.candidates?.[0]?.content?.parts || [])
      .map((part) => typeof part.text === "string" ? part.text : "")
      .join("")
      .trim();
    if (!text) return fail(res, 502, "Gemini returned an empty answer. Please try again.");
    return res.status(200).json({ text });
  } catch (error) {
    console.error("AskAnything API error:", error);
    return fail(res, 500, "Unexpected server error. Please try again.");
  }
}
