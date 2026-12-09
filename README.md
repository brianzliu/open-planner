# Open Planner

Open Planner is a customizable, local-first planner for macOS. Use it for a simple week of events, or turn on plugins for time estimates, automatic scheduling, focus sessions, and daily notes. A Google account is optional.

[Build the Mac app](docs/SETUP.md) · [Fork Open Planner](https://github.com/brianzliu/open-planner/fork) · [Build a plugin](docs/PLUGINS.md) · [Changelog](CHANGELOG.md)

## Run on a Mac

Build with Node.js and the Xcode command-line tools, then launch the app from Finder or Terminal. The app bundle runs on Apple Silicon and Intel Macs with macOS 13 or later.

```sh
npm ci
./macos/build.sh
open "build/macos/Open Planner.app"
```

Open Planner keeps its data on your Mac. To bring over tasks, notes, and local events from the browser version, use the **Import and export** plugin to save a JSON backup in the browser, then restore it in the Mac app.

## Make it yours

Every feature is a plugin. Start with a plain day page, then open **Settings → Customize plugins** and turn on only what you need: time estimates, habits and mood, projects and priority, LaTeX math, or a chat that reads your notes. Plugins with options have a gear. The **Theme** plugin sets the accent color and font, and the app follows your system's light or dark mode.

![Starting from a plain planner, the Plugins page in Settings turns on Time estimates, Habit tracker, Mood and energy log, Projects and tags, Priority, LaTeX math, and Ask your notes. The Theme plugin's settings switch the accent to purple and the font to serif. Back on the Planner, the same day now shows estimates, projects, priorities, habits, and mood, then switches to dark mode.](docs/media/customize.gif)

## Write in Markdown and LaTeX

Notes format as you type. `## ` starts a heading, `**bold**` turns bold, `[ ] ` starts a checklist, and `$$p(x)$$` becomes inline math. Type `/` for blocks such as an equation, which KaTeX typesets. Notes are saved as plain Markdown on your device.

![A lecture note gains a heading, bold text, inline math, a display equation for the evidence lower bound added from the slash menu, and a checklist item.](docs/media/notes.gif)

## Ask your notes

Turn on **Ask your notes** to chat about your daily notes with Claude, or any model on OpenRouter, using your own API key. Open Planner searches your notes on your device and sends only the matching excerpts with your question. Answers cite the days they draw on, so one click opens the note behind the answer.

![A new chat asks what was decided about the learning-rate schedule. The streamed answer cites two days, and clicking the first opens that day's advisor meeting note. The demo account and the reply are scripted for the recording.](docs/media/chat.gif)

The recordings use a fictional demo account, and the chat reply is scripted. [`scripts/readme-media`](scripts/readme-media) records them again.

## Fork it as your starting point

Use this MIT-licensed repository as a starter for your own planner. Fork it, clone your fork, and follow the [setup guide](docs/SETUP.md). To add a small feature without code, write a [plugin file](docs/PLUGIN-PACKS.md) and share it as JSON. For anything bigger, copy the [plugin template](src/plugins/_template.tsx), register it in [the registry](src/plugins/registry.ts), and follow the [plugin guide](docs/PLUGINS.md) to choose where it appears.

<details>
<summary><strong>Explore the planner</strong></summary>

- **Today** shows a day's to-dos and notes on one page. Choose the **Lists** layout instead for a Microsoft To Do–style app with My Day, smart views, and your own lists, where notes belong to each to-do.
- **Calendar** has week and month views. Drag across empty time to create an event, drag an event to move it, and drag its bottom edge to resize it. Shift-click to select several events, then drag them together or press Delete; Undo brings them back. Drag a to-do from the tray onto the calendar to schedule it, and check it off right on the calendar.
- **Planner** is the home page. Switch between Day, Week and Month to see every day's to-dos, due dates, and notes, past and future. Drag to-dos between days.
- **Due dates** remind you on the day a to-do is due, and offer to work on it today.
- **Setup** runs on first launch and shows the plugins a few at a time as cards with animated previews. Skip it, or run it again from Settings.
- **Settings** turns plugins on and off: auto-scheduling, time blocking, buffers, recurring to-dos, rollover, natural-language entry, a focus timer, daily and weekly reviews, habits, mood, projects and tags, priority, subtasks, a Kanban board, templates, rich text or Markdown notes, LaTeX math, journal prompts, backlinks, ICS calendars, GitHub and Linear issues, weather, import and export, plugin files you can write and share, AI planning, task breakdown, and a chat that answers questions about your daily notes, through Anthropic or OpenRouter, multi-day to-dos, themes, and density.

Suggestions search past entries on the device. Plugins that send data off the device, such as weather, issues, and the AI plugins, say so on their card. Planner exports omit API keys and tokens.

</details>

## Connect Google Calendar

In Settings → Connections, select **Connect** next to Google Calendar.

1. Create a Google Cloud project and enable the Google Calendar API.
2. Configure the OAuth consent screen. If your project is in testing mode, add your Google account as a test user.
3. Create a **Desktop app** OAuth client and download its JSON credentials.
4. Paste the client ID and client secret into Open Planner, select **Connect**, and finish sign-in in your default browser.

Open Planner stores the client secret in your Mac’s Keychain after sign-in and keeps access tokens in memory. Reconnect after quitting or when Google expires the session. Writable Google calendars support adding, editing, and deleting events. Read-only calendars display their events. New events can target a Google calendar or the local calendar.

[Google OAuth for desktop apps](https://developers.google.com/identity/protocols/oauth2/native-app) · [Calendar API scopes](https://developers.google.com/workspace/calendar/api/auth)

## Sync with Supabase

Open **Settings → Connections → Supabase sync** to connect an account or bring your own Supabase project. Open Planner encrypts your planner, chats, and files before syncing. Follow the [Supabase setup guide](docs/SUPABASE.md) to create a Free project and offer hosted sync.

## Write a plugin

No code needed for cards, slash commands, to-do routines, and badges: open **Settings → Plugins → Plugin files**, start from the template, and export the result to share. See [docs/PLUGIN-PACKS.md](docs/PLUGIN-PACKS.md). For anything else, start from [`src/plugins/_template.tsx`](src/plugins/_template.tsx) and follow [docs/PLUGINS.md](docs/PLUGINS.md). Coding agents can use the `new-plugin` skill in `.claude/skills/`.

`src/model.ts` defines the app's data. `src/plugins/overview.tsx` and `src/Suggestions.tsx` read daily entries and are starting points for adding a search or agent integration. See [AGENTS.md](AGENTS.md) for contribution conventions.
