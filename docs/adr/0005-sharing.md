# 0005: Shared notices carry no log lines, expire in 7 days and can be deleted

## Context

A notice is most useful in a pull request or an incident channel. Sharing it means storing something on a server, and log lines are exactly what should not be stored.

## Decision

- The browser strips the report with `forSharing`: kept lines are always dropped; three example lines per side are kept only when the user ticks the box.
- The server checks the body with the same `checkReport` from core. It rebuilds the report from known fields only, with length limits on every string and array, and always writes empty kept lines, so a client that sends lines anyway has them dropped.
- The id is 16 random bytes (base64url). Creating a share returns a separate 32-byte delete key; the server stores only its SHA-256. The page keeps the key in localStorage so its maker can delete the link.
- Rows have an expiry 7 days out. Reads ignore expired rows, and an hourly job deletes them.
- Requests from other origins are refused (403), bodies are capped at 2 MB, and each client may share 30 notices an hour, keyed on the address Render's edge saw (never the client-supplied first `X-Forwarded-For` entry).

## Consequences

- A leaked link shows patterns and counts, never raw lines, unless the maker chose to include examples.
- The database holds one small table and nothing personal by default.
- The limiter is in memory, which is right for the single instance Tidemark runs on; more instances would need a shared store.
