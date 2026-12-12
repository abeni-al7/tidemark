# 0002: Drain groups lines into patterns, with masking first

## Context

To compare two log files you have to decide when two lines are "the same message". Exact text never matches because of ids and timings. Regular expressions per log format need someone to write them. Learned models are heavy and opaque.

## Decision

Mask the obvious variables with a fixed set of shapes (times, UUIDs, emails, IPs, hex ids, durations, numbers), then group with Drain: route by token count and the first two tokens, join a template when at least 40% of tokens are equal, and turn differing positions into wildcards. A `key=value` token keeps its key when its value varies. A position that became a wildcard after some lines were already counted gets those lines' value back as its first slot value, so no counts are lost.

## Consequences

- No configuration, and it runs at about 50,000 lines a second in one thread.
- Templates read like the log line, which matters because people recognise their own messages.
- Two different messages with the same length and many shared words can merge (`user 4 logged in` and `user 4 locked out`). The 40% threshold and two-token routing keep this rare in real logs; when it happens the slot values show both words.
- Masking runs before mining, so a number inside a word (`v2`, `order-17`) is masked even when it means something. Slot values keep the original text, so nothing is lost for the inspector.
