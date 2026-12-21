# Accountillion

An accounting trivia game: name something that fits the prompt, and the rarer your answer, the higher you climb the corporate ladder, from Intern to Partner. Three levels (Beginner, Intermediate, Master), a daily climb for each, and an AI judge for correct answers that are not in the answer bank. US GAAP only.

## What is in this repository

| Path | What it is |
|---|---|
| `public/index.html` | The whole game: graphics, sound, gameplay |
| `public/questions.js` | The question bank: 146 prompts and about 4,400 ranked answers |
| `functions/api/judge.js` | The AI judge server. It uses Cloudflare's own AI (or a Gemini key), so players never need one |
| `scripts/check.mjs` | Checks the question bank for mistakes |
| `.github/workflows/check.yml` | Runs that check automatically on every change |

## One-time setup (about 10 minutes)

All you need is a free Cloudflare account. The AI judge uses Cloudflare's own AI (Workers AI), so there is no separate AI account or key.

1. **Create the site.** In the Cloudflare dashboard, go to **Workers & Pages**, create an application, choose **Pages**, and connect it to this GitHub repository.
   - Production branch: `main`
   - Framework preset: None
   - Build command: leave empty
   - Build output directory: `public`
2. **Turn on the AI judge.** In the new Pages project, open **Settings**, then **Bindings**, and add a **Workers AI** binding with the variable name `AI`.
3. **Add the shared ruling cache.** In **Storage & Databases**, open **KV** and create a namespace called `accountillion-rulings`. Then back in the Pages project's **Settings**, open **Bindings**, and add a **KV namespace** binding named `RULINGS` that points to it.
4. **Redeploy.** Open **Deployments** and retry the latest deployment, so the bindings take effect.

Your game is now live at `https://<project-name>.pages.dev`. You can add your own domain later under **Custom domains**.

Cloudflare sometimes renames menus. If a step does not match what you see, search the Cloudflare docs for "Pages Git integration", "Pages Workers AI binding" and "Pages KV bindings".

### Optional: use Google Gemini instead

Gemini is a stronger judge with a larger free tier. Get a key at aistudio.google.com with **Get API key**. A school or work Google account may have AI Studio turned off, so use a personal Gmail account. Add the key in the Pages project under **Settings**, then **Variables and Secrets**, as a **Secret** named `GEMINI_API_KEY`, and redeploy. When the key is there, the site uses Gemini and ignores Workers AI.

## Making improvements while the game is live

Every change pushed to GitHub redeploys the site automatically, usually within a minute.

- **Try a change safely first:** push it to a new branch, not `main`. Cloudflare builds a separate preview link for that branch, and players keep seeing the current version. When you like it, merge the branch into `main`, and it goes live.
- **With Claude:** open a Claude Code session on this repository, describe the change, and ask for it on a new branch. Check the preview link, then merge.
- **Editing questions yourself:** open `public/questions.js`. Each line is one prompt. Answers look like `Name;alias=tier`, joined by `|`, with tiers 1 (Intern) to 5 (Partner). Add new prompts at the end, and never delete or reorder prompts, because saved games point at their positions. To retire one, set its `"l"` to `""`. Then run `node scripts/check.mjs`, or just push and look at the check on GitHub.

## AI judge settings

Set these in the Pages project under **Settings**, then **Variables and Secrets**.

| Name | Default | What it does |
|---|---|---|
| `AI` (binding) | | Cloudflare Workers AI, the default judge |
| `WORKERS_AI_MODEL` | `@cf/meta/llama-3.3-70b-instruct-fp8-fast` | Which Workers AI model judges answers |
| `GEMINI_API_KEY` | | Optional. A Gemini key, added as a Secret. When set, Gemini judges instead |
| `GEMINI_MODEL` | `gemini-flash-latest` | Which Gemini model judges answers |
| `PER_IP_HOURLY` | `40` | AI rulings one visitor can trigger per hour |
| `DAILY_LIMIT` | `900` | AI rulings for the whole site per day, to stay inside the free tier |

How it protects your free tier:
- **Shared rulings:** once anyone gets a ruling on an answer, everyone gets the same ruling from the cache without asking the AI again.
- **Limits:** when a visitor or the site hits a limit, the game keeps working, and only answers in the bank score until the limit resets.
- **What gets sent:** only the prompt and the typed answer go to the AI. Nothing about the player.

Workers AI's free plan includes a daily allowance, roughly a couple hundred new rulings a day with the default model, and shared rulings make that go much further. Gemini's free tier allows more, but Google may use free-tier requests to improve its products. Either one can be upgraded to a paid plan for more.

## Running it on your own computer

```bash
npm install
```

```bash
npm run dev
```

For the AI judge to work locally with Gemini, create a file named `.dev.vars` containing `GEMINI_API_KEY=your-key`. This file is ignored by git, so the key never gets uploaded.
