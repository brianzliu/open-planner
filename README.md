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

## Personalize your calendar

Choose plugins during setup or change them later in **Settings**. The recording shows two that work together. **Time estimates** gives each to-do a duration. **Auto-scheduler** uses those estimates to fit work into open time on your calendar.

![Animated plugin walkthrough showing Time estimates and Auto-scheduler being enabled in Settings](docs/media/plugins.gif)

## Plan a task and an event

Capture “Sketch the launch poster” on the Today page, then create a separate “Poster design review” event in the week view. To reserve time for the task itself, drag it from the calendar’s to-do tray into a time slot.

![A screen recording with animated callouts follows a poster task from entry in Today to the creation of a separate design review event in Calendar](docs/media/workflow.gif)

## Fork it as your starting point

Use this MIT-licensed repository as a starter for your own planner. Fork it, clone your fork, and follow the [setup guide](docs/SETUP.md). To add a feature, copy the [plugin template](src/plugins/_template.tsx), register it in [the registry](src/plugins/registry.ts), and follow the [plugin guide](docs/PLUGINS.md) to choose where it appears.

<details>
<summary><strong>Explore the planner</strong></summary>

- **Today** shows a day's to-dos and notes on one page. Choose the **Lists** layout instead for a Microsoft To Do–style app with My Day, smart views, and your own lists, where notes belong to each to-do.
- **Calendar** has week and month views. Drag across empty time to create an event, drag an event to move it, and drag its bottom edge to resize it. Shift-click to select several events, then drag them together or press Delete; Undo brings them back. Drag a to-do from the tray onto the calendar to schedule it, and check it off right on the calendar.
- **Planner** is the home page. Switch between Day, Week and Month to see every day's to-dos, due dates, and notes, past and future. Drag to-dos between days.
- **Due dates** remind you on the day a to-do is due, and offer to work on it today.
- **Setup** runs on first launch and shows the plugins a few at a time as cards with animated previews. Skip it, or run it again from Settings.
- **Settings** turns plugins on and off: auto-scheduling, time blocking, buffers, recurring to-dos, rollover, natural-language entry, a focus timer, daily and weekly reviews, habits, mood, projects and tags, priority, subtasks, a Kanban board, templates, rich text or Markdown notes, LaTeX math, journal prompts, backlinks, ICS calendars, GitHub and Linear issues, weather, import and export, AI planning, task breakdown, and a chat that answers questions about your daily notes, through Anthropic or OpenRouter, multi-day to-dos, themes, and density.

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

Start from [`src/plugins/_template.tsx`](src/plugins/_template.tsx) and follow [docs/PLUGINS.md](docs/PLUGINS.md). Coding agents can use the `new-plugin` skill in `.claude/skills/`.

`src/model.ts` defines the app's data. `src/plugins/overview.tsx` and `src/Suggestions.tsx` read daily entries and are starting points for adding a search or agent integration. See [AGENTS.md](AGENTS.md) for contribution conventions.
