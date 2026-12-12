# Architecture

Tidemark has three parts, and only one of them is a server.

```
core/    @tidemark/core: reading, masking, pattern mining, the diff, sharing rules, the CLI
web/     the React page; analysis runs in a Web Worker using core
server/  the share API (Hono on Node), storing shared notices in Postgres for 7 days
```

## How a comparison runs

1. **Read.** Files are streamed in chunks (`File.stream()` in the browser, `fs.createReadStream` in the CLI). A file that starts with the gzip magic bytes goes through a gunzip stream first. Chunks are split into lines; a line that ends in the middle of a chunk is carried over.
2. **Parse.** `parseLine` finds the time, the level and the message. JSON lines are flattened one level and the message is followed by the other scalar fields as `key=value`. logfmt is recognised when most of the line is `key=value` pairs and one of them is `msg` or `level`. Anything else is plain text with an optional leading timestamp (ISO 8601, common log format, syslog) and a level word.
3. **Mask.** Each token is checked for the parts that vary from line to line: times, UUIDs, emails, IP addresses, hex ids, durations and numbers. `status=503` becomes `status=<NUM>` and remembers `503`.
4. **Mine.** Masked tokens go to Drain (He et al., 2017): a prefix tree routes a line by its token count and first two tokens to a few candidate templates, and the line joins the most similar one if at least 40% of tokens match. Where a joined line differs, that position becomes a wildcard. A `key=value` token keeps its key (`route=<*>`).
5. **Tally.** Each pattern counts its lines per window, its levels, its first and last time, three example lines and the first 200 lines per window. Each variable position (a slot) counts up to 64 distinct values per window.
6. **Diff.** Each pattern's two counts are compared against the two windows' lengths (minutes, or thousands of lines when the logs have no times) with an exact two-sided binomial test. Then it gets a kind: new, withdrawn, more often, less often, new values, steady, or too rare to tell. See [ADR 0003](adr/0003-what-counts-as-a-change.md).

The worker holds on to the mined data. In single-file mode, dragging the change rule asks the worker for a preview: it re-counts each pattern from the stored line times without mining again (a few milliseconds for 100,000 lines). When the rule is released, the file is read again with the new split, because slot values and kept lines belong to a window.

## The shared axis

Every timeline on the page (the header's volume, each row's strip, the inspector's large one) has the same 80 buckets and a `cut` between 0 and 1. Two files sit side by side, each on its own half. A single file runs on one clock from its first line to its last, so the cut falls where the split moment is, and moving the rule moves the same line everywhere.

## What leaves the browser

Nothing, unless the user asks:

- **Share** sends the notice to the share API: patterns, counts, rates, timelines and slot values. Kept lines never go; three example lines per side go only if the user ticks the box. The server checks the shape and limits again with the same `checkReport` the browser uses, and drops anything else ([ADR 0005](adr/0005-sharing.md)).
- **Explain** sends pattern templates, rates and low-variety slot values to Gemini with the user's own key, straight from the browser ([ADR 0006](adr/0006-explain-with-the-users-key.md)).

## Limits

| What | Limit | Why |
|---|---|---|
| Tokens per line | 120 | Very long lines (joined stack traces) keep their head; the rest is one token |
| Values per slot | 64 per window | Ids and counters would otherwise grow without bound |
| Kept lines | 200 per pattern per window | Enough to read, small enough to hold thousands of patterns |
| Shared notice | 2 MB, 1,500 patterns | Checked in the browser and again on the server |
| Shares | 30 per client per hour | Stops one client filling the table |

A 250 MB JSON-lines file (1.6 million lines) takes about 34 seconds in the CLI on a laptop, with 440 MB of memory at the peak.
