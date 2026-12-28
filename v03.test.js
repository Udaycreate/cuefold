"use strict";
const test = require("node:test");
const a = require("node:assert/strict");
const { existsSync, readFileSync } = require("node:fs");
const { spawnSync } = require("node:child_process");
const { resolve } = require("node:path");
const {
  VERSION,
  parse,
  parseKeepList,
  retimeByKeepList,
  inspect,
  render,
  cutListInfo,
} = require("./cuefold.js");

const v2Path = resolve(__dirname, "example-takes-v2.json");
const v2Raw = readFileSync(v2Path, "utf8");
const v2Obj = JSON.parse(v2Raw);
const keepCsvPath = resolve(__dirname, "example-keep.csv");
const vttPath = resolve(__dirname, "example-captions.vtt");

test("VERSION is 0.3.1", () => {
  a.equal(VERSION, "0.3.1");
});

test("TakeSift v2 imports overlapping source timestamps across distinct sources", () => {
  const info = cutListInfo(v2Obj);
  a.deepEqual(
    {
      sourceCount: info.sourceCount,
      clipCount: info.clipCount,
      flaggedCount: info.flaggedCount,
      notedCount: info.notedCount,
      trimmedCount: info.trimmedCount,
    },
    { sourceCount: 3, clipCount: 3, flaggedCount: 1, notedCount: 1, trimmedCount: 1 },
  );
  const notes = parse(v2Raw);
  a.equal(notes.length, 3);
  a.deepEqual(
    notes.map((n) => [n.start, n.end]),
    [
      [0, 4000],
      [4000, 8200],
      [8200, 12400],
    ],
  );
  // Spoken caption (16 beds), not script line (15 beds)
  a.match(notes[1].text, /16 beds/);
  a.equal(notes[1].meta.sourceName, "Camera B");
  a.equal(notes[1].meta.sourceId, "src_cam_b");

  // Default cuefold/1 JSON export strips meta cleanly for v0.2.0 compatibility
  const exported = JSON.parse(render(notes, "json"));
  a.equal(exported.format, "cuefold/1");
  a.deepEqual(Object.keys(exported.notes[0]).sort(), ["end", "start", "text"]);
});

test("TakeSift v2 review-markers mode exports only flagged, trimmed, or noted clips", () => {
  const markers = parse(v2Raw, undefined, { mode: "markers" });
  a.equal(markers.length, 1);
  a.equal(markers[0].start, 4000);
  a.equal(markers[0].end, 8200);
  a.match(markers[0].text, /\[Camera B\]/);
  a.match(markers[0].text, /Trimmed/);
  a.match(markers[0].text, /Number changed/);
  a.match(markers[0].text, /Check bed count/);
  // Clean Resolve EDL export
  const edl = render(markers, "edl", 30, 1);
  a.match(edl, /01:00:04:00 01:00:04:01/);
  a.match(edl, /ResolveColorYellow/);
});

test("TakeSift v2 rejects same-source overlaps, timeline overlaps, and malformed clips", () => {
  const sameOverlap = structuredClone(v2Obj);
  sameOverlap.clips[1].sourceId = "src_cam_a";
  a.throws(() => parse(JSON.stringify(sameOverlap)), /overlapping selected takes/);

  const timelineOverlap = structuredClone(v2Obj);
  timelineOverlap.clips[1].timelineStartMs = 3500;
  timelineOverlap.clips[1].timelineEndMs = 7700;
  a.throws(() => parse(JSON.stringify(timelineOverlap)), /overlaps the previous clip/);

  const badDur = structuredClone(v2Obj);
  badDur.clips[0].timelineEndMs = 5000;
  a.throws(() => parse(JSON.stringify(badDur)), /duration does not match/);

  const noSource = structuredClone(v2Obj);
  delete noSource.clips[0].sourceId;
  a.throws(() => parse(JSON.stringify(noSource)), /valid TakeSift v2/);

  const clean = structuredClone(v2Obj);
  clean.clips = [clean.clips[0]];
  a.throws(() => parse(JSON.stringify(clean), undefined, { mode: "markers" }), /no flags, trims, or notes/);

  const empty = structuredClone(v2Obj);
  empty.clips = [];
  a.throws(() => parse(JSON.stringify(empty)), /empty/);
});

test("Cross-repo integration: parses TakeSift v0.3.x multi-source expected-decisions.json when present", () => {
  const refPath = resolve(__dirname, "..", "..", "2026-12-23", "takesift-next-local", "examples", "multi-source", "expected-decisions.json");
  if (!existsSync(refPath)) return;
  const raw = readFileSync(refPath, "utf8");
  const cues = parse(raw);
  a.equal(cues.length, 6);
  a.equal(cues[0].start, 0);
  a.equal(cues.at(-1).end, 21600);
  a.equal(cutListInfo(JSON.parse(raw)).sourceCount, 3);
  a.equal(parse(render(cues, "vtt")).length, 6);
});

