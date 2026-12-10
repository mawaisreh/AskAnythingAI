# AskAnything AI — cleaned deployment project

## Project contents
- `index.html` — front-end app
- `api/chat.js` — Vercel serverless endpoint for Google Gemini
- `package.json` — minimal Node project metadata

## Deploy to Vercel
1. Upload this project to a GitHub repository (keep `index.html` at the root and `api/chat.js` inside the `api` folder).
2. Import that repository in Vercel and deploy.
3. In Vercel: Project → Settings → Environment Variables.
4. Add `GEMINI_API_KEY` with your Google AI Studio API key. Keep it secret; never paste it into HTML or chat.
5. Optionally add `GEMINI_MODEL` = `gemini-2.5-flash`. If omitted, the backend uses this default.
6. Redeploy after adding/changing environment variables.
7. Open your Vercel URL and test each mode: AI Chat, Writer, Study Assistant, Summarizer, theme, history, login/guest, voice.

## Important limitations / privacy
- The app's current signup/login is a local-device convenience feature, not a real server account system. It will not sync accounts or chats between devices.
- Chat history and account data are stored in browser localStorage. Clearing browser data can remove them.
- Voice input/output relies on browser speech APIs. Browser, language, microphone permission and device support affect it.
- Gemini API free-tier availability and quotas can change. Do not submit sensitive personal information to a test app. Review Google's API data-use terms for the tier you use.
- The app has no database or true user authentication, moderation system, or durable server-side rate limiter yet.
