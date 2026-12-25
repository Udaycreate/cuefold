# CueFold

Keep timestamped review notes and subtitles aligned after cuts, **TakeSift v2** multi-recording rough cuts, and **LosslessCut / FFmpeg** keep lists. [Download CueFold.html](https://github.com/Udaycreate/cuefold/releases/latest/download/CueFold.html) and open it in a browser — or open **index.html** from source. Works completely offline on your device with no account or installation required.

![Five review notes before and after a two-second insertion](preview.png)

## What's new in v0.3.0

- **TakeSift v2 multi-recording cut-list import** — directly opens `takesift/cut-list` v2 JSON from [TakeSift v0.3.x](https://github.com/Udaycreate/takesift), keeping identical source timestamps separate per `sourceId` while still catching same-source or timeline overlaps. Switch between **Spoken subtitles** and **Flags, trims & notes** (or pass `--review-markers` in the CLI) to send review markers to DaVinci Resolve EDL, Audacity, or CueFold JSON.
- **WebVTT (`.vtt`) import & export** — supports UTF-8 BOM, `WEBVTT` headers, `NOTE`/`STYLE`/`REGION` blocks, optional cue IDs, cue settings, `MM:SS.mmm` and `HH:MM:SS.mmm` timestamps, and multiline text.
- **Keep-list / LosslessCut CSV retiming** — import kept source ranges (`start,end[,name]` CSV or `start - end` lines, including reordered segments) to retime external SRT/WebVTT captions and notes onto the joined video timeline. Cues wholly outside kept ranges are counted and dropped explicitly; boundary-crossing cues stay flagged until you opt in (`Include clipped cues at cut edges` / `--allow-trimmed`).
- **Model-free subtitle & note QA** — flags overlaps, high reading speed (`> 20` cps), short/long durations (`< 0.7s` / `> 7.0s`), long lines (`> 42` chars), and `> 2` lines in both the UI and CLI (`--check`) without blocking export.

## Try it in 30 seconds

The default example inserts two seconds at `0:05`, shifting `0:14` to `0:16`. Switch to **Remove footage** to see `0:05` flagged in orange. Choose **No change** with **TakeSift v2**, or **Keep list (LosslessCut CSV)** with an SRT/WebVTT file to test cut-list retiming.

1. Paste notes/captions or open a UTF-8 `.txt`, `.srt`, `.vtt`, `.csv`, or `.json` file.
2. Choose the edit mode: **Insert**, **Remove**, **Multiple edits**, **Keep list (LosslessCut CSV)**, or **No change**.
3. Optionally choose **Check with media**, open your revised video/audio file locally, and click any revised time to seek.
4. Download the result before closing or refreshing. The app stores nothing on a server or in browser storage.

## Use with TakeSift (v1 and v2)

CueFold supports both TakeSift's v2 multi-recording cut-list JSON ([`example-takes-v2.json`](example-takes-v2.json)) and legacy v1 arrays ([`example-takes.json`](example-takes.json)).

```sh
# Export spoken subtitles as WebVTT or SRT from a TakeSift v2 cut list
node cli.js example-takes-v2.json --format vtt
node cli.js example-takes-v2.json --format srt

# Export only flagged, trimmed, or noted clips as Resolve marker EDL
node cli.js example-takes-v2.json --review-markers --format edl --fps 30
```

TakeSift v2 exports preserve exact integer-millisecond timeline ranges and source metadata in the UI (`Camera A`, `Camera B`, etc.). Default `cuefold/1` JSON exports keep the clean `{ start, end, text }` schema for round-trip compatibility with v0.2.0 and TakeSift.

## Retime external subtitles with LosslessCut / FFmpeg keep lists

When cutting and merging a video from a keep list such as LosslessCut's CSV export ([`example-keep.csv`](example-keep.csv)):

```sh
# Strict mode: exits 2 if any cue crosses a cut boundary (no partial output)
node cli.js input.srt --keep example-keep.csv --format vtt

# Include clipped cues at cut edges and print QA diagnostics to stderr
node cli.js input.srt --keep example-keep.csv --allow-trimmed --format srt --check
```

Note: for lossless stream-copy exports where FFmpeg snaps cuts to keyframes, supply the **actual** exported segment start/end times and inspect cues near the joins.

## Formats and boundaries

- **JSON (`cuefold/1`)** preserves exact integer-millisecond point and range timing. Review Room import reads one clip's observation, action, and confidence from timestamped feedback ([`example-review.json`](example-review.json)).
- **SRT** and **WebVTT** support multiline UTF-8 text (including Devanagari/Hindi). Point notes last two seconds. WebVTT uses dot-decimal timestamps and rejects `-->` inside cue payloads.
- **Audacity labels** accept tab-separated elapsed seconds (`start\tend\tlabel`). Point labels have equal start and end times.
- **Resolve marker EDL (beta)** supports integer non-drop rates (`24`, `25`, `30`, `50`, `60` fps) and start hour `0` or `1`. Test on a duplicate timeline; native import remains unverified.
- **Keep lists** accept CSV (`start,end[,name]` with optional header and quoted labels), TSV, or `start - end [label]` lines using decimal seconds or clock timestamps.
- **QA diagnostics** are informational defaults (`20` cps, `42` chars/line, `2` lines, `0.7–7.0s`, overlaps) and never block export.

Times use elapsed hours, minutes, and seconds below 24 hours. Straight cuts and insertions are supported; CueFold cannot infer cuts from video or compensate for speed changes.

## For developers

Requires **Node.js 22+**. Zero runtime or build dependencies.

```sh
node --test
node build.js
node tools/browser-smoke.cjs   # optional; requires Chrome/Edge + playwright(-core)
```

CLI examples:

```sh
node cli.js example-notes.txt --at 0:05 --shift 2 --format edl
node cli.js example-notes.txt --edits example-edits.txt --format srt
node cli.js example-captions.vtt --keep example-keep.csv --allow-trimmed --format vtt --check
node cli.js example-takes-v2.json --review-markers --format edl --fps 30
node cli.js example-review.json --clip rough --format labels
```

Exit codes: `0` success, `1` invalid input or export error, `2` manual review required (no partial output written).

Use `require('./cuefold.js')` for `VERSION`, `ms`, `clock`, `parse`, `parseKeepList`, `parseEdits`, `retime`, `retimeMany`, `retimeByKeepList`, `inspect`, `render`, `clips`, and `cutListInfo`. See [CHANGELOG.md](CHANGELOG.md) and [CONTRIBUTING.md](CONTRIBUTING.md). MIT license.
