# OpenAPI field values

Reference for the values accepted or returned by every field in https://www.devbcn.com/openapi.json.
Sponsorship sources live in `lib/server/sponsorship-api.ts`, `lib/server/sponsorship-openapi.ts`, `lib/shared/sponsor-readiness.ts` and `supabase/`.

## Conference: `GET /api/conference` and `GET /api/v1/conference`

### Query parameters

| Field     | Type    | Allowed values                                      | Default / notes                               |
| --------- | ------- | --------------------------------------------------- | --------------------------------------------- |
| `section` | string  | `event`, `tickets`, `speakers`, `talks`, `sponsors` | `event`                                       |
| `year`    | string  | `2023`, `2024`, `2025`, `2026`, `2027`              | current edition                               |
| `limit`   | integer | 1–100                                               | 50 when `offset` is supplied                  |
| `offset`  | integer | 0–999999                                            | pagination applies to speakers and talks only |

### Response

| Field                                               | Type              | Possible values                                                             |
| --------------------------------------------------- | ----------------- | --------------------------------------------------------------------------- |
| `year`                                              | string (required) | Same as query `year`                                                        |
| `name`, `theme`, `venue`                            | string            | Free text                                                                   |
| `tracks`                                            | string            | Free text, track names as one string                                        |
| `start`, `end`                                      | string            | ISO 8601 date-time                                                          |
| `url`                                               | string            | URI                                                                         |
| `published`                                         | boolean           | `true` once the selected speakers or talks are announced, otherwise `false` |
| `pagination.offset/limit/total`                     | integer           | Non-negative integers                                                       |
| `pagination.nextOffset`                             | integer or null   | `null` on the last page                                                     |
| `speakers[].id/fullName/bio/tagLine/profilePicture` | string            | Free text (`profilePicture` is a URL)                                       |
| `speakers[].links[].title`                          | string            | Free text                                                                   |
| `speakers[].links[].url`                            | string            | URL                                                                         |
| `speakers[].links[].linkType`                       | string            | Free text, not enumerated                                                   |
| `talks[].id/title/description/room`                 | string            | Free text                                                                   |
| `talks[].startsAt/endsAt`                           | string            | Date-time string without a declared format                                  |
| `talks[].speakers[].id/name`                        | string            | Free text                                                                   |
| `categories[].name`                                 | string            | Ticket category name, free text                                             |
| `categories[].price`                                | string            | Free text amount                                                            |
| `categories[].startDate/endDate`                    | string            | ISO 8601 date-time                                                          |
| `sponsors`                                          | object            | Keys are sponsor tier names; each value is an array of sponsors or `null`   |
| `sponsors.*[].name/website/image`                   | string            | Free text / URL                                                             |

Error body (`400`, `503`, `application/problem+json`): `type` (URI reference), `title`, `status` (HTTP status integer), `detail`, `code` (string, not enumerated).

## Sponsorships: `/api/v1/sponsorships*` and `/api/v1/sponsorship-categories`

Authentication is `Bearer` with separate read and write secrets. Secrets must have at least 32 characters and the two must differ. Read endpoints accept either secret. Write endpoints require the write secret.

### Read responses

| Field                         | Type           | Possible values                                                                                                      |
| ----------------------------- | -------------- | -------------------------------------------------------------------------------------------------------------------- |
| `id`                          | string         | UUID                                                                                                                 |
| `externalId`                  | string or null | CRM identifier, 1–255 characters. `null` for sponsors not created through the integration                            |
| `edition`                     | string         | Year matching `^20[0-9]{2}$`, for example `2027`                                                                     |
| `name`                        | string         | 2–255 characters                                                                                                     |
| `category`                    | object or null | `null` when the sponsor has no category                                                                              |
| `category.id`                 | integer        | Category id                                                                                                          |
| `category.name`               | string         | `Top`, `Premium`, `Regular`, `Basic`, `Community`, `Media Partner`, `Supporter` (seeded; admins can add more)        |
| `effectiveJobOfferQuota`      | integer        | Override if set, otherwise the category quota, otherwise `0`. Seed quotas: Top 5, Premium 3, Regular 1, all others 0 |
| `version`                     | integer        | ≥ 1. Incremented on each integration change; used for optimistic locking                                             |
| `cancelledAt`                 | string or null | ISO 8601 date-time, `null` while the sponsorship is active                                                           |
| `updatedAt`                   | string         | ISO 8601 date-time                                                                                                   |
| `readiness.logo`              | boolean        | `true` if a non-blank logo URL exists                                                                                |
| `readiness.website`           | boolean        | `true` if a non-blank website exists                                                                                 |
| `readiness.contactConfigured` | boolean        | `true` if at least one contact has an email or a linked user                                                         |
| `readiness.publication`       | string         | `draft`, `published`, `needs_review`. Falls back to `draft` when the status is `null`                                |

