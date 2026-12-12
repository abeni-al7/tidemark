# Tidemark: spec

## The problem

After a deploy, the first sign of trouble is often in the logs before it is in any dashboard: a message nobody has seen before, a warning that used to appear twice an hour and now appears twice a second, a status code that was never in that line until today. But logs are read by searching for what you already expect, and a new message at low volume is exactly what nobody searches for.

Hosted observability products have started to answer this. CloudWatch Logs Insights, PostHog and Grafana Sift group log lines into patterns (templates with the variable parts masked out) and compare two time windows to show which patterns are new, gone or spiking. Each only works on logs already shipped into that product. The open building blocks are a Python library (Drain3) and an OpenSearch plugin. There is no tool where you drop two log files and get the answer, and none that keeps the logs on your machine.

## Who it is for

Backend engineers and on-call engineers checking a deploy, and anyone handed a log file from a bad hour who needs to know what was different about it. Also CI: a deploy pipeline that can fail when a new error pattern appears in a canary's logs.

## What it does

1. **Reads logs.** Drop or paste one or two files: plain text lines, JSON lines (the message, level and time fields are found automatically, and can be picked), or logfmt. Gzip is read too. Everything runs in the browser, in a worker, so the page stays responsive on large files.
2. **Two windows.** Either two files (before and after), or one file split at a moment: the deploy time typed in, or picked on a timeline of line volume.
3. **Patterns.** Lines are grouped into templates with the Drain algorithm, after masking the parts that obviously vary (numbers, hex, UUIDs, IP addresses, timestamps, durations, emails, quoted values, paths with IDs). Each template keeps counts per window, a timeline, its level, a few example lines, and the values seen in each variable slot.
4. **The diff.** Templates are sorted by how much they changed, errors first:
   - **new**: only after the deploy;
   - **gone**: only before it (a log line that stopped appearing is often a code path that stopped running);
   - **spiking** or **dropping**: present in both, at a rate that changed by more than chance explains (rates per minute, Poisson test);
   - **new values**: a template that is steady overall, but one of its slots took values it never took before (a status of 503 where there were only 200s and 404s, a new host name).
5. **Inspector.** For a template: its text with slots highlighted, the counts and rate in each window, a timeline across both, the value distribution of each slot before and after, and example lines. Lines that matched can be listed and filtered.
6. **Explain (optional).** With the user's own Gemini key, kept in the browser, Gemini gets the top changes as templates and slot summaries (not raw lines unless the user says so) and drafts a short write-up of what changed and what to check first. It can only cite templates that exist; anything else is dropped.
7. **Share.** Save a report (templates, counts, timelines and slot summaries; example lines only if the user includes them) and get a link that expires after 7 days. The raw logs are never uploaded.
8. **CI.** `tidemark diff before.log after.log --fail-on new-error --format markdown` exits non-zero when the change crosses the threshold, and prints a table for a pull request or deploy channel.

## Out of scope

- Shipping, storing or tailing logs. Tidemark reads files.
- Search across many services and days. One comparison at a time.
- Parsing every log format perfectly: unknown lines are treated as plain text.

## Example data

The examples are recorded, not written by hand: a small order service and its worker run under a load generator, once on version 1 and once on version 2, which adds a cache that times out under load, drops an audit log line by accident, and starts returning 503 from one route. Their logs, in JSON lines and plain text, are the bundled examples.

## Success criteria

- A 200 MB log file is analysed in the browser in under 30 seconds on a laptop, with progress shown.
- In the bundled deploy example, the new timeout error, the missing audit line, the spiking retry warning and the 503 in the status slot are the first four rows.
- Someone who has never used it can drop two files and say what changed within a minute.
