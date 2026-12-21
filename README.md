# Accountillion

An accounting trivia game: name something that fits the prompt, and the rarer your answer, the higher you climb the corporate ladder, from Intern to Partner. Three levels (Beginner, Intermediate, Master), a daily climb for each, and an AI judge for correct answers that are not in the answer bank. US GAAP only.

## What is in this repository

| Path | What it is |
|---|---|
| `public/index.html` | The whole game: graphics, sound, gameplay |
| `public/questions.js` | The question bank: 146 prompts and about 4,400 ranked answers |
| `worker.js`, `wrangler.jsonc` | How Cloudflare runs the site, and its settings |
| `functions/api/judge.js` | The AI judge server. It uses Cloudflare's own AI (or a Gemini key), so players never need one |
| `scripts/check.mjs` | Checks the question bank for mistakes |
| `.github/workflows/check.yml` | Runs that check automatically on every change |

## One-time setup (about 10 minutes)

All you need is a free Cloudflare account. The AI judge uses Cloudflare's own AI (Workers AI), so there is no separate AI account or key.

1. **Create the Worker.** In the Cloudflare dashboard, go to **Workers & Pages**, choose **Create**, then **Import a repository**, and pick this GitHub repository.
   - Project name: `accountillion` (it must match `"name"` in `wrangler.jsonc`)
   - Build command: leave empty
   - Deploy command: `npx wrangler deploy` (the default)
   - Preview command: leave the default
   - Leave **Enable Preview builds** on, so every branch gets a test link.
2. **Deploy.** The AI judge is already set up in `wrangler.jsonc`, so the first deploy is live at `https://accountillion.<your-subdomain>.workers.dev`. The game's main address is **https://accountillion.com** (a custom domain set in `wrangler.jsonc` under `routes`).
3. **Shared ruling cache.** This is already set up: `wrangler.jsonc` points at the Workers KV namespace `accountillion-rulings`. If you ever recreate it, put the new namespace's ID there.

You can add your own domain later under the Worker's **Settings**, then **Domains & Routes**.

Settings live in `wrangler.jsonc`. Settings changed only in the dashboard can be overwritten on the next deploy, so put bindings in that file. Secrets, like a Gemini key, are the exception: add those in the dashboard.

Cloudflare sometimes renames menus. If a step does not match what you see, search the Cloudflare docs for "Workers Builds", "Workers AI binding" and "Workers KV".

<details><summary>Using Cloudflare Pages instead</summary>

The repository also works as a Pages project: connect it under **Workers & Pages**, with no build command and `public` as the output directory. Then in the project's **Settings**, open **Bindings**, add a **Workers AI** binding named `AI` and a **KV namespace** binding named `RULINGS`, and redeploy.
</details>

### Optional: use Google Gemini instead

Gemini is a stronger judge with a larger free tier. Get a key at aistudio.google.com with **Get API key**. A school or work Google account may have AI Studio turned off, so use a personal Gmail account. Add the key in the Worker's **Settings**, then **Variables and Secrets**, as a **Secret** named `GEMINI_API_KEY`, and redeploy. When the key is there, the site uses Gemini and ignores Workers AI.

## Making improvements while the game is live

Every change pushed to GitHub redeploys the site automatically, usually within a minute or two.

- **Try a change safely first:** push it to a new branch, not `main`. Cloudflare builds a separate preview link for that branch, and players keep seeing the current version. When you like it, merge the branch into `main`, and it goes live.
- **With Claude:** open a Claude Code session on this repository, describe the change, and ask for it on a new branch. Check the preview link, then merge.
- **Editing questions yourself:** open `public/questions.js`. Each line is one prompt. Answers look like `Name;alias=tier`, joined by `|`, with tiers 1 (Intern) to 5 (Partner). Add new prompts at the end, and never delete or reorder prompts, because saved games point at their positions. To retire one, set its `"l"` to `""`. Then run `node scripts/check.mjs`, or just push and look at the check on GitHub.

## AI judge settings

Bindings go in `wrangler.jsonc`. The other settings go under the Worker's **Settings**, then **Variables and Secrets**, or in `wrangler.jsonc` under `"vars"`.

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

## Play counter and feedback

The site counts rounds started and finished, daily climbs, prompts answered and AI rulings, and collects
feedback from the "Suggest an answer or report a ranking" link. Everything is stored in one Durable Object
(`STATS`, free plan). No names, emails, cookies or IP addresses are stored.

To see the numbers, add a secret named `STATS_KEY` to the Worker (Cloudflare dashboard → Workers & Pages →
accountillion → Settings → Variables and Secrets → Add → type **Secret**), then open
`/stats?key=<your STATS_KEY>`. Without the right key the page returns "Not found".
