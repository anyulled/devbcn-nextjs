# RFC 0003: DevBcn Social Media Community Manager

- **Author:** Anyul Rivas
- **Status:** Proposed
- **Date:** 2026-12-18

---

## Summary

The DevBcn Social Media Community Manager will add an authenticated planning and scheduling workspace under `/admin/social-planner` inside `devbcn-nextjs`. Modeled on the review-first workflow in `anyulled/findly`, it will run daily to generate channel-specific post drafts for the next 7 calendar days (`[today, today + 6 days]`, up to 10 Monday–Friday slots at 2 slots per weekday, totaling roughly 40 channel posts per week or ~1,120–1,200 channel posts across a 7-month conference cycle) across four Buffer channels: Instagram, LinkedIn, Twitter/X, and Bluesky, authenticated via one Buffer organization API token (`BUFFER_API_KEY`).

Every post will include an attached image across all four networks. Content will draw from ticket category dates and Call for Papers (CFP) dates in `config/editions/[year].ts`, published sponsor records (`status = 'published'`) and social handles in Supabase, confirmed speakers and sessions from Sessionize (`/view/All`), past sent Buffer posts imported by Buffer category tag, and a curated Supabase media pool populated from DevBcn's Flickr Pro account (filtered to `social_planner_settings.flickr_source_year`, defaulting to `2026`). Deterministic speaker and sponsor cards will remain in the separate `dev-bcn/cover-maker` Python/GitHub Actions pipeline and upload to a public Supabase Storage bucket (`social_media_assets`) using short-lived signed upload URLs, giving the workspace direct unauthenticated image URLs valid until retention cleanup and ready for Buffer ingestion (`https://uploads.buffer.com`). For milestone visuals without `2027` templates, admins will generate AI composite images combining a curated Flickr photo from the configured source year, the DevBcn logo (`public/assets/img/logo/logo.png`), and edition copy via OpenAI or Gemini (whichever is enabled on a Vercel Flags feature flag). Lifecycle cleanup will remove expired `cover-maker` cards and Flickr photos from Supabase Storage while backing up AI-generated composite images to a Google Drive Shared Drive before Supabase Storage deletion. No post will be sent to Buffer (`https://api.buffer.com`) until a `global_admin` reviews and approves it.

## Motivation

Managing conference communications across a 6-to-7-month cycle across four social networks breaks down when facts and assets are scattered:

- **Time-bound milestones slip or collide**: Ticket price tiers (`Blind` through `Super Last Minute`) and CFP open/close dates live in `config/editions/[year].ts`, requiring launch announcements and multiple final-week countdown posts without letting time-of-day timezone offsets shift calendar dates.
- **Speaker and sponsor announcements risk duplicates or omissions**: Sponsors appear in Supabase and confirmed speakers appear in Sessionize in bursts. Without per-edition tracking, organizers either repeat speakers or miss published sponsors and their social handles.
- **Card generation is disconnected from scheduling**: `dev-bcn/cover-maker` renders speaker and sponsor PNGs in Python using an ONNX (Open Neural Network Exchange) background-removal model (`rembg`), `Pillow`, and `resvg-py`, then uploads them to Google Drive, forcing manual downloads and providing no direct URLs for Buffer upload.
- **Past promotional banners carry stale edition dates**: Reusing 2026 promotional banners directly mixes past dates and venues into 2027 posts, while DevBcn lacks 2027 milestone templates—requiring AI composition that combines curated Flickr photography with the DevBcn logo and 2027 copy.
- **Unbounded media accumulation exhausts Supabase Storage**: Storing every generated PNG card, AI composite image, and imported Flickr photo indefinitely in Supabase Storage risks exceeding tier limits across editions.
- **Generic prompts lose brand voice and provider telemetry**: Without category-tagged Buffer history examples and provider tracking, copy drifts across networks and organizers cannot measure whether Groq, OpenAI, or Gemini yields a higher unedited approval rate per dollar.

## Goals

- **G1 — Two-role admin authentication with Google OAuth**: Protect `/admin/social-planner` behind Supabase Auth with Google OAuth added alongside email/password on `/admin/login`, preserving the existing boundary where `global_admin` accesses `/admin` (including `/admin/social-planner`) and sponsor `contact` accounts remain isolated to assigned sponsors under `/sponsor`.
- **G2 — Asynchronous daily 7-day rolling weekday generation and dual calendar views**: Run a daily authenticated sync triggered by `cron-job.org` (`POST /api/cron/social-planner` with `CRON_SECRET`), plus a manual "Sync now" Server Action (`triggerSyncAction`), using Next.js 16 `after()` and `social_sync_runs` status tracking to return immediately (`HTTP 202` / `{ runId }`), generate up to 10 Monday–Friday slots in `[today, today + 6 days]` across Instagram, LinkedIn, Twitter/X, and Bluesky, and notify the admin UI with an in-app toast and browser notification when ready. Provide both weekly (7-day) and monthly calendar views in `/admin/social-planner`.
- **G3 — Priority-ordered, duplicate-free content triggers**:
  - Process triggers in strict priority order: **`tickets countdown` -> `cfp` -> `sponsors` -> `speakers` -> `general_flickr`**.
  - Publish Monday through Friday only; skip Saturday and Sunday (skip any ticket or CFP launch/countdown whose `YYYY-MM-DD` calendar date falls on Saturday or Sunday rather than shifting it to Friday or Monday). Compare `config/editions/[year].ts` critical dates by calendar date (`YYYY-MM-DD`) without time-of-day offsets.
  - Announce ticket category launches and multiple weekday countdown posts during the final week before each category's `endDate` (7, 3, and 1 day remaining), plus CFP opening and closing countdowns (`7d`, `3d`, `1d`).
  - Announce any Supabase `sponsors` row for the active edition with `status = 'published'` not yet scheduled or announced, mentioning stored social handles (`twitter`, `linkedin`, `bluesky`, `instagram`).
  - Announce confirmed speakers and talks from Sessionize (`/view/All`), ignoring web-only `hideSpeakers` / `hideTalks` flags and tracking announced `session_id` values per edition.
  - Fill remaining weekday slots using curated Flickr Pro photos via Least Recently Used (`LRU`) rotation (`last_used_at ASC NULLS FIRST`).
