# CueFold

Keep timestamped feedback aligned with a revised cut. [Download CueFold.html](https://github.com/Udaycreate/cuefold/releases/latest/download/CueFold.html) and open it in a browser. If you have the source, open **index.html**. The app works offline and keeps your files on your device. No account or install required.  [Try in your browser](https://udaycreate.github.io/takesift/#cuefold).

![Five review notes before and after a two-second insertion](preview.png)

## Try it in 30 seconds

The example adds two seconds at 0:05. The note at 0:14 moves to 0:16. Switch to **Remove footage** and the comment at 0:05 turns orange. Its shot is gone, so you decide where it belongs. Save flagged originals as JSON before exporting only the ready notes.

1. Paste one note per line or open a UTF-8 text, Audacity label, SRT or JSON file. A point looks like `0:03.5 Lower the music`. A range looks like `0:06 - 0:08 Hold the title`.
2. Choose the change. Enter its start on the old cut and the number of seconds inserted or removed.
3. Optionally choose **Check with media**, open the revised file and click a revised time to seek. Playback depends on the browser's codecs.
4. Download the result before closing or refreshing. The app has no automatic save.

## Use a TakeSift cut list

Try the [fictional sample](https://raw.githubusercontent.com/Udaycreate/cuefold/main/example-takes.json) without footage. Open the link, copy the raw JSON and paste it into **Original notes**. Choose **No change** and **Review subtitles · SRT**, then download. The second subtitle runs from 0:03.200 to 0:06.400 and says “You can borrow 20 books at a time.” The script says 12, but SRT uses the spoken caption.

Export `takes.json` from [TakeSift](https://github.com/Udaycreate/takesift), then open it in CueFold. The selected takes become ranges on a rough cut starting at zero, in script order. Choose **No change** to export SRT using the spoken caption text, or CueFold JSON for review notes. To retime later, reopen the CueFold JSON and enter edits using times on that rough cut.

```sh
node cli.js takes.json --format srt
node cli.js takes.json --format json > rough-notes.json
node cli.js rough-notes.json --at 0:03.200 --shift 1 --format srt
```

For example, a take from source 0:35–0:38.200 followed by one from 0:10–0:13.200 becomes 0:00–0:03.200 and 0:03.200–0:06.400 on the rough cut. Inserting one second at 0:03.200 moves the second caption to 0:04.200–0:07.400.

Timing uses each selected source range's duration to the nearest millisecond. Source ranges must be distinct and non-overlapping. CueFold assumes straight, adjacent cuts with no gaps, transitions or speed changes. It cannot check the rendered media or preserve source locations in the converted notes. Check subtitle boundaries against the finished cut.

## What if the editor changed several shots?

Choose **Multiple edits** and enter one change per line using original timestamps. The [sample](example-edits.txt) inserts two seconds at 0:05 and removes 1.5 seconds at 0:12. The comment at 0:08 moves to 0:10, while 0:14 becomes 0:14.500. CueFold sorts edits, rejects overlaps and keeps flagged comments at their original time for review.

## Formats and boundaries

- **JSON** preserves point and range timing. The `cuefold/1` format has a notes array with integer millisecond start, exclusive end (null for points) and text. Review Room import reads one clip's observation, action and confidence from timestamped feedback. Other review metadata stays out of the export. See [sample input](example-review.json).
- **SRT** is for reviewing comments as subtitles. Point notes last two seconds. Overlaps are possible. The importer accepts basic timestamp blocks. Export keeps multiline subtitle text.
- **Audacity labels** accept named points and ranges in [tab-separated elapsed seconds](https://manual.audacityteam.org/man/importing_and_exporting_labels.html). Point labels have equal start and end times.
- **Resolve marker EDL** is experimental. Match your timeline start (hour zero or one) and integer rate (24, 25, 30, 50 or 60 fps). Test on a duplicate timeline. Events round to the nearest frame. Points use blue, ranges yellow. Pipes become slashes. Same-frame collisions and more than 999 events stop export. Native import remains unverified.

Times use elapsed hours, minutes and seconds below 24 hours. Fractional seconds support up to three decimals. A point at an insertion moves with the footage. A range ending exactly there stays in place. Removed footage includes the start and excludes the end. Any range spanning an insertion or intersecting a removal needs review. Use straight cuts and insertions. It cannot infer cuts from video or compensate for speed changes.

## For developers

Node.js 22 runs the tests, CLI and optional single-file build with no package installation.

```sh
node --test
node build.js
node cli.js example-notes.txt --at 0:05 --shift 2 --format edl
node cli.js example-notes.txt --edits example-edits.txt --format srt
node cli.js example-review.json --clip rough --format labels
```

The build writes `dist/CueFold.html`. The CLI writes to standard output. Use `--shift=-2` for removal, or omit both edit options to convert formats. Exit 2 means review is required and no partial output was written. Exit 1 indicates invalid input or an export error. Run `node cli.js --help` for options.

Use `require('./cuefold.js')` for the same parse, retime and render functions in a script. [Tests](core.test.js) cover boundary behavior. [Contributions](CONTRIBUTING.md) are welcome. MIT license.
