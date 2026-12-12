# 0003: A pattern changed when chance does not explain it and the size matters

## Context

Most patterns move a little between any two stretches of logs. A list that flags every wobble is noise; one that waits for huge changes misses a new error that ran ten times.

## Decision

For each pattern, compare its after count to its total under the hypothesis that the rate did not change. With exposures E1 and E2 (minutes, or thousands of lines without times), a line lands after with probability E2 / (E1 + E2). The two-sided binomial p-value is exact up to 2,000 lines and uses a normal approximation with continuity correction above that.

- **New**: no lines before, some after.
- **Withdrawn**: none after, and at least three were expected; with fewer expected it is **too rare to tell**.
- **More often** or **less often**: p < 0.001 and the rate at least doubled or at least halved.
- **New values**: the rate held, but a slot that takes a few known values (a status, a host, a table) carries a value it never had before, in a pattern seen at least ten times before. Durations, times and ids never count, because they take new values all the time.
- Otherwise **steady**.

The change ramp has five fixed steps: new or four times or more, more often, steady, less often, withdrawn or a quarter or less.

## Consequences

- With a few thousand patterns, p < 0.001 keeps false alarms to a handful, and the "doubled or halved" floor keeps very busy patterns from being flagged for a 5% drift that is statistically sure and practically meaningless.
- A new pattern is flagged even with one line. That is deliberate: a single new error after a deploy is worth a look.
- Logs from two windows of different length compare fairly, because rates are per minute.
