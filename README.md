<div align="center">

<img src="docs/media/banner.svg" alt="Open Planner: a planner with only the features you need" width="100%">

<br>

[![License: MIT](https://img.shields.io/badge/license-MIT-1d4fd8?style=flat-square)](LICENSE)
[![macOS 13+](https://img.shields.io/badge/macOS-13%2B-17181c?style=flat-square&logo=apple&logoColor=white)](docs/SETUP.md)
[![Local-first](https://img.shields.io/badge/data-stays%20on%20your%20Mac-1a6b3a?style=flat-square)](#-local-first-and-private)
[![Plugins](https://img.shields.io/badge/every%20feature-is%20a%20plugin-7c5cf0?style=flat-square)](docs/PLUGINS.md)
[![Stars](https://img.shields.io/github/stars/brianzliu/open-planner?style=flat-square&logo=github&color=e3b341)](https://github.com/brianzliu/open-planner/stargazers)

**A customizable, local-first planner for macOS.**<br>
Start with a plain week of events, then turn on time estimates, automatic scheduling, focus sessions, and daily notes. A Google account is optional.

[**Build the Mac app**](docs/SETUP.md) &nbsp;·&nbsp; [**Fork it**](https://github.com/brianzliu/open-planner/fork) &nbsp;·&nbsp; [**Build a plugin**](docs/PLUGINS.md) &nbsp;·&nbsp; [**Changelog**](CHANGELOG.md)

</div>

<br>

<table>
<tr>
<td width="33%" valign="top">

### 🧩 Every feature is a plugin
Switch on only what you need, from estimates and habits to a Kanban board. Plugins with options have a gear.

</td>
<td width="33%" valign="top">

### 🔒 Local-first
Tasks, notes, and events live on your Mac. Signing in is optional, and exports leave out API keys and tokens.

</td>
<td width="33%" valign="top">

### 🛠️ Yours to change
MIT licensed. Fork it, write a plugin file with no code, or add a full plugin from the template.

</td>
</tr>
</table>

<p align="center">
  <img src="docs/media/customize.gif" alt="Starting from a plain planner, the Plugins page in Settings turns on Time estimates, Habit tracker, Mood and energy log, Projects and tags, Priority, LaTeX math, and Ask your notes. The Theme plugin's settings switch the accent to purple and the font to serif. Back on the Planner, the same day now shows estimates, projects, priorities, habits, and mood, then switches to dark mode." width="92%">
</p>

<p align="center">
  <b>On this page:</b>
  <a href="#-run-on-a-mac">Run on a Mac</a> ·
  <a href="#-make-it-yours">Make it yours</a> ·
  <a href="#-write-in-markdown-and-latex">Notes</a> ·
  <a href="#-ask-your-notes">Ask your notes</a> ·
  <a href="#-integrations">Integrations</a> ·
  <a href="#-write-a-plugin">Plugins</a> ·
  <a href="#-fork-it-as-your-starting-point">Fork it</a>
</p>

---

## 🍎 Run on a Mac

Build with Node.js and the Xcode command-line tools, then launch the app from Finder or Terminal. The app bundle runs on Apple Silicon and Intel Macs with macOS 13 or later.

```sh
npm ci
./macos/build.sh
open "build/macos/Open Planner.app"
```

The [setup guide](docs/SETUP.md) has the details.

### 🔒 Local-first and private

Open Planner keeps its data on your Mac. To bring over tasks, notes, and local events from the browser version, use the **Import and export** plugin to save a JSON backup in the browser, then restore it in the Mac app.

## 🎨 Make it yours

Every feature is a plugin. Start with a plain day page, then open **Settings → Customize plugins** and turn on only what you need: time estimates, habits and mood, projects and priority, LaTeX math, or a chat that reads your notes. The **Theme** plugin sets the accent color and font, and the app follows your system's light or dark mode.

### Borrow the best ideas from the apps you know

Open Planner has plugins for ideas these apps are known for. Switch on the ones you like and leave the rest.

<table>
<tr>
<td align="center" width="14%"><a href="https://www.usemotion.com"><img src="docs/media/logos/motion.png" width="56" height="56" alt="Motion"><br><sub><b>Motion</b></sub></a><br><sub>Auto-scheduling</sub></td>
<td align="center" width="14%"><a href="https://flexibits.com/fantastical"><img src="docs/media/logos/fantastical.png" width="56" height="56" alt="Fantastical"><br><sub><b>Fantastical</b></sub></a><br><sub>Natural language, weather</sub></td>
<td align="center" width="14%"><a href="https://www.todoist.com"><img src="docs/media/logos/todoist.png" width="56" height="56" alt="Todoist"><br><sub><b>Todoist</b></sub></a><br><sub>Natural language, board</sub></td>
<td align="center" width="14%"><a href="https://www.sunsama.com"><img src="docs/media/logos/sunsama.png" width="56" height="56" alt="Sunsama"><br><sub><b>Sunsama</b></sub></a><br><sub>Time blocking, weekly review</sub></td>
<td align="center" width="14%"><a href="https://todo.microsoft.com"><img src="docs/media/logos/microsoft-todo.png" width="56" height="56" alt="Microsoft To Do"><br><sub><b>Microsoft To Do</b></sub></a><br><sub>Lists layout</sub></td>
<td align="center" width="14%"><a href="https://www.notion.com"><img src="docs/media/logos/notion.png" width="56" height="56" alt="Notion"><br><sub><b>Notion</b></sub></a><br><sub>Board</sub></td>
<td align="center" width="14%"><a href="https://calendar.google.com"><img src="docs/media/logos/google-calendar.png" width="56" height="56" alt="Google Calendar"><br><sub><b>Google Calendar</b></sub></a><br><sub>Calendar sync, ICS</sub></td>
</tr>
</table>

<sub>Logos belong to their respective owners. Open Planner is not affiliated with or endorsed by these apps.</sub>

## 📝 Write in Markdown and LaTeX

Notes format as you type. `## ` starts a heading, `**bold**` turns bold, `[ ] ` starts a checklist, and `$$p(x)$$` becomes inline math. Type `/` for blocks such as an equation, which [KaTeX](https://katex.org) typesets. Notes are saved as plain Markdown on your device.

<p align="center">
  <img src="docs/media/notes.gif" alt="A lecture note gains a heading, bold text, inline math, a display equation for the evidence lower bound added from the slash menu, and a checklist item." width="92%">
</p>

## 💬 Ask your notes

Turn on **Ask your notes** to chat about your daily notes with [Claude](https://www.anthropic.com/claude), or any model on [OpenRouter](https://openrouter.ai), using your own API key. Open Planner searches your notes on your device and sends only the matching excerpts with your question. Answers cite the days they draw on, so one click opens the note behind the answer.

<p align="center">
  <img src="docs/media/chat.gif" alt="A new chat asks what was decided about the learning-rate schedule. The streamed answer cites two days, and clicking the first opens that day's advisor meeting note. The demo account and the reply are scripted for the recording." width="92%">
</p>

<sub>The recordings use a fictional demo account, and the chat reply is scripted. [`scripts/readme-media`](scripts/readme-media) records them again.</sub>

<details>
<summary><strong>🔭 Explore the planner</strong></summary>

<br>

- **Today** shows a day's to-dos and notes on one page. Choose the **Lists** layout instead for a Microsoft To Do–style app with My Day, smart views, and your own lists, where notes belong to each to-do.
- **Calendar** has week and month views. Drag across empty time to create an event, drag an event to move it, and drag its bottom edge to resize it. Shift-click to select several events, then drag them together or press Delete; Undo brings them back. Drag a to-do from the tray onto the calendar to schedule it, and check it off right on the calendar.
- **Planner** is the home page. Switch between Day, Week and Month to see every day's to-dos, due dates, and notes, past and future. Drag to-dos between days.
- **Due dates** remind you on the day a to-do is due, and offer to work on it today.
- **Setup** runs on first launch and shows the plugins a few at a time as cards with animated previews. Skip it, or run it again from Settings.
- **Settings** turns plugins on and off: auto-scheduling, time blocking, buffers, recurring to-dos, rollover, natural-language entry, a focus timer, daily and weekly reviews, habits, mood, projects and tags, priority, subtasks, a Kanban board, templates, rich text or Markdown notes, LaTeX math, journal prompts, backlinks, ICS calendars, GitHub and Linear issues, weather, import and export, plugin files you can write and share, AI planning, task breakdown, and a chat that answers questions about your daily notes, through Anthropic or OpenRouter, multi-day to-dos, themes, and density.

Suggestions search past entries on the device. Plugins that send data off the device, such as weather, issues, and the AI plugins, say so on their card. Planner exports omit API keys and tokens.

</details>

## 🔌 Integrations

Everything below is optional. Open Planner works fully offline without any of it.

<p align="center">
  <a href="#connect-google-calendar"><img alt="Google Calendar" src="https://img.shields.io/badge/Google%20Calendar-4285F4?style=for-the-badge&logo=googlecalendar&logoColor=white"></a>
  <a href="#sync-with-supabase"><img alt="Supabase" src="https://img.shields.io/badge/Supabase%20sync-3FCF8E?style=for-the-badge&logo=supabase&logoColor=white"></a>
  <a href="#-ask-your-notes"><img alt="Anthropic" src="https://img.shields.io/badge/Claude-D97757?style=for-the-badge&logo=anthropic&logoColor=white"></a>
  <a href="#-ask-your-notes"><img alt="OpenRouter" src="https://img.shields.io/badge/OpenRouter-6467F2?style=for-the-badge&logo=openrouter&logoColor=white"></a>
  <a href="docs/PLUGINS.md"><img alt="GitHub issues" src="https://img.shields.io/badge/GitHub%20issues-181717?style=for-the-badge&logo=github&logoColor=white"></a>
  <a href="docs/PLUGINS.md"><img alt="Linear" src="https://img.shields.io/badge/Linear-5E6AD2?style=for-the-badge&logo=linear&logoColor=white"></a>
</p>

### Connect Google Calendar

In Settings → Connections, select **Connect** next to Google Calendar.

1. Create a Google Cloud project and enable the Google Calendar API.
2. Configure the OAuth consent screen. If your project is in testing mode, add your Google account as a test user.
3. Create a **Desktop app** OAuth client and download its JSON credentials.
4. Paste the client ID and client secret into Open Planner, select **Connect**, and finish sign-in in your default browser.

Open Planner stores the client secret in your Mac’s Keychain after sign-in and keeps access tokens in memory. Reconnect after quitting or when Google expires the session. Writable Google calendars support adding, editing, and deleting events. Read-only calendars display their events. New events can target a Google calendar or the local calendar.

[Google OAuth for desktop apps](https://developers.google.com/identity/protocols/oauth2/native-app) · [Calendar API scopes](https://developers.google.com/workspace/calendar/api/auth)

### Sync with Supabase

Open **Settings → Connections → Supabase sync** to connect an account or bring your own [Supabase](https://supabase.com) project. Open Planner encrypts your planner, chats, and files before syncing. Follow the [Supabase setup guide](docs/SUPABASE.md) to create a Free project and offer hosted sync.

## 🧰 Write a plugin

No code needed for cards, slash commands, to-do routines, and badges: open **Settings → Plugins → Plugin files**, start from the template, and export the result to share. See [docs/PLUGIN-PACKS.md](docs/PLUGIN-PACKS.md). For anything else, start from [`src/plugins/_template.tsx`](src/plugins/_template.tsx) and follow [docs/PLUGINS.md](docs/PLUGINS.md). Coding agents can use the `new-plugin` skill in `.claude/skills/`.

| I want to… | Start here |
| --- | --- |
| Share a small feature as a file | [Plugin files](docs/PLUGIN-PACKS.md) and the [examples](docs/plugin-examples) |
| Build a full plugin | [Plugin guide](docs/PLUGINS.md) and the [template](src/plugins/_template.tsx) |
| Register a plugin | [`src/plugins/registry.ts`](src/plugins/registry.ts) |
| Add search or an agent integration | [`src/plugins/overview.tsx`](src/plugins/overview.tsx) and [`src/Suggestions.tsx`](src/Suggestions.tsx) |
| See how data is modeled | [`src/model.ts`](src/model.ts) |

See [AGENTS.md](AGENTS.md) for contribution conventions.

## 🍴 Fork it as your starting point

Use this MIT-licensed repository as a starter for your own planner. Fork it, clone your fork, and follow the [setup guide](docs/SETUP.md). To add a small feature without code, write a [plugin file](docs/PLUGIN-PACKS.md) and share it as JSON. For anything bigger, copy the [plugin template](src/plugins/_template.tsx), register it in [the registry](src/plugins/registry.ts), and follow the [plugin guide](docs/PLUGINS.md) to choose where it appears.

<div align="center">

[**Fork Open Planner**](https://github.com/brianzliu/open-planner/fork) &nbsp;·&nbsp; [Report an issue](https://github.com/brianzliu/open-planner/issues) &nbsp;·&nbsp; [Setup guide](docs/SETUP.md) &nbsp;·&nbsp; [Supabase guide](docs/SUPABASE.md) &nbsp;·&nbsp; [License](LICENSE)

<sub>Made with care for people who like their planner their way.</sub>

</div>
