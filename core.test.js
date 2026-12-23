"use strict";
const test = require("node:test");
const a = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const { resolve } = require("node:path");
const { parse, retime, render, ms, clock, clips } = require("./cuefold.js");
const packet = require("./example-review.json");
const raw = JSON.stringify(packet);
const points = parse("0:07 C\n0:04 A\n0:05 B");
const ranges = parse("0:03-0:05 A\n0:04 - 0:06 B\n0:05–0:07 C\n0:07 - 0:08 D");
const starts = (ns) => ns.map((n) => n.start);
test("clock round trips through midnight boundary", () => {
  for (const v of [0, 1, 1010, 59999, 60000, 3600000, 86399999]) a.equal(ms(clock(v)), v);
  a.equal(ms("90:01,3"), 5401300);
});
test("reject malformed input and missing text", () => {
  for (const s of [
    "1:60 x",
    "1:2 x",
    "0:06-0:03 x",
    "0:06 - 0:03",
    "0:03",
    "24:00:00 x",
    "",
    "0:02 Good\nbad line",
  ])
    a.throws(() => parse(s));
});
test("an insertion shifts a point exactly on the edit", () => {
  a.deepEqual(starts(retime(points, 5000, 2000).ready), [4000, 7000, 9000]);
  a.deepEqual(starts(points), [4000, 5000, 7000]);
});
test("removal excludes its right boundary", () => {
  const r = retime(points, 5000, -2000);
  a.deepEqual(starts(r.ready), [4000, 5000]);
  a.deepEqual(starts(r.review), [5000]);
});
test("range crossing insertion flagged, adjacent ranges safe", () => {
  const r = retime(ranges, 5000, 1000);
  a.deepEqual(starts(r.review), [4000]);
  a.deepEqual(
    r.ready.map((n) => n.end),
    [5000, 8000, 9000],
  );
});
test("removing a range flags any intersection", () => {
  const r = retime(ranges, 5000, -2000);
  a.deepEqual(starts(r.review), [4000, 5000]);
  a.deepEqual(starts(r.ready), [3000, 5000]);
});
test("no edit preserves every note", () => a.deepEqual(retime(ranges, 4500, 0).ready, ranges));
test("reject invalid changes", () => {
  a.throws(() => retime(points, -1, 1));
  a.throws(() => retime(points, 0, NaN));
  a.throws(() => retime(points, 0, 86399999));
});
test("require one clip and preserve confidence", () => {
  a.equal(clips(packet).length, 2);
  a.throws(() => parse(raw));
  a.throws(() => parse(raw, "absent"));
  a.equal(
    parse(raw, "rough")[0].text,
    "Voice dips / Action: Check the dialogue level / Confidence: medium",
  );
  a.deepEqual(starts(parse(raw, "alt")), [3000]);
});
test("SRT CRLF multiline and UTF-8", () => {
  const n = parse(
    "1\r\n00:00:01,500 --> 00:00:03,000\r\nसंगीत\r\nlower\r\n\r\n2\r\n00:00:04,000 --> 00:00:06,500\r\nEnd",
  );
  a.equal(n[0].text, "संगीत\nlower");
  a.equal(parse(render(n, "srt"))[1].end, 6500);
  a.equal(parse(render(points, "srt"))[0].end, 6000);
});
test("JSON round trip keeps points and ranges", () => {
  const out = render([...points, ...ranges], "json");
  a.deepEqual(starts(parse(out)), [3000, 4000, 4000, 5000, 5000, 7000, 7000]);
  a.equal(parse(out).filter((n) => n.end === null).length, 3);
});
test("reject invalid JSON units", () => {
  for (const start of [1.5, -5, "4"])
    a.throws(() =>
      parse(JSON.stringify({ format: "cuefold/1", notes: [{ start, end: null, text: "x" }] })),
    );
});
test("Audacity uses tab-separated elapsed seconds", () => {
  a.equal(render(parse("0:01 A\n0:02-0:04 B"), "labels"), "1.000\t1.000\tA\n2.000\t4.000\tB\n");
});
test("EDL frame, duration, start hour, separator escaping", () => {
  const note = parse("0:01.5-0:03 a|b");
  const out = render(note, "edl");
  a.match(out, /01:00:01:12 01:00:01:13/);
  a.match(out, /a\/b .*Yellow .*D:36/);
  a.match(render(note, "edl", 30, 0), /00:00:01:15/);
});
test("EDL avoids lost markers and unsupported timecode", () => {
  a.throws(() => render(parse("0:02 a\n0:02.001 b"), "edl"), /Two markers/);
  a.throws(() => render(points, "edl", 29.97));
  a.throws(() => render(parse("23:00:00 A"), "edl"));
});
test("CLI reports conflicts without partial stdout", () => {
  const call = (shift) =>
    spawnSync(
      process.execPath,
      [resolve(__dirname, "./cli.js"), "-", "--at", "0:05", "--shift=" + shift],
      { input: "0:04 A\n0:05 B", encoding: "utf8" },
    );
  a.equal(call(-2).status, 2);
  a.equal(call(-2).stdout, "");
  a.deepEqual(starts(parse(call(2).stdout)), [4000, 7000]);
});