`readiness.publication` meanings:

| Value          | Meaning                                                                   | Public website |
| -------------- | ------------------------------------------------------------------------- | -------------- |
| `draft`        | Incomplete record, or a cancelled sponsorship (cancelling forces `draft`) | Hidden         |
| `published`    | Approved                                                                  | Visible        |
| `needs_review` | A sponsor edited a published record; admin review pending                 | Visible        |

Cancelled sponsorships (`cancelledAt` not null) are hidden from the public site regardless of status.

### `GET /api/v1/sponsorship-categories`

| Field                          | Type    | Possible values      |
| ------------------------------ | ------- | -------------------- |
| `items[].id`                   | integer | Category id          |
| `items[].name`                 | string  | See categories above |
| `items[].defaultJobOfferQuota` | integer | ≥ 0                  |

### List query parameters

| Field          | Type    | Constraints                              |
| -------------- | ------- | ---------------------------------------- |
| `edition`      | string  | `^20[0-9]{2}$`                           |
| `updatedSince` | string  | ISO 8601 date-time with offset           |
| `limit`        | integer | 1–100, default 50                        |
| `cursor`       | string  | UUID, taken from `pagination.nextCursor` |

`pagination.limit` is an integer and `pagination.nextCursor` is a UUID or `null` on the last page. Each query parameter may appear only once, and unknown parameters return `400`.

### Write requests

Bodies are strict: unknown properties return `400`.

| Endpoint                                | Required fields                                          | Optional                                                                 |
| --------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------ |
| `POST /api/v1/sponsorships`             | `externalId`, `edition`, `name`, `categoryId`            | `contacts`, plus `sponsorId` and `version` (which must be sent together) |
| `PATCH /api/v1/sponsorships/{id}`       | `externalId`, `edition`, `name`, `categoryId`, `version` | `contacts`                                                               |
| `POST /api/v1/sponsorships/{id}/cancel` | `externalId`, `edition`, `version`                       | none                                                                     |

Field constraints: `externalId` is 1–255 characters, `edition` matches `^20[0-9]{2}$`, `name` is 2–255 characters, `categoryId` is an integer ≥ 1 that must exist, `sponsorId` is a UUID, `version` is an integer ≥ 1 equal to the current version, and `contacts` is an optional array of `{ email, name? }` where `email` is a valid email (max 255 characters, trimmed and lowercased, unique within the array) and `name` is an optional string (max 255 characters, trimmed).

### Mutation response

| Field       | Type    | Possible values                                                                               |
| ----------- | ------- | --------------------------------------------------------------------------------------------- |
| `outcome`   | string  | `created` (new sponsor, status `draft`), `confirmed` (no change, idempotent retry), `updated` |
| `sponsorId` | string  | UUID                                                                                          |
| `version`   | integer | ≥ 1                                                                                           |

### Status codes

| Code | Meaning                                                                  |
| ---- | ------------------------------------------------------------------------ |
| 200  | Success                                                                  |
| 201  | Sponsorship created (`POST /api/v1/sponsorships` with outcome `created`) |
| 400  | Invalid request, query or body                                           |
| 401  | Invalid credential                                                       |
| 404  | Not found                                                                |
| 409  | Mapping or version conflict                                              |
| 422  | Invalid category or sponsorship                                          |
| 500  | Database operation failed                                                |
| 503  | Integration unavailable (secrets missing or invalid)                     |

## Known gaps

- The conference `problem+json` `code` values are not enumerated in the code.
- `speakers[].links[].linkType` is free text and not enumerated.
