---
name: v3-next
description:
  'Take the next v3 roadmap item from the private GitHub Project #1 through
  branch, implementation, verification, review and a draft PR. Use when the user
  asks to work on the next v3 item.'
argument-hint: '[item title]'
disable-model-invocation: true
---

# v3 Next

Never create repo issues, labels or milestones. Never touch `dist/`.

1. **List** the roadmap: the open items of the lowest planned version. `v3.x`
   items are not planned: take one only if the user names it. Older items keep
   their original titles, so filter on the `Version` field, never on a title
   prefix.
   ```bash
   gh project item-list 1 --owner nabondance --format json --limit 500 \
     --jq '[.items[] | select((.version // "" | test("^v3(\\.[0-9]+){1,2}$"))
         and .status != "Done" and .status != "On Hold")]
       | group_by(.version | ltrimstr("v3.") | split(".") | map(tonumber))
       | (.[0] // [])[]
       | {id, title, version, status, type}'
   ```
2. **Pick** the item named by the user, else the first with status `Ready Prio`.
   If there is none, show the `Todo` items with a recommended next one and ask.
3. **Start:** set the item to `In Progress` with `gh project item-edit`, using
   IDs from `gh project field-list 1 --owner nabondance --format json`. Create a
   worktree on a new `type/short-name` branch from `origin/main`, then run
   `pnpm install --frozen-lockfile` inside it.
4. **Implement** only that item. Add or update tests. A new input is opt-in: its
   default keeps the current output.
5. **Check:** run `verify`. Also run `smoke` if fetching or rendering changed,
   `golden` if output changed, `action-contract` if inputs changed, and
   `card-preview` if the card changed.
6. **Review:** run `full-review` with `--goal "<item title and body>"`. Fix real
   findings and run `verify` again.
7. **Ship:** commit, push the branch and open a **draft** PR that lists any
   user-visible change, with screenshots if the card changed. Do not merge it,
   and leave the item `In Progress` until it is merged.
