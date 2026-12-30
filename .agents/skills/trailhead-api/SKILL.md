---
name: trailhead-api
description:
  Reference for the Trailhead GraphQL API as used by this action — endpoints,
  queries, variables, response paths and failure modes, plus data not fetched
  yet (community stats). Use when exploring, debugging or changing
  src/getStats.js or src/queries.js, when a card shows missing or undefined
  data, or before deciding some Trailhead data is unavailable.
---

# Trailhead API

No auth is needed for public profiles. Requests are `POST` with
`Content-Type: application/json` and a `{ query, variables }` body.

| Fetch function (`src/getStats.js`) | Query (`src/queries.js`)        | Endpoint  | Response path                 |
| ---------------------------------- | ------------------------------- | --------- | ----------------------------- |
| `fetchTrailblazerRankInfo`         | `GET_TRAILBLAZER_RANK`          | `profile` | `data.profile.trailheadStats` |
| `fetchTrailblazerBadgesInfo`       | `GET_TRAILBLAZER_BADGES`        | `profile` | `data.profile.earnedAwards`   |
| `fetchTrailblazerSuperBadgesInfo`  | same, `filter: 'SUPERBADGE'`    | `profile` | `data.profile.earnedAwards`   |
| `fetchTrailblazerEventBadgesInfo`  | same, `filter: 'EVENT'`         | `profile` | `data.profile.earnedAwards`   |
| `fetchTrailblazerCertifsInfo`      | `GET_TRAILBLAZER_CERTIFS`       | `profile` | `data.profile.credential`     |
| `fetchTrailblazerSkillsInfo`       | `GET_TRAILBLAZER_SKILLS`        | `profile` | `data.profile.earnedSkills`   |
| `fetchTrailblazerEarnedStampsInfo` | `GET_TRAILBLAZER_EARNED_STAMPS` | `mobile`  | `data.earnedStamps`           |

A run calls `fetchTrailblazerBadgeLists`, which sorts the superbadges and the
event badges out of the full badge list by `award.type` (`MODULE`, `PROJECT`,
`SUPERBADGE`, `EVENT`). The two filtered queries only run when a type is not one
of these four, or when the superbadges found are not `superbadgeCount`.

Endpoints:

- `profile`: `https://profile.api.trailhead.com/graphql`
- `mobile`: `https://mobile.api.trailhead.com/graphql`
- `community`: `https://community.api.trailhead.com/graphql`, only used by
  `src/mvpStatus.js` (see below)

Profile queries use `{ slug, hasSlug: true }`, and the badges query adds `count`
and `after`. The stamps query takes `{ slug, first, after }`.

The queries ask only for what the action reads, and only send the variables they
declare. `__tests__/queryfields.test.js` fails when a field that is read is
missing from a query, so a new one must be in its made-up answers too.

