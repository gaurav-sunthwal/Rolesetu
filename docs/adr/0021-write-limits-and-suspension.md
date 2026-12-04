# 21. A write limit under every route, and pausing an account

Date: 2026-11-22

## Context

On 2026-11-21 one account created 542 applications in 8 minutes from a script
(about 30 parallel workers, names like `Engineer <run id>-17-11`). Rate limits
existed, but each had been added by hand to one costly feature (resume upload,
scoring, billing). `POST /applications` had none, so nothing stopped it, and
nothing told us: it was found by chance in the admin panel.

## Decision

- **A per-feature cap on saving applications**: 30 a minute, 200 a day per user
  (`applications.service`). A retry with the same idempotency key is not counted.
- **A site-wide write limit** (`modules/throttle`): every POST, PUT, PATCH and
  DELETE counts against the caller's address (300 a minute, a router-wide
  dependency on `/api/v1`) and, once signed in, the account (120 a minute, checked
  in `get_db_user` / `get_db_user_or_extension`). Payment webhooks are not counted.
  Reads are never counted. Per-feature limits stay for costly actions; this is the
  net for the endpoint someone forgets.
- **Counts are kept in Postgres, not Redis.** The API has no Redis, and adding one
  is another service to run and pay for. One row per caller per minute
  (`write_counters`), bumped with one `INSERT … ON CONFLICT DO UPDATE … RETURNING`,
  in its own short transaction so the row lock is never held for a whole request.
  Rows older than 7 days are pruned now and then by the write path itself.
- **Pausing an account**: `users.suspended_at` / `suspended_reason`. A paused
  account gets 403 with a message on every user route until an admin lifts it.
  Nothing is deleted.
- **Admin → Unusual activity** lists accounts with a minute of 40+ changes in the
  last 7 days, and every paused account, with Pause / Lift pause. The dashboard
  shows a banner while any flagged account is not paused.

## Consequences

- Every write costs one more small query (two when signed in).
- The address limit trusts `X-Real-IP` / the last `X-Forwarded-For` entry, like the
  existing per-address limits; the account limit does not depend on it.
- If load ever makes the counter table hot, moving `throttle.count_write` to Redis
  is a change to one function.
- Tests turn the site-wide limit off (`conftest._no_write_limits`) except those
  marked `write_limits`.
