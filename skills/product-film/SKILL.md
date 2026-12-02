---
name: product-film
description: Product film — build a demo, launch or walkthrough video of a software product in code, from real screens on fictional data, with music and captions. Use when asked to make a product video, demo video, promo or launch film, feature walkthrough, or to update such a film after the product changed.
---

# Product film

A film here is code: `storyboard.json` describes the scenes, real screenshots carry measured
element boxes, and the engine in `template/` turns both into frames, sound and MP4s. Keep the
person's effort to **one question round and one storyboard OK**; everything else has a
sensible default.

## Steps

### 1. Recon (no questions yet)

Find the product: the folder you are in, a folder path or git link the person gave, or a
website address. If they named nothing and the current folder is not a product, that is the
one thing to ask now. Film a **copy** of code products: clone or export (`git archive`, or a
plain copy) into `films/<product>/source/` and run it from there, because demo flows write data.

Read the product: how to run it, whether it has a demo/seed/sandbox mode, its key screens and
flows, its brand accent colour (CSS variables) and logo. Done when you know how you will show
the product on **fictional data**:

- **Code you can run**: its demo mode, or demo data you write into the film folder
  (`seed/`) that `capture.mjs` copies or loads into `source/` before every run, so each
  capture starts from the same state.
- **Only a website**: open it with `capture.mjs`. Behind a sign-in, ask for a demo or test
  account and run `node film.mjs login <url>` in the background: a Chrome window opens, the
  person signs in themselves and closes it, and captures reuse `build/session.json`. Never
  type their password. An account full of real customers will be blocked by the privacy guard;
  then ask for a demo account or offer to build look-alike demo screens from the product's
  code.

### 2. One question round

Ask at most 4 questions in a single round (use the multiple-choice question tool when
available), each with the default listed first. Skip any question the request already answers.

- **Goal and audience** — only if not obvious: who watches, what they should decide.
  Default: people new to the product, who should understand what it does and why it helps.
- **Format** — explainer 60–90 s (default) · launch teaser 30–40 s · walkthrough 2–3 min.
- **Language** of on-screen text — default: the language of the request.
- **Sound** — synthesized music (default, free) · their own track file · a connected music
  provider (e.g. Epidemic Sound MCP) · no sound. Voice-over is optional; see
  [`reference/audio.md`](reference/audio.md).

Done when every open answer has a value, chosen or default. When nobody can answer (a
non-interactive run), take the defaults and list them in your report.

### 3. Set up the film folder

```bash
node <this skill's folder>/template/film.mjs init films/<product>
cd films/<product> && npm install && node film.mjs doctor
```

`films/` lives in the current folder. When that folder is someone's git repository, add
`films/` to its `.git/info/exclude` so the film never gets committed with their code.

Done when `doctor` shows no ✗. For a ✗, fix it yourself when you can (`npm install`), or give
the person one plain step (for example "install Node from nodejs.org, then tell me").

### 4. Capture real screens

Write `capture.mjs` (the template shows the API: `startCapture`, `server` to start and stop
the product, `page`, `shot` with `targets`, `finish`). One `shot` per screen; every element you will highlight, click or frame
goes into `targets` so its box is measured. Drive real flows (approve, send, confirm) through
the UI and film the result. Done when `node capture.mjs` exits 0: the **privacy guard** kept
every screenshot and every `targets` box was found.

### 5. Storyboard

Write `storyboard.json` ([`reference/storyboard.md`](reference/storyboard.md) has the scene
types and every field). Default shape: title → problem statement → 3–6 screen scenes, each
proving one idea → cards (why trust it) → end. Show the person a short table (scene · seconds ·
caption) and get their OK. Done when they approve.

### 6. Check

```bash
node film.mjs check
```

It lints the classic mistakes (tags overlapping, tags covering another highlight, the camera
beyond the screenshot, click targets out of view, text too long to read) and writes
`build/contact-sheet.png`. Fix every issue, then look at the sheet yourself. Done when check
prints "No storyboard problems found" and the sheet shows readable, filled frames.

### 7. Draft, feedback, final

```bash
node film.mjs render            # build/film-draft.mp4, about a minute
node film.mjs render --final    # 1080p60, 4K master, light share version, poster.png, captions.srt
```

Send the draft first: give its full path and open it for the person (`open` on macOS,
`start` on Windows, `xdg-open` on Linux). Take feedback as timecode + short note and iterate. When a feedback round
changes the product itself, re-capture and keep the previous film folder as `v1/`, `v2/`.

### 8. Hand over

Write `README.md` in the film folder: the storyboard table, commands, the claims check (which
on-screen statements were verified where; numbers are demo data). Stop every server or
database you started. Report in plain words: where the video files are (full paths, which one
to send in a chat), what the film shows, what the person must judge themselves (music taste,
wording), and what was left out.

## Ground rules

- **Fictional data only.** Names like "Demo Agent A" or "Maya Chen", emails `@example.com`,
  phones in fictional ranges (`+1 555 01xx`). The badge "Demo data · fictional" stays on
  screen during product scenes, in the film's language (`badge` in the storyboard); the end
  card repeats it. When the guard flags an address the product itself writes, add exactly that
  address to `allow`. Tell the person about real-looking personal data you found in their
  product.
- **Real UI only**: every product frame is a screenshot of the running product, in its own
  language; captions may use another.
- **Verifiable claims**: check each caption, and each product message you film (e.g. "invite
  sent"), against the code or docs; leave out a screen whose message the code does not back.
- **Leave the person's work alone**: film a separate checkout (git worktree or archive) when
  the version to film differs from their working copy; use your own ports and stop only the
  processes you started.
- **Ask first** before publishing, committing, pushing, or any paid API call (show the
  provider, volume and estimated cost).
- You cannot hear audio: say so, and let the person judge the music; offer A/B previews for
  doubtful sounds.

More: a launch teaser cut to a licensed track, or a desktop/mobile app — see
[`reference/advanced.md`](reference/advanced.md).