Introspection is off on all three, so a field cannot be found by listing the
schema. Before calling some data unavailable, check the sibling project
[Trailhead-Banner](https://github.com/nabondance/Trailhead-Banner)
(`src/graphql/queries/`, `src/banner/api/queryBuilder.js`): it already queries
fields this action does not.

## Rank Query Details

`GET_TRAILBLAZER_RANK` also returns, under `trailheadStats` (read by
`src/rankStatus.js`):

- **`learnerStatusLevels`**, the Agentblazer status: one entry per level and per
  edition (`"2025"`, `"2026"`…), or an empty list. The entries of the current
  edition have `active: true`, **even a level still in progress**: it is earned
  only with a `completedAt` or `progress: 100`. The round medal is
  `medalImageUrl`. The `imageUrl` field, not fetched, is a wide banner. This is
  optional data: a missing or null list means no level, and so does a GraphQL
  error on this field alone (`requiredErrors()` in `src/getStats.js`).
- **`nextRank`** `{ title requiredPointsSum requiredBadgesCount }`: `null` at
  the top rank (All Star Ranger). The requirements are totals, not what is left.

## Data Not Fetched Yet

Checked live, for use in new features. Each new fetch must go through
`request()` like the others.

- **Community stats** (`community` endpoint). `isMvp` is already fetched by
  `src/mvpStatus.js` with `show-mvp`, on by default, as optional data: one short
  attempt through `src/optionalFetch.js`, not `request()`, and a failure shows
  nothing. The community is read-only since 2026-10-30 and this endpoint may
  disappear. The variable is `userSlug: ID!`, not `slug`, and the response is
  under `data.profileData`:

  ```graphql
  query ($userSlug: ID!) {
    profileData(userSlug: $userSlug) {
      isMvp
      questionAndAnswersStats {
        answersCount
        bestAnswersCount
        communityUserRank
        questionsCount
      }
      communityConnections {
        followers {
          totalCount
        }
        following {
          totalCount
        }
        groups {
          totalCount
        }
      }
    }
  }
  ```

  An unknown user returns `data: null` with `extensions.code: USER_NOT_FOUND`,
  not `NOT_FOUND`, so `request()` would retry it as a transient error.
  Trailhead-Banner treats this endpoint as optional, with a shorter timeout,
  because it is slower (about 6 s for very active members) and less reliable.
  Decide whether a failure there should block the card before adding it.

- **Profile details** (`profile` endpoint, on `PublicProfile`): `name`,
  `avatarUrl`, `backgroundImageUrl`, `country`, `companyName`.

The profile API rate-limits by request count, not by query complexity. Several
queries merged into one document cost one request (Trailhead-Banner's
`getCompanyProfile.js` merges four).

## Failure Modes

Every fetch goes through `request()` in `src/getStats.js`: it validates the
payload, retries with backoff (`retryConfig`), then throws. Nothing partial is
ever returned.

- **HTTP 200 with `trailheadStats: null`:** intermittent, and usually gone on
  the next attempt. Retried. Do not treat it as a schema break.
- **GraphQL `errors`:** returned with HTTP 200, so the HTTP status alone does
  not catch them. Retried, except `extensions.code: NOT_FOUND` (unknown
  username).
- **`PrivateProfile`:** `__typename` is `PrivateProfile` and the stats are
  absent. Not retried.
- **`award: null`:** the API fills at most 50 awards per request. In a larger
  page, the others have an `id` but no award, with no error. Keep
  `AWARD_PAGE_SIZE` at 50; `smoke` fails on items without a title.
- **Pagination:** a failed page fails the whole fetch, and a cursor that does
  not advance throws. One exception: a badge page read in parallel is not
  retried, and its failure starts the page by page read.
- **Badge earned during a read:** the last award of page 1 moves to page 2, so
  its cursor gives page 1 again, with no error. `fetchAllPages` reads the list
  again when an award id comes back on a later page, and throws after 3 reads.
- **Award cursors:** base64 JSON,
  `{"s":<last award id>,"pp":<page size>,"pn":<page number>}`, undocumented. The
  API returns page `pn`, or what follows `s` when it is on that page. A wrong
  cursor gives a wrong page **and no error**, and so does a cursor used with
  another page size. `fetchAwardPagesAtOnce` builds them to read the badge pages
  in parallel, keeps the result only if it has `earnedBadgesCount` different
  ids, and otherwise reads page by page.
- **Cancellation:** every fetcher takes an optional `AbortSignal`. `run()`
  shares one per run and aborts it on the first failure, so the other fetches
  stop their request, retry wait and paging without warnings, and that first
  failure is the error reported.

## Debugging

Start with `bash scripts/agent/smoke.sh [username]`. For a raw response:

```bash
curl -s -X POST https://profile.api.trailhead.com/graphql \
  -H 'Content-Type: application/json' \
  -d '{"query":"query($slug:String){profile(slug:$slug){__typename ... on PublicProfile{trailheadStats{earnedPointsSum earnedBadgesCount rank{title}}}}}","variables":{"slug":"nabondance"}}'
```

For the community endpoint:

```bash
curl -s -X POST https://community.api.trailhead.com/graphql \
  -H 'Content-Type: application/json' \
  -d '{"query":"query($userSlug:ID!){profileData(userSlug:$userSlug){isMvp}}","variables":{"userSlug":"nabondance"}}'
```
