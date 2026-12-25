#!/usr/bin/env node
"use strict";
const { readFileSync } = require("node:fs");
const { parseArgs } = require("node:util");
const {
  VERSION,
  ms,
  parse,
  parseKeepList,
  retime,
  retimeMany,
  retimeByKeepList,
  parseEdits,
  inspect,
  render,
} = require("./cuefold.js");

function run() {
  const { values: o, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      format: { type: "string", default: "json" },
      at: { type: "string" },
      edits: { type: "string" },
      keep: { type: "string" },
      "allow-trimmed": { type: "boolean", default: false },
      "review-markers": { type: "boolean", default: false },
      check: { type: "boolean", default: false },
      shift: { type: "string" },
      fps: { type: "string", default: "24" },
      hour: { type: "string", default: "1" },
      clip: { type: "string" },
      version: { type: "boolean" },
      help: { type: "boolean" },
    },
  });
  if (o.version) {
    console.log("CueFold " + VERSION);
    return;
  }
  if (o.help) {
    console.log(
      [
        "node cli.js FILE [options]",
        "",
        "Edit modes (choose at most one):",
        "  --at TIME --shift=SECONDS    Insert (+s) or remove (-s) footage at an original time",
        "  --edits FILE                 Apply multiple original-timeline edits (one per line)",
        "  --keep FILE                  Retime cues onto kept ranges (LosslessCut CSV or start-end)",
        "",
        "Options:",
        "  --allow-trimmed              Include boundary-clipped cues when using --keep",
        "  --review-markers             Export flags, trims & notes from TakeSift v2 cut lists",
        "  --check                      Print subtitle/note QA warnings to stderr",
        "  --format json|edl|srt|vtt|labels",
        "  --fps 24|25|30|50|60         EDL frame rate (default 24)",
        "  --hour 0|1                   EDL timeline start hour (default 1)",
        "  --clip ID                    Clip ID for multi-clip Review Room JSON",
        "  --version                    Print version",
        "  --help                       Show this help",
        "",
        "Use - for stdin. Exit 2 means manual review is required and no partial output was written.",
      ].join("\n"),
    );
    return;
  }
  if (positionals.length !== 1) throw Error("Provide one notes file or - for stdin. See --help.");
  if ((o.at === undefined) !== (o.shift === undefined))
    throw Error("Use --at and --shift together");
  if (o.shift !== undefined && !/^[+-]?\d+(?:\.\d{1,3})?$/.test(o.shift))
    throw Error("Use signed seconds with up to three decimals");
  const modeCount =
    (o.at !== undefined ? 1 : 0) +
    (o.edits !== undefined ? 1 : 0) +
    (o.keep !== undefined ? 1 : 0);
  if (modeCount > 1) throw Error("Choose only one edit mode: --at/--shift, --edits, or --keep");

  const input = readFileSync(positionals[0] === "-" ? 0 : positionals[0], "utf8");
  const parsed = parse(input, o.clip, { mode: o["review-markers"] ? "markers" : "subtitles" });
  const result =
    o.keep !== undefined
      ? retimeByKeepList(parsed, parseKeepList(readFileSync(o.keep, "utf8")), {
          allowTrimmed: o["allow-trimmed"],
        })
      : o.edits !== undefined
        ? retimeMany(parsed, parseEdits(readFileSync(o.edits, "utf8")))
        : retime(parsed, ms(o.at ?? "0:00"), Math.round(Number(o.shift ?? 0) * 1000));

  const { ready, review, dropped = [] } = result;
  if (review.length) {
    console.error(
      "Manual review required at source rows or cues: " +
        review.map((n) => (n.reason ? `${n.source} (${n.reason})` : n.source)).join(", "),
    );
    process.exitCode = 2;
    return;
  }
  if (o.check) {
    const qa = inspect(ready);
    for (const w of qa.warnings) console.error("QA: " + w.message);
    if (dropped.length) console.error(`Info: ${dropped.length} cue(s) dropped outside kept ranges.`);
  }
  process.stdout.write(render(ready, o.format, Number(o.fps), Number(o.hour)));
}
try {
  run();
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
