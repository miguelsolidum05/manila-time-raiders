# Gate A: can the phone tell a smooth walk from a jerky one?

About 15 minutes, one adult, one phone. Use a clear indoor path of about 5 meters. Walk, don't run.

1. Open https://miguelsolidum05.github.io/manila-time-raiders/recorder.html in **Safari** (iPhone) or **Chrome** (Android), not inside a chat app.
2. Hold the phone flat in both hands, like a full bowl of soup.
3. Pick `smooth walk`. Tap **Start** and allow motion access if asked.
4. Stand still for one second, walk the path at a normal, even pace, stop, then tap **Stop**.
5. Do that 10 times. The page counts for you.
6. Do 10 of `fast smooth walk`: quick, but even.
7. Do 10 of `stop-start walk`: take two or three steps, stop sharply, go again.
8. Optional: do 3 of `standing`, about 5 seconds each.
9. Tap **Save all recordings** *before* closing the page. The recordings are lost if it closes.
10. Send `walks.json` back. It goes in `tests/fixtures/walks.json`.

The page drops the first second and last half second of each recording, so your taps don't count as jolts.

## Pass marks (checked by the Task 3 test)

- No more than 1 in 10 smooth walks (normal and fast) shows a jolt
- At least 8 in 10 stop-start walks show a jolt

If the two cannot be told apart, stop and rethink Mission 1. Do not keep adjusting numbers.

## Result

Not run yet.
