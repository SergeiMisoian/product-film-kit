# Advanced cases

## A launch teaser cut to a licensed track

For a fast promo, the music leads and the picture follows it.

- **Choose by ear, through the person.** Build a local page with players and ~20-second
  previews (8 s before the drop + the drop) of the candidates; if two tracks win, cut both.
- **Tempo and grid.** Estimate BPM and phase from the audio: onset envelope (spectral flux) →
  autocorrelation → a fine comb fit (≈0.005 BPM steps). Put `bpm` in the storyboard.
- **The drop.** Energy per beat in roughly 30–150 Hz, 150–2000 Hz and 5–11 kHz; the drop is the
  beat where the bass returns after the breakdown. Land the key moment (the main click, the
  reveal) on it by sizing the scenes before it.
- **Ending.** Rather than a fade, cross into the track's own final bars at a bar boundary with
  a short (~40 ms) equal-power crossfade, and let the last note land on the end card.
- **Mix.** Normalize effect samples by RMS (~−18 dBFS) and align them by their hit point (peak
  for whooshes, attack for clicks, end for risers). Keep UI sounds about 8 dB above the music
  in the bands where they have energy, hits about 5 dB; leave transitions alone. A whoosh with
  most of its energy in 2–6 kHz sounds harsh: pick a softer one.
- **Motion for teasers.** Words from blur with an accented word, step badges, 3D card tilt,
  card arcs, counters; whatever CSS cannot do (sparks, cursor trails) can be drawn on a canvas
  driven by the same `seek(t)`.

## Desktop and mobile apps

`capture-kit` drives browsers. For native apps, produce the same `shots/shots.json`
(`{ shots: { name: { file, width, height } }, boxes: { name: { key: [x, y, w, h] } } }`) by other
means:

- **Capture from inside the app**: a temporary UI test in the real build (XCTest, Espresso or
  similar) saves window images with a transparent background and element frames; remove the
  test afterwards.
- **A separate demo build** (its own bundle ID and settings) carries fictional data, so real
  accounts never reach the frame.
- **System menus and icons**: capture over a known background; take real app icons from the
  machine at 512 px.
- **Mobile**: film in a simulator or emulator.

## Other formats

The engine renders 16:9 at 1920×1080 (4K with `--final`). For a vertical cut, keep the same
storyboard and crop in ffmpeg, or ask for a 9:16 layout in `engine/film.css` and re-check.