const { retimeMany, parseEdits } = require("./cuefold.js");
test("multiple edits use original timestamps even out of order", () => {
  const { ready, review, plan } = retimeMany(points, parseEdits("0:05 -2\n0:01 +3"));
  a.deepEqual(starts(ready), [7000, 8000]);
  a.deepEqual(starts(review), [5000]);
  a.equal(plan[1].revised, 8000);
});
test("multiple cuts preserve original review times", () => {
  const { ready, review } = retimeMany(ranges, parseEdits("0:01 +3\n0:05 -2\n0:07 +1"));
  a.deepEqual(starts(ready), [6000, 9000]);
  a.deepEqual(starts(review), [4000, 5000]);
});
test("detect overlapping cuts and ambiguous edits", () => {
  for (const s of ["0:03 -2\n0:04 +2", "0:02 +1\n0:02 +1", "0:01 4", "", "0:03 +0", "23:59:59 +1"])
    a.throws(() => retimeMany(points, parseEdits(s)));
});
test("start and exclusive end boundaries across multiple edits", () => {
  const notes = parse("0:00-0:02 A\n0:02-0:05 B\n0:06-0:08 C");
  const r = retimeMany(notes, parseEdits("0:02 +1\n0:05 -1\n0:08 +4"));
  a.deepEqual(starts(r.ready), [0, 3000, 6000]);
  a.equal(r.review.length, 0);
});
test("SRT preserves internal line breaks", () => {
  const notes = parse("1\n00:00:01,000 --> 00:00:02,000\nFirst\nSecond");
  a.deepEqual(parse(render(notes, "srt")), notes);
});
test("named Audacity labels round-trip within millisecond precision", () => {
  const input = "1.001000\t1.001000\tStart\n2.000000\t3.250000\tMusic";
  a.equal(render(parse(input), "labels"), "1.001\t1.001\tStart\n2.000\t3.250\tMusic\n");
});
test("batch CLI can retime an edit list", () => {
  const r = spawnSync(
    process.execPath,
    [
      resolve(__dirname, "cli.js"),
      resolve(__dirname, "example-notes.txt"),
      "--edits",
      resolve(__dirname, "example-edits.txt"),
    ],
    { encoding: "utf8" },
  );
  a.equal(r.status, 0);
  a.deepEqual(starts(parse(r.stdout)), [1500, 3000, 7000, 10000, 14500]);
});

const takes = [
  { line: "Open at nine.", start: 35.123, end: 38.2, text: "We open at nine.", score: 0.8, flags: ["Wording differs"] },
  { line: "Borrow twelve books.", start: 20, end: 23.2, text: "Borrow twenty books.", score: 0.7, flags: ["Number changed"] },
];
test("TakeSift converts script order to adjacent millisecond ranges using spoken text", () => {
  const notes = parse(JSON.stringify(takes));
  a.deepEqual(notes, [
    { start: 0, end: 3077, text: "We open at nine.", source: 1 },
    { start: 3077, end: 6277, text: "Borrow twenty books.", source: 2 },
  ]);
  a.equal(parse(render(notes, "srt"))[1].text, "Borrow twenty books.");
  a.deepEqual(starts(retime(notes, 3077, 1000).ready), [0, 4077]);
});
test("TakeSift rejects unrelated, malformed, overlapping and unsafe entries", () => {
  for (const input of [[], [1], [{ start: 1, end: 2, text: "Other format" }],
    [{ ...takes[0], start: -1 }], [{ ...takes[0], end: 35.123 }],
    [{ ...takes[0], end: 34 }], [{ ...takes[0], text: "bad\0text" }],
    [{ ...takes[0], end: 86400 }], [{ ...takes[0], start: 35.1234 }],
    [{ ...takes[0], text: " " }], [{ ...takes[0], flags: null }], [{ ...takes[0], score: 2 }],
    [takes[0], { ...takes[1], start: 37, end: 39 }], [takes[0], takes[0]],
    [{ ...takes[0], start: 0, end: 50 }, { ...takes[1], start: 20, end: 23 }]])
    a.throws(() => parse(JSON.stringify(input)));
});
test("TakeSift permits touching source ranges in either order", () => {
  const notes = parse(JSON.stringify([takes[0], { ...takes[1], start: 32, end: 35.123 }]));
  a.deepEqual(starts(notes), [0, 3077]);
  a.equal(notes[1].end, 6200);
});
test("CLI converts TakeSift JSON without partial output on invalid input", () => {
  const call = (input) => spawnSync(process.execPath,
    [resolve(__dirname, "cli.js"), "-", "--format", "srt"],
    { input: JSON.stringify(input), encoding: "utf8" });
  const ok = call(takes);
  a.equal(ok.status, 0);
  a.match(ok.stdout, /00:00:03,077 --> 00:00:06,277\r\nBorrow twenty books\./);
  const bad = call([takes[0], takes[0]]);
  a.equal(bad.status, 1);
  a.equal(bad.stdout, "");
});
