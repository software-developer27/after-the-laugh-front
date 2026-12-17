Project: after-the-laugh | Step: 08 (site, mode B: free launch) | Date: 2026-12-17 | Model: Opus 5.5

# After the Laugh: the site

The public front page for the free workbook. It explains the app, says who it is for and when to see a professional first, opens the app, collects short anonymous feedback, and shows your numbers on a private stats page.

Plain HTML and CSS in `public/`, plus one small worker (`worker/`) for three addresses under `/api/`. No framework, no build step, no `npm` in this folder.

|           | App                                | Site (this folder)                                             |
| --------- | ---------------------------------- | -------------------------------------------------------------- |
| Repo      | `after-a-laugh-public`             | `after-the-laugh-front` (suggested)                            |
| Address   | `afterlaugh.paulatims.workers.dev` | `after-the-laugh.paulatims.workers.dev`                        |
| Analytics | anonymous step words only          | Cloudflare Web Analytics (cookie-free), taps on Open, feedback |
| KV list   | `afterlaugh-counts` as `COUNTS`    | the **same** list, as `COUNTS`                                 |

Share the site's address, never the app's own.

## Pages, and what a view means

| Page | Address | What a view (or entry) means |
|---|---|---|
| Home | `/` | Someone read the explanation |
| Before you open it | `/open/` | Someone is close to trying it; this page shows who it is for and the Check first list |
| The Open button | `/api/go?to=app` | Not a page: a real tap, saved in KV as `click:app:<time>:<random>`, then the app opens. Bots and link previews are not counted |
| Feedback | `/feedback/` | Someone looked at the feedback form |
| Thank you | `/thanks/` | A feedback form was sent; the answers are in KV as `feedback:<time>:<random>` |
| Privacy | `/privacy/` | Someone checked the privacy details |
| Not found | any other address | An old or mistyped link |
| Your numbers | `/api/stats?key=<your STATS_KEY>` | You. Not public, not indexed, not in Web Analytics |

Page views appear in Cloudflare Web Analytics. Taps and feedback are entries in the KV list, deleted automatically after 400 days.

## Before you upload: the edits only you can make

| Placeholder | Where | Replace with |
|---|---|---|
| `YOUR NAME` | the footer of every page, and `public/privacy/index.html` | your name, or the name you publish under |
| `your-email@example.com` | the footer of every page, and `public/privacy/index.html` | the contact email for privacy questions |
| `TOKEN` | the `<head>` of every page (`public/index.html`, `open/`, `feedback/`, `thanks/`, `privacy/`, `404.html`) | your Web Analytics token (Deploy, step 5) |
| `PASTE_KV_NAMESPACE_ID_HERE` | `wrangler.jsonc` | the **same** ID as in the app's `wrangler.jsonc` |
| `STATS_KEY` | not in a file: a secret in Cloudflare | a long password only you know (Deploy, step 4) |

Easiest way: open the folder in a text editor that can "Replace in all files" (for example VS Code: Edit, Replace in Files), and replace each placeholder everywhere at once.

Already filled in, change only if needed:
- **The app's address**, `APP_ADDRESS` in `worker/go.js`: `https://afterlaugh.paulatims.workers.dev/`.
- **The site's name**, `"name": "after-the-laugh"` in `wrangler.jsonc`, which becomes the address. If you change it, also change the two `after-the-laugh.paulatims.workers.dev` addresses in `public/index.html` (the link preview image).

## Deploy (Cloudflare Workers, the same way as the app)

1. **Upload**, from this folder in the terminal:
   ```bash
   git init -b main
   git add -A
   git commit -m "First version"
   gh repo create after-the-laugh-site --public --source=. --push
   ```
2. **Let Cloudflare see the repo.** GitHub → Settings → Applications → Cloudflare Workers and Pages → Configure → Select repositories → tick `after-the-laugh-site`, keep the three that are ticked → Save.
3. **Cloudflare** → Workers & Pages → Create application → import `after-the-laugh-site`.
   - Project name: exactly `after-the-laugh`
   - Build command: leave **empty** (there is nothing to build)
   - Deploy command: `npx wrangler deploy`
   - Variable: `NODE_VERSION` = `22`
   - Deploy.
