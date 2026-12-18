# Import chooser and collection repaint

J13's malformed-prerequisite preview intermittently failed at the first import after reload. The original failure had no browser event trace, so its precise event ordering remains unknown.

The app mounts Goals after settings arrive, while other collection reads can still finish. Every collection update repaints `#view` with `innerHTML`. A native file chooser belongs to the input that opened it. If that input is replaced during the chooser, its later change event cannot bubble to the document's delegated importer. Longer assertion timeouts cannot recover the lost event.

`replaceView` in `js/io/preserve.js` retains file input nodes by id when they also exist in the new view. Other DOM and draft preservation work as before. Navigating to a view without that input discards it normally.

The J13 regression holds the initial pursuits response, opens the native chooser, releases the response, observes the old roadmap textarea detach, then supplies malformed JSON through the original chooser. This deterministic interleaving reproduced the original missing-preview error before the repair. J13 then checks the named error, absent Merge button, subsequent valid import and prerequisite links on disk. Existing round-trip, duplicate import, typed replace, snapshot, Markdown and editor checks remain in the journey.

Run with disposable server data, offline replay and a unique port:

```sh
E2E_PORT=54607 RUN_DIR=output/playwright/j13 npm run e2e -- j13-plan-file.spec.mjs
```

The journey aborts non-loopback browser requests. No sleep or assertion timeout increase is used to establish ordering.
