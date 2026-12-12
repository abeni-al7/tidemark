# 0001: Logs are analysed in the browser, by the same package the CLI uses

## Context

Logs carry the things people least want to upload: user ids, emails, tokens that leaked into a message, internal hostnames. The analysis needs no server. It is counting and string handling.

## Decision

All reading, masking, mining and comparing lives in `@tidemark/core`, plain TypeScript with no runtime dependencies. The page runs it in a Web Worker; the CLI runs it with Node, which strips the types itself, so there is no build step. The server never sees a log line.

## Consequences

- Dropped files never leave the machine, and the page works with the API down (only sharing needs it).
- The worker keeps the page responsive during a long read and reports progress by bytes read.
- One implementation serves both the CLI in CI and the page, so they cannot disagree about what changed.
- The browser bounds file size. Memory grows with the number of patterns, not lines (lines cost 12 bytes each for their pattern id and time), so a few hundred megabytes is fine on a laptop.
