<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>

# StockGenie — Adobe Stock Metadata Generator

Generate Adobe Stock titles, keywords, and AI prompts for your images with
Google Gemini.

View the original app in AI Studio: https://ai.studio/apps/818456e8-bfdb-4cf2-8f3b-f9c5b7c741b5

## Bring your own Gemini API key

Every user uses **their own** Gemini API key — no key is included with this app.

1. Get a free key from Google AI Studio: https://aistudio.google.com/apikey
2. Open the app and paste your key into the **Your Gemini API Key** box, then
   click **Save key**. You can paste several keys (comma-separated) and the app
   rotates to the next one if a key hits its limit. Uploading a `.txt` file
   with one key per line also works.
3. Your key is stored **only in your own browser** (localStorage), so it is
   still there when you reload the page. It is never sent anywhere except to
   Google's Gemini API when you generate metadata. Use **Remove saved keys**
   in the app to delete it from your browser at any time.

## Run locally

**Prerequisites:** Node.js

1. Install dependencies:
   `npm install`
2. Run the app:
   `npm run dev`
3. Paste your own Gemini API key in the app as described above.

### Optional: key via `.env.local` (local development only)

Instead of pasting a key in the app, you can set `GEMINI_API_KEY` in
`.env.local` (see [.env.example](.env.example)) and the app will use it
automatically. Only do this on your own machine — never commit a real key,
and never use this option for a publicly hosted copy, because the key would
be bundled into the site for every visitor. For a public site, let each
user paste their own key in the app instead.
