# Tidemark

Tidemark compares your logs from before and after a deploy and tells you what they started saying differently.

Log lines are grouped into patterns (`payment provider timed out, retrying order=<number> attempt=<number>`), and each pattern's rate before is set against its rate after. The result reads like a timetable change notice: which patterns are new, which stopped, which run more or less often than chance explains, and which started carrying values they never had (a `503` in a status that only ever said `200` and `404`). The first thing to check is named at the top.

**Try it:** [tidemark-logs.vercel.app](https://tidemark-logs.vercel.app). It opens on real logs from a small order service, recorded on version 1 and then version 2 under the same load.

![Tidemark: a change notice listing a new error, new payment failures, retries running three times as often and a withdrawn audit line, then the change rule dragged across one log file](docs/media/tidemark-demo.gif)

[Full-quality demo video (mp4)](docs/media/tidemark-demo.mp4)

## What it does

- Reads plain text, JSON lines and logfmt, gzipped or not. A JSON line's other fields become part of its message (`route=/orders/{id} status=503`).
- Compares two files, or one file split at a moment. With one file you drag the change rule along the timeline and the whole notice re-times as it moves.
- For each pattern: the rate before and after, a timeline with the change marked, the values each variable part took on each side, and the matching lines.
- Copies the notice as Markdown for a pull request, or shares a read-only link that lasts seven days.
- Optionally asks Gemini, with your own API key, what most likely changed. It sees pattern text, rates and a few slot values, never log lines, and every claim cites the pattern it rests on.

Files are read in your browser and never uploaded. A shared link carries the notice (patterns, counts, rates, values), not your log lines.

## In CI

```sh
npm install
node core/src/cli.ts diff before.log after.log                      # text
node core/src/cli.ts diff app.log.gz --split 2026-12-12T14:05:00Z   # one file
node core/src/cli.ts diff before.log after.log --format markdown    # for a PR comment
```

The exit status is 1 when the change reaches `--fail-on`: `new-error` by default (a new error pattern, or an error running more often or carrying new values), or `new`, `error`, `change`, `never`.

## How it decides

Lines are masked (times, ids, addresses, durations and numbers become placeholders) and grouped with Drain. A pattern changed when an exact binomial test puts its before/after split below p = 0.001 and its rate at least doubled or halved; new and withdrawn patterns, and new values in low-variety slots, are flagged on their own. The details and their trade-offs are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and the decision records in [docs/adr](docs/adr).

## Layout

```
core/      reading, masking, Drain, the diff, sharing rules, the CLI (TypeScript, no dependencies)
web/       the page (React, Vite); analysis runs in a Web Worker
server/    the share API (Hono), Postgres on Neon
examples/  the demo order service that recorded the example logs
docs/      architecture, decision records, deployment, demo media
```

## Running it locally

```sh
npm install
npm test -w @tidemark/core -w @tidemark/server -w @tidemark/web
npm run dev -w @tidemark/web          # http://localhost:5173, examples work without the API
DATABASE_URL=postgres://... ALLOWED_ORIGINS=http://localhost:5173 npm start -w @tidemark/server
```

Node 22.18 or newer runs the TypeScript directly; there is no build step outside the web app. Deployment is described in [docs/DEPLOY.md](docs/DEPLOY.md).
