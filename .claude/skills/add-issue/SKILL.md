---
name: add-issue
description: Add a bug, feature, idea or to-do for WeatherNet 1000 as a GitHub issue in dooker/weathernet-1000, and place it in ROADMAP.md's build order after reading the whole roadmap. Use whenever the user says "add issue", "add a bug", "add feature", "add an idea", "add to todo" or "add to #n", or describes something to fix or build later. Also use when an issue's scope changes, since that can move it in the roadmap.
---

# Add an issue and place it in the roadmap

Every open issue is in `ROADMAP.md`'s build order. An issue that isn't there is lost, so adding one is
never done until the roadmap says where it goes.

## 1. Understand it before writing it

1. Read the user's words and any screenshot they sent.
2. List the open issues: `gh issue list -R dooker/weathernet-1000 --state open --limit 100 --json number,title,labels,milestone`.
   - Same thing already there? Add to that issue (`gh issue edit <n> --body-file …`) instead of a new one,
     keeping its body's structure and updating its time estimate.
3. Look at the code it touches (file and selector or function names), so the issue names them.
4. A bug the user saw on the TV: connect to the TV and analyse it before writing, as the user asked for #19.
   A deploy is still only when the user says so (see the deploy skill).

## 2. Write the issue

House style, as in #17, #19 and #24:

- Title: what will be true when it's done, in plain words ("Show the app version in the sidebar's dotted area").
- Body:
  - one short paragraph: what it is and where on screen;
  - the parts as a checklist (`- [ ]`), grouped under bold headings when there are several;
  - for an idea, `**Idea, not decided yet.**` first and a `**To decide:**` checklist;
  - the states to design for: in progress, failed, empty, old stored data, light themes, the TV's speed;
  - links to related issues (`#n`) and a time estimate in hours.
- Labels: `bug`, `enhancement`, `idea` (not decided), `spotify`, `remote` (keys and navigation),
  `dev-tools`, `needs-check` (built, not checked). Several are fine.
- Milestone: only when it belongs to an unreleased version the user named, or it's a sure fix for one.
- A screenshot from the user goes in through GitHub's asset upload (global CLAUDE.md, "Attaching an image").
- No attribution lines.

`gh issue create -R dooker/weathernet-1000 --title … --label … --body-file <scratchpad file>`

## 3. Place it in the roadmap

Read the whole of `ROADMAP.md` first, not only the step you expect. Then:

1. Find the step it belongs to: the one with the issues it builds on, changes or competes with.
   - It needs another issue first: put it after that one, with `(needs #n)`.
   - It solves or replaces one: put it next to that one and add `(solved by #new)` to the old item.
   - It belongs to an unreleased milestone: in that milestone's step.
   - It fits no step: a new step, numbered where it should be built; stand-alone small things go under
     "Any time"; tooling goes under "Dev tools".
2. Check whether it changes the order of what's already there (for example, buttons in #17 had to come
   before pages and touch). If so, move those items too, and say why in the step's one-line note.
3. Write the item in the list's form: `- [ ] [#n](https://github.com/dooker/weathernet-1000/issues/n) Short title (note)`.
4. Check that no issue is missing:

   ```bash
   gh issue list -R dooker/weathernet-1000 --state all --limit 200 --json number --jq '.[].number' | while read n; do grep -q "issues/$n)" ROADMAP.md || echo "missing #$n"; done
   ```

   Closed issues of a shipped release may be gone from the list; anything else missing gets placed.
5. A closed issue gets `[x]`. A release's step is removed once it's tagged and in CHANGELOG.md.

The same placement check runs when an existing issue's scope changes, or when the user adds to one.

## 4. Commit the roadmap

- On `main` with nothing else changed: commit `ROADMAP.md` alone and push to `main` (a roadmap-only
  change, decided 2026-12-11). Message: `Roadmap: #n <short title>`.
- On another branch, or with other changes in the tree: commit `ROADMAP.md` alone on the current branch
  and tell the user it reaches `main` with that branch.
- Commits use `dooker@dooker.eu` (repo-local git config). No attribution trailers.

## 5. Tell the user

1. The issue link and its title.
2. Where it went in the roadmap and why (one line), and anything that moved.
3. A time estimate, and the next step if it's urgent; otherwise nothing more.
