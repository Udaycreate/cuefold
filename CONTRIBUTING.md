# Help test CueFold

Try the example with a disposable timeline. Report your editor version, operating system, timeline rate and start, expected times and actual times. Include a tiny fictional example that reproduces the issue. Keep client files, footage and private conversations out of public reports.

## Useful first contributions

- Check markers in Resolve at 24 or 25 fps. With the built-in example, a one-hour start and 24 fps, expect five markers. The first should read 01:00:01:12. The yellow range starting at 01:00:10:00 should last 72 frames. Report exact results, even if the import fails.
- Test the example in Audacity. Look for a point at 7 seconds and a range from 10 to 13 seconds.
- If a timestamp from your workflow fails to parse, provide a short invented example and the expected elapsed time. Document ambiguity before changing how times are read.

## Making changes

Keep conversion logic in cuefold.js, browser behavior in app.js and terminal behavior in cli.js. Add a regression test with fictional data. Run `node --test` and `node build.js` on Node.js 22. Open the built file offline and check both insert and remove. Describe what you tested in the pull request. Avoid adding network calls, analytics or runtime dependencies.
