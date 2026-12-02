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

Read the product: how to run it locally, whether it has a demo/seed/sandbox mode, its key
screens and flows, its brand accent colour (CSS variables) and logo. Done when you know how
you will show the product on **fictional data**: an existing demo mode, a seed script you will
write, or a small demo server.

### 2. One question round

Ask at most 4 questions in a single round (use the multiple-choice question tool when
available), each with the default listed first. Skip any question the request already answers.

- **Goal and audience** — only if not obvious: who watches, what they should decide.
- **Format** — explainer 60–90 s (default) · launch teaser 30–40 s · walkthrough 2–3 min.
- **Language** of on-screen text — default: the language of the request.
- **Sound** — synthesized music (default, free) · their own track file · a connected music
  provider (e.g. Epidemic Sound MCP) · no sound. Voice-over is optional; see
  [`reference/audio.md`](reference/audio.md).

Done when every open answer has a value, chosen or default.

### 3. Set up the film folder

```bash
node <this skill's folder>/template/film.mjs init film   # creates ./film next to the product, or in a scratch folder
cd film && npm install && node film.mjs doctor
```

Done when `doctor` shows no ✗.

### 4. Capture real screens

Write `capture.mjs` (the template shows the API: `startCapture`, `page`, `shot` with
`targets`, `finish`). One `shot` per screen; every element you will highlight, click or frame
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

Send the draft first. Take feedback as timecode + short note and iterate. When a feedback round
changes the product itself, re-capture and keep the previous film folder as `v1/`, `v2/`.

### 8. Hand over

Write `film/README.md`: the storyboard table, commands, the claims check (which on-screen
statements were verified where; numbers are demo data). Stop every server or database you
started. Report what the film shows, what the person must judge themselves (music taste,
wording), and what was left out.

## Ground rules

- **Fictional data only.** Names like "Demo Agent A" or "Maya Chen", emails `@example.com`,
  phones in fictional ranges (`+1 555 01xx`). The badge "Demo data · fictional" stays on
  screen during product scenes; the end card repeats it.
- **Real UI only**: every product frame is a screenshot of the running product.
- **Verifiable claims**: check each caption against the code or docs before it goes in.
- **Leave the person's work alone**: film a separate checkout (git worktree or archive) when
  the version to film differs from their working copy; use your own ports and stop only the
  processes you started.
- **Ask first** before publishing, committing, pushing, or any paid API call (show the
  provider, volume and estimated cost).
- You cannot hear audio: say so, and let the person judge the music; offer A/B previews for
  doubtful sounds.

More: a launch teaser cut to a licensed track, or a desktop/mobile app — see
[`reference/advanced.md`](reference/advanced.md).