4. **Your stats password.** `after-the-laugh` → Settings → Variables and secrets → Add → Type **Secret**, name `STATS_KEY`, value: a long password only you know → Save. Then Deployments → the newest → Retry deployment (settings only reach new deployments).
5. **Web Analytics.** Cloudflare → Analytics & Logs → Web Analytics → Add a site → hostname `after-the-laugh.paulatims.workers.dev` → choose the **JS snippet** → copy the token (the text after `"token": "`). Put it in place of `TOKEN` in every page, then `git add -A`, `git commit -m "Analytics token"`, `git push`.

**Check that it worked**
- A ✓ next to the commit on GitHub; the newest deployment is from today and Ready.
- `after-the-laugh` → Settings → Bindings shows `COUNTS` (`afterlaugh-counts`); Variables and secrets shows `STATS_KEY`.
- In a private window **without an ad blocker**: open the site → Open the workbook → Open the workbook. The app opens.
- A minute later, KV → `afterlaugh-counts` → KV Pairs → search `click:` shows `click:app:…`.
- Open `https://after-the-laugh.paulatims.workers.dev/api/stats?key=YOUR-KEY`: "Tapped Open the workbook" shows 1.
- Send one feedback form: KV Pairs → search `feedback:` shows it. Then delete your own test entries there.

**Every later change:** `git add -A`, `git commit -m "What changed"`, `git push`.

Files whose names start with `.` or `_` are easy to miss: `public/_headers`, `.gitignore`.

## Reading the results

- **Your numbers page.** Bookmark `/api/stats?key=…` and keep the link private. For each step it shows all time, the last 7 days and today (Ljubljana time), and a share. "Started" is shown as a share of taps on Open. Every later step is shown as a share of "Started". These are counts of steps, not people: nobody can be followed from one step to the next.
- **Feedback answers.** Read them in KV Pairs (search `feedback:`, click an entry). The stats page shows only how many were sent, never what they say.
- **Page views.** Cloudflare Web Analytics shows views per page. Ad blockers hide some visits, which is why taps and steps are counted in KV as well.
- **Limits.** The KV free plan allows about 1,000 writes a day. A visitor causes at most one tap, ten step words and one feedback entry.

## Decide what counts as success, before you look

Write your rule down, with the date, before the first numbers come in. A suggestion to adjust (the numbers are a starting point, not research):

> After 8 weeks, or 200 taps on Open, whichever comes first:
> - Fewer than half of taps lead to "Started": rework the app's first screen or the site's Open page.
> - Fewer than 3 in 10 people who start finish first aid: look at first aid's length and wording.
> - At least 4 in 10 finish first aid, and at least half of feedback says "Yes" or "A little": share it more widely.

## Check it on your computer (optional)

```bash
node --test                 # 8 tests of the three /api/ routes; Node 22, no packages needed
npx wrangler dev            # the site at http://localhost:8787, with a local stand-in for the KV list
```

For the stats page locally, create a file `.dev.vars` with one line, `STATS_KEY=anything`. It is ignored by git; never upload it.

## Differences from `08_BUILD_SITE.md`

These follow "Free web apps: deployment lessons", which is newer, and your decisions in chat:

- **Hosting.** Workers, not Pages: Cloudflare now starts new projects on Workers, and this matches the app.
- **The KV list.** It is bound as `COUNTS` and shared with the app, not a separate `EMAILS` list. There is no email form, because mode B's feedback is anonymous.
- **The app.** It sends anonymous step words (owner decision B). The step file's table still says the app collects nothing.
- **`run_worker_first: ["/api/*"]` in `wrangler.jsonc`.** Without it, a form post or a tapped Open link reaches Cloudflare's file server instead of the worker, and fails with 405 or 404. Found while testing locally; worth adding to the lessons.

## Open items

- Fill in the placeholders above.
- `[needs review]`: the privacy page's legal bases (GDPR Article 6(1)(f) for counts, 6(1)(a) for feedback). This is orientation, not legal advice. Have it checked with the rest of the legal review.
- If you'd like feedback from people who finished, the app's About page could link to `/feedback/`. That would be a small app change, in a later version.