- **G4 — Image on every post matching slot category**: Guarantee every scheduled post attaches an image (`image/png` or `image/jpeg`, `<= 2,000,000` bytes). Prefer AI composite images (`ai_composite`) for ticket and CFP milestone posts (falling back to `LRU` `general_flickr` when no milestone composite exists); use `dev-bcn/cover-maker` signed uploads for speaker and sponsor posts; and use `general_flickr` photos for general filler slots. Use Groq Vision (`GROQ_VISION_MODEL`) solely during Flickr gallery curation (`social_planner_settings.flickr_source_year`, default `2026`) to screen candidate event photos (never on sponsor or speaker cards).
- **G5 — Brand voice grounded in category-tagged Buffer posts**: Support a global system prompt (`global_system_prompt`), per-network prompts, and style examples imported from historical sent Buffer posts filtered by Buffer category tags (`tagsV2` / `tagIds`) alongside newly approved drafts.
- **G6 — Review-only Buffer scheduling with safe dispatch**: Require explicit `global_admin` approval before creating any post in Buffer via a single organization token (`BUFFER_API_KEY`), tagging every post with its category's Buffer `TagId` and using atomic SQL claim tokens (attempt-ID fencing that rejects stale concurrent updates) plus live queue reconciliation on uncertain network results.
- **G7 — Separate feature-flagged AI failover and telemetry**: Use Groq as the primary copy generator (~300 text generations per week or cycle, handing failures over to OpenAI or Gemini via `socialPlannerFallbackAiProvider` in `flags.ts`, then deterministic templates as last resort), and select OpenAI or Gemini for AI composite image generation via a separate `socialPlannerImageProvider` flag in `flags.ts`. Persist per-invocation provider, model, token/image cost, and human review outcome (approved unedited, approved with edits, regenerated, discarded) so each provider flag can be evaluated independently.
- **G8 — Automated Supabase Storage retention and Google Drive archival**:
  - `dev-bcn/cover-maker` speaker and sponsor cards expire and are deleted from Supabase Storage **30 days** after announcement (`announced_at`, or 90 days after `getEditionConfig(edition).event.endDay` if never announced). They are not synced back to Google Drive because `cover-maker` already uploads them there.
  - AI-generated composite images (`ai_composite`) are backed up to a Google Drive Shared Drive folder (`GDRIVE_SOCIAL_ARCHIVE_FOLDER_ID`, storing `gdrive_file_id`) and expire/delete from Supabase Storage after **180 days**; expired composites remain manually recoverable from Google Drive.
  - Curated Flickr photos stay in Supabase Storage for **180 days** for rotation, then expire and are deleted from Supabase Storage and excluded from active rotation (originals remain permanently on DevBcn's Flickr Pro account, never synced to Google Drive).
  - Already-scheduled or sent Buffer posts stay intact across all expirations because Buffer stores its own uploaded media copies.

## Non-Goals

- **No unattended auto-publishing**: Every post requires explicit `global_admin` approval before Buffer dispatch.
- **No Meetup, Luma, or Substack ingestion**: Unlike `anyulled/findly`, external event feeds and newsletters are out of scope.
- **No migration of `cover-maker` into Next.js**: Python ONNX cutout rendering stays in `dev-bcn/cover-maker`.
- **No new RBAC role**: Access stays within existing `global_admin` and `contact` roles.
- **No two-way sync of external Buffer edits**: Manual edits or deletions made directly in Buffer's web UI are not mirrored back (outside uncertain-write reconciliation).
- **No social inbox or public engagement analytics**: Comment moderation, DMs, likes, and impressions are out of scope; metrics track internal workflow and AI provider cost/approval rates only.

## Critical User Journeys (CUJs)

### CUJ 1: Admin Google OAuth Authentication and Role Isolation

- **Given**: A user navigates to `/admin/social-planner` without a session, or signs in at `/admin/login` using Google OAuth or email/password.
- **When**: Google OAuth completes via `/auth/callback` (or returns `?error=access_denied`) and `portal-access.ts` checks `user_roles` (the global admin/contact role mapping table) and `sponsor_users` (the sponsor contact membership table).
- **Then**: A `global_admin` user lands on `/admin` by default or `/admin/social-planner` (or another validated `?next=` target); a sponsor `contact` user redirects to `/sponsor` (even if requesting `/admin*`) and is blocked by Row Level Security (`RLS`) from all `social_*` tables; an unrecognized Google account is immediately signed out, its orphaned `auth.users` record is deleted, and it redirects to `/admin/login?error=unauthorized` (or `/sponsor/login?error=unauthorized`).

### CUJ 2: Asynchronous Daily 7-Day-Ahead Draft Generation and Calendar Inspection

- **Given**: `cron-job.org` sends `POST /api/cron/social-planner` with `CRON_SECRET` at `07:00 UTC` (or a `global_admin` triggers "Sync now" in `/admin/social-planner`), and Buffer channels, tags, prompts, and `CURRENT_EDITION` config are set.
- **When**: The handler creates a `social_sync_runs` row (`running`), returns `HTTP 202` / `{ runId }` immediately, and schedules `after()` background execution to evaluate Monday–Friday slots in `[today, today + 6 days]` (skipping Saturday/Sunday milestones), process `tickets countdown -> cfp -> sponsors -> speakers -> general_flickr`, promote `'pending_upload'` `cover-maker` cards lazily, and generate all four channel copies per slot in 1 structured JSON call via Groq (batches of 3 via `Promise.allSettled`, `8s` timeout, failing over to `socialPlannerFallbackAiProvider`).
- **Then**: New slots and channel drafts save as `pending_review` with telemetry and UTC timestamps, `social_sync_runs` flips to `completed`, the open workspace displays an in-app toast and browser notification, the admin switches between weekly and monthly calendar views, zero calls reach Buffer `createPost`, and already-announced or discarded non-filler entities are never recreated.

### CUJ 3: Buffer Channel Setup, Review Queue Editing, Slot Approval, and Reconciliation

- **Given**: Admin configures Buffer organization channels, `tagsV2` category mappings, and historical sent-post import in Settings, and generated drafts sit in the review queue with per-network previews, character-limit checks, and attached image previews.
- **When**: A `global_admin` optionally edits copy, regenerates a single post with Groq or `socialPlannerFallbackAiProvider`, adjusts `due_at`, swaps the slot image (when zero siblings are `'scheduled'` or `'scheduling'`), discards a single post or whole slot, or approves a slot / individual channel post.
- **Then**: The server computes `was_edited` in TypeScript (`trimmed !== generated_trimmed`), atomically claims eligible posts while persisting any auto-advanced `due_at`, uploads the slot's image once to `https://uploads.buffer.com/uploads/url`, fans out enabled channel `createPost` calls with `customScheduled` UTC timestamps and category `tagIds`, records `announced_at` on the parent slot, and appends approved copy into `social_style_examples` (or transitions uncertain writes to `needs_reconciliation` for live Buffer queue inspection).

### CUJ 4: Flickr Pro Vision Curation and AI Composite Image Generation

- **Given**: DevBcn's Flickr Pro account contains photos from `social_planner_settings.flickr_source_year` (default `2026`), and ticket/CFP milestones lack `2027` banner templates.
- **When**: A `global_admin` fetches Flickr galleries in `/admin/social-planner`, runs Groq Vision (`GROQ_VISION_MODEL`, up to 5 candidates per batch) to select clean event shots (`keep: false` marks `'rejected'`) and generate neutral descriptions/tags (never applied to sponsor/speaker cards), and triggers AI composite generation combining a curated Flickr photo, `public/assets/img/logo/logo.png`, and headline/date/CTA text via `socialPlannerImageProvider`.
- **Then**: Approved Flickr photos copy into `social_media_assets` (`<= 2,000,000` bytes, JPEG/PNG) for `LRU` rotation, and AI composite images save to both `social_media_assets` (`curation_status = 'approved'`) and the Google Drive Shared Drive archive folder.

### CUJ 5: AI Provider Cost and Approval-Rate Comparison

- **Given**: Drafts and composite images have been generated by Groq, OpenAI, Gemini, and template fallback and reviewed by `global_admin` users across multiple sync cycles.
- **When**: A `global_admin` opens the AI Metrics tab in `/admin/social-planner` and compares runs across `socialPlannerFallbackAiProvider` and `socialPlannerImageProvider`.
- **Then**: The dashboard displays both active flag selections and per-provider / per-model totals for drafts generated, unedited approval %, edited approval %, regeneration %, discard %, average latency, tokens, and estimated USD cost.

### CUJ 6: Automated Storage Expiration and Google Drive Lifecycle

- **Given**: Announced `cover-maker` cards are 30 days past `announced_at` (or 90 days past `getEditionConfig(edition).event.endDay` if unannounced), or curated Flickr / AI composite assets are 180 days past creation, with no child post in `pending_review`, `scheduling`, `failed`, or `needs_reconciliation`.
- **When**: `POST /api/cron/social-planner/archive` runs its bounded lifecycle sweep (`limit = 25`).
- **Then**: Expired `cover-maker` cards and 180-day `general_flickr` files are deleted from `social_media_assets` and marked `expired`; `ai_composite` files (with `gdrive_file_id` verified first) are deleted from Supabase Storage and marked `archived`, keeping scheduled Buffer posts unaffected.

## Detailed Design (Architecture)

### 1. System Architecture and Data Flow

```mermaid
flowchart TD
    AdminLogin["/admin/login (Google OAuth + Email/Password)"] --> AuthCallback["/auth/callback"]
    AuthCallback -->|global_admin| PlannerUI["/admin/social-planner Workspace"]
    AuthCallback -->|contact| SponsorPortal["/sponsor Portal"]
    AuthCallback -->|unrecognized / admin err| AdminErr["/admin/login?error=unauthorized"]
    AuthCallback -->|unrecognized / sponsor err| SponsorErr["/sponsor/login?error=unauthorized"]

    CronJob["cron-job.org (07:00 UTC Sync / 03:00 UTC Archive + CRON_SECRET)"] --> CronSync["/api/cron/social-planner (202 + after)"]
    CronJob --> CronArchive["/api/cron/social-planner/archive"]
    PlannerUI -->|Server Actions + RLS createClient| AdminActions["lib/social-planner/actions"]
    AdminActions -->|after background run| SlotPlanner["7-Day Weekday Planner"]
    CronSync --> SlotPlanner
    SlotPlanner --> SyncRuns["social_sync_runs (Notify UI)"]
    SyncRuns --> PlannerUI

    EditionCfg["config/editions/[year].ts (Tickets + CFP Dates)"] --> SlotPlanner
    SponsorsDB["Supabase sponsors (status = published)"] --> SlotPlanner
    SessionizeAPI["Sessionize /view/All (Speakers + Talks)"] --> SlotPlanner
    FlickrPro["Flickr Pro API (flickr_source_year)"] -->|Groq Vision Curation| MediaPool["Supabase social_media_assets Table + Bucket"]
    AdminActions -->|socialPlannerImageProvider Composite| MediaPool
    AdminActions -->|Best-effort Backup| GoogleDrive["Google Drive Shared Drive"]

    CoverMaker["dev-bcn/cover-maker (06:00 UTC)"] -->|1. Manifest + API_AUTH_TOKEN| AssetReg["/api/cron/social-planner/assets/register"]
    AssetReg -->|2. Signed Upload URLs| CoverMaker
    CoverMaker -->|3. Direct PNG PUT| MediaPool
    MediaPool --> SlotPlanner

    SlotPlanner --> AIChain["Groq Primary -> socialPlannerFallbackAiProvider -> Template"]
    BufferHistory["Buffer Sent Posts by tagsV2"] --> AIChain
    AIChain --> Telemetry["social_llm_generation_logs"]
    AIChain --> DraftTables["social_campaign_slots + social_posts (pending_review)"]

    DraftTables --> PlannerUI
    AdminActions -->|Conditional SQL Claim| BufferUpload["uploads.buffer.com (assets:write + assets:read)"]
    BufferUpload -->|assetId| BufferCreate["api.buffer.com createPost (customScheduled + tagIds)"]
    BufferCreate -->|Confirmed post.id| StyleStore["slot.announced_at + social_style_examples"]
    BufferCreate -->|Uncertain Result| ReconcileUI["Buffer Queue Check & Reconciliation"]

    CronArchive -->|Verify gdrive_file_id if missing| GoogleDrive
    CronArchive -->|30d cover-maker / 180d Flickr / 180d AI| ExpireDelete["Delete Expired Supabase Storage Object"]
    MediaPool --> CronArchive
    ExpireDelete --> MediaPool
```

### 2. Authentication, Authorization, and Routing Boundary

- **Google OAuth & `<Suspense>` Login Wrapper (`app/admin/login/page.tsx`)**: Convert `app/admin/login/page.tsx` to a Server Component wrapping an `AdminLoginForm` Client Component in `<Suspense>` (required because `next.config.mjs` enables `cacheComponents: true`). Read validated `?next=` and `?error=` query params, show an unauthorized banner when `error=unauthorized`, honor validated `?next=` on email/password sign-in (defaulting to `/admin`), and add "Sign in with Google" (`supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: "${origin}/auth/callback?next=${encodeURIComponent(validatedNext)}" } })`).
- **Auth Callback & Role Enforcement (`lib/auth/portal-access.ts`, `app/auth/callback/route.ts`)**:
  - Update `resolvePostLoginDestination(access, nextPath)`:
    - Verify `nextPath` is a safe relative path (`startsWith("/") && !startsWith("//") && !startsWith("/\\")`).
    - If `access.isGlobalAdmin`: allow any safe `/admin*` `nextPath`, defaulting to `"/admin"` (redirecting non-admin safe paths like `"/sponsor*"` to `"/admin"`).
    - If `access.isSponsorContact`: always return `"/sponsor"` (blocking `/admin*` escalation).
    - Otherwise (`role === null && !isSponsorContact`): return `"/admin/login?error=unauthorized"` when `nextPath?.startsWith("/admin")`, or `"/sponsor/login?error=unauthorized"` otherwise.
  - Update `app/auth/callback/route.ts`:
    - Handle OAuth `?error=` params (e.g., `access_denied`) and failed `exchangeCodeForSession(code)` by redirecting to `/admin/login?error=unauthorized` when `nextPath?.startsWith("/admin")`, otherwise `/sponsor/login?error=unauthorized`.
    - Before linking `sponsor_users.user_id` by email, verify `Boolean(user?.email && user.email_confirmed_at)`.
    - After `getPortalAccess(supabase)`, if `user && access.role === null && !access.isSponsorContact`, execute `await supabase.auth.signOut()` and `await adminClient.auth.admin.deleteUser(user.id)` before redirecting so unrecognized Google accounts never leave an active session or orphaned `auth.users` row.
  - Supabase Auth dashboard prerequisite: enable **Automatic Identity Linking** so existing `global_admin` email users keep their `user_id` in `user_roles` when signing in with Google.
- **No `force-dynamic`, `maxDuration = 60`, and Separated Auth Helpers**:
  - `app/admin/(dashboard)/social-planner/page.tsx` will NOT export `dynamic = "force-dynamic"` (incompatible with `cacheComponents: true`). Request-time dynamic rendering occurs via `cookies()` in `createClient()` and `AdminLayout`. Export `export const maxDuration = 60;` on `app/admin/(dashboard)/social-planner/page.tsx` and `/api/cron/social-planner/route.ts` so `after()` tasks stay within a 60-second execution limit.
  - Add two distinct helpers in `lib/auth/portal-access.ts`:
    - `assertGlobalAdmin(supabase)` for Server Actions: returns serializable `{ ok: true; access: PortalAccess } | { ok: false; error: "Unauthorized" | "Forbidden" }` (never returning a `NextResponse`, which breaks React Flight serialization).
    - `requireGlobalAdminRoute(supabase)` for Route Handlers: returns `{ access: PortalAccess; errorResponse: null } | { access: null; errorResponse: NextResponse }`.
- **Server Action Placement & `components/` -> `app/` Isolation**:
  - Place all `"use server"` modules under `lib/social-planner/actions/` (`sync.ts`, `media.ts`, `posts.ts`, `settings.ts`) instead of `app/admin/...` so `components/admin/social-planner/` never imports from `app/` (matching `AGENTS.md` and `ARCHITECTURE.md`).
  - Manual sync uses `triggerSyncAction` + `getSyncRunStatusAction` exclusively (no `/api/admin/social-planner/sync` Route Handler). Each Server Action verifies caller permissions with `createClient()` + `assertGlobalAdmin(supabase)`. For `triggerSyncAction`, once `assertGlobalAdmin` passes and a `social_sync_runs` row is created, `after()` invokes `runDailySocialSync(createAdminClient(), edition, runId)` because Next.js forbids reading `cookies()` inside `after()` callbacks.
  - `createAdminClient()` (`STORAGE_SUPABASE_SERVICE_ROLE_KEY`) is restricted to `/api/cron/*`, `/auth/callback`, `app/api/sponsors/[year]/route.ts`, and `after()` background execution in `triggerSyncAction`. `/api/cron/*` routes sit outside `proxy.ts` (Next.js request middleware/proxy) and authenticate via `lib/server/bearer-auth.ts`.
- **Admin Navigation**: Add a `Social Planner` link with `<i className="fas fa-calendar-alt"></i>` to `app/admin/(dashboard)/layout.tsx`. Because `AdminLayout` already enforces `getAdminRedirectPath(access)`, `social-planner/page.tsx` does not duplicate page redirects.

### 3. Database Schema, Storage Bucket, and Conditional SQL Dispatch

- **Migration Baseline**: Add `supabase/config.toml` and `supabase/migrations/20260101000000_baseline_schema.sql` derived from `supabase/schema.sql` before `supabase/migrations/20261218000001_social_planner_schema.sql` (14-digit timestamps across all migrations) so `supabase db reset` runs cleanly on fresh environments.
- **Storage Bucket (`social_media_assets`)**: Public `SELECT`; `INSERT`/`UPDATE`/`DELETE` restricted to `is_global_admin(auth.uid())` and `service_role`; `file_size_limit = 2000000` (exact 2,000,000-byte cap matching Bluesky and Instagram limits); `allowed_mime_types = {'image/png', 'image/jpeg'}`.
- **Tables (all enable `RLS` with `is_global_admin(auth.uid())` policies)**:

1. **`social_planner_settings`** (singleton row `id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1)`):

   | Column                       | Type / Constraints                                                                                | Notes                                                            |
   | ---------------------------- | ------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
   | `id`                         | `INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1)`                                                    | Survives `CURRENT_EDITION` rollover                              |
   | `buffer_organization_id`     | `TEXT`                                                                                            | Single Buffer org ID for slot uploads & directory sync           |
   | `global_system_prompt`       | `TEXT NOT NULL`                                                                                   | Brand voice guidelines                                           |
   | `weekday_slot_times`         | `TEXT[] NOT NULL DEFAULT ARRAY['10:00', '16:00'] CHECK (array_length(weekday_slot_times, 1) = 2)` | Exactly 2 `HH:mm` slot times (`Europe/Madrid`)                   |
   | `buffer_tag_mappings`        | `JSONB NOT NULL DEFAULT '{}'::jsonb`                                                              | Maps `ticket \| cfp \| sponsor \| speaker \| general` to `TagId` |
   | `flickr_source_year`         | `INT NOT NULL DEFAULT 2026 CHECK (flickr_source_year BETWEEN 2023 AND 2035)`                      | Default Flickr gallery year                                      |
   | `flickr_reuse_cooldown_days` | `INT NOT NULL DEFAULT 14 CHECK (flickr_reuse_cooldown_days >= 0)`                                 | `LRU` reuse spacing                                              |
   | `card_expiration_days`       | `INT NOT NULL DEFAULT 30 CHECK (card_expiration_days >= 1)`                                       | Post-announcement `cover-maker` TTL                              |
   | `general_expiration_days`    | `INT NOT NULL DEFAULT 180 CHECK (general_expiration_days >= 1)`                                   | Flickr & AI composite Storage TTL                                |
   | `updated_at`                 | `TIMESTAMPTZ NOT NULL DEFAULT now()`                                                              | Last modified timestamp                                          |

2. **`social_channel_settings`** (4 seeded rows: `instagram`, `linkedin`, `twitter`, `bluesky`):

   | Column                | Type / Constraints                                                                | Notes                                                                                      |
   | --------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
   | `id`                  | `UUID PRIMARY KEY DEFAULT gen_random_uuid()`                                      | Row ID                                                                                     |
   | `network`             | `TEXT NOT NULL UNIQUE CHECK (IN ('instagram', 'linkedin', 'twitter', 'bluesky'))` | Target social network                                                                      |
   | `enabled`             | `BOOLEAN NOT NULL DEFAULT true`                                                   | Toggles draft generation per channel                                                       |
   | `buffer_channel_id`   | `TEXT`                                                                            | Bound Buffer channel ID (validated under `social_planner_settings.buffer_organization_id`) |
   | `buffer_channel_name` | `TEXT`                                                                            | Display handle/name                                                                        |
   | `channel_prompt`      | `TEXT NOT NULL DEFAULT ''`                                                        | Network-specific formatting/tone instructions                                              |
   | `max_chars`           | `INT NOT NULL CHECK (max_chars > 0)`                                              | Seeded: 2200 / 3000 / 280 / 300                                                            |
   | `verified_at`         | `TIMESTAMPTZ`                                                                     | Last Buffer verification timestamp                                                         |

3. **`social_media_assets`** (`UNIQUE (edition, asset_kind, source_ref, variant)`):

   | Column                     | Type / Constraints                                                                                                  | Notes                                                            |
   | -------------------------- | ------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
   | `id`                       | `UUID PRIMARY KEY DEFAULT gen_random_uuid()`                                                                        | Asset ID                                                         |
   | `edition`                  | `VARCHAR(50) NOT NULL`                                                                                              | Conference year (e.g., `"2027"`)                                 |
   | `asset_kind`               | `TEXT NOT NULL CHECK (IN ('speaker_card', 'sponsor_card', 'general_flickr', 'ai_composite'))`                       | Asset category                                                   |
   | `source_ref`               | `TEXT NOT NULL`                                                                                                     | `session_id`, sponsor `id`, Flickr `photo_id`, or milestone slug |
   | `variant`                  | `TEXT NOT NULL CHECK (IN ('cutout', 'circle', 'sponsor', 'flickr', 'ai_composite'))`                                | Visual variant                                                   |
   | `curation_status`          | `TEXT NOT NULL DEFAULT 'pending' CHECK (IN ('pending', 'approved', 'rejected'))`                                    | `approved` on creation for `cover-maker` & `ai_composite`        |
   | `storage_status`           | `TEXT NOT NULL DEFAULT 'remote_only' CHECK (IN ('remote_only', 'pending_upload', 'active', 'archived', 'expired'))` | Lifecycle state                                                  |
   | `storage_path`             | `TEXT`                                                                                                              | Object key inside `social_media_assets` bucket                   |
   | `public_url`               | `TEXT`                                                                                                              | Direct public URL while `active`                                 |
   | `remote_preview_url`       | `TEXT`                                                                                                              | Flickr candidate URL prior to mirror                             |
   | `vision_description`       | `TEXT`                                                                                                              | Groq Vision caption (Flickr only)                                |
   | `vision_tags`              | `TEXT[] NOT NULL DEFAULT '{}'`                                                                                      | Groq Vision keywords (Flickr only)                               |
   | `has_sponsor_logo_warning` | `BOOLEAN NOT NULL DEFAULT false`                                                                                    | Flags visible past-year sponsor logos in Flickr shots            |
   | `buffer_asset_id`          | `TEXT`                                                                                                              | Cached Buffer upload ID; reset to `null` on card overwrite       |
   | `last_used_at`             | `TIMESTAMPTZ`                                                                                                       | `LRU` ordering key                                               |
   | `usage_count`              | `INT NOT NULL DEFAULT 0`                                                                                            | Scheduled dispatch count                                         |
   | `gdrive_file_id`           | `TEXT`                                                                                                              | Google Drive Shared Drive ID (`ai_composite` backup)             |
   | `gdrive_web_view_link`     | `TEXT`                                                                                                              | Google Drive view link                                           |
   | `archived_at`              | `TIMESTAMPTZ`                                                                                                       | Set when `ai_composite` moves to `'archived'`                    |
   | `expired_at`               | `TIMESTAMPTZ`                                                                                                       | Set when `cover-maker` / Flickr moves to `'expired'`             |
   | `created_at`               | `TIMESTAMPTZ NOT NULL DEFAULT now()`                                                                                | Creation timestamp                                               |

4. **`social_campaign_slots`** (partial unique indexes: `UNIQUE (edition, scheduled_date, slot_index) WHERE status <> 'discarded'`; `UNIQUE (edition, trigger_key) WHERE NOT (trigger_type = 'general' AND status = 'discarded')`):

   | Column           | Type / Constraints                                                                                                       | Notes                                                                |
   | ---------------- | ------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------- |
   | `id`             | `UUID PRIMARY KEY DEFAULT gen_random_uuid()`                                                                             | Slot ID                                                              |
   | `edition`        | `VARCHAR(50) NOT NULL`                                                                                                   | Conference edition                                                   |
   | `trigger_type`   | `TEXT NOT NULL CHECK (IN ('ticket_start', 'ticket_countdown', 'cfp_start', 'cfp_end', 'sponsor', 'speaker', 'general'))` | Priority trigger type                                                |
   | `post_category`  | `TEXT NOT NULL CHECK (IN ('ticket', 'cfp', 'sponsor', 'speaker', 'general'))`                                            | Maps to Buffer category tag                                          |
   | `trigger_key`    | `TEXT NOT NULL`                                                                                                          | Idempotency key; discarded `general` slots may be regenerated        |
   | `entity_id`      | `TEXT`                                                                                                                   | Sponsor `id`, Sessionize `session_id`, or milestone slug             |
   | `scheduled_date` | `DATE NOT NULL`                                                                                                          | Target calendar date (`Europe/Madrid`, Mon–Fri)                      |
   | `slot_index`     | `SMALLINT NOT NULL CHECK (slot_index IN (1, 2))`                                                                         | Slot 1 (`weekday_slot_times[1]`) or Slot 2 (`weekday_slot_times[2]`) |
   | `media_asset_id` | `UUID REFERENCES social_media_assets(id) ON DELETE RESTRICT`                                                             | Attached slot visual                                                 |
   | `status`         | `TEXT NOT NULL DEFAULT 'pending_review' CHECK (IN ('pending_review', 'partially_scheduled', 'scheduled', 'discarded'))`  | Rolled up from child posts                                           |
   | `announced_at`   | `TIMESTAMPTZ`                                                                                                            | First successful Buffer dispatch timestamp (30d TTL anchor)          |
   | `facts_snapshot` | `JSONB NOT NULL DEFAULT '{}'::jsonb`                                                                                     | Grounded edition/entity metadata passed to LLM                       |
   | `created_at`     | `TIMESTAMPTZ NOT NULL DEFAULT now()`                                                                                     | Creation time                                                        |
   | `updated_at`     | `TIMESTAMPTZ NOT NULL DEFAULT now()`                                                                                     | Last update time                                                     |

5. **`social_posts`** (`UNIQUE (campaign_slot_id, network)`):

   | Column                  | Type / Constraints                                                                                                                               | Notes                                                                 |
   | ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------- |
   | `id`                    | `UUID PRIMARY KEY DEFAULT gen_random_uuid()`                                                                                                     | Post ID                                                               |
   | `campaign_slot_id`      | `UUID NOT NULL REFERENCES social_campaign_slots(id) ON DELETE CASCADE`                                                                           | Parent slot                                                           |
   | `network`               | `TEXT NOT NULL CHECK (IN ('instagram', 'linkedin', 'twitter', 'bluesky'))`                                                                       | Target channel                                                        |
   | `status`                | `TEXT NOT NULL DEFAULT 'pending_review' CHECK (IN ('pending_review', 'scheduling', 'scheduled', 'failed', 'needs_reconciliation', 'discarded'))` | Dispatch state machine                                                |
   | `generated_content`     | `TEXT NOT NULL`                                                                                                                                  | Latest AI/template copy                                               |
   | `content`               | `TEXT NOT NULL`                                                                                                                                  | Current editable/approved copy                                        |
   | `was_edited`            | `BOOLEAN NOT NULL DEFAULT false`                                                                                                                 | Computed in TypeScript: `content.trim() !== generated_content.trim()` |
   | `generation_provider`   | `TEXT NOT NULL CHECK (IN ('groq', 'openai', 'gemini', 'fallback'))`                                                                              | Provider for latest generation                                        |
   | `generation_model`      | `TEXT NOT NULL`                                                                                                                                  | Exact model identifier                                                |
   | `due_at`                | `TIMESTAMPTZ NOT NULL`                                                                                                                           | Single source of truth for scheduled dispatch UTC instant             |
   | `buffer_channel_id`     | `TEXT`                                                                                                                                           | Bound Buffer channel ID at dispatch                                   |
   | `buffer_tag_id`         | `TEXT`                                                                                                                                           | Buffer category `TagId` attached to post                              |
   | `buffer_post_id`        | `TEXT`                                                                                                                                           | Confirmed Buffer post ID                                              |
   | `scheduling_attempt_id` | `UUID`                                                                                                                                           | Attempt fencing UUID                                                  |
   | `scheduling_started_at` | `TIMESTAMPTZ`                                                                                                                                    | 5-minute stale-lease timestamp                                        |
   | `last_error`            | `TEXT`                                                                                                                                           | Last Buffer/API error                                                 |
   | `approved_by`           | `UUID REFERENCES auth.users(id) ON DELETE SET NULL`                                                                                              | Approving `global_admin`                                              |
   | `approved_at`           | `TIMESTAMPTZ`                                                                                                                                    | Approval timestamp                                                    |
   | `scheduled_at`          | `TIMESTAMPTZ`                                                                                                                                    | Buffer confirmation timestamp                                         |

6. **`social_style_examples`** (`UNIQUE (network, post_category, external_id) WHERE external_id IS NOT NULL`):

   | Column          | Type / Constraints                                                            | Notes                                              |
   | --------------- | ----------------------------------------------------------------------------- | -------------------------------------------------- |
   | `id`            | `UUID PRIMARY KEY DEFAULT gen_random_uuid()`                                  | Example ID                                         |
   | `network`       | `TEXT NOT NULL CHECK (IN ('instagram', 'linkedin', 'twitter', 'bluesky'))`    | Channel                                            |
   | `post_category` | `TEXT NOT NULL CHECK (IN ('ticket', 'cfp', 'sponsor', 'speaker', 'general'))` | Category scope                                     |
   | `source`        | `TEXT NOT NULL CHECK (IN ('buffer_history', 'approved_post'))`                | Origin (`buffer_history` or approved planner post) |
   | `external_id`   | `TEXT`                                                                        | Buffer post ID or internal `social_posts.id`       |
   | `content`       | `TEXT NOT NULL`                                                               | Reference copy                                     |
   | `posted_at`     | `TIMESTAMPTZ`                                                                 | Original timestamp                                 |
   | `created_at`    | `TIMESTAMPTZ NOT NULL DEFAULT now()`                                          | Ingestion timestamp                                |

7. **`social_llm_generation_logs`**:

   | Column                 | Type / Constraints                                                  | Notes                                    |
   | ---------------------- | ------------------------------------------------------------------- | ---------------------------------------- |
   | `id`                   | `UUID PRIMARY KEY DEFAULT gen_random_uuid()`                        | Telemetry row ID                         |
   | `campaign_slot_id`     | `UUID REFERENCES social_campaign_slots(id) ON DELETE SET NULL`      | Linked slot                              |
   | `post_id`              | `UUID REFERENCES social_posts(id) ON DELETE SET NULL`               | Linked single post (regeneration)        |
   | `media_asset_id`       | `UUID REFERENCES social_media_assets(id) ON DELETE SET NULL`        | Linked media (vision/image)              |
   | `task_type`            | `TEXT NOT NULL CHECK (IN ('copy', 'vision', 'image'))`              | AI task                                  |
   | `provider`             | `TEXT NOT NULL CHECK (IN ('groq', 'openai', 'gemini', 'fallback'))` | Provider used                            |
   | `model`                | `TEXT NOT NULL`                                                     | Model ID                                 |
   | `status`               | `TEXT NOT NULL CHECK (IN ('success', 'error'))`                     | Invocation outcome                       |
   | `error_code`           | `TEXT`                                                              | Error code/HTTP status on failure        |
   | `latency_ms`           | `INT`                                                               | Elapsed time                             |
   | `prompt_tokens`        | `INT`                                                               | Input token count                        |
   | `completion_tokens`    | `INT`                                                               | Output token count                       |
   | `total_tokens`         | `INT`                                                               | Total token count                        |
   | `estimated_cost_usd`   | `NUMERIC(10, 6) NOT NULL DEFAULT 0`                                 | Computed via `pricing.ts`                |
   | `superseded_by_log_id` | `UUID REFERENCES social_llm_generation_logs(id) ON DELETE SET NULL` | Linked to newer copy log on regeneration |
   | `created_at`           | `TIMESTAMPTZ NOT NULL DEFAULT now()`                                | Log timestamp                            |

8. **`social_sync_runs`** (tracks background `after()` sync execution for toast + browser notifications):

   | Column           | Type / Constraints                                                              | Notes                                    |
   | ---------------- | ------------------------------------------------------------------------------- | ---------------------------------------- |
   | `id`             | `UUID PRIMARY KEY DEFAULT gen_random_uuid()`                                    | Sync run ID                              |
   | `edition`        | `VARCHAR(50) NOT NULL`                                                          | Target edition                           |
   | `trigger_source` | `TEXT NOT NULL CHECK (IN ('cron', 'manual'))`                                   | Origin (`cron-job.org` or "Sync now")    |
   | `status`         | `TEXT NOT NULL DEFAULT 'running' CHECK (IN ('running', 'completed', 'failed'))` | Execution state                          |
   | `slots_created`  | `INT NOT NULL DEFAULT 0`                                                        | New slots created                        |
   | `posts_created`  | `INT NOT NULL DEFAULT 0`                                                        | New channel drafts created               |
   | `error_message`  | `TEXT`                                                                          | Failure detail if `failed`               |
   | `triggered_by`   | `UUID REFERENCES auth.users(id) ON DELETE SET NULL`                             | Null for cron; `user.id` for manual sync |
   | `started_at`     | `TIMESTAMPTZ NOT NULL DEFAULT now()`                                            | Start time                               |
   | `finished_at`    | `TIMESTAMPTZ`                                                                   | Completion/failure time                  |

- **Conditional SQL Dispatch (`dispatch.ts`)**:
  - `dispatch.ts` executes RLS-enforced conditional `UPDATE` statements via Supabase client calls:
    - **Atomic Claim (with 5-minute stale-lease recovery and stale `due_at` forward snap)**: First verify the parent slot has `media_asset_id IS NOT NULL` and load the existing post (`generated_content`, `due_at`). In TypeScript, compute `effectiveDueAt` (if `due_at <= now + 5 minutes`, advance to the next open weekday slot in `Europe/Madrid`, returning `{ newDueAt, newDate, newSlotIndex, wasAdvanced }`) and `wasEdited = finalContent.trim() !== existing.generated_content.trim()`. Execute conditional `UPDATE social_posts SET status = 'scheduling', scheduling_attempt_id = $attemptId, scheduling_started_at = now(), last_error = null, content = $finalContent, was_edited = $wasEdited, due_at = $effectiveDueAt WHERE id = $postId AND buffer_post_id IS NULL AND (status IN ('pending_review', 'failed') OR (status = 'scheduling' AND scheduling_started_at < now() - interval '5 minutes'))`. If zero siblings on the slot are `'scheduled'` and `due_at` advanced, also update parent `social_campaign_slots` (`scheduled_date`, `slot_index`).
    - **Confirm Scheduled**: Fenced by `WHERE id = $postId AND status = 'scheduling' AND scheduling_attempt_id = $attemptId`, sets `status = 'scheduled'`, `buffer_post_id`, `scheduled_at = now()`, `approved_by`, `approved_at`. Persists `buffer_asset_id` on `social_media_assets` if uploaded/refreshed during this dispatch, sets `social_campaign_slots.announced_at = coalesce(announced_at, now())`, updates parent `social_campaign_slots.status` (`scheduled` when all non-discarded children are `'scheduled'`, otherwise `partially_scheduled`), increments `social_media_assets.usage_count` / `last_used_at`, and inserts approved text into `social_style_examples` (`source = 'approved_post'`, keeping both edited and unedited approved posts as agreed because no separate human-only corpus exists for 2027).
    - **Failure / Uncertain**: Fenced by `scheduling_attempt_id = $attemptId`, sets `status` to `'failed'` or `'needs_reconciliation'` and updates `last_error`.
    - **Reconciliation (`reconcilePostAction`)**: Queries Buffer's live queue (`findMatchingQueuePost()`), then either transitions `'needs_reconciliation'` -> `'scheduled'` (binding `buffer_post_id`) or -> `'failed'` (updating `last_error`).
- **Slot vs. Channel-Post Granularity**:
  - **Slot discard (`discardSlotAction`)**: Marks parent `social_campaign_slots` `'discarded'` and non-scheduled child `social_posts` `'discarded'`; rejects with a conflict error if ANY child post is `'scheduled'`, `'scheduling'`, or `'needs_reconciliation'`.
  - **Single-post discard (`discardPostAction`)**: Marks only that `social_posts` row `'discarded'`, rolling parent slot to `'discarded'` only when all siblings are `'discarded'`.
  - **Slot media swap (`swapSlotMediaAction`)**: Allowed only while zero child posts are `'scheduled'` or `'scheduling'`.
  - **Slot batch approval (`approveSlotAction`)**: Uploads `buffer_asset_id` **once at the slot level** (re-uploading automatically once if Buffer rejects a stale cached `buffer_asset_id`), then fans out enabled channel `createPost` claims and Buffer mutations in parallel via `Promise.allSettled`.

### 4. 7-Day Rolling Weekday Planner and Monthly Calendar

Implemented across focused submodules under `lib/social-planner/` (`planner.ts`, `planner-dates.ts`, `sessionize-all.ts`):

- **Calendar Grid & Timezone Math (`planner-dates.ts`)**:
  - Computes `[today, today + 6 days]` in `Europe/Madrid` (Monday–Friday publishing days only; Saturday and Sunday are always skipped).
  - Uses `date-fns` (`^4.4.0`) and `Intl.DateTimeFormat` (`timeZone: "Europe/Madrid"`). When reading critical dates from `config/editions/[year].ts` (`tickets.categories[].startDate/endDate`, `cfp.startDay/endDay`), **strip times and compare calendar dates (`YYYY-MM-DD`) only** (parsing the ISO date prefix or UTC/fixed-offset calendar date without shifting `23:59:59+01:00` summer timestamps into the next CEST day).
  - Target UTC `due_at` timestamps combine `scheduled_date` + `weekday_slot_times[slot_index - 1]` in `Europe/Madrid` (resolving CET `+01:00` vs CEST `+02:00` at the target publish date).
- **Strict Trigger Priority Order**: **`tickets countdown` -> `cfp` -> `sponsors` -> `speakers` -> `general_flickr`**:
  1.  **Tickets (`ticket_countdown`, `ticket_start`)**: Normalize ticket category slug via `name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")`. Evaluate `startDate` launch and `endDate - 7d`, `endDate - 3d`, `endDate - 1d` countdowns. Skip any launch or countdown whose `YYYY-MM-DD` date falls in the past (`< today`) OR on Saturday/Sunday (no Friday/Monday shifting). Spill >2 milestone overflows on a single weekday forward to the next open weekday slot inside `[today, today + 6 days]`, enforcing at most 1 milestone per entity per `scheduled_date`.
  2.  **CFP (`cfp_start`, `cfp_end`)**: Evaluate `cfp.startDay` launch and `cfp.endDay` countdowns (`7d`, `3d`, `1d`) with the same calendar-date-only math and Saturday/Sunday skip. Coinciding weekdays (such as `2027-03-01` for `cfp.endDay` and `Early Bird` `startDate`) occupy Slot 1 and Slot 2 naturally; overflow past Slot 2 spills forward within the 7-day window.
  3.  **Sponsors (`sponsor`)**: Query Supabase `sponsors` for `CURRENT_EDITION` where `status = 'published'` (`needs_review` sponsors remain dormant until published), excluding any `entity_id` present in any `social_campaign_slots` row (including `'discarded'` tombstones). Attach an active `sponsor_card` (`lazy HEAD` check promotes `'pending_upload'` -> `'active'` first; missing cards appear in the Missing Assets banner).
  4.  **Speakers (`speaker`)**: Fetch Sessionize `/view/All` via `fetchSessionizeEndpoint(..., { cache: "no-store" })` typed in `sessionize-all.ts` (reusing `Category`, `QuestionAnswer`, `Link`, `Speaker`, `Talk` from `hooks/types.ts`, noting `/view/All` sessions carry `speakers: string[]`). Ignore web-only `hideSpeakers` / `hideTalks` flags in `2027.ts`. Exclude service sessions (`isServiceSession`), unconfirmed sessions (`status !== "Accepted"` where present or unconfirmed speakers), and any `session_id` already present in `social_campaign_slots`. Attach an active `speaker_card` (`cutout` preferred, `circle` fallback; `facts_snapshot` includes `sessionId`, `talkTitle`, `speakerNames`, `speakerHandles`, `track`, `room`).
  5.  **General Flickr Filler (`general_flickr`)**: Fill remaining open weekday slots within a **2-weekday lookahead** (`[today, today + 1..2 weekdays]`) so higher-priority triggers arriving later in the 7-day window are never starved. Select active, approved `general_flickr` rows ordered by `last_used_at ASC NULLS FIRST` (preferring items outside `flickr_reuse_cooldown_days`). If a milestone or filler slot has zero eligible images, skip creation and record it in the Missing Assets banner rather than creating a media-less slot.
- **Milestone Media Priority & Channel Filtering**:
  - Ticket and CFP milestone slots prefer an active `ai_composite` row whose `source_ref` matches the milestone key prefix (`{edition}:ticket:{slug}` or `{edition}:cfp`), falling back to `LRU` `general_flickr` (marked in `facts_snapshot` so admins can replace it with an AI composite in Review Queue before approval).
  - Drafts are generated only for `social_channel_settings` rows where `enabled = true`.
- **`trigger_key` Format**: `{edition}:ticket:{slug}:{launch|countdown-7d|countdown-3d|countdown-1d}`, `{edition}:cfp:{start|end-7d|end-3d|end-1d}`, `{edition}:sponsor:{sponsor_id}`, `{edition}:speaker:{session_id}`, `{edition}:general:{YYYY-MM-DD}:slot-{1|2}`.
- **Category & Buffer Tag Mapping**: Maps `trigger_type` to `post_category` (`ticket | cfp | sponsor | speaker | general`), attaches the matching Buffer `TagId` from `social_planner_settings.buffer_tag_mappings`, and loads up to 5 recent `social_style_examples` matching `(network, post_category)`.
- **Weekly and Monthly Calendar UI (`PlannerCalendarView.tsx`)**: Toggle between a **Weekly (7-day)** strip (`[today, today + 6 days]` weekday cards showing Slot 1 & Slot 2 status, category badge, image thumbnail, and quick jump to Review Queue) and a **Monthly** weekday grid (fetching slots for the selected month via `getMonthSlotsAction`, displaying up to 2 slot pills per Mon–Fri cell with category colors and status indicators, plus a read-only click drawer inspecting posts and `facts_snapshot`).

### 5. External Integration Contracts

- **Buffer GraphQL & URL Upload (`lib/social-planner/buffer.ts`, `15s` request timeout)**:
  - GraphQL endpoint `POST https://api.buffer.com` (`Authorization: Bearer $BUFFER_API_KEY`):
    - Directory & tags: `query { account { organizations { id channels { id service name isDisconnected } } } }` and `query { tagsV2(first: 50, input: { organizationId }) { edges { node { id name color } } } }`. Validation fails in Settings if enabled channels belong to different organizations; `createPost` skips any channel where `isDisconnected = true` and records a channel warning.
    - History sync: `query { posts(first: 50, input: { organizationId, filter: { status: [sent], channelIds, tagIds: [tagId] } }) { edges { node { id text dueAt channelId assets { id } } } } }`.
    - Create post: `mutation { createPost(input: { text, channelId, schedulingType: automatic, mode: customScheduled, dueAt, tagIds, assets: [{ image: { id: bufferAssetId } }] }) { ... on PostActionSuccess { post { id dueAt } } ... on MutationError { message } } }`. When a category has no mapped `TagId` in `buffer_tag_mappings`, omit `tagIds` from `createPost` and display a configuration banner in Settings.
  - Media upload (`assets:write` + `assets:read` scopes): `POST https://uploads.buffer.com/uploads/url` with `{ url: publicUrl, organizationId }` (no `tus` fallback needed because all bucket assets are public URLs `<= 2,000,000` bytes). Handle HTTP `200` (`{ id, status: "ready" }`) and HTTP `202` (`{ id, status: "processing" }`, polling `GET https://uploads.buffer.com/uploads/{id}` up to 3 times at `2s` intervals). If `createPost` rejects with an asset/media error on a cached `buffer_asset_id`, clear `buffer_asset_id`, re-upload once via `uploads/url`, and retry `createPost` once.
  - Error classification & queue reconciliation: `MutationError` or HTTP 4xx -> `BufferRejectedError` (`status = 'failed'`); timeout, HTTP 5xx, or network failure -> `BufferUncertainResultError` (`status = 'needs_reconciliation'`). `findMatchingQueuePost()` queries `posts` (`status: [scheduled, sent]`), strips URLs (which Buffer shortens/rewrites) from both strings before comparing normalized text (`>= 85%` prefix/token overlap) within `dueAt ± 5 minutes`.
- **Feature-Flagged AI Clients (`flags.ts`, `ai-copy.ts`, `ai-vision.ts`, `ai-image.ts`, `pricing.ts`)**:
  - **Two Vercel Flags (`flags.ts`)**:
    - `socialPlannerFallbackAiProvider`: key `"social-planner-fallback-ai-provider"`, type `"openai" | "gemini"`, `defaultValue: "openai"`, options `[{ value: "openai", label: "OpenAI" }, { value: "gemini", label: "Gemini" }]`, `adapter: vercelAdapter`.
    - `socialPlannerImageProvider`: key `"social-planner-image-provider"`, type `"openai" | "gemini"`, `defaultValue: "openai"`, options `[{ value: "openai", label: "OpenAI" }, { value: "gemini", label: "Gemini" }]`, `adapter: vercelAdapter`.
  - **Text Copy (`ai-copy.ts`, `8s` timeout, concurrency `3` via `Promise.allSettled`, `maxSlotsPerRun = 6`)**: Generates all enabled channel copies in 1 structured JSON call (`{ instagram?, linkedin?, twitter?, bluesky? }`), reducing LLM calls from 4 per slot to 1; single-network regeneration targets 1 channel. Chain: **Groq** (`POST https://api.groq.com/openai/v1/chat/completions`, `GROQ_MODEL` default `llama-3.3-70b-versatile`, `response_format: { type: "json_object" }`) -> **Flagged Fallback** (`socialPlannerFallbackAiProvider`): **OpenAI** (`POST https://api.openai.com/v1/chat/completions`, `OPENAI_MODEL=auto` resolving via `GET /v1/models`, fallback `gpt-6.1-terra`) OR **Gemini** (`POST https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_MODEL}:generateContent`, `GEMINI_MODEL` default `gemini-2.5-flash`, `responseMimeType: "application/json"`) -> **Deterministic Template Fallback** (one per `(post_category, network)`). Any generated string exceeding `social_channel_settings.max_chars` truncates cleanly at the last sentence or word boundary plus `…` while preserving the call-to-action link. On single-post regeneration, look up the latest active copy log (`post_id = $postId AND task_type = 'copy' AND superseded_by_log_id IS NULL`) and update its `superseded_by_log_id` to the new log ID.
  - **Flickr Gallery Vision Screening (`ai-vision.ts`, `15s` timeout, Flickr galleries ONLY)**: Evaluates up to `5` candidate photos per Server Action invocation from `social_planner_settings.flickr_source_year` using Groq Vision (`GROQ_VISION_MODEL` default `qwen/qwen3.8-27b`, `image_url` blocks). Outputs structured `{ keep, has_sponsor_logo_warning, description, tags }`: `keep: true` stays `'pending'` with stored metadata for admin approval (`has_sponsor_logo_warning` flags visible prior-edition sponsor logos); `keep: false` writes `curation_status = 'rejected'` and `storage_status = 'remote_only'`. Never invoked on speaker or sponsor cards.
  - **AI Composite Image Generation (`ai-image.ts`, `45s` timeout)**: Uses `socialPlannerImageProvider` to combine a selected `social_media_assets` Flickr photo + repo DevBcn logo (`public/assets/img/logo/logo.png`) + admin-provided/edited milestone text (headline, edition/dates, CTA) into a JPEG saved at `{edition}/ai-composites/{slug}-{timestamp}.jpg` (`curation_status = 'approved'`, `storage_status = 'active'`):
    - **OpenAI (`OPENAI_IMAGE_MODEL` default `gpt-image-1`)**: `POST https://api.openai.com/v1/images/edits` (`multipart/form-data`, repeated `image[]` fields for Flickr image + `logo.png`, `size: "1024x1536"`, `output_format: "jpeg"`, `output_compression: 85` so output stays `<= 2,000,000` bytes).
    - **Gemini (`GEMINI_IMAGE_MODEL` default `gemini-2.5-flash-image`)**: `POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent` with two `inline_data` parts + prompt (`responseModalities: ["TEXT", "IMAGE"]`), then re-encoded to JPEG (`<= 2,000,000` bytes) via `sharp` (`sharp` promoted to runtime `dependencies` in `package.json`).
    - Uploads to `social_media_assets` bucket immediately, then runs best-effort Shared Drive backup (`10s` timeout; failures are logged and retried by `archive.ts` rather than rolling back a usable milestone asset).
  - **Telemetry & Pricing (`pricing.ts`)**: Static rate table (`llama-3.3-70b-versatile`: `$0.59/$0.79` per 1M tokens; `qwen/qwen3.8-27b`: `$0.20/$0.60`; `gpt-4.1-mini`: `$0.40/$1.60`; `gemini-2.5-flash`: `$0.30/$2.50`; `gpt-image-1`: `$0.167`/image; `gemini-2.5-flash-image`: `$0.039`/image; unknown fallback `$1.00/$3.00` per 1M tokens or `$0.04`/image). `metrics.ts` computes: `uneditedApprovalRate = approvedUnedited / totalDecided`, `editedApprovalRate = approvedEdited / totalDecided`, `regenerationRate = supersededLogs / totalCopyLogs`, `discardRate = discardedPosts / totalDecided`, `avgLatencyMs`, `totalTokens`, `totalCostUsd`.
- **Flickr Pro Importer (`lib/social-planner/flickr.ts`)**:
  - Verified Flickr REST API endpoint (`https://api.flickr.com/services/rest/`, `format=json&nojsoncallback=1`) reading `social_planner_settings.flickr_source_year`:
    - Primary search: `method=flickr.photos.search&api_key=...&user_id=$FLICKR_USER_NSID` (Flickr `NSID` = numeric user identifier) `&min_taken_date=${year}-01-01&max_taken_date=${year}-12-31&extras=date_taken,url_l,url_c,url_m,tags,description&per_page=50&page=...`.
    - Album fallback (for photos missing EXIF taken dates): `method=flickr.photosets.getList` -> filter albums matching year -> `method=flickr.photosets.getPhotos` with `extras=date_taken,url_l,url_c,url_m`.
    - JSON response parses `photos.photo[]` (`{ id, owner, secret, server, title, datetaken, url_l?, url_c?, url_m? }`) or `photoset.photo[]`. Pick the highest-resolution available URL (`url_l` 1024px -> `url_c` 800px -> `url_m` 640px), verify `Content-Length <= 2,000,000` bytes on download, and mirror approved items to `{edition}/flickr/{flickr_photo_id}.jpg`.
- **Google Drive Shared Drive Backup (`lib/social-planner/gdrive.ts`)**:
  - Parses base64 `GOOGLE_SERVICE_ACCOUNT_JSON`, signs RS256 JWT via Node `crypto` (`scope: https://www.googleapis.com/auth/drive`), exchanges at `https://oauth2.googleapis.com/token`, finds/creates edition subfolder under Workspace Shared Drive `GDRIVE_SOCIAL_ARCHIVE_FOLDER_ID` (`supportsAllDrives=true&includeItemsFromAllDrives=true`), and uploads `ai_composite` JPEGs via `POST https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true`. (Shared Drive avoids Google Service Account 0 GB personal Drive `storageQuotaExceeded` errors.)
- **Storage Lifecycle Sweep (`lib/social-planner/archive.ts`, `POST /api/cron/social-planner/archive`)**:
  - Accepts Zod-validated `{ dryRun?: boolean, limit?: number }` (`dryRun` default `false`, `limit` default `25`, max `100`) and returns `{ dryRun, scanned, deleted, archived, skipped, errors }`.
  - Excludes any asset linked to a `social_campaign_slots` row with any child `social_posts` row in `pending_review | scheduling | failed | needs_reconciliation`.
  - Deletes expired `cover-maker` `speaker_card` / `sponsor_card` objects 30 days after `social_campaign_slots.announced_at` (or 90 days after `getEditionConfig(edition).event.endDay` if never announced), setting `storage_status = 'expired'`, `expired_at = now()`, `public_url = null`.
  - Deletes 180-day `general_flickr` objects (`storage_status = 'expired'`, `expired_at = now()`, `public_url = null`).
  - Verifies `gdrive_file_id IS NOT NULL` (uploading via `gdrive.ts` if missing) before deleting 180-day `ai_composite` objects (`storage_status = 'archived'`, `archived_at = now()`, `public_url = null`).
- **Signed Upload Handshake (`app/api/sponsors/[year]/route.ts`, `/api/cron/social-planner/assets/register`)**:
  - `GET /api/sponsors/[year]`: Queries Supabase directly using `createAdminClient()` (uncached, optional `?status=published` query filter) selecting `id, name, category, logo_url` and returning `{ id, name, category, image }` so `getSponsorsForEdition()` and public `EditionConfig` types stay unchanged.
  - `POST /api/cron/social-planner/assets/register`: Authenticates via `API_AUTH_TOKEN` (shared with `dev-bcn/cover-maker` rather than exposing `CRON_SECRET`), validates batch manifest via Zod v4 (`edition`, `assetKind`, `sourceRef`, `variant`, `contentType = 'image/png'`), ignores entities whose slot is already announced and expired, derives deterministic paths (`{edition}/speakers/{sourceRef}-{variant}.png` or `{edition}/sponsors/{sourceRef}.png`) and `public_url` server-side, upserts `social_media_assets` (`curation_status = 'approved'`, `storage_status = 'pending_upload'`, `buffer_asset_id = null`), and returns one-shot `createSignedUploadUrl(storagePath, { upsert: true })` URLs. `planner.ts` promotes `'pending_upload'` rows to `'active'` via lazy `HEAD public_url` (`5s` timeout) verification before slot selection.
- **Public Server/Action Contracts**:
  - `lib/shared/social-planner-types.ts`: Exports `SocialNetwork`, `PostCategory`, `TriggerType`, `AssetKind`, `StorageStatus`, `CurationStatus`, `PostStatus`, `AiProvider`, `SyncRunSnapshot`, `PlannerSnapshot`, `MonthCalendarSlot`, `ProviderMetricRow`, `ActionResult<T>`.
  - `lib/social-planner/actions/*` (15 actions, all returning `ActionResult<T>`):
    - `sync.ts`: `triggerSyncAction`, `getSyncRunStatusAction`, `getMonthSlotsAction`.
    - `media.ts`: `listFlickrGalleryAction`, `importAndScreenFlickrAction`, `curateMediaAction`, `generateCompositeImageAction`.
    - `posts.ts`: `updatePostAction`, `discardPostAction`, `discardSlotAction`, `swapSlotMediaAction`, `regeneratePostAction`, `approvePostAction`, `approveSlotAction`, `reconcilePostAction`.
    - `settings.ts`: `updateSettingsAction`, `syncBufferDirectoryAndHistoryAction`.

### 6. UI Boundaries, ESLint Compliance, and SCSS Isolation

- **Module & Lint Compliance (`eslint.config.mjs`, `.eslint-rules/no-generic-names.js`)**: Every file under `lib/social-planner/` and `components/admin/social-planner/` stays under `400` lines, `complexity <= 12`, and `max-depth: 3`, avoids `let`, preserves comment rules (no comments stating what code does), avoids banned suffixes (`Service`, `Manager`, `Helper`, `Utils`, `Processor`, `Data`), and uses `<img>` for external/staging media previews (`@next/next/no-img-element` is off).
- **Client/Server Boundary**: Client-safe DTOs live in `lib/shared/social-planner-types.ts`; server Zod v4 validation schemas live in `lib/social-planner/schemas.ts`. Components under `components/admin/social-planner/` never import from `app/` and receive initial data via props from `app/admin/(dashboard)/social-planner/page.tsx`, invoking Server Actions from `lib/social-planner/actions/*` + `router.refresh()`.
- **SCSS Isolation (`stylelint.config.mjs`)**: `app/admin/(dashboard)/social-planner/page.tsx` imports `styles/admin-social-planner.scss` (SCSS only—no Tailwind CSS or CSS Modules), scoping all rules under `.social-planner-workspace` across 3 modular partials under `styles/admin-social-planner/` (each `< 500` lines; `styles/admin.scss` stays untouched at 499 lines).

## Alternatives Considered

### Alternative A: Migrate `dev-bcn/cover-maker` Card Rendering into Next.js (or Dual Hybrid Renderer)

- **Pros**: Single TypeScript codebase and synchronous card generation in `/admin/social-planner`.
- **Cons**: Running `rembg[cpu]` ONNX inference inside Vercel serverless functions exceeds bundle and memory limits; dropping cutouts loses existing visual quality, and a dual renderer duplicates coordinate/font maintenance across Python and TypeScript.
- **Reason for Rejection**: `dev-bcn/cover-maker` already generates speaker and sponsor cards in GitHub Actions, and signed Supabase upload URLs integrate those PNGs without bloating Next.js or sharing `service_role` keys.

### Alternative B: Direct Social Network APIs Instead of Buffer

- **Pros**: No dependency on Buffer's GraphQL API or Buffer subscription tiers.
- **Cons**: Requires building and maintaining four separate OAuth 2.0 / AT Protocol / Meta Graph / LinkedIn token refresh flows, image upload pipelines, and rate-limit handlers inside `devbcn-nextjs`.
- **Reason for Rejection**: One Buffer organization token covers Instagram, LinkedIn, Twitter/X, and Bluesky with unified scheduling and category tags (`tagsV2`).

### Alternative C: AWS S3 or Cloudflare R2 Instead of Supabase Storage + Google Drive

- **Pros**: Cheaper object storage per GB with no 180-day expiration pressure.
- **Cons**: Introduces another cloud vendor, IAM credential lifecycle, and bucket configuration when the project already uses Supabase Storage (`sponsor_logos`) and DevBcn already uses Google Drive.
- **Reason for Rejection**: 30-day (`cover-maker`) and 180-day (`general_flickr` / `ai_composite`) Supabase Storage retention paired with Google Drive backup for AI composites keeps storage within existing project infrastructure.

### Alternative D: Unauthenticated Flickr Public Feed (`photos_public.gne`) or Manual-Only Uploads

- **Pros**: No Flickr API key required.
- **Cons**: Exposes only the latest 20 public photos without year filtering, exhausting quickly across a 6-to-7-month weekday cadence.
- **Reason for Rejection**: DevBcn already holds a Flickr Pro account, enabling `flickr.photos.search` year filtering and gallery curation.

### Alternative E: Dedicated `social_manager` RBAC Role or Env-Var Allowlist

- **Pros**: Separates social planner permissions from sponsor management.
- **Cons**: Adds Postgres enum migrations and split admin UI gating; an env-var allowlist bypasses Postgres `RLS`.
- **Reason for Rejection**: Existing `global_admin` and `contact` roles match DevBcn's admin-vs-sponsor-representative boundary.

### Alternative F: Auto-Dispatch or Auto-Schedule Ahead into Buffer

- **Pros**: Publishes automatically without periodic admin login.
- **Cons**: Risks publishing unverified AI copy, wrong prices/dates, or defective composite images, and creates conflicting edits if modified in Buffer's web UI.
- **Reason for Rejection**: Manual `global_admin` approval is required before any post reaches Buffer.

### Alternative G: GitHub Actions or Vercel Cron for Daily Sync

- **Pros**: Avoids an external scheduler account.
- **Cons**: GitHub Actions cron schedules drift and disable after 60 inactive days; Vercel Hobby cron has coarse timing windows and strict job limits.
- **Reason for Rejection**: `cron-job.org` provides exact-minute daily triggers independent of hosting plan limits and repo commit activity.

## Drawbacks

- **External service dependencies**: Scheduling depends on Buffer's GraphQL API (currently beta) and `cron-job.org` availability; Buffer schema changes or cron downtime halt new draft generation or dispatch until resolved.
- **Cross-repository coordination**: Speaker and sponsor card availability depends on keeping `dev-bcn/cover-maker` aligned with `/api/cron/social-planner/assets/register` and `app/api/sponsors/[year]/route.ts`.
- **Workspace Shared Drive prerequisite**: Google Drive backups require a Google Workspace Shared Drive (`supportsAllDrives=true`), because standard Google Service Accounts carry 0 GB personal Drive quota.
- **Manual review cadence**: Because auto-publishing is disabled and `general_flickr` uses a 2-weekday lookahead, organizers must review the queue every few days to keep weekday Buffer slots populated.
- **Static model pricing maintenance**: `pricing.ts` relies on a static rate map that requires manual updates if Groq, OpenAI, or Gemini change token or image pricing.

## Risks & Mitigations

- **Cron and UI sync timeout on large backlogs or degraded LLMs**: Mitigated by returning `HTTP 202` / `{ runId }` immediately via Next.js 16 `after()` + `social_sync_runs` tracking, capping creation at `maxSlotsPerRun = 6`, processing batches of `3` via `Promise.allSettled` with `8s` text LLM timeouts, fanning out `createPost` mutations in parallel, running `cron-job.org` sync at `07:00 UTC` (cleanly after `cover-maker`'s `06:00 UTC` run and before `10:00 Europe/Madrid` Slot 1), and isolating cleanup on `/api/cron/social-planner/archive` (`03:00 UTC`).
- **External CI secret compromise in `dev-bcn/cover-maker`**: Mitigated by authenticating `/assets/register` with `API_AUTH_TOKEN` (already held by `cover-maker`, keeping `CRON_SECRET` and `STORAGE_SUPABASE_SERVICE_ROLE_KEY` isolated to `devbcn-nextjs`) and issuing path-scoped `createSignedUploadUrl` URLs.
- **Google OAuth open-signup or role-bypass redirects**: Mitigated by gating `next` targets inside `resolvePostLoginDestination()`, immediately executing `signOut()` + `adminClient.auth.admin.deleteUser()` on unrecognized users in `/auth/callback`, checking `email_confirmed_at` before sponsor email linking, and requiring Supabase Automatic Identity Linking.
- **AI factual drift and text rendering defects in composite images**: Mitigated by passing immutable edition facts JSON separately from style prompts, restricting Groq Vision strictly to Flickr gallery curation (`<= 5` per batch), and requiring human review before any post dispatches to Buffer.
- **Uncertain Buffer responses and slot upload races**: Mitigated by atomic conditional SQL claims with a 5-minute lease recovery window, persisting auto-advanced `due_at` inside the claim before calling `createPost`, uploading `buffer_asset_id` once per slot, and providing live Buffer queue inspection (`findMatchingQueuePost()`).
- **Network media rejections**: Mitigated by constraining the `social_media_assets` bucket to `image/png, image/jpeg` and `<= 2,000,000` bytes at upload/import time (`gpt-image-1` JPEG output / `sharp` JPEG normalization).

## Non-Functional Requirements

- **Security & Privacy**:
  - Server secrets (`BUFFER_API_KEY`, `GROQ_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY`, `FLICKR_API_KEY`, `CRON_SECRET`, `API_AUTH_TOKEN`, `FLAGS_SECRET`, `STORAGE_SUPABASE_SERVICE_ROLE_KEY`, `GOOGLE_SERVICE_ACCOUNT_JSON`) are never prefixed with `NEXT_PUBLIC_`.
  - Admin UI reads and Server Actions use `createClient()` (`NEXT_PUBLIC_STORAGE_SUPABASE_ANON_KEY`) so Postgres `RLS` enforces `is_global_admin(auth.uid())` natively; `createAdminClient()` stays restricted to cron routes, `/auth/callback`, `/api/sponsors/[year]`, and `after()` sync workers following `assertGlobalAdmin()`.
  - Cron endpoints validate `CRON_SECRET` (and `/assets/register` validates `API_AUTH_TOKEN`) via `lib/server/bearer-auth.ts` (`Buffer.length` guard + `crypto.timingSafeEqual`), and all inputs validate with Zod v4.
  - All styling uses SCSS only (`styles/admin-social-planner.scss` + partials under `.social-planner-workspace`; no Tailwind or CSS Modules).
- **Performance & Latency**:
  - HTTP trigger endpoints return immediately (`HTTP 202` / `{ runId }`) while `after()` background execution runs under `maxDuration = 60` (`8s` text LLM timeout, `<= 3` concurrent slot LLM calls, `15s` Buffer/Vision timeout, `45s` AI composite generation timeout, `10s` best-effort Drive backup, `25` assets default per archival sweep).
- **Rollout & Rollback**:
  - Before applying migrations to an existing production database via `supabase db push`, run `supabase migration repair --status applied 20260101000000` so the baseline schema snapshot is marked applied without re-running non-idempotent DDL on live tables. Existing `sponsors`, `job_offers`, `user_roles`, and `sponsor_users` data stay intact.
  - Rollback steps: disable `cron-job.org` sync/archive jobs, remove the `Social Planner` link in `app/admin/(dashboard)/layout.tsx`, revert Google OAuth additions in `app/admin/login/page.tsx`, `app/auth/callback/route.ts`, and `lib/auth/portal-access.ts`, remove `socialPlannerFallbackAiProvider` and `socialPlannerImageProvider` from `flags.ts`, and disable `--upload-supabase` in `dev-bcn/cover-maker`.

## Additional Resources

- [anyulled/findly](https://github.com/anyulled/findly): Reference repository for review-first post scheduling and Buffer dispatch patterns.
- [dev-bcn/cover-maker](https://github.com/dev-bcn/cover-maker): Existing Python pipeline generating speaker and sponsor cards.
- [RFC 0001: Design-Before-Code Culture](./0001-design-before-code.md), [ARCHITECTURE.md](../../ARCHITECTURE.md), [portal-access.ts](../../lib/auth/portal-access.ts), and [flags.ts](../../flags.ts): Repository conventions, auth boundaries, and Vercel Flags setup.
- [Buffer GraphQL & Upload Documentation](https://developers.buffer.com): `createPost`, `posts`, `tagsV2`, and `uploads.buffer.com/uploads/url` APIs.
- [OpenAI Images Edit API](https://platform.openai.com/docs/api-reference/images/createEdit), [Gemini Image Generation API](https://ai.google.dev/gemini-api/docs/image-generation), [Groq Vision API](https://console.groq.com/docs/vision), and [Flickr Services REST API](https://www.flickr.com/services/api/): Verified media generation, vision, and gallery endpoints (`flickr.photos.search`, `flickr.photosets.getList`, `flickr.photosets.getPhotos`).

## Future Improvements

- **Standardize fallback and image AI models**: Once AI Metrics accumulates sufficient approval-rate and cost data across Groq, OpenAI, and Gemini runs, lock in the winning model per flag and retire losing branches.
- **Optional low-risk auto-dispatch**: Allow opting fixed milestone categories into automatic Buffer scheduling after prompt approval rates stabilize.
- **Post-publish engagement correlation**: Import Buffer post impression/click analytics to correlate prompt variants with audience engagement.
- **Automated edition pre-flight**: Pre-check `CURRENT_EDITION` dates and Buffer channel/tag bindings before a new conference year opens.

---

## Detailed Implementation Plan

Work is partitioned vertically by **Critical User Journey (CUJ)** into 6 incremental phases. Phase 2 precedes Phase 3 so curated Flickr assets (`general_flickr`) and AI milestone composites (`ai_composite`) exist in `social_media_assets` before the Phase 3 planner attempts slot generation. Each phase ends with a buildable, linted, and tested vertical slice.

### Phase 1 — CUJ 1: Admin Google OAuth, Role Isolation, Baseline DB, Feature Flags & Workspace Shell

1.  **`supabase/config.toml` (Create)** — Local Supabase CLI configuration enabling `supabase db reset` and `supabase db lint`.
2.  **`supabase/migrations/20260101000000_baseline_schema.sql` (Create)** — Baseline migration derived from `supabase/schema.sql` (`sponsors`, `sponsor_categories`, `user_roles`, `sponsor_users`, `job_offers`, `is_global_admin(auth.uid())`, `sponsor_logos` bucket) so fresh resets succeed.
3.  **`supabase/migrations/20261218000001_social_planner_schema.sql` (Create)** — Additive migration creating the `social_media_assets` Storage bucket (`2000000` byte cap, `image/png`, `image/jpeg`, `is_global_admin` write RLS), the 8 Postgres tables (`social_planner_settings` seeded with `id = 1`, `social_channel_settings` seeded with 4 networks, `social_media_assets`, `social_campaign_slots`, `social_posts`, `social_style_examples`, `social_llm_generation_logs`, `social_sync_runs`), partial unique indexes, and `is_global_admin(auth.uid())` `RLS` policies.
4.  **`supabase/schema.sql` (Modify)** — Sync canonical snapshot with `20261218000001_social_planner_schema.sql`.
5.  **`.env.example` (Modify)** — Group entries into three sections: Client-Public (`NEXT_PUBLIC_STORAGE_SUPABASE_URL`, `NEXT_PUBLIC_STORAGE_SUPABASE_ANON_KEY`), Server-Only Secrets (`STORAGE_SUPABASE_SERVICE_ROLE_KEY=your_service_role_key`, `API_AUTH_TOKEN`, `FLAGS_SECRET`, `BUFFER_API_KEY`, `GROQ_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY`, `FLICKR_API_KEY`, `FLICKR_USER_NSID`, `CRON_SECRET`, `GOOGLE_SERVICE_ACCOUNT_JSON`, `GDRIVE_SOCIAL_ARCHIVE_FOLDER_ID`), and Model/Config Defaults (`GROQ_MODEL=llama-3.3-70b-versatile`, `GROQ_VISION_MODEL=qwen/qwen3.8-27b`, `OPENAI_MODEL=auto`, `OPENAI_IMAGE_MODEL=auto` (fallback `gpt-6.1-terra` / `gpt-image-2.6-sunburst`; `gpt-image-1` was shut down Oct 23, 2026), `GEMINI_MODEL=gemini-2.5-flash`, `GEMINI_IMAGE_MODEL=gemini-2.5-flash-image`).
6.  **`package.json` & `flags.ts` (Modify)** — Move `sharp` from `devDependencies` to `dependencies` in `package.json`; add `socialPlannerFallbackAiProvider` (`social-planner-fallback-ai-provider`, `"openai" | "gemini"`, default `"openai"`) and `socialPlannerImageProvider` (`social-planner-image-provider`, `"openai" | "gemini"`, default `"openai"`) in `flags.ts` using `@flags-sdk/vercel` (`vercelAdapter`).
7.  **`lib/auth/portal-access.ts` (Modify)** — Update `resolvePostLoginDestination(access, nextPath)` to gate `/admin*` redirects on `access.isGlobalAdmin` (defaulting to `"/admin"`) and route denied `/admin*` attempts to `/admin/login?error=unauthorized`; add both `assertGlobalAdmin(supabase)` (serializable `{ ok, access } | { ok: false, error }` for Server Actions) and `requireGlobalAdminRoute(supabase)` (`NextResponse` error for Route Handlers).
8.  **`lib/server/bearer-auth.ts`, `app/api/sponsors/[year]/route.ts` & `app/api/revalidate/route.ts` (Create / Modify)** — Extract `isAuthorizedToken()` and `checkAuthentication()` from `app/api/sponsors/[year]/route.ts` into `lib/server/bearer-auth.ts` (parameterized by env var name with `Buffer.length` guard + `crypto.timingSafeEqual` + `500` when unset) and reuse it in `app/api/sponsors/[year]/route.ts` (`API_AUTH_TOKEN`) and `app/api/revalidate/route.ts` (`REVALIDATE_SECRET`).
9.  **`app/admin/login/page.tsx` & `styles/_admin-login.scss` (Modify)** — Render Server Component `page.tsx` wrapping `AdminLoginForm` in `<Suspense>`, display `?error=unauthorized` message, honor validated `?next=` in email/password login, and add "Sign in with Google" (`signInWithOAuth`).
10. **`app/auth/callback/route.ts` (Modify)** — Route `?error=` / failed code exchange on `/admin*` flows to `/admin/login?error=unauthorized`, gate `sponsor_users` email linking on `user.email_confirmed_at`, execute `signOut()` + `adminClient.auth.admin.deleteUser(user.id)` for unrecognized Google users before redirect, and delegate destination lookup to `resolvePostLoginDestination(access, nextPath)`.
11. **`app/admin/(dashboard)/layout.tsx` (Modify)** — Add `Social Planner` nav link (`/admin/social-planner`) with `<i className="fas fa-calendar-alt"></i>`.
12. **`lib/shared/social-planner-types.ts` (Create)** — Client-safe DTOs (`SocialNetwork`, `PostCategory`, `TriggerType`, `AssetKind`, `StorageStatus`, `CurationStatus`, `PostStatus`, `AiProvider`, `SyncRunSnapshot`, `PlannerSnapshot`, `MonthCalendarSlot`, `ProviderMetricRow`, `ActionResult<T>`).
13. **`lib/social-planner/schemas.ts` (Create)** — Server-side Zod v4 schemas (`zod: ^4.6.7`) for all Server Action payloads, cron inputs (`{ dryRun, limit }`), and `/assets/register` manifest items.
14. **`app/admin/(dashboard)/social-planner/page.tsx` & `components/admin/social-planner/SocialPlannerShell.tsx` (Create)** — Server page (`export const maxDuration = 60;`, NO `force-dynamic`, imports `@/styles/admin-social-planner.scss`) + Client shell with tabs (`Calendar`, `Review Queue`, `Media Pool`, `Settings`, `AI Metrics`), background sync run polling, `aria-live="polite"` toasts, and opt-in Web Notification API completion alerts.
15. **`styles/admin-social-planner.scss` & `styles/admin-social-planner/_shell-and-calendar.scss` (Create)** — Entry SCSS and partial scoped under `.social-planner-workspace` (`< 500` lines each; `styles/admin.scss` unchanged).
16. **`__tests__/lib/auth-portal-access.test.ts`, `__tests__/api-auth-callback.test.ts`, `__tests__/api-revalidate-bearer.test.ts` & `__tests__/components/admin/SocialPlannerShell.test.tsx` (Create)** — `@jest-environment node` unit/route tests covering open-redirect blocking, `contact` -> `/admin` denial, `unrecognized` `deleteUser` cleanup, `email_confirmed_at` guard, `assertGlobalAdmin`, and `bearer-auth.ts`, plus React Testing Library (`jsdom`) tests for `/admin/login` OAuth/error state and `SocialPlannerShell`.

- **Phase 1 Checkpoint**: `supabase db reset`, `RLS` verification (`contact` vs `global_admin`), `npm run type-check`, `npm run lint`, `npm run lint:scss`, `npm run format:check`, `npm run test`, and `npm run build`.

### Phase 2 — CUJ 4: Flickr Pro Vision Curation & AI Composite Image Generation

17. **`lib/social-planner/flickr.ts` (Create)** — Flickr Pro REST client (`flickr.photos.search` using `social_planner_settings.flickr_source_year`, `flickr.photosets.getList`/`getPhotos` fallback, `url_l -> url_c -> url_m` selection verified `<= 2,000,000` bytes) and `mirrorFlickrPhotoToStorage()` uploading approved photos to `social_media_assets` via caller's `createClient()`.
18. **`lib/social-planner/ai-vision.ts` (Create)** — Groq Vision (`GROQ_VISION_MODEL`, max 5 photos per batch) analyzer run exclusively on Flickr gallery candidates from `flickr_source_year`, storing `{ keep, has_sponsor_logo_warning, description, tags }` (`keep: false` sets `curation_status = 'rejected'`, `storage_status = 'remote_only'`) and logging `task_type = 'vision'`.
19. **`lib/social-planner/gdrive.ts` (Create)** — Base64 `GOOGLE_SERVICE_ACCOUNT_JSON` parser, RS256 JWT token exchange via Node `crypto`, Workspace Shared Drive subfolder lookup (`supportsAllDrives=true`), and multipart upload helper (`uploadToSharedDrive()`).
20. **`lib/social-planner/ai-image.ts` (Create)** — Reads `await socialPlannerImageProvider()` and composes a JPEG (`<= 2,000,000` bytes) from a curated Flickr photo + `public/assets/img/logo/logo.png` + milestone copy using OpenAI `/v1/images/edits` (`gpt-image-1`, `1024x1536`, `output_format: "jpeg"`) or Gemini `:generateContent` (`gemini-2.5-flash-image` + `sharp` JPEG resize), saves to `social_media_assets` (`curation_status = 'approved'`), triggers best-effort Shared Drive backup (`10s` timeout), and logs `task_type = 'image'`.
21. **`lib/social-planner/actions/media.ts` (Create)** — `"use server"` actions (`createClient()` + `assertGlobalAdmin()`): `listFlickrGalleryAction`, `importAndScreenFlickrAction`, `curateMediaAction` (idempotent on re-approval; rolls back to `remote_only` if Storage upload fails), and `generateCompositeImageAction`.
22. **`components/admin/social-planner/MediaPoolView.tsx` & `styles/admin-social-planner/_review-and-media.scss` (Create)** — Flickr gallery browser (`flickr_source_year`), Groq Vision warning badges (`has_sponsor_logo_warning`), AI composite generator form (photo selector + headline/date/CTA inputs), `cover-maker` card inventory, and Google Drive/expired status badges (`<img>` previews).
23. **`__tests__/lib/social-planner/flickr-vision.test.ts`, `__tests__/lib/social-planner/ai-image-gdrive.test.ts` & `__tests__/components/admin/MediaPoolView.test.tsx` (Create)** — `@jest-environment node` server tests covering `flickr_source_year` filtering, `photosets` fallback, `keep: false` -> `'rejected'`, OpenAI/Gemini composite generation, `<= 2,000,000` byte JPEG guard, `curateMediaAction` rollback on upload failure, plus `MediaPoolView` component tests (each `< 400` lines).

- **Phase 2 Checkpoint**: `npm run type-check`, `npm run lint`, `npm run lint:scss`, `npm run format:check`, `npm run test:coverage`, and `npm run build`.

### Phase 3 — CUJ 2: Asynchronous Daily 7-Day Planner, `cover-maker` Signed Uploads & Multi-Provider Copy Generation

24. **`app/api/sponsors/[year]/route.ts` (Modify)** — Query Supabase directly via `createAdminClient()` (uncached, optional `?status=published` filter) selecting `id, name, category, logo_url` and returning `{ id, name, category, image }`, using `lib/server/bearer-auth.ts` (`API_AUTH_TOKEN`), leaving `getSponsorsForEdition()` and public `EditionConfig` types intact (update `__tests__/api-sponsors-route.test.ts`).
25. **`lib/server/sessionize.ts` & `lib/social-planner/sessionize-all.ts` (Modify / Create)** — Add optional `cache?: RequestCache` parameter to `SessionizeFetchOptions` in `fetchSessionizeEndpoint()` and define `/view/All` interfaces reusing `Category`, `QuestionAnswer`, `Link`, `Speaker`, and `Talk` from `hooks/types.ts` plus confirmed-talk filters.
26. **`lib/social-planner/pricing.ts` (Create)** — Static USD pricing map and `estimateCostUsd()` helper with conservative unknown-model fallback.
27. **`lib/social-planner/ai-copy.ts` (Create)** — 1-call 4-channel structured JSON copy generator (`Groq -> socialPlannerFallbackAiProvider -> per-(category, network) deterministic templates`), `8s` timeout, single-channel regeneration, `max_chars` boundary truncation, telemetry logging, and active-log `superseded_by_log_id` linking.
28. **`lib/social-planner/planner-dates.ts` & `lib/social-planner/planner.ts` (Create)** — `date-fns` + `Intl.DateTimeFormat` (`Europe/Madrid`) calendar-date (`YYYY-MM-DD`) truncation (time-of-day stripped on `EditionConfig` dates), Monday–Friday publishing grid (Saturday/Sunday milestones skipped), strict priority (`tickets countdown -> cfp -> sponsors -> speakers -> general_flickr`), milestone `ai_composite` -> `LRU` `general_flickr` image fallback, lazy `HEAD` promotion of `'pending_upload'` cards, 2-weekday `general_flickr` lookahead, concurrency-3 `Promise.allSettled` LLM batches (`maxSlotsPerRun = 6`), tombstone preservation, and `social_sync_runs` lifecycle updates.
29. **`lib/social-planner/queries.ts` (Create)** — `getSocialPlannerSnapshot(supabase, edition)` and `getMonthCalendarSlots(supabase, edition, yearMonth)` loading calendar slots, review queue, missing-assets list, media pool, settings, channels, metrics, and latest `social_sync_runs` row.
30. **`lib/social-planner/actions/sync.ts` & `app/api/cron/social-planner/route.ts` (Create)** — `"use server"` `triggerSyncAction` (`assertGlobalAdmin()` + `social_sync_runs` insert + `after(() => runDailySocialSync(createAdminClient(), edition, runId))`), `getSyncRunStatusAction`, `getMonthSlotsAction`, and cron `POST /api/cron/social-planner` (`CRON_SECRET`, `export const maxDuration = 60`, returns `HTTP 202` + `{ runId }` and runs `runDailySocialSync()` inside `after()`).
31. **`app/api/cron/social-planner/assets/register/route.ts` (Create)** — `POST` (`API_AUTH_TOKEN` via `lib/server/bearer-auth.ts`) validating `cover-maker` manifest batches, skipping announced expired entities, deriving `storage_path` and `public_url` server-side, upserting `social_media_assets` (`curation_status = 'approved'`, `storage_status = 'pending_upload'`, `buffer_asset_id = null`), and returning `createSignedUploadUrl()` URLs.
32. **`components/admin/social-planner/PlannerCalendarView.tsx` (Create)** — Weekly (7-day) and Monthly weekday grid views displaying Mon–Fri Slot 1 & Slot 2 cards, category/Buffer tag badges, missing-assets alert, and slot inspection drawer.
33. **`__tests__/lib/social-planner/planner-dates.test.ts`, `__tests__/lib/social-planner/planner.test.ts`, `__tests__/lib/social-planner/ai-copy-pricing.test.ts`, `__tests__/api-social-planner-cron.test.ts` & `__tests__/components/admin/PlannerCalendarView.test.tsx` (Create)** — `@jest-environment node` unit/route tests covering time-stripped `2027.ts` summer dates, Saturday/Sunday milestone skipping, `2027-03-01` overlap, priority order, `hideSpeakers` ignore, lazy `'pending_upload'` promotion, `after()` `HTTP 202` sync runs, `API_AUTH_TOKEN` signed upload URLs, and AI failover, plus `PlannerCalendarView` weekly/monthly toggle tests.

- **Phase 3 Checkpoint**: `npm run type-check`, `npm run lint`, `npm run lint:scss`, `npm run format:check`, `npm run test:coverage`, and `npm run build`.

### Phase 4 — CUJ 3: Review Queue, Buffer Category Tags, Slot-Level Approval & Reconciliation

34. **`lib/social-planner/buffer.ts` (Create)** — Buffer GraphQL client (`https://api.buffer.com`), `tagsV2` & channel discovery (skipping `isDisconnected: true`), category-tagged sent-post import, `uploads.buffer.com/uploads/url` client (`200` + `202` `GET /uploads/{id}` polling; stale `buffer_asset_id` single re-upload retry), `createPost` (`customScheduled`, `dueAt`, optional `tagIds`, `assets`), URL-stripped `findMatchingQueuePost()`, and `BufferRejectedError` / `BufferUncertainResultError`.
35. **`lib/social-planner/dispatch.ts` (Create)** — Single-post and slot-level approval: computes TypeScript `was_edited` and auto-advances stale `due_at`, claims eligible rows atomically, uploads slot media once per slot, runs `Promise.allSettled` across enabled channels, rolls parent slot status (`partially_scheduled` / `scheduled`), enforces `needs_reconciliation` guard on slot discard, appends approved copy to `social_style_examples`, and reconciles uncertain posts against Buffer's live queue (`scheduled` / `failed`).
36. **`lib/social-planner/actions/posts.ts` & `lib/social-planner/actions/settings.ts` (Create)** — `"use server"` actions (`createClient()` + `assertGlobalAdmin()`): `updatePostAction`, `discardPostAction`, `discardSlotAction`, `swapSlotMediaAction`, `regeneratePostAction`, `approvePostAction`, `approveSlotAction`, `reconcilePostAction`, `updateSettingsAction`, and `syncBufferDirectoryAndHistoryAction`.
37. **`components/admin/social-planner/ReviewQueueView.tsx`, `PlannerSettingsView.tsx` & `styles/admin-social-planner/_settings-and-metrics.scss` (Create)** — Review/failed/reconciliation UI with per-channel editors, char counters, provider selector, slot image selector, single/slot approval, live Buffer queue reconciliation modal, global/channel prompt editors, Buffer channel + `tagsV2` mapper (showing unmapped-tag warnings), and retention settings.
38. **`__tests__/lib/social-planner/buffer.test.ts`, `__tests__/lib/social-planner/dispatch.test.ts`, `__tests__/components/admin/ReviewQueueView.test.tsx` & `__tests__/components/admin/PlannerSettingsView.test.tsx` (Create)** — `@jest-environment node` and RTL tests covering `uploads/url` `202` polling, `BufferRejectedError` vs `BufferUncertainResultError`, stale lease recovery, stale `due_at` persistence before `createPost`, `needs_reconciliation` discard conflict rejection, slot-level upload sharing, and `ReviewQueueView` / `PlannerSettingsView` interactions.

- **Phase 4 Checkpoint**: `npm run type-check`, `npm run lint`, `npm run lint:scss`, `npm run format:check`, `npm run test:coverage`, and `npm run build`.

### Phase 5 — CUJ 5: AI Provider Cost & Approval-Rate Telemetry Dashboard

39. **`lib/social-planner/metrics.ts` (Create)** — Computes per-provider and per-model draft counts, `uneditedApprovalRate`, `editedApprovalRate`, `regenerationRate` (via `superseded_by_log_id`), `discardRate`, `avgLatencyMs`, `totalTokens`, and `totalCostUsd` across text, vision, and image logs.
40. **`components/admin/social-planner/ProviderMetricsView.tsx` (Create)** — Displays active `socialPlannerFallbackAiProvider` and `socialPlannerImageProvider` feature-flag badges plus comparative provider/model performance table.
41. **`__tests__/lib/social-planner/metrics.test.ts` & `__tests__/components/admin/ProviderMetricsView.test.tsx` (Create)** — `@jest-environment node` and RTL tests verifying metric formulas and dashboard rendering.

- **Phase 5 Checkpoint**: `npm run type-check`, `npm run lint`, `npm run lint:scss`, `npm run format:check`, `npm run test:coverage`, and `npm run build`.

### Phase 6 — CUJ 6: Automated Storage Expiration & Google Drive Lifecycle Sweep + Docs Sync

42. **`lib/social-planner/archive.ts` (Create)** — Bounded lifecycle worker (`dryRun = false`, `limit = 25`, max `100`) returning `{ dryRun, scanned, deleted, archived, skipped, errors }`, deleting 30-day expired `cover-maker` cards (`getEditionConfig(edition).event.endDay + 90d` unannounced anchor), deleting 180-day `general_flickr` photos, and verifying `gdrive_file_id` before deleting 180-day `ai_composite` files—always excluding assets linked to `pending_review | scheduling | failed | needs_reconciliation` posts.
43. **`app/api/cron/social-planner/archive/route.ts` (Create)** — `POST` (`CRON_SECRET` via `lib/server/bearer-auth.ts`) invoking `runStorageLifecycleSweep()`.
44. **`ARCHITECTURE.md` (Modify)** — Document `lib/server/bearer-auth.ts`, `lib/social-planner/actions/`, `lib/social-planner/`, `lib/shared/social-planner-types.ts`, `app/admin/(dashboard)/social-planner/`, `app/api/cron/social-planner/`, and `components/admin/social-planner/` in the Module Map.
45. **`__tests__/lib/social-planner/archive.test.ts` (Create)** — `@jest-environment node` unit and route tests covering 30d/90d/180d retention branches, active/failed/`needs_reconciliation` guards, `dryRun` output, Drive verification fallback, and `CRON_SECRET` enforcement.

- **Phase 6 Checkpoint**: `npm run type-check`, `npm run lint`, `npm run lint:scss`, `npm run format:check`, `npm run test:coverage`, and `npm run build`.

- **Final Repository Verification Plan**:
  - **Build & Types**: `npm run type-check`, `npm run type-check:worker` (Cloudflare worker TypeScript check), `npm run build`.
  - **Tests & Coverage**: `npm run test` and `npm run test:coverage` (preserving global thresholds in `jest.config.js` and achieving `>= 80%` line/branch coverage across `lib/social-planner/`).
  - **Lint, SCSS & Format**: `npm run lint` (`max-lines: 400`, `complexity: 12`, `max-depth: 3`, `no-generic-names`), `npm run lint:scss` (`pitcher/max-lines <= 500`), `npm run format:check`, and SonarQube findings check per `AGENTS.md`.
  - **Database**: `supabase db reset`, `supabase db lint`, and `RLS` verification (`contact` vs `global_admin`).
  - **Manual Staging Smoke Test**: Google OAuth login (plus `contact` redirect and unrecognized user deletion), Buffer `tagsV2` + history import, Flickr Vision screening (`social_planner_settings.flickr_source_year`) + composite AI generation (`openai` & `gemini` flag toggles), async 7-day sync (`HTTP 202` + browser notification), weekly + monthly calendar views, slot approval into Buffer test channel, and `/api/cron/social-planner/archive` with `{ "dryRun": true }`.

---

## Cross-Repository Contract (`dev-bcn/cover-maker`)

The deliverables below live in the external `dev-bcn/cover-maker` repository (outside `devbcn-nextjs`'s write allowlist) and integrate over HTTPS only:

- **`src/supabase_uploader.py` (Create)**: Builds manifest entries (`edition`, `assetKind`, `sourceRef` = Sessionize `session_id` for single/multi-speaker sessions or sponsor `id` from `GET /api/sponsors/[year]`, `variant` = `'cutout' | 'circle' | 'sponsor'`, `contentType = 'image/png'`; YouTube `video thumbnails` excluded), `POST`s batch manifest to `DEVBCN_API_BASE_URL/api/cron/social-planner/assets/register` with `Authorization: Bearer $API_AUTH_TOKEN` (up to 3 retries with `1s`, `2s`, `4s` exponential backoff on 5xx; fail fast on 4xx), optimizes PNGs via Pillow if `> 2,000,000` bytes (skipping with warning if still above limit), and `PUT`s each PNG (`<= 2,000,000` bytes) to the returned signed upload URL.
- **`src/generate_cards.py` & `src/api_client.py` (Modify)**: Pass sponsor `id` from `/api/sponsors/[year]` onto `Sponsor` model and add `--upload-supabase` flag alongside `--upload` (Google Drive).
- **`.github/workflows/generate-cards.yml` (Modify)**: Pass `DEVBCN_API_BASE_URL` and `API_AUTH_TOKEN` secrets into the `finalize` job and run `--upload-supabase` (zero `CRON_SECRET` or `STORAGE_SUPABASE_SERVICE_ROLE_KEY` in `cover-maker`).
- **`tests/test_supabase_uploader.py` (Create)**: `pytest` + `responses` tests verified with `PYTHONPATH=src uv run pytest tests/ -v` (`>= 90%` coverage) and `uv run ruff check src tests`.
