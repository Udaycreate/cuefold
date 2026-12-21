#!/usr/bin/env node
"use strict";
const { readFileSync } = require("node:fs");
const { parseArgs } = require("node:util");
const { ms, parse, retime, retimeMany, parseEdits, render } = require("./cuefold.js");

function run() {
  const { values: o, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      format: { type: "string", default: "json" },
      at: { type: "string" },
      edits: { type: "string" },
      shift: { type: "string" },
      fps: { type: "string", default: "24" },
      hour: { type: "string", default: "1" },
      clip: { type: "string" },
      help: { type: "boolean" },
    },
  });
  if (o.help) {
    console.log(
      "node cli.js FILE [--at 0:05 --shift=-2.5 | --edits changes.txt] [--format json|edl|srt|labels] [--fps 24] [--hour 1] [--clip ID]\nUse - for stdin. A positive shift inserts seconds. A negative shift removes seconds.",
    );
    return;
  }
  if (positionals.length !== 1) throw Error("Provide one notes file or - for stdin. See --help.");
  if ((o.at === undefined) !== (o.shift === undefined))
    throw Error("Use --at and --shift together");
  if (o.shift !== undefined && !/^[+-]?\d+(?:\.\d{1,3})?$/.test(o.shift))
    throw Error("Use signed seconds with up to three decimals");
  const input = readFileSync(positionals[0] === "-" ? 0 : positionals[0], "utf8");
  if (o.edits !== undefined && o.at !== undefined)
    throw Error("Choose a single edit or an edits file");
  const { ready, review } =
    o.edits !== undefined
      ? retimeMany(parse(input, o.clip), parseEdits(readFileSync(o.edits, "utf8")))
      : retime(parse(input, o.clip), ms(o.at ?? "0:00"), Math.round(Number(o.shift ?? 0) * 1000));
  if (review.length) {
    console.error(
      "Manual review required at source rows or cues: " + review.map((n) => n.source).join(", "),
    );
    process.exitCode = 2;
    return;
  }
  process.stdout.write(render(ready, o.format, Number(o.fps), Number(o.hour)));
}
try {
  run();
} catch (e) {
  console.error(e.message);
  process.exitCode = 1;
}
