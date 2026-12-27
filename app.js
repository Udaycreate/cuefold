"use strict";
const $ = (id) => document.getElementById(id);
const {
  ms,
  clock,
  parse,
  parseKeepList,
  retimeMany,
  retimeByKeepList,
  parseEdits,
  inspect,
  render,
  clips,
  cutListInfo,
} = CueFold;
const sample = [
  "0:01.5 Bring the voice in earlier",
  "0:03 - 0:04.5 Lower the music here",
  "0:05 Tighten the cut to the wide shot",
  "0:08 - 0:11 Keep the title visible",
  "0:14 Fade out on the last beat",
].join("\n");
const sampleKeep = "start,end,name\n0.000,4.500,Intro\n7.000,15.000,Main point\n";
const hints = {
  edl: "Match the project frame rate and timeline start (00:00:00:00 or 01:00:00:00). In Resolve: right-click timeline in Media Pool → Timelines → Import → Timeline Markers from EDL. Verified on Resolve 21.2 (free, Win, 30 fps, hour 0).",
  srt: "Point notes display for two seconds. Ranges use the recorded end time. Subtitles may overlap.",
  vtt: "WebVTT uses UTF-8 dot-decimal timestamps for web players and caption workflows. Point notes display for two seconds.",
  json: "Reopen these revised notes in CueFold to apply another edit. Times are in milliseconds.",
  labels: "In Audacity, import the TXT file as labels. Points and ranges use elapsed seconds.",
};
const extensions = { labels: "txt", edl: "edl", srt: "srt", vtt: "vtt", json: "json" };
let output, held, mediaURL, lastInput, scene;
function short(t) {
  return clock(t)
    .replace(/^00:/, "")
    .replace(/\.000$/, "");
}
function draw() {
  const canvas = $("graph"),
    g = canvas.getContext("2d");
  const d = window.devicePixelRatio || 1,
    w = canvas.clientWidth;
  canvas.width = w * d;
  canvas.height = 125 * d;
  g.scale(d, d);
  if (!scene) return;
  const { original, ready, review, plan, keepRanges } = scene;
  const largest = (a) => a.reduce((m, n) => Math.max(m, n.end ?? n.start), 0);
  const max =
    Math.max(
      largest(original),
      largest(ready),
      plan.reduce((m, e) => Math.max(m, e.after, e.revised + Math.max(0, e.delta)), 1000),
      keepRanges.reduce((m, r) => Math.max(m, r.end, r.outEnd), 1000),
    ) * 1.06;
  const left = w < 450 ? 74 : 102;
  const x = (t) => left + ((w - left - 24) * t) / max;
  g.font = "12px Segoe UI, sans-serif";
  const ticks = w < 550 ? 3 : 6;
  for (let i = 0; i < ticks; i++) {
    const step = max < ticks * 1000 ? 100 : 1000;
    const t = Math.floor((max * i) / ticks / step) * step;
    g.fillStyle = "#383b55";
    g.fillRect(x(t), 32, 1, 77);
    g.fillStyle = "#a5aac8";
    g.fillText(short(t).replace(/(\.\d)00$/, "$1"), x(t), 23);
  }
  for (const [label, y, notes, color] of [
    ["Original", 54, original, "#b6acff"],
    ["Revised", 93, ready, "#76e5c6"],
  ]) {
    g.fillStyle = "#d6d8ed";
    g.fillText(label, 16, y + 4);
    g.fillStyle = "#393e5c";
    g.fillRect(left, y - 1, w - left - 24, 2);
    if (keepRanges.length) {
      g.fillStyle = y === 54 ? "#264e4b" : "#22675e";
      for (const seg of keepRanges) {
        const a = y === 54 ? seg.start : seg.outStart;
        const b = y === 54 ? seg.end : seg.outEnd;
        g.fillRect(x(a), y - 11, Math.max(2, x(b) - x(a)), 22);
      }
    } else {
      for (const edit of plan) {
        const { delta } = edit;
        if ((delta > 0 && y !== 93) || (delta < 0 && y !== 54)) continue;
        const at = delta > 0 ? edit.revised : edit.at;
        g.fillStyle = delta > 0 ? "#22675e" : "#894936";
        g.fillRect(x(at), y - 11, x(at + Math.abs(delta)) - x(at), 22);
      }
    }
    for (const n of notes) {
      g.fillStyle = y === 54 && review.has(n.source) ? "#ffb376" : color;
      if (n.end !== null) g.fillRect(x(n.start), y - 5, Math.max(2, x(n.end) - x(n.start)), 10);
      g.fillRect(x(n.start) - 1, y - 10, 3, 21);
      g.beginPath();
      g.arc(x(n.start), y - 9, 4, 0, Math.PI * 2);
      g.fill();
    }
  }
}
function showQA(ready) {
  const bar = $("qaBar");
  const list = $("qaList");
  const details = bar.querySelector("details");
  list.replaceChildren();
  if (!ready.length) {
    bar.hidden = true;
    return;
  }
  const qa = inspect(ready);
  bar.hidden = false;
  if (!qa.warnings.length) {
    bar.className = "qa-bar qa-ok";
    const msg =
      "QA: OK · " +
      qa.summary.total +
      " cue" +
      (qa.summary.total === 1 ? "" : "s") +
      (qa.summary.maxCps ? " · peak " + qa.summary.maxCps + " cps" : "") +
      (qa.summary.maxLineLength ? " · max " + qa.summary.maxLineLength + " chars/line" : "");
    details.hidden = true;
    bar.textContent = msg;
    bar.append(details);
    return;
  }
  bar.textContent = "";
  details.hidden = false;
  bar.append(details);
  bar.className = "qa-bar";
  const parts = ["QA: " + qa.summary.warningCount + " warning" + (qa.summary.warningCount === 1 ? "" : "s")];
  if (qa.summary.overlapCount) parts.push(qa.summary.overlapCount + " overlap");
  if (qa.summary.maxCps) parts.push("peak " + qa.summary.maxCps + " cps");
  if (qa.summary.maxLineLength) parts.push("max " + qa.summary.maxLineLength + " chars");
  $("qaSummary").textContent = parts.join(" · ");
  for (const w of qa.warnings.slice(0, 20)) {
    const li = document.createElement("li");
    li.textContent = w.message;
    list.append(li);
  }
  if (qa.warnings.length > 20) {
    const li = document.createElement("li");
    li.textContent = "… and " + (qa.warnings.length - 20) + " more warning(s).";
    list.append(li);
  }
}
function showRows(original, ready, reviewList, droppedList) {
  const bySource = new Map();
  for (const n of ready) {
    if (!bySource.has(n.source)) bySource.set(n.source, []);
    bySource.get(n.source).push(n);
  }
  const reviewMap = new Map(reviewList.map((n) => [n.source, n]));
  const droppedSet = new Set(droppedList.map((n) => n.source));
  const frag = document.createDocumentFragment();
  function times(cell, n) {
    cell.append(short(n.start));
    if (n.end !== null) cell.append(document.createElement("br"), "– " + short(n.end));
  }
  for (const n of original) {
    const r = document.createElement("tr");
    const matches = bySource.get(n.source) || [];
    const flagged = reviewMap.get(n.source);
    const isDropped = !matches.length && !flagged && droppedSet.has(n.source);
    times(r.insertCell(), n);
    const dest = r.insertCell();
    if (isDropped) {
      r.className = "dropped";
      dest.textContent = "Dropped";
    } else if (!matches.length) {
      r.className = "warn";
      dest.textContent = flagged?.reason === "clipped" ? "Clipped" : "Review";
    } else {
      const next = matches[0];
      if (mediaURL) {
        const seek = document.createElement("button");
        seek.className = "link";
        times(seek, next);
        seek.onclick = () => {
          const v = $("video");
          if (!Number.isFinite(v.duration) || next.start / 1000 >= v.duration) {
            $("playStatus").textContent =
              "Cannot seek to that time. Check the media duration and format.";
            return;
          }
          $("playStatus").textContent = "Click a revised time to seek.";
          v.pause();
          v.currentTime = next.start / 1000;
        };
        dest.append(seek);
      } else {
        times(dest, next);
      }
      if (matches.length > 1) {
        const multi = document.createElement("div");
        multi.textContent = "(+" + (matches.length - 1) + " split)";
        dest.append(multi);
      }
    }
    const textCell = r.insertCell();
    textCell.textContent = n.text;
    const srcName = n.meta?.sourceName;
    if (srcName) {
      const badge = document.createElement("span");
      badge.className = "tag";
      badge.textContent = srcName;
      textCell.append(badge);
    }
    if (matches.some((m) => m.meta?.clippedFromCut)) {
      const badge = document.createElement("span");
      badge.className = "tag tag-clipped";
      badge.textContent = "Clipped";
      textCell.append(badge);
    }
    frag.append(r);
  }
  $("rows").replaceChildren(frag);
}
function update() {
  $("save").disabled = true;
  $("hold").hidden = true;
  $("allowTrimmedWrap").hidden = true;
  $("droppedInfo").hidden = true;
  $("qaBar").hidden = true;
  $("message").textContent = "";
  $("impact").textContent = "";
  $("summary").textContent = "";
  $("rows").replaceChildren();
  scene = null;
  output = null;
  held = [];
  const input = $("notes").value,
    format = $("format").value;
  $("rate").hidden = $("offset").hidden = format !== "edl";
  $("detail").textContent = hints[format];
  $("save").textContent = "Download " + extensions[format].toUpperCase();
  if (lastInput === sample && input !== sample) $("kind").value = "0";
  const mode = $("kind").value;
  const batch = mode === "batch";
  const keep = mode === "keep";
  $("batch").hidden = !batch;
  $("keepWrap").hidden = !keep;
  $("duration").parentElement.hidden = $("at").parentElement.hidden = batch || keep;
  const sign = batch || keep ? 0 : Number(mode);
  $("duration").disabled = $("at").disabled = !sign;
  try {
    let tsInfo = null;
    if (input !== lastInput) {
      lastInput = input;
      $("clipRow").hidden = true;
      $("clip").replaceChildren();
      $("takeSiftRow").hidden = true;
      if (input.trim().startsWith("{")) {
        const parsedObj = JSON.parse(input);
        tsInfo = cutListInfo(parsedObj);
        if (tsInfo) {
          $("takeSiftRow").hidden = false;
          const extras = [];
          if (tsInfo.flaggedCount) extras.push(tsInfo.flaggedCount + " flagged");
          if (tsInfo.notedCount) extras.push(tsInfo.notedCount + " noted");
          if (tsInfo.trimmedCount) extras.push(tsInfo.trimmedCount + " trimmed");
          $("takeSiftInfo").textContent =
            "TakeSift v2 · " +
            tsInfo.sourceCount +
            " source" +
            (tsInfo.sourceCount === 1 ? "" : "s") +
            " · " +
            tsInfo.clipCount +
            " clip" +
            (tsInfo.clipCount === 1 ? "" : "s") +
            (extras.length ? " (" + extras.join(", ") + ")" : "");
        } else {
          const list = clips(parsedObj);
          if (list.length > 1) {
            $("clipRow").hidden = false;
            $("clip").append(new Option("Select a clip", ""));
            list.forEach((c) => $("clip").append(new Option(c.title, c.id)));
          }
        }
      }
    } else if (input.trim().startsWith("{")) {
      try {
        tsInfo = cutListInfo(JSON.parse(input));
        $("takeSiftRow").hidden = !tsInfo;
      } catch {
        $("takeSiftRow").hidden = true;
      }
    }
    const tsMode = tsInfo && $("tsMode").value === "markers" ? "markers" : "subtitles";
    const original = parse(input, $("clip").value, { mode: tsMode });
    const at = sign ? ms($("at").value.trim()) : 0;
    const delta = sign ? sign * Math.round(Number($("duration").value) * 1000) : 0;
    if (sign && (!/^\d+(?:\.\d{1,3})?$/.test($("duration").value) || !delta))
      throw Error("Enter a positive duration with up to three decimal places.");
    const result = keep
      ? retimeByKeepList(original, parseKeepList($("keepText").value), {
          allowTrimmed: $("allowTrimmed").checked,
        })
      : retimeMany(original, batch ? parseEdits($("edits").value) : [{ at, delta }]);
    const { ready, review, plan = [], dropped = [], keepRanges = [] } = result;
    held = review;
    scene = { original, ready, review: new Set(review.map((n) => n.source)), plan, keepRanges };
    const summaryParts = [ready.length + " ready", review.length + " flagged"];
    if (dropped.length) summaryParts.push(dropped.length + " dropped");
    $("summary").textContent = summaryParts.join("  /  ");
    if (keep && keepRanges.length) {
      const totalKept = (keepRanges.at(-1).outEnd / 1000).toFixed(3).replace(/\.000$/, "");
      $("impact").textContent =
        keepRanges.length +
        " kept segment" +
        (keepRanges.length === 1 ? "" : "s") +
        " · " +
        totalKept +
        " s total";
    } else {
      const positions = new Map(original.map((n) => [n.source, n.start]));
      const changed = ready.filter((n) => n.start !== positions.get(n.source)).length;
      const net = (plan.at(-1)?.offset ?? 0) / 1000;
      $("impact").textContent = changed
        ? changed + " shifted · " + (net > 0 ? "+" : "") + net + " s net"
        : "No timing changes";
    }
    showRows(original, ready, review, dropped);
    showQA(ready);
    if (dropped.length) {
      $("droppedInfo").hidden = false;
      $("droppedInfo").textContent =
        dropped.length +
        " cue" +
        (dropped.length === 1 ? "" : "s") +
        " fell completely outside the kept ranges and were dropped.";
    }
    const hasClipped = review.some((n) => n.reason === "clipped");
    $("hold").hidden = !review.length;
    $("allowTrimmedWrap").hidden = !(keep && (hasClipped || $("allowTrimmed").checked));
    if (review.length)
      $("message").textContent = hasClipped
        ? "Some cues cross a cut boundary. Check them manually or include clipped cues."
        : "Flagged notes intersect the edit. Their original times need a manual check.";
    if (ready.length) {
      output = render(ready, format, Number($("fps").value), Number($("origin").value));
      $("save").disabled = !!review.length && !$("ack").checked;
    }
  } catch (e) {
    $("message").textContent = e.message;
  }
  draw();
}
function refresh() {
  $("ack").checked = false;
  update();
}
function download(value, name) {
  const a = document.createElement("a");
  const url = URL.createObjectURL(new Blob([value], { type: "text/plain;charset=utf-8" }));
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
$("save").onclick = () => {
  if (output && !$("save").disabled) download(output, "revised." + extensions[$("format").value]);
};
$("pending").onclick = () => {
  if (held.length) download(render(held, "json"), "flagged-originals.json");
};
for (const id of [
  "notes",
  "at",
  "duration",
  "kind",
  "clip",
  "tsMode",
  "format",
  "fps",
  "origin",
  "edits",
  "keepText",
])
  $(id).oninput = refresh;
$("ack").onchange = update;
$("allowTrimmed").onchange = update;
function replaceNotes(value) {
  const old = $("notes").value;
  if (
    old &&
    old !== sample &&
    old !== value &&
    !confirm("Replace the current notes? Unsaved changes will be lost.")
  )
    return false;
  $("notes").value = value;
  return true;
}
function example() {
  if (!replaceNotes(sample)) return;
  $("kind").value = "1";
  $("at").value = "0:05";
  $("duration").value = "2";
  $("edits").value = "0:05 +2\n0:12 -1.5";
  $("keepText").value = sampleKeep;
  $("tsMode").value = "subtitles";
  $("allowTrimmed").checked = false;
  refresh();
}
$("demo").onclick = example;
$("reset").onclick = () => {
  if (replaceNotes("")) {
    $("tsMode").value = "subtitles";
    $("allowTrimmed").checked = false;
    refresh();
  }
};
$("browse").onclick = () => $("file").click();
$("file").onchange = async () => {
  const f = $("file").files[0];
  $("file").value = "";
  if (!f) return;
  try {
    if (f.size > 5000000) throw Error("Choose a notes file under 5 MB.");
    const value = await f.text();
    if (replaceNotes(value)) {
      $("kind").value = "0";
      $("tsMode").value = "subtitles";
      $("allowTrimmed").checked = false;
      const lower = f.name.toLowerCase();
      if (lower.endsWith(".srt")) $("format").value = "srt";
      else if (lower.endsWith(".vtt")) $("format").value = "vtt";
      else if (value.trimStart().startsWith("[") || value.includes('"takesift/cut-list"'))
        $("format").value = "srt";
      refresh();
    }
  } catch (e) {
    alert(e.message);
  }
};
$("keepBrowse").onclick = () => $("keepFile").click();
$("keepFile").onchange = async () => {
  const f = $("keepFile").files[0];
  $("keepFile").value = "";
  if (!f) return;
  try {
    if (f.size > 2000000) throw Error("Choose a CSV file under 2 MB.");
    $("keepText").value = await f.text();
    $("allowTrimmed").checked = false;
    refresh();
  } catch (e) {
    alert(e.message);
  }
};
function detach() {
  $("video").pause();
  $("video").removeAttribute("src");
  $("video").load();
  if (mediaURL) URL.revokeObjectURL(mediaURL);
  mediaURL = null;
  $("player").hidden = true;
}
$("attach").onclick = () => $("media").click();
$("media").onchange = () => {
  const f = $("media").files[0];
  $("media").value = "";
  if (!f) return;
  detach();
  mediaURL = URL.createObjectURL(f);
  $("video").src = mediaURL;
  $("playStatus").textContent = "Click a revised time to seek.";
  $("player").hidden = false;
  update();
};
$("video").onerror = () => {
  $("playStatus").textContent = "This media could not be loaded.";
};
$("detach").onclick = () => {
  detach();
  update();
};
window.addEventListener("resize", draw);
example();
