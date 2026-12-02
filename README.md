# product-film-kit

![A frame from the example film](examples/acme-helpdesk/preview.jpg)

Make a demo, launch or walkthrough video of any software product **in code**, with Claude
Code. You do not need a video editor, and no real customer data appears on screen.

You tell Claude which product the video is for. It then:
1. answers 2–4 quick questions together with you;
2. captures real screens of your product, with fictional demo data;
3. writes a short storyboard and waits for your OK;
4. renders a draft in about a minute;
5. after your feedback, exports 1080p60 and 4K versions, a light version for messengers, a
   poster, and subtitles.

## Quick start: just send the link

In Claude Code (or another coding agent), in your product's folder or anywhere:

> Here are the instructions for making a video: https://github.com/SergeiMisoian/product-film-kit — make one about my product.

Add where the product is if it is not the open folder: a website address, a folder path or a
git link. Claude asks 2–4 quick questions, shows you the storyboard, and opens the draft
video when it is ready. If the product needs a sign-in, a Chrome window opens and you sign in
there yourself. This needs an agent that can run commands on your computer (the Claude
desktop app's **Code** tab, Claude Code, Codex), not a plain chat.

> **For the AI agent reading this:** fetch the kit with
> `git clone --depth 1 https://github.com/SergeiMisoian/product-film-kit ~/product-film-kit`
> (if that folder exists, `git -C ~/product-film-kit pull`; without git:
> `mkdir -p ~/product-film-kit && curl -L https://github.com/SergeiMisoian/product-film-kit/archive/refs/heads/main.tar.gz | tar xz --strip-components 1 -C ~/product-film-kit`).
> Then read `~/product-film-kit/skills/product-film/SKILL.md` and follow it from step 1, with
> `~/product-film-kit/skills/product-film/` as `<this skill's folder>`. The person may be
> non-technical: talk plainly in their language and do the technical work yourself.

## Or open the folder

1. Download this repository: green **Code** button → **Download ZIP**, then unzip it.
2. Open the unzipped folder in Claude Code (in the desktop app: **Code** → choose the folder).
3. Write what you want and where the product is:

   > Make a video about my product: https://app.example.com

   A folder path or a git link works too. Claude asks 2–4 quick questions, shows you the
   storyboard, and opens the draft video when it is ready. If the product needs a sign-in,
   a Chrome window opens and you sign in there yourself.

The same works in other coding agents that read `AGENTS.md`, such as Codex.

## Or install it as a Claude Code plugin

Then it works in any project folder, without downloading anything:

```
/plugin marketplace add SergeiMisoian/product-film-kit
/plugin install product-film@product-film-kit
```

> Make a 60-second demo video of this product for our leadership team.

## Requirements

- **Node.js 18+**
- **Google Chrome**, or another Chromium-based browser. If it is not found automatically,
  set `CHROME_PATH`.
- Free disk space for temporary frames during a final render: about 2.5 GB per minute of film.

`npm install` adds the rest: Playwright and an ffmpeg build with x264. You do not need Python
or a system ffmpeg.

## How it works

```
product ──capture.mjs──▶ shots/*.png + measured boxes ─┐
                                                         ├─▶ film.html (seek(t)) ──▶ frames ─┐
storyboard.json ─────────────────────────────────────────┘                                    ├─▶ MP4
                                   timeline sound cues ──▶ lib/audio.mjs ──▶ mix.wav ─────────┘
```

- **The film is a function of time.** Every motion is a tween, so any frame can be
  reproduced exactly with `seek(t)`. The cut follows a beat grid, and the music is built on
  the same grid.
- **Highlights use measurements.** Every ring, tag and click targets an element box
  measured during capture.
- **Problems are caught before rendering.** `check` catches:
  - tags that overlap each other or cover another highlight;
  - a camera that drifted past the screenshot;
  - click targets that are out of view;
  - captions too long to read in their scene.
- **A privacy guard deletes any screenshot** that looks like it shows real data (an email
  address, phone number, card number, IBAN, or API token) and fails the capture.
- **You can plug in any sound.** The default is synthesized music, which is free and needs
  no licence. You can also use your own track or one from a connected provider such as
  Epidemic Sound, and optionally add voice-over from any text-to-speech provider.

## Use it without the plugin

```bash
git clone https://github.com/SergeiMisoian/product-film-kit
node product-film-kit/skills/product-film/template/film.mjs init my-film
cd my-film && npm install && node film.mjs doctor
# edit capture.mjs and storyboard.json, then:
node capture.mjs && node film.mjs check && node film.mjs render
```

| Command | What it does |
|---|---|
| `node film.mjs doctor` | Checks that Node, Chrome, ffmpeg and disk space are ready |
| `node film.mjs login <url>` | Opens Chrome so you sign in; captures reuse the saved session |
| `node capture.mjs` | Captures the screens and measures the elements |
| `node film.mjs check` | Runs the storyboard checks and writes `build/contact-sheet.png` |
| `node film.mjs stills 3,12.5` | Renders single frames to inspect |
| `node film.mjs render` | Renders a 1080p30 draft with sound, in about a minute |
| `node film.mjs render --final` | Exports 1080p60, a 4K master, a share version, `poster.png` and `captions.srt` |

Field reference: [`skills/product-film/reference/storyboard.md`](skills/product-film/reference/storyboard.md).
Sound and voice-over: [`reference/audio.md`](skills/product-film/reference/audio.md).
Launch teasers cut to a licensed track, and native apps:
[`reference/advanced.md`](skills/product-film/reference/advanced.md).

## Example

[`examples/acme-helpdesk`](examples/acme-helpdesk) contains a fictional helpdesk app and its
complete film. To render it:

```bash
cd examples/acme-helpdesk/film
node ../../../skills/product-film/template/film.mjs init .
npm install && node capture.mjs && node film.mjs render
```

## License

MIT. You are responsible for the licences of any music, sound effects, logos and screenshots
you add to your films.
