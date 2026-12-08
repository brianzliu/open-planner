# Open Planner

![A day's plan with a poster design task and a calendar event for its review](docs/repository.svg)

[Setup guide](docs/SETUP.md) · [Changelog](CHANGELOG.md) · [Plugin guide](docs/PLUGINS.md) · [Commit activity](https://github.com/brianzliu/open-planner/commits/main/)

A local-first planner for daily to-dos, notes, and time blocking. Fork the MIT-licensed project to make it your own.

## Create a task

Type a to-do on the Today page and press Enter to add it to the day.

![Recording of adding “Sketch the launch poster” to Today](docs/media/create-task.gif)

## Create an event

Choose **Event** in the calendar and give it a title. The new event appears in its time slot in the week view.

![Recording of creating “Poster design review” in the weekly calendar](docs/media/create-event.gif)

<details>
<summary><strong>Explore the app and run it locally</strong></summary>

## Run locally

Use Node.js 20.19+ or 22.12+.

```sh
npm ci
npm run dev
```

Open `http://127.0.0.1:5173`. Run `npm run build` to type-check and build the static app in `dist/`.

- **Today** shows a day's to-dos and notes on one page. Choose the **Lists** layout instead for a Microsoft To Do–style app with My Day, smart views, and your own lists, where notes belong to each to-do.
- **Calendar** has week and month views. Drag across empty time to create an event, drag an event to move it, and drag its bottom edge to resize it. Shift-click to select several events, then drag them together or press Delete; Undo brings them back. Drag a to-do from the tray onto the calendar to schedule it, and check it off right on the calendar.
- **Week and month** shows every day's to-dos, due dates, and notes, past and future. Drag to-dos between days.
- **Due dates** remind you on the day a to-do is due, and offer to work on it today.
- **Setup** runs on first launch and shows the plugins a few at a time as cards with animated previews. Skip it, or run it again from Settings.
- **Settings** turns plugins on and off: auto-scheduling, time blocking, buffers, recurring to-dos, rollover, natural-language entry, a focus timer, daily and weekly reviews, habits, mood, projects and tags, priority, subtasks, a Kanban board, templates, rich text or Markdown notes, LaTeX math, journal prompts, backlinks, ICS calendars, GitHub and Linear issues, weather, import and export, AI planning, task breakdown, and a chat that answers questions about your daily notes, through Anthropic or OpenRouter, multi-day to-dos, themes, and density.

To-dos, notes, and local events are stored in the current browser profile for this origin. Clearing site storage removes that data. Suggestions search past entries on the device. Plugins that send data off the device, such as weather, issues, and the AI plugins, say so on their card. API keys and tokens stay in the browser and are left out of exports.

</details>

## Connect Google Calendar

In Settings → Connections, select **Connect** next to Google Calendar. The dialog walks through these steps and shows the origin to register:

1. Create a Google Cloud project and enable the Google Calendar API.
2. Configure the OAuth consent screen. If your project is in testing mode, add your Google account as a test user.
3. Create a **Web application** OAuth client. Add the exact app origin to **Authorized JavaScript origins**. For the local setup above, add `http://127.0.0.1:5173`. If you use localhost, Google recommends registering both `http://localhost` and `http://localhost:5173`.
4. Paste the client ID into the dialog, then select **Connect**. To supply a default for a fork, copy `.env.example` to `.env.local` and set `VITE_GOOGLE_CLIENT_ID`.

The app uses Google's browser token flow with calendar-list read access and event read/write access. Access tokens live in memory. Reconnect after reloading or when Google expires the session. The calendar refreshes while the page is visible and after edits. Writable Google calendars support adding, editing, and deleting events. Read-only calendars display their events. New events can target a Google calendar or the local calendar.

[Google OAuth setup](https://developers.google.com/identity/oauth2/web/guides/get-google-api-clientid) · [Browser token flow](https://developers.google.com/identity/oauth2/web/guides/use-token-model) · [Calendar API scopes](https://developers.google.com/workspace/calendar/api/auth)

## Fork or package for desktop

The frontend is React and TypeScript with browser-local storage. Deploy `dist/` to a static host, or point a Tauri 2 shell's `frontendDist` to `../dist` and `beforeBuildCommand` to `npm run build`. The same interface and local planner can run inside a macOS or Windows shell. For Google Calendar in a native package, use a desktop OAuth client and a system-browser authorization flow, then adapt `src/google.ts` at the authentication boundary. Browser and desktop profiles have separate local storage.

The app ships as a web build. Desktop installers and the native Google OAuth flow are outside this version. [Tauri Vite setup](https://v2.tauri.app/start/frontend/vite/) · [Google OAuth for desktop apps](https://developers.google.com/identity/protocols/oauth2/native-app)

## Write a plugin

Start from [`src/plugins/_template.tsx`](src/plugins/_template.tsx) and follow [docs/PLUGINS.md](docs/PLUGINS.md). Coding agents can use the `new-plugin` skill in `.claude/skills/`.

`src/model.ts` defines the app's data. `src/plugins/overview.tsx` and `src/Suggestions.tsx` read daily entries and are starting points for adding a search or agent integration. See [AGENTS.md](AGENTS.md) for contribution conventions.
