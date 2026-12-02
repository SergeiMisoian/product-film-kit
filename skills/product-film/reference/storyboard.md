# storyboard.json reference

Times inside a scene are in **beats** from the scene start (`60 / bpm` seconds each; at the
default 100 BPM one beat is 0.6 s). Boxes and camera coordinates are in screenshot pixels
(2× the capture viewport), exactly as `capture.mjs` measured them.

## Top level

| Field | Default | Meaning |
|---|---|---|
| `product` | "Product" | Name shown in the window bar |
| `windowLabel` | — | Text after the name in the window bar |
| `bpm` | 100 | Tempo; the whole cut and the music follow it |
| `badge` | "Demo data · fictional" | Badge during product scenes; `false` hides it |
| `brand.accent` / `ink` / `background` / `font` | blue / navy / light grey / system | Colours and font |
| `brand.logo` | — | Path to a transparent PNG/SVG for title and end cards |
| `audio` | synth music, −16 LUFS | See [audio.md](audio.md) |
| `tailSeconds` | 1.4 | Ring-out after the last beat |
| `scenes` | — | Ordered list of scenes |

Captions everywhere: `eyebrow` (small label), `headline` (≤ 9 words; wrap `*a few words*` in
asterisks for the accent colour), `sub` (≤ 24 words). Give every scene enough `beats` to read
its text; `check` tells you when it is too short.

## Scene types

### `title`
`headline`, `sub`, optional `chips` (3–4 short labels). Shows `brand.logo` if set. 8–10 beats.

### `statement`
The problem or context, centred. `eyebrow`, `headline`, `sub`. Animated tiles fill the space;
`"tiles": false` turns them off. 10–12 beats.

### `screen`
A screenshot in a browser window with a caption above it. Consecutive screen scenes share the
window and crossfade.

| Field | Meaning |
|---|---|
| `shot` | Name from `shots/shots.json` |
| `camera` | Keyframes; the first sets the opening view, each next one moves to it |
| `highlights` | Rings (and optional tags) around measured boxes |
| `click` | A cursor moves in and clicks a measured box |
| `vo` | Voice-over file for this scene, see [audio.md](audio.md) |

**Camera keyframe:** `{ "at": 3, "dur": 3, "x": 0, "y": 400, "zoom": 1.2 }` or
`{ "focus": "boxName", "zoom": 1.3, "align": "top" | "center", "margin": 0.12 }`. `at`/`dur`
are beats (ignored on the first keyframe). The view is clamped inside the screenshot so it does not
show empty space past the edges; `check` reports explicit positions it had to move and zoom
levels below 1 that would leave empty space.

**Highlight:** `{ "at": 6, "until": 11, "box": "flagged", "tone": "accent" | "ok" | "warn" | "bad",
"tag": "Short label", "tagPos": "below" | "above" | "left" | "right", "pad": 10, "radius": 14 }`.
`until` defaults to the scene end; a hand-off (`until` = the next highlight's `at`) is fine.
Keep tags to ~5 words, and keep them off the click target; `check` cannot see the UI under a
tag, so look at the contact sheet for tags covering important text.

**Click:** `{ "at": 11, "box": "open", "from": [260, 180] }` — the cursor travels for ~2.5 beats
from the screen offset `from` and clicks on beat `at`.

### `cards`
`eyebrow`, `headline`, `cards: [{ "icon", "title", "text" }]` (2–4 cards). Icons: `shield`,
`clock`, `person`, `lock`, `chart`, `spark`, `check`, `chat`, `bolt`, `globe`. 12 beats.

### `end`
`headline`, `sub`, `note` (the fictional-data line). Shows `brand.logo`. 10–11 beats.

## Proven pacing (explainer, 100 BPM)

title 9 · statement 11–12 · screens 10–14 each · cards 12 · end 10 → about 57 s with 4 screens
at the low end; use 5 screens or longer screen scenes for a 60–90 s explainer.
Highlights about 3 beats apart; a tag stays at least 3 beats.
