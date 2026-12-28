# Changelog

All notable changes to CueFold are documented here.

## [0.3.1] — 2026-12-28

### Fixed
- **Grapheme-aware QA character counts (`inspect()`):** Uses `Intl.Segmenter` (`granularity: "grapheme"`) when available (falling back to code points in older runtimes) so combining marks in Devanagari/Hindi (e.g. `नमस्ते` = 3 vs 6 code points, `हिन्दी` = 2 vs 6 code points) and emoji ZWJ sequences are no longer overcounted for line-length and CPS warnings.

### Changed
- Updated DaVinci Resolve marker EDL status & UI hint following live verification on **DaVinci Resolve 21.2.0.6 (free, Windows)** at `30 fps`, start hour `00:00:00:00` (other frame rates, hour `1`, macOS/Linux, and Resolve Studio remain unverified).
- Added grapheme-cluster regression test in `v03.test.js` (41 tests total).

## [0.3.0] — 2026-12-25

### Added
- **TakeSift v2 multi-recording cut-list import** (`format: "takesift/cut-list"`, `version: 2`): supports overlapping source timestamps across distinct `sourceId`s while rejecting same-source and timeline overlaps, duration mismatches, and invalid entries. Displays source summary and per-clip source badges in the browser UI.
- **Review markers mode** (`--review-markers` CLI flag and `Import as: Flags, trims & notes` UI toggle): converts TakeSift v2 editorial flags, trims, and notes into timed markers for DaVinci Resolve EDL, Audacity labels, or CueFold JSON.
- **WebVTT (`.vtt`) import and export**: strict dot-decimal timestamps (`MM:SS.mmm` and `HH:MM:SS.mmm`), UTF-8 BOM tolerance, `NOTE`/`STYLE`/`REGION` skipping, optional cue IDs, cue settings stripping, multiline UTF-8 text preservation, and validation against `-->` inside cue payloads.
- **Keep-list / LosslessCut CSV retiming** (`parseKeepList`, `retimeByKeepList`, CLI `--keep FILE` / `--allow-trimmed`, UI **Keep list (LosslessCut CSV)** mode with **Open CSV**): shifts intact subtitles onto the joined output timeline in segment export order (including reordered segments), counts dropped cues explicitly, and flags boundary-crossing cues and removed points until explicitly approved.
- **Model-free subtitle & note QA diagnostics** (`inspect`, CLI `--check`, UI QA status bar): reports overlaps, reading speed (`> 20` cps), short/long durations (`< 0.7s` / `> 7.0s`), long lines (`> 42` chars), and `> 2` lines without blocking export.
- **CLI & fixtures**: added `--version`, `--format vtt`, `--keep`, `--allow-trimmed`, `--review-markers`, `--check`, fictional fixtures (`example-takes-v2.json`, `example-keep.csv`, `example-captions.vtt`), `v03.test.js` (bringing tests from 27 to 40), and `tools/browser-smoke.cjs`.

### Fixed
- Leading UTF-8 BOM (`\uFEFF`) is now stripped cleanly in `parse()` and `parseKeepList()` so Windows-exported SRT, WebVTT, and CSV files parse reliably.

### Preserved
- Full backward compatibility with CueFold v0.2.0 (`cuefold/1` JSON, TakeSift v1 array cut lists, Review Room JSON, SRT, Audacity labels, Resolve marker EDL, single/multiple edits), zero runtime dependencies, strict offline CSP, and standalone `dist/CueFold.html`.

## [0.2.0] — 2026-12-23

- Added TakeSift v1 cut-list array import (`example-takes.json`) for rough-cut subtitle generation.
- Linked interactive browser demo.

## [0.1.0] — 2026-12-21

- Initial offline browser app, Node.js CLI, SRT/Audacity/JSON/Resolve marker EDL support, single and multiple edit retiming, standalone `dist/CueFold.html`, and unit tests.
