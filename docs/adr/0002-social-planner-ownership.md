# ADR 0002 — Social planner priorities and sync ownership

## Status

Accepted for the implementation on the social planner branch.

## Context

A manual sync can coincide with the daily cron. Both requests used to read the same empty calendar and start generation. Draft creation can also stop between inserting a parent slot and saving its channel posts.

## Decision

Use an ordered Chain of Responsibility over a single edition snapshot. Critical launches and final calls reserve exact dates first. Ticket countdowns follow, then published sponsors, confirmed sessions and evergreen posts. Each handler passes remaining weekday capacity to its successor. Existing drafts and scheduled posts retain their slots. An occupied deadline cannot spill into a later day.

Both entry points authenticate before calling the service-only PostgreSQL function `claim_social_sync`. A transaction-scoped lock serializes claims per edition. A partial unique index enforces one running row. Only the request that acquired ownership registers a Next.js `after()` callback. The cron returns HTTP 202 with the existing run ID on a duplicate request.

## Consequences

The next claim expires a worker older than 15 minutes. Database triggers prevent that worker from reserving slots or inserting channel drafts after takeover. Recovery removes unannounced, pending reservations belonging to failed runs with no posts, including reservations with edited visuals. Older slots without ownership metadata remain untouched. Existing posts serve as progress when the planner recomputes open slots.

A timeout requires another cron or manual sync. There is no independent retry worker. An external provider call already in flight may still incur a charge.

## Deployment and verification

Apply `20261220000001_claim_social_sync.sql` before deploying the application. Avoid running sync during the transition from the old claim logic. Run `supabase/tests/claim_social_sync.sql` in a disposable migrated database to exercise duplicate claims, takeover, draft preservation and access restrictions. The test rolls back its data.

## Rollback note

Roll back to an application version that understands editorial theme tag keys when possible. Before reverting to a settings UI that only accepts post categories, export the current Buffer mappings and remove the editorial theme keys from the stored mappings. Restore them after returning to a compatible version. The category mappings keep dispatch and history lookup usable during the rollback.
