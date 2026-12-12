# Deploying Tidemark

Three pieces: the static site on Vercel, the share API on Render, and its database on Neon. The site works without the API; only sharing needs it.

## Database (Neon)

Project `tidemark` (AWS us-east-1, Postgres 18). As the project owner, run `docs/schema.sql` once. It is idempotent. Then create the API's role with read and write access on rows only (Neon's `read_write` access does this):

```sql
grant select, insert, update, delete on all tables in schema public to tidemark_api;
```

Check it cannot create tables: `select has_schema_privilege('tidemark_api', 'public', 'CREATE')` must be false. Use the pooled connection string (host ending in `-pooler`).

A schema change is a manual step by the owner, done before deploying code that needs it (ADR 0007).

## API (Render)

Web service `tidemark-api`, Docker, Virginia (next to the database), built from `projects/tidemark` with `projects/tidemark/Dockerfile`. Health check: `GET /api/health`. URL: `https://tidemark-api-tp8s.onrender.com`.

| Variable | Value |
|---|---|
| `DATABASE_URL` | the `tidemark_api` pooled connection string |
| `ALLOWED_ORIGINS` | `https://tidemark-logs.vercel.app` |
| `SHARES_PER_HOUR` | optional, default 30 per client address |

Run one instance: the share limiter lives in memory (ADR 0005). The free plan sleeps when idle, so the first share after a pause can take up to a minute; the page says the service may be waking up if it times out.

## Site (Vercel)

The site depends on the `core` workspace package, so it is built locally and the output is deployed as a static site:

```sh
npm install                                   # at projects/tidemark
cd web
VITE_TIDEMARK_API=https://tidemark-api-tp8s.onrender.com npm run build
cp vercel.json dist/
cd dist && vercel deploy --prod --yes --name tidemark-logs
```

`vercel.json` sets the security headers and sends `/r/<id>` to the page. Its CSP allows connections to the API and to Gemini only; change it with the API's address if that moves.

## Demo video

`web/scripts/record-demo.mjs` drives the live site with Playwright and writes a `.webm`; `docs/media` holds the mp4 and GIF made from it with ffmpeg.
