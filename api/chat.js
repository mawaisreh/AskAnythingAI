
const API_BASE = "https://generativelanguage.googleapis.com/v1beta";

const PREFERRED_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3.8-flash",
  "gemini-3.7-flash",
  "gemini-3.5-flash"
];

const MODE_INSTRUCTIONS = {
  chat: "You are AskAnything AI, a helpful and accurate AI assistant. Answer clearly and naturally.",
  "AI Chat": "You are AskAnything AI, a helpful and accurate AI assistant. Answer clearly and naturally.",
  writer: "You are a professional writing assistant. Create clear, polished and useful writing.",
  "Text Writer": "You are a professional writing assistant. Create clear, polished and useful writing.",
  study: "You are a patient study assistant. Explain concepts simply, step by step, with examples when useful.",
  "Study Assistant": "You are a patient study assistant. Explain concepts simply, step by step, with examples when useful.",
  summarizer: "You are a text summarizer. Summarize the user's supplied text accurately, preserving its important points.",
  "Text Summarizer": "You are a text summarizer. Summarize the user's supplied text accurately, preserving its important points."
};

function send(res, status, data) {
  return res.status(status).json(data);
}

async function getAvailableModels(apiKey) {
  const response = await fetch(`${API_BASE}/models`, {
    headers: { "x-goog-api-key": apiKey }
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data?.error?.message || `Could not check Gemini models (${response.status}).`
    );
  }

  return (data.models || [])
    .filter(model =>
      (model.supportedGenerationMethods || []).includes("generateContent")
    )
    .map(model => model.name.replace(/^models\//, ""));
}

function getMessageText(message) {
  if (typeof message === "string") return message;

  if (typeof message?.content === "string") return message.content;
  if (typeof message?.text === "string") return message.text;

  if (Array.isArray(message?.parts)) {
    return message.parts
      .filter(part => typeof part.text === "string")
      .map(part => part.text)
      .join("\n");
  }

  return "";
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return send(res, 405, { text: "Method not allowed." });
  }

  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    return send(res, 500, {
      text: "⚠ GEMINI_API_KEY is missing in Vercel Environment Variables."
    });
  }

  try {
    const body = req.body || {};
    const mode = body.mode || "chat";
    const voice = Boolean(body.voice);
    const messages = Array.isArray(body.messages) ? body.messages : [];

    const contents = messages
      .slice(-30)
      .map(message => {
        const text = getMessageText(message).trim();
        const role =
          message?.role === "assistant" || message?.role === "model"
            ? "model"
            : "user";

        return text ? { role, parts: [{ text: text.slice(0, 20000) }] } : null;
      })
      .filter(Boolean);

    if (!contents.length) {
      return send(res, 400, { text: "Please enter a message first." });
    }

    const systemInstruction =
      MODE_INSTRUCTIONS[mode] || MODE_INSTRUCTIONS.chat;

    const voiceInstruction = voice
      ? " Keep your answer natural, clear and suitable for being read aloud."
      : "";

    let availableModels;

    try {
      availableModels = await getAvailableModels(apiKey);
    } catch (error) {
      return send(res, 502, {
        text: `⚠ Could not access Gemini models. ${error.message}`
      });
    }

    const configuredModel = (process.env.GEMINI_MODEL || "").trim()
      .replace(/^models\//, "");

    const candidates = [
      configuredModel,
      ...PREFERRED_MODELS
    ].filter((model, index, array) => model && array.indexOf(model) === index);

    const modelsToTry = candidates.filter(model =>
      availableModels.includes(model)
    );

    if (!modelsToTry.length) {
      return send(res, 502, {
        text: "⚠ No supported Gemini text model was found for this API key. Check your Google AI Studio API key and available models."
      });
    }

    let lastError = "";

    for (const model of modelsToTry) {
      const response = await fetch(
        `${API_BASE}/models/${model}:generateContent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey
          },
          body: JSON.stringify({
            systemInstruction: {
              parts: [{ text: systemInstruction + voiceInstruction }]
            },
            contents,
            generationConfig: {
              temperature: 0.7,
              maxOutputTokens: 2048
            }
          })
        }
      );

      const data = await response.json();

      if (response.ok) {
        const answer = (data.candidates?.[0]?.content?.parts || [])
          .filter(part => typeof part.text === "string")
          .map(part => part.text)
          .join("\n")
          .trim();

        if (answer) {
          return send(res, 200, { text: answer });
        }

        lastError = "Gemini returned an empty response.";
        continue;
      }

      lastError = data?.error?.message || `Gemini API error ${response.status}`;

      if (response.status === 404 || response.status === 400) {
        continue;
      }

      if (response.status === 429) {
        return send(res, 429, {
          text: "⚠ Gemini usage limit reached. Please try again later."
        });
      }

      if (response.status === 401 || response.status === 403) {
        return send(res, 502, {
          text: "⚠ Gemini API key was rejected or does not have permission. Check GEMINI_API_KEY in Vercel."
        });
      }

      return send(res, 502, {
        text: `⚠ Gemini request failed: ${lastError}`
      });
    }

    return send(res, 502, {
      text: `⚠ Available Gemini models could not generate a response. ${lastError}`
    });

  } catch (error) {
    console.error("AskAnything AI error:", error);

    return send(res, 500, {
      text: "⚠ Server error. Please try again."
    });
  }
}
