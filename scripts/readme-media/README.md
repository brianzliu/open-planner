# README recordings

These scripts record the animated GIFs in the main README. Each scene drives the real app in Chromium, with captions, a cursor, and a camera that zooms into the action. The app is loaded with a fictional demo account from `seed.mjs`: a grad student's thesis to-dos, lecture notes with LaTeX, advisor meeting notes, habits, mood, events, and earlier chats. The chat reply in `chat.mjs` is scripted, so recording needs no API key.

| Scene | GIF | Shows |
| --- | --- | --- |
| `customize.mjs` | `docs/media/customize.gif` | Turning plugins on in Settings → Plugins, theme settings, dark mode |
| `notes.mjs` | `docs/media/notes.gif` | Markdown shortcuts, inline and block LaTeX, checklists |
| `chat.mjs` | `docs/media/chat.gif` | Ask your notes, cited days, and jumping to the source note |

## Record

You need ffmpeg and a Chromium binary. Point `CHROME` at one, or run `npx playwright install chromium`.

```sh
# Serve a production build on port 5199. A build avoids hot reloads mid-take.
npm run build && npx vite preview --host 127.0.0.1 --port 5199 --strictPort &

cd scripts/readme-media
npm i --no-save playwright-core@1.57.0
node customize.mjs && ./encode.sh customize
cp out/customize.gif ../../docs/media/
```

Each scene takes 20 to 40 seconds. The demo day is pinned to Wednesday, December 9, 2026, so dates in the recordings stay the same.

## Notes

- Chromium runs with `--force-device-scale-factor=2`. Without it the app iframe renders at 1x and looks soft when the camera zooms.
- The stage keeps its containers from scrolling. Focusing an input inside the app otherwise scrolls the frame and throws off cursor positions.
- `scene()` saves `fail.png` and the error when a step fails.
