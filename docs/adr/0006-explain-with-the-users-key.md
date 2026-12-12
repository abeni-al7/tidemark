# 0006: Explain calls Gemini from the browser with the user's key, and sees no log lines

## Context

A short written reading of the notice helps ("the cache timeouts probably caused the payment retries"). Running a model on Tidemark's account would mean paying for it, rate limiting it and sending log content to a server.

## Decision

The Explain tab sends the prompt straight from the browser to Google's Gemini API with a key the user pastes. The key is kept in sessionStorage, or localStorage when the user ticks "remember". The prompt holds the changed patterns (at most 25), their rates, and the values of slots that hold at most eight distinct values. It never holds log lines, values from slots that vary line to line (ids, counters), or emails, IP addresses, UUIDs and hex ids, whatever their count. The model must cite patterns as [P1], [P2]; citations become buttons that open the pattern, and a citation that names no listed pattern is flagged under the answer.

## Consequences

- No server-side key, no cost to Tidemark, and nothing about the logs reaches our server.
- The page's Content Security Policy allows `connect-src` to `generativelanguage.googleapis.com` only for this.
- The answer can still be wrong; the citations make it quick to check.
