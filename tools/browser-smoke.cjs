"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const assert = require("node:assert/strict");

function findBrowser() {
  const candidates = [
    process.env.CHROME_BIN,
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "/usr/bin/chromium",
    "/usr/bin/google-chrome",
  ].filter(Boolean);
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function loadPlaywright() {
  const roots = [
    process.env.PLAYWRIGHT_PATH,
    __dirname,
    path.resolve(__dirname, ".."),
  ].filter(Boolean);
  for (const r of roots) {
    try {
      return require(require.resolve("playwright", { paths: [r] }));
    } catch {}
    try {
      return require(require.resolve("playwright-core", { paths: [r] }));
    } catch {}
  }
  throw new Error("playwright or playwright-core not found");
}

(async () => {
  const { chromium } = loadPlaywright();
  const exe = findBrowser();
  const htmlPath = path.resolve(__dirname, "..", "dist", "CueFold.html");
  assert.ok(fs.existsSync(htmlPath), "dist/CueFold.html missing; run node build.js first");
  const v2Sample = fs.readFileSync(path.resolve(__dirname, "..", "example-takes-v2.json"), "utf8");
  const keepSample = fs.readFileSync(path.resolve(__dirname, "..", "example-keep.csv"), "utf8");

  const browser = await chromium.launch({
    headless: true,
    ...(exe ? { executablePath: exe } : {}),
  });
  const errors = [];
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push("console: " + msg.text());
    });
    await page.goto(pathToFileURL(htmlPath).href, { waitUntil: "load" });

    // 1. Default example (Insert +2s at 0:05 -> all 5 ready; Remove -2s at 0:05 -> 4 ready / 1 flagged)
    assert.match(await page.textContent("#summary"), /5 ready\s+\/\s+0 flagged/);
    assert.equal(await page.isDisabled("#save"), false);
    await page.selectOption("#kind", "-1");
    await page.dispatchEvent("#kind", "input");
    assert.match(await page.textContent("#summary"), /4 ready\s+\/\s+1 flagged/);
    assert.equal(await page.isDisabled("#save"), true);

    // 2. TakeSift v2 multi-source + review markers toggle
    page.once("dialog", (d) => d.accept());
    await page.fill("#notes", v2Sample);
    await page.dispatchEvent("#notes", "input");
    assert.equal(await page.isHidden("#takeSiftRow"), false);
    assert.match(await page.textContent("#takeSiftInfo"), /3 sources · 3 clips/);
    assert.match(await page.textContent("#summary"), /3 ready\s+\/\s+0 flagged/);
    assert.equal(await page.isDisabled("#save"), false);

    if (process.env.CAPTURE_DIR) {
      fs.mkdirSync(process.env.CAPTURE_DIR, { recursive: true });
      await page.screenshot({ path: path.join(process.env.CAPTURE_DIR, "cuefold-v030-desktop-v2.png"), fullPage: true });
    }

    // Switch to markers mode
    await page.selectOption("#tsMode", "markers");
    await page.dispatchEvent("#tsMode", "input");
    assert.match(await page.textContent("#summary"), /1 ready\s+\/\s+0 flagged/);
    assert.match(await page.textContent("#rows"), /Number changed/);

    // 3. WebVTT export selection
    await page.selectOption("#format", "vtt");
    await page.dispatchEvent("#format", "input");
    assert.equal(await page.textContent("#save"), "Download VTT");

    // 4. Keep list CSV retiming with clipped cue review + opt-in
    const srtSample =
      "1\n00:00:00,500 --> 00:00:03,000\nInside one\n\n" +
      "2\n00:00:04,500 --> 00:00:06,500\nDropped middle\n\n" +
      "3\n00:00:06,000 --> 00:00:08,500\nEdge cue\n\n" +
      "4\n00:00:09,000 --> 00:00:11,500\nInside two\n";
    page.once("dialog", (d) => d.accept());
    await page.fill("#notes", srtSample);
    await page.dispatchEvent("#notes", "input");
    await page.selectOption("#kind", "keep");
    await page.dispatchEvent("#kind", "input");
    await page.fill("#keepText", keepSample);
    await page.dispatchEvent("#keepText", "input");

    assert.match(await page.textContent("#summary"), /2 ready\s+\/\s+1 flagged\s+\/\s+1 dropped/);
    assert.equal(await page.isHidden("#droppedInfo"), false);
    assert.equal(await page.isHidden("#allowTrimmedWrap"), false);
    assert.equal(await page.isDisabled("#save"), true);

    if (process.env.CAPTURE_DIR) {
      await page.screenshot({ path: path.join(process.env.CAPTURE_DIR, "cuefold-v030-desktop-keep.png"), fullPage: true });
    }

    await page.check("#allowTrimmed");
    assert.match(await page.textContent("#summary"), /3 ready\s+\/\s+0 flagged\s+\/\s+1 dropped/);
    assert.equal(await page.isDisabled("#save"), false);
    assert.match(await page.textContent("#rows"), /Clipped/);

    // 5. Subtitle QA warning bar on high-CPS / long line
    const qaSample =
      "1\n00:00:00,000 --> 00:00:00,500\nThis subtitle flashes far too quickly across the screen!\n";
    page.once("dialog", (d) => d.accept());
    await page.fill("#notes", qaSample);
    await page.dispatchEvent("#notes", "input");
    await page.selectOption("#kind", "0");
    await page.dispatchEvent("#kind", "input");
    assert.equal(await page.isHidden("#qaBar"), false);
    assert.match(await page.textContent("#qaSummary"), /warning/);

    // 6. Responsive check (390x844 mobile)
    await page.setViewportSize({ width: 390, height: 844 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    assert.equal(overflow, false, "Horizontal overflow on 390x844 mobile viewport");
    if (process.env.CAPTURE_DIR) {
      await page.screenshot({ path: path.join(process.env.CAPTURE_DIR, "cuefold-v030-mobile.png"), fullPage: true });
    }

    assert.deepEqual(errors, [], "Browser errors detected: " + errors.join("; "));
    console.log("CueFold browser smoke passed (default, TakeSift v2, markers, VTT, keep-list CSV, clipped opt-in, QA bar, mobile).");
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
