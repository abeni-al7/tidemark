# 0007: The table is created by the owner; the API connects as a role that cannot change it

## Context

If the API's database login can create and drop tables, any SQL injection or bug becomes a schema change.

## Decision

`docs/schema.sql` is run once by the Neon project owner. The API connects as `tidemark_api`, which has read and write on rows (`SELECT`, `INSERT`, `DELETE`) and no `CREATE` on the schema. The API never runs DDL on start.

## Consequences

- A compromised API can read or delete shared notices but cannot alter the database.
- Schema changes are a deliberate, manual step, documented in DEPLOY.md.
