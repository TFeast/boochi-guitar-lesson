# Bocchi Teaches You Guitar · Interactive Player

[中文](README.md) · [English](README.en.md)

Practice the lead guitar part of *Guitar, Loneliness and the Blue Planet* phrase by phrase, in the browser: a 3D performance with camera angles you choose, a tablature that follows along, band stems synthesised live, and 0.2×–1.5× speed control with no pitch shift.

Framing, notation and mixing are all computed at runtime, so scrubbing the timeline moves the hands with it — a new angle, tempo or mix setting takes effect immediately.

## Features

- **Eight camera angles**: left hand front / high three-quarter / side, top-down on the guitar, right hand at the strings, both hands in frame, full side body, front medium shot. The left side is the main view; the right column holds the sub-view on top and the coaching note for the current phrase underneath. Each panel picks its own angle, the sub-view's width is a slider in the view panel, and the whole column can be switched off. Keys `1`–`8` switch the main view.
- **Touch screens** show a single camera. Drag with one finger to orbit, drag with two to pan, pinch to zoom, and double-tap to reset. On short landscape screens, tap 讲解 to show coaching notes.
- **Camera controls** work independently in both panels. Drag with the left mouse button to orbit, drag with the right to pan, and scroll to zoom. Each view remembers its framing. Double-click to reset one view or press R to reset all views. The top-down view looks along the neck, so the fret markers line up into rungs and position shifts read clearly.
- **Automatic cutting**: turns the preset angles into per-phrase edits that follow the chart. Switch it off to stay on one angle for the whole song.
- **Speed control**: five presets (0.25 / 0.5 / 0.75 / 1 / 1.25) plus continuous 0.2–1.5 fine tuning. Tempo is applied by rescheduling the timeline, so drums and guitar slow down together and the pitch stays put.
- **Per-track mixing**: four faders — lead guitar, rhythm guitar, bass, drums — each with level, pan, mute, solo and a meter; settings persist in `localStorage`. A fifth strip, *Local backing*, only appears after you load a file. Practice mode mutes the lead in one click.
- **Live synthesis**: every sound is triggered note by note from CC0 single-note samples. The repository contains no master recording, no stems and no vocals. The backing-track slot loads an audio file from your own machine; it is decoded locally and never uploaded.
- **Tablature**: 971 notes, with down/up strokes, pull-offs, hammer-ons, slides, bends, mutes, palm mutes and artificial harmonics all marked. Note spacing adapts to the actual tempo, so dense ornamentation never jams together. Fret numbers are projected onto the 3D view and travel with the hand.

## Running it

Development and the locked install were tested with Node.js 24. Use the same major version for a reproducible setup; playing a build does not require Node.js.

```bash
npm ci
npm run dev      # http://localhost:5173
```

Browser requirements: Chrome / Edge 98+, Firefox 113+, Safari 16.4+. The page needs `DecompressionStream` (the model ships gzipped), WebGL2 and `structuredClone`; without any one of them it will not start. The AudioContext is created and the 54 samples decoded on the first press of play, so that first click pauses briefly.

Other scripts:

```bash
npm run build    # -> dist/
npm run preview  # preview the built output locally
npm run single   # -> one HTML file, runnable by double-clicking
npm run check    # verify the chart, cameras, baked figure, playing motion and hand skinning
npm run probe    # print each camera's framing projections
```

## One file to share

`npm run single` produces `dist-single/boochi-guitar-lesson.html` (about 24 MB): stylesheet, script, model, chart data and all 54 samples pasted into a single file. Double-click it on any computer — no Node, no local server.

The cost comes from what browsers allow on `file://`: a page opened from disk may not fetch its sibling files, so the assets are embedded in the document instead. `src/native/assets.js` resolves them — embedded data when present, a plain `fetch` otherwise. Mix levels and the sub-view width live in `localStorage`, and some browsers refuse writes there for local files; in that case the settings still apply, they just do not survive a reload. Unpacking the model takes a second or two after opening.

`npm run build` still produces the multi-file bundle, and that is what you deploy: `dist/` loads its assets as separate files, so the first paint does not wait on megabytes of base64.

## Where the model and the code come from

`public/assets/bocchi.bin` is the figure itself: 160 meshes, 117 bones, 11 distinct morph channel names and eight finger-contour guides (13.54 MiB gzipped). Both camera panels and both builds read this same file. The visible playing hands come from one more asset, `src/performance/lead/live-hands.json`: a hand skin with 90 helper joints (55 knuckle interpolation arcs and one palm-side guide) and two wrist boundaries, about 1.99 MiB, bundled with the code.

The character model and every line of code in this repository were generated by GPT-6.3 Astra, then curated and verified by hand before release. **This repository ships the player only** — installing, building, playing and running the checks need nothing beyond the committed files.

The chart drives a calibration skeleton first, then the lesson retargets the fretting hand, pick and instrument onto the figure's own proportions. That calibration is joint data, not a second visible character, and every hand, sleeve and instrument-contact correction the playback needs is included in the repository. On screen, the finger skin is skinned to that hand data while the figure's own bones still drive the forearms, sleeves and contact probes; each frame the wrist seam is rebuilt from both deformed rings, so rotating the wrist cannot slide one surface over the other.

## Data, not audio

`public/data/` holds two pure data files:

| File | Contents |
| --- | --- |
| `tab.json` | 971 tablature note events: string, fret, start and end time, stroke direction, technique |
| `score.json` | measured contact events for four tracks (lead / rhythm / bass / drums), pedal changes, duration and tempo |

The player gives each file to a different half of the app: notation drawing and audio scheduling. The audio path therefore never needs finger kinematics, skin meshes or pick probes, and the repository does not have to carry them.

A frame is short to describe: events from `score.json` land on the timeline → fingering planning assigns every note to a string and a fret → the pose solver drives hands and neck → each camera frames the current position → samples are synthesised note by note into the mixing buses.

## Layout

```
index.html            page shell and controls
src/app/              interaction layer: main loop, camera table, player, mixer, sheet helpers
src/lesson/           this song: framing, notation drawing, sections and coaching lines
src/model/            v4 figure loading, deserialisation and performance retargeting
src/native/           where bytes come from (embedded or fetched), gzip and packed-figure formats
src/performance/      performance engine: pose, fingering planning, sample synthesis, mixing
src/character/        skeleton details such as the hand constraints
tools/                single-file bundling and self-checks
public/               the character model and chart data
```

## Keyboard

`Space` play/pause · `← →` phrase stepping · `↑ ↓` tempo · `1`–`8` main view · `V` view panel · `X` mixer · `C` automatic cutting · `H` hide the interface · `R` reset to preset angles

## Licence

The code is released under the [MIT licence](LICENSE): use it, change it, redistribute it, commercial use included, as long as the copyright notice travels with it.

MIT only covers what we authored, though. The character design, the chart data and the melody itself still belong to their rightsholders, so **the code may be used commercially, while shipping this whole project as a product means clearing those rights first**. Where the CC0 samples come from, and the rest of the picture, is laid out in [NOTICE](NOTICE.md) — which also lists what is deliberately **not** in this repository, and why.
