# Sponsorship API v1

Nacho’s backend calls DevBcn over HTTPS. Configure separate, random `SPONSOR_API_READ_SECRET` and `SPONSOR_API_WRITE_SECRET` values of at least 32 characters; store them only on the server. Send `Authorization: Bearer <secret>`. The read credential grants GET only; the write credential also grants GET. Either credential can be revoked independently by removing or rotating its environment variable. Missing, weak, or identical configured credentials fail closed. Never share a Supabase service role key.

- `GET /api/v1/sponsorship-categories` lists category IDs and their default job-offer quotas.
- `GET /api/v1/sponsorships?edition=2027&updatedSince=2027-01-01T00:00:00Z&limit=50` lists records, including unlinked records for explicit linking. Parameters are optional; limit is 1–100. Responses contain `items` and `pagination` with `nextCursor`. Results are ordered by immutable ID. Pass nextCursor as cursor for subsequent pages with the same filters. Capture the start time of each poll and use it as the next updatedSince watermark with a small overlap to cover concurrent changes.
- `GET /api/v1/sponsorships/{id}` returns one record. Read results include category, effective job-offer quota, version, cancellation timestamp, update timestamp, and readiness (`logo`, `website`, `contactConfigured`, `publication`). Contact details are never returned.
- `POST /api/v1/sponsorships` takes `externalId`, `edition`, `name`, `categoryId`, and optional `contacts` (`Array<{ name?: string; email: string }>`). Repeating an identical registration confirms it without overwriting an existing sponsor. For an existing DevBcn sponsor, include its `sponsorId` and current `version` to link it explicitly; its edition, name and category must match. A name match alone never links or overwrites a sponsor.
- `PATCH /api/v1/sponsorships/{id}` takes `externalId`, `edition`, `name`, `categoryId`, current `version`, and optional `contacts`. `POST /api/v1/sponsorships/{id}/cancel` takes `externalId`, `edition`, and current `version`. Reload after a conflict and reconcile before retrying. Cancellation does not delete the record.

Writes return `outcome`, `sponsorId`, and `version`; creation returns 201, other successful writes return 200. Malformed input returns 400, invalid credentials 401, missing records 404, mapping or version conflicts 409, invalid categories 422, and unavailable credentials 503. Requests cannot modify publication, profile content, or quota overrides; omitting `contacts` leaves existing contacts unchanged, while providing `contacts` synchronizes the sponsor's contacts. Apply all required migrations before deploying the application. The machine-readable specification is at `/openapi.json`.

## First integration

1. Load categories and the list for the edition. Store DevBcn’s returned ID and version alongside the CRM identifier. Use the same company identifier each year. Each edition has a separate sponsorship.
2. If the company is already present, confirm the mapping with an organizer and send its current `sponsorId` and `version` in the registration request. For a new sponsorship, omit both fields.

```http
POST /api/v1/sponsorships HTTP/1.1
Authorization: Bearer <write-credential>
Content-Type: application/json

{"externalId":"company-42","edition":"2027","name":"Example Company","categoryId":2}
```

3. Save the returned `sponsorId` and `version`. Fetch the detail to show what is missing. DevBcn handles publication, contacts, invitations and negotiated quotas. A confirmed sponsorship starts as an unpublished draft.
4. Send cancellation only when the sponsorship agreement is cancelled. Deleting a lead in the CRM should have no effect. DevBcn hides the listing and jobs, suspends access and retains the history. An organizer can restore it as a draft in DevBcn Admin.
5. The CRM authenticates its own users and keeps a record of which organizer initiated a change. DevBcn authenticates the calling service and records the source and version. A shared service credential cannot distinguish individual CRM users.

## Rollout and invitation flow

1. Apply the required 20261230 migrations before deploying the application. In Vercel → DevBcn → Settings → Environment Variables, set separate random `SPONSOR_API_READ_SECRET` and `SPONSOR_API_WRITE_SECRET` values (at least 32 characters each) for Production and a separate one for Preview. Configure the appropriate values on the corresponding CRM server. Never distribute a Supabase service key. Set `NEXT_PUBLIC_BASE_URL` to the canonical HTTPS origin.
2. In Supabase Authentication → URL Configuration, allow the canonical redirect URL `https://www.devbcn.com/auth/callback?sponsor=*` (and the corresponding test origin in a separate environment). Set Site URL to the same origin without a trailing slash. Confirm the project allows creation of first-time invited users. Configure custom SMTP for recipients outside the project team.
3. For both Magic Link and Confirm signup email templates, use the following conditional link. Preserve any existing content for other sign-in flows. The recipient browser must verify the token since the organizer requested it on another device.

```html
{{ $prefix := printf "%s/auth/callback?sponsor=" .SiteURL }} {{ if and .RedirectTo (ge (len .RedirectTo) (len $prefix)) (eq (slice .RedirectTo 0 (len $prefix))
$prefix) }}
<a href="{{ .RedirectTo }}&amp;token_hash={{ .TokenHash }}&amp;type=email">Open your sponsor workspace</a>
{{ else }}
<a href="{{ .ConfirmationURL }}">Sign in</a>
{{ end }}
```

4. In Admin → Sponsors, review the draft, category and contact. Leave the job limit empty to inherit the category, enter 0 to disable hiring, or enter the agreed number. Save before sending a link. An assignment authorizes the confirmed email for that sponsor. Remove the assignment to revoke access. The invitation selects the assigned sponsor even when the recipient represents multiple editions.
5. Test first-time and returning contacts in a different browser. Check the sponsor and edition, expired-link rejection, a repeated registration and an explicit-link conflict before enabling the CRM. Keep invitation URLs out of logs and analytics.

The existing seeded category IDs are 1 Top, 2 Premium, 3 Regular, 4 Basic, 5 Community, 6 Media Partner and 7 Supporter. Verify these against Admin → Categories in the target environment.