test("WebVTT parses BOM, header, NOTE/STYLE, cue IDs, settings, MM:SS.mmm, and UTF-8", () => {
  const raw =
    "\uFEFFWEBVTT - Workshop captions\n\n" +
    "STYLE\n::cue { color: white; }\n\n" +
    "NOTE ignore this comment\nwith two lines\n\n" +
    "c1\n00:01.250 --> 00:03.500 align:start line:90%\nनमस्ते world\nline two\n\n" +
    "00:00:04.000 --> 00:00:06.750\nDone";
  const notes = parse(raw);
  a.equal(notes.length, 2);
  a.equal(notes[0].start, 1250);
  a.equal(notes[0].end, 3500);
  a.equal(notes[0].text, "नमस्ते world\nline two");
  a.equal(notes[1].start, 4000);
  a.equal(notes[1].end, 6750);

  const vtt = render(notes, "vtt");
  a.match(vtt, /^WEBVTT\n\n1\n00:00:01\.250 --> 00:00:03\.500\nनमस्ते world\nline two/);
  a.deepEqual(parse(vtt), notes);

  // Fixture round-trip
  const fixtureNotes = parse(readFileSync(vttPath, "utf8"));
  a.equal(fixtureNotes.length, 3);
  a.deepEqual(parse(render(fixtureNotes, "vtt")), fixtureNotes);
});

test("WebVTT rejects comma timestamps, malformed cues, and arrow inside body", () => {
  a.throws(() => parse("WEBVTT\n\n00:00:01,000 --> 00:00:02,000\nBad comma"));
  a.throws(() => parse("WEBVTT\n\n00:01.000 --> 00:02.000\n"));
  a.throws(() => parse("WEBVTT\n\n00:01.000 --> 00:02.000\nfoo --> bar"));
  a.throws(() => render([{ start: 0, end: 1000, text: "a --> b", source: 1 }], "vtt"), /-->/);
});

test("Keep list parses LosslessCut CSV headers, quoted labels, and float seconds", () => {
  const ranges = parseKeepList(readFileSync(keepCsvPath, "utf8"));
  a.deepEqual(ranges, [
    { start: 0, end: 4000, outStart: 0, outEnd: 4000, label: "Opening hook" },
    { start: 7000, end: 12500, outStart: 4000, outEnd: 9500, label: "Main point, part 1" },
  ]);

  const highPrec = parseKeepList("1.234567,3.765432,Seg A\n0:05 - 0:08.5 Seg B\n");
  a.equal(highPrec[0].start, 1235);
  a.equal(highPrec[0].end, 3765);
  a.equal(highPrec[1].outStart, 2530);
  a.equal(highPrec[1].outEnd, 6030);

  for (const bad of ["", "5,2", "0,0", "0", "0,10\n\"unclosed"]) {
    a.throws(() => parseKeepList(bad));
  }
});

test("retimeByKeepList shifts intact cues, tracks dropped cues, flags clipped cues, and handles allowTrimmed", () => {
  const cues = parse(
    "1\n00:00:00,500 --> 00:00:03,000\nInside seg 1\n\n" +
      "2\n00:00:04,500 --> 00:00:06,500\nRemoved middle\n\n" +
      "3\n00:00:06,000 --> 00:00:08,000\nCrosses cut edge\n\n" +
      "4\n00:00:09,000 --> 00:00:11,500\nInside seg 2",
  );
  const keep = parseKeepList("0,4\n7,12");
  const strict = retimeByKeepList(cues, keep);
  a.deepEqual(
    strict.ready.map((c) => [c.start, c.end, c.text]),
    [
      [500, 3000, "Inside seg 1"],
      [6000, 8500, "Inside seg 2"],
    ],
  );
  a.equal(strict.dropped.length, 1);
  a.equal(strict.dropped[0].text, "Removed middle");
  a.equal(strict.review.length, 1);
  a.equal(strict.review[0].reason, "clipped");
  a.equal(strict.review[0].suggestedStart, 4000);
  a.equal(strict.review[0].suggestedEnd, 5000);

  const trimmed = retimeByKeepList(cues, keep, { allowTrimmed: true });
  a.equal(trimmed.review.length, 0);
  a.equal(trimmed.dropped.length, 1);
  a.deepEqual(
    trimmed.ready.map((c) => [c.start, c.end, c.text]),
    [
      [500, 3000, "Inside seg 1"],
      [4000, 5000, "Crosses cut edge"],
      [6000, 8500, "Inside seg 2"],
    ],
  );
  a.equal(trimmed.ready[1].meta.clippedFromCut, true);
});

test("retimeByKeepList supports reordered segments and removed point notes", () => {
  const cues = parse("0:01 A\n0:06 B\n0:11 - 0:13 C");
  const reordered = parseKeepList("10,15\n0,5");
  const res = retimeByKeepList(cues, reordered);
  a.deepEqual(
    res.ready.map((c) => [c.start, c.end, c.text]),
    [
      [1000, 3000, "C"],
      [6000, null, "A"],
    ],
  );
  a.equal(res.review.length, 1);
  a.equal(res.review[0].reason, "removed");
  a.equal(res.review[0].text, "B");
});

