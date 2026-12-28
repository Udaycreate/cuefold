# CueFold

Keep timestamped review notes and subtitles aligned after cuts, **TakeSift v2** multi-recording rough cuts, and **LosslessCut / FFmpeg** keep lists.

**[Download CueFold.html](https://github.com/Udaycreate/cuefold/releases/latest/download/CueFold.html)** · [Try the interactive demo](https://udaycreate.github.io/takesift/#cuefold) · [Release notes](CHANGELOG.md) · [Companion: TakeSift](https://github.com/Udaycreate/takesift)

Open `CueFold.html` in any modern browser — or open `index.html` from source. Everything runs locally on your device. No account, server, installation, or upload is required.

![CueFold v0.3.0 retiming subtitles with a LosslessCut keep-list CSV](docs/keep-list-preview.png)

## What problem it solves

After you cut, reorder, or merge clips, existing subtitles and timestamped review notes drift out of sync. Re-doing them by hand is slow and error-prone. CueFold takes your notes or captions alongside your edits (or kept segment list) and computes exact integer-millisecond revised times — flagging anything that crosses a cut boundary instead of silently corrupting it.

## What's new in v0.3.0

- **TakeSift v2 multi-recording cut-list import** — directly opens `takesift/cut-list` v2 JSON from [TakeSift v0.3.x](https://github.com/Udaycreate/takesift), keeping identical source timestamps separate per `sourceId` while still rejecting same-source or timeline overlaps. Switch between **Spoken subtitles** and **Flags, trims & notes** (or `--review-markers` in the CLI) to send review markers to DaVinci Resolve EDL, Audacity labels, or CueFold JSON.
- **WebVTT (`.vtt`) import & export** — supports UTF-8 BOM, `WEBVTT` headers, `NOTE`/`STYLE`/`REGION` blocks, optional cue IDs, cue settings, `MM:SS.mmm` and `HH:MM:SS.mmm` dot-decimal timestamps, and multiline UTF-8 text.
- **Keep-list / LosslessCut CSV retiming** — import kept source ranges (`start,end[,name]` CSV or `start - end` lines, including reordered segments) to retime external SRT/WebVTT captions and notes onto the joined video timeline. Cues wholly outside kept ranges are counted and dropped explicitly; boundary-crossing cues stay flagged until you opt in (`Include clipped cues at cut edges` / `--allow-trimmed`).
- **Model-free subtitle & note QA** — reports overlaps, high reading speed (`> 20` cps), short/long durations (`< 0.7s` / `> 7.0s`), long lines (`> 42` chars), and `> 2` lines in both the UI and CLI (`--check`) without blocking export.

## Quick start (browser)

1. Open [CueFold.html](https://github.com/Udaycreate/cuefold/releases/latest/download/CueFold.html) (or `index.html`).
2. Load the built-in example, paste timestamped notes/captions, or open a UTF-8 `.txt`, `.srt`, `.vtt`, `.csv`, or `.json` file.
3. Choose an edit mode:
   - **Insert footage** / **Remove footage** — single edit at an original timestamp.
   - **Multiple edits** — several original-timeline changes (e.g. `0:05 +2`, `0:12 -1.5`).
   - **Keep list (LosslessCut CSV)** — project subtitles onto kept segment ranges (`start,end,name`).
   - **No change** — convert formats or inspect subtitle QA.
4. Optionally click **Check with media** to load your revised video/audio file locally and click any revised time to seek.
5. Download your result before closing or refreshing. Nothing is saved to browser storage or sent over the network.

## TakeSift integration (v1 and v2)

CueFold supports both TakeSift v2 multi-recording cut-list JSON ([`example-takes-v2.json`](example-takes-v2.json)) and legacy v1 arrays ([`example-takes.json`](example-takes.json)).

![CueFold v0.3.0 displaying a TakeSift v2 multi-recording cut list with source badges and QA summary](docs/takesift-v2-preview.png)

```sh
# Export spoken captions as WebVTT or SRT from a TakeSift v2 cut list
node cli.js example-takes-v2.json --format vtt
node cli.js example-takes-v2.json --format srt

# Export only flagged, trimmed, or noted clips as Resolve marker EDL
node cli.js example-takes-v2.json --review-markers --format edl --fps 30
```

TakeSift v2 exports preserve exact integer-millisecond timeline ranges and source metadata in the UI (`Camera A`, `Camera B`, `Desk VO`). Default `cuefold/1` JSON exports keep the clean `{ start, end, text }` schema for round-trip compatibility with v0.2.0 and TakeSift.

## LosslessCut / FFmpeg keep-list CSV workflow

When you cut and merge a video from a keep list such as LosslessCut's CSV export ([`example-keep.csv`](example-keep.csv)):

Example input CSV:

```csv
start,end,name
0.000,4.000,Opening hook
7.000,12.500,"Main point, part 1"
```

```sh
# Strict mode: exits 2 with zero stdout if any cue crosses a cut boundary
node cli.js input.srt --keep example-keep.csv --format vtt

# Include boundary-clipped cues and print QA warnings to stderr
node cli.js input.srt --keep example-keep.csv --allow-trimmed --format srt --check
```

Example output (`--format vtt` on a cue at `00:00:00.500–00:00:03.500`, a removed cue at `00:00:04.500–00:00:06.500`, and a cue at `00:00:07.500–00:00:11.500`):

```vtt
WEBVTT

1
00:00:00.500 --> 00:00:03.500
Red section

2
00:00:04.500 --> 00:00:08.500
Green section
```

## Supported formats

| Format | Import | Export | Notes |
| --- | :---: | :---: | --- |
| **CueFold JSON (`cuefold/1`)** | Yes | Yes | Integer milliseconds, points (`end: null`) and ranges |
| **TakeSift v2 cut list (`takesift/cut-list`)** | Yes | — | Multi-recording, per-source overlap check, flags/trims/notes |
| **TakeSift v1 array (`takes.json`)** | Yes | — | Legacy single-recording array in script order |
| **Review Room JSON** | Yes | — | Extracts observation, action, and confidence per clip |
| **SRT (`.srt`)** | Yes | Yes | UTF-8 + BOM tolerant, multiline text; points last 2 s |
| **WebVTT (`.vtt`)** | Yes | Yes | Strict dot-decimal, skips `NOTE`/`STYLE`/`REGION`, UTF-8 |
| **Audacity labels (`.txt`)** | Yes | Yes | Tab-separated elapsed seconds |
| **Resolve marker EDL** | — | Yes | Verified in DaVinci Resolve 21.2.0.6 (free, Windows) at 30 fps / hour `0`; integer non-drop `24`/`25`/`30`/`50`/`60` fps, hour `0`/`1` |
| **Keep list (CSV / TSV / `start - end`)** | Yes | — | Optional header, quoted labels, decimal seconds or clock time |

## Boundaries & known limitations

- **Supplied segment boundaries:** Retiming depends strictly on the timestamps you provide. For lossless stream-copy exports (e.g. LosslessCut without Smart Cut) where cuts snap to keyframes, supply the **actual** exported segment start/end times and review cues near joins.
- **No speed changes or video inference:** Straight cuts, insertions, removals, and keep-list reorders only. CueFold cannot detect cuts from video or compensate for retiming/speed ramps.
- **Exporting ready notes only:** In the browser UI, checking *Export ready notes only* omits unresolved flagged cues from the downloaded file. Save flagged originals separately first if you need to review them later.
- **DaVinci Resolve marker EDL:** Verified on **DaVinci Resolve 21.2.0.6 (free, Windows)** at **30 fps, start hour `00:00:00:00`** via right-click timeline in Media Pool → **Timelines → Import → Timeline Markers from EDL...** (blue point markers, yellow range markers with exact frame durations, `|` → `/` escaping, UTF-8 `·` separators, and TakeSift v2 review-marker notes). Other frame rates (`24`/`25`/`50`/`60`), start hour `01:00:00:00`, macOS/Linux, and Resolve Studio remain unverified — test on a duplicate timeline first.
- **QA heuristics:** Reading-speed/length checks (`20` cps, `42` chars/line, `2` lines, `0.7–7.0s`, overlaps) are informational defaults and never block export. Character counts use `Intl.Segmenter` grapheme clusters when supported (so Devanagari combining marks and emoji ZWJ sequences are counted accurately), falling back to Unicode code points in older runtimes.
- **Privacy & offline operation:** All processing runs locally in your browser or Node.js. `dist/CueFold.html` ships with a strict `default-src 'none'` Content Security Policy with SHA-256 hashes.

## Upgrade from v0.2.0

No breaking changes to existing `cuefold/1` JSON, TakeSift v1 arrays, Review Room JSON, SRT, Audacity labels, Resolve marker EDL, or existing CLI flags (`--at`, `--shift`, `--edits`, `--format`, `--fps`, `--hour`, `--clip`). Download the new `CueFold.html` or pull `main` to gain TakeSift v2, WebVTT, keep-list CSV retiming, and QA checks.

## Develop & test

Requires **Node.js 22+**. Zero runtime or build dependencies.

```sh
node --test                    # Runs all 41 unit & integration tests
node build.js                  # Builds standalone offline dist/CueFold.html
node tools/browser-smoke.cjs   # Optional headless Chromium check (set CHROME_BIN / PLAYWRIGHT_PATH if needed)
```

CLI exit codes: `0` success, `1` invalid input or export error, `2` manual review required (no partial output written).

Programmatic API (`require('./cuefold.js')`): `VERSION`, `ms`, `clock`, `parse`, `parseKeepList`, `parseEdits`, `retime`, `retimeMany`, `retimeByKeepList`, `inspect`, `render`, `clips`, and `cutListInfo`.

See [CHANGELOG.md](CHANGELOG.md), [CONTRIBUTING.md](CONTRIBUTING.md), and [LICENSE](LICENSE) (MIT).
