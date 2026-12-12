# Product

<!-- impeccable:product-schema 1 -->

> Inferred from the owner's brief ("use the default choices"; the owner is away and asked for the work to continue without them); no interview was run. Facts marked (inferred) are open to correction.

## Platform

web

## Stack

delegated: a TypeScript core package (log readers for plain text, JSON lines and logfmt; masking; Drain template mining; window diff with significance; slot value drift) that runs in a browser Web Worker, in the CLI and in tests. React + Vite frontend, static. A small TypeScript (Hono) API stores shared reports (summaries only, never raw logs) for 7 days in Neon Postgres. Gemini is called from the browser with the user's own key.

## Users

Backend and on-call engineers checking a deploy or a canary, or handed a log file from a bad hour, who need to know what was different about it. Platform engineers wiring a log check into a deploy pipeline. They read logs every day by searching for what they expect; few have a way to see what they did not expect. (inferred)

## Product Purpose

Tidemark compares logs from before and after a change and shows what is different: patterns that are new, gone, spiking or dropping, and familiar lines whose values changed. Success: within a minute of dropping two files, an engineer can name the new error, the line that stopped appearing, and what to check first.

## Positioning

Hosted products (CloudWatch Logs Insights, PostHog, Grafana Sift) group logs into patterns and diff two time windows, but only for logs already shipped to them. Tidemark works on files, keeps them in the browser, and adds slot value drift: a steady line that started carrying a value it never carried before.

## Operating Context

A browser tab during a deploy or an incident review, usually on a laptop or large monitor, with log files pulled from a server, a container or a log store export. The result goes into a deploy channel, an incident document or a pull request. In CI it runs as a command.

## Capabilities and Constraints

- Plain text, JSON lines and logfmt; gzip. Files up to about 500 MB in the browser.
- Raw logs never leave the browser. Shared reports hold templates, counts, timelines and slot summaries; example lines only when the user includes them. Reports expire after 7 days.
- AI is optional and uses the user's own Gemini key; Gemini sees templates and summaries, and may only cite templates that exist.

## Evidence on Hand

No users or testimonials. Examples must be real recordings (the demo service in examples/ run on two versions), labelled as recorded from a demo app.

## Product Principles

1. What changed comes first; what stayed the same is context.
2. A new rare error outranks a busy line that doubled.
3. Every claim links to the lines behind it.
4. The logs stay on the user's machine.

## Accessibility & Inclusion

WCAG 2.2 AA. Change kinds (new, gone, spiking, dropping, new values) are never colour-only: each has a word and a mark. Template list and inspector fully keyboard navigable. Reduced motion respected.