test("retimeByKeepList splits a cue spanning two kept ranges when allowTrimmed is true", () => {
  const cues = parse("0:02 - 0:10 Long cue");
  const keep = parseKeepList("0,4\n7,12");
  const strict = retimeByKeepList(cues, keep);
  a.equal(strict.review.length, 1);
  a.equal(strict.review[0].clippedSegments, 2);

  const allowed = retimeByKeepList(cues, keep, { allowTrimmed: true });
  a.deepEqual(
    allowed.ready.map((c) => [c.start, c.end]),
    [
      [2000, 4000],
      [4000, 7000],
    ],
  );
});

test("inspect detects overlaps, high CPS, short/long duration, long lines, and too many lines", () => {
  const clean = parse("1\n00:00:00,000 --> 00:00:03,000\nShort clean line.");
  a.equal(inspect(clean).summary.warningCount, 0);

  const messy = parse(
    "1\n00:00:00,000 --> 00:00:00,500\nToo fast caption text right here!\n\n" +
      "2\n00:00:00,400 --> 00:00:09,000\nThis line is definitely way longer than forty-two characters total\nLine 2\nLine 3",
  );
  const qa = inspect(messy);
  const kinds = new Set(qa.warnings.map((w) => w.kind));
  a.ok(kinds.has("short_duration"));
  a.ok(kinds.has("high_cps"));
  a.ok(kinds.has("overlap"));
  a.ok(kinds.has("long_duration"));
  a.ok(kinds.has("long_line"));
  a.ok(kinds.has("too_many_lines"));
  a.equal(qa.summary.overlapCount, 1);
});

test("inspect counts grapheme clusters accurately for Devanagari and emoji", () => {
  // "नमस्ते" = 6 Unicode code points, 3 visual grapheme clusters; "हिन्दी" = 6 code points, 2 clusters.
  const hindi = parse("1\n00:00:00,000 --> 00:00:01,000\nनमस्ते हिन्दी");
  const qa = inspect(hindi);
  a.equal(qa.summary.maxLineLength, 6); // "नमस्ते" (3) + " " (1) + "हिन्दी" (2)
  a.equal(qa.summary.maxCps, 6);
  a.equal(qa.summary.warningCount, 0);

  const emoji = parse("1\n00:00:00,000 --> 00:00:01,000\n👨‍👩‍👧‍👦 ok");
  a.equal(inspect(emoji).summary.maxLineLength, 4); // family (1) + space (1) + "ok" (2)
});

test("CLI supports TakeSift v2, --review-markers, --format vtt, --keep, --allow-trimmed, and --check", () => {
  const cli = resolve(__dirname, "cli.js");
  const ver = spawnSync(process.execPath, [cli, "--version"], { encoding: "utf8" });
  a.equal(ver.status, 0);
  a.match(ver.stdout, /0\.3\.1/);

  const vttOut = spawnSync(process.execPath, [cli, v2Path, "--format", "vtt"], { encoding: "utf8" });
  a.equal(vttOut.status, 0);
  a.match(vttOut.stdout, /^WEBVTT\n/);
  a.match(vttOut.stdout, /16 beds/);

  const mkOut = spawnSync(
    process.execPath,
    [cli, v2Path, "--review-markers", "--format", "edl", "--fps", "30"],
    { encoding: "utf8" },
  );
  a.equal(mkOut.status, 0);
  a.match(mkOut.stdout, /Camera B/);

  const keepInput = "1\n00:00:00,500 --> 00:00:03,000\nKeep\n\n2\n00:00:03,500 --> 00:00:05,000\nClipped\n\n3\n00:00:08,000 --> 00:00:10,000\nLater\n";
  const blocked = spawnSync(process.execPath, [cli, "-", "--keep", keepCsvPath, "--format", "vtt"], {
    input: keepInput,
    encoding: "utf8",
  });
  a.equal(blocked.status, 2);
  a.equal(blocked.stdout, "");
  a.match(blocked.stderr, /clipped/);

  const allowed = spawnSync(
    process.execPath,
    [cli, "-", "--keep", keepCsvPath, "--allow-trimmed", "--format", "vtt", "--check"],
    { input: keepInput, encoding: "utf8" },
  );
  a.equal(allowed.status, 0);
  a.match(allowed.stdout, /00:00:03\.500 --> 00:00:04\.000\nClipped/);
  a.match(allowed.stdout, /00:00:05\.000 --> 00:00:07\.000\nLater/);

  const badMode = spawnSync(
    process.execPath,
    [cli, v2Path, "--keep", keepCsvPath, "--at", "0:01", "--shift", "1"],
    { encoding: "utf8" },
  );
  a.equal(badMode.status, 1);
});
