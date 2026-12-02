# Sound

All sound is assembled by `lib/audio.mjs` into `build/mix.wav`: music, UI effects placed from
the timeline (whoosh on scene changes, chime on highlights, pop on tags, click on clicks),
optional voice-over, ducking under effects and voice, and loudness normalization.

## Music providers

```json
"audio": { "music": { "provider": "synth" }, "lufs": -16 }
```

| Provider | Config | Notes |
|---|---|---|
| `synth` (default) | — | Calm pad, bass, soft drums and a pluck arpeggio on the film's BPM grid. Free, no licence. |
| `file` | `{ "provider": "file", "file": "audio/track.mp3", "gain": 0.8, "offset": 0 }` | Any track you have the rights to: your own file, or one downloaded from a connected provider (e.g. Epidemic Sound MCP: search by mood/BPM, download into `audio/`). Set `bpm` in the storyboard to the track's tempo so cuts land on the beat. |
| none | `"music": false` | Effects and voice only |

`"sfx": false` in `audio` turns the UI effects off. `lufs`: −16 for presentations, −14 for
social media; the true peak is kept at −1.5 dBFS.

## Voice-over (optional)

Write the narration per scene, generate one audio file per scene with any text-to-speech
provider the person has (a connected voice-over MCP such as Epidemic Sound's, or another TTS
API), save to `audio/vo/`, and reference it:

```json
{ "type": "screen", "shot": "inbox", "vo": { "file": "audio/vo/03-inbox.mp3", "at": 0.5, "gain": 1 } }
```

`at` is beats from the scene start. Music ducks under the voice automatically. Size each
scene's `beats` to its narration length plus about one beat. Generating voice usually costs
money: show the provider, the amount of text and the estimated cost, and wait for approval.

## Taste

You cannot hear the result. Say so; the person judges the music. For a doubtful sound, render
the draft twice with different `audio` settings, copy each `build/film-draft.mp4` aside, and
let them pick.
