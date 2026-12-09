# Writing a plugin

Every feature beyond the calendar is a plugin, including both to-do layouts, the week and month views, and the notes editor. A plugin is a plain object that fills named slots in the interface, adds pages, and stores its own data in the browser. Users pick a template of plugins (`src/presets.ts`) in Settings or first-run setup, and can turn single plugins on and off on the Plugins page. Add a new plugin to the templates it suits; each template has an animated scene in `src/previews/templates.tsx`.

Want to add a card, a slash command, a to-do routine, or a badge without writing code? Write a [plugin file](PLUGIN-PACKS.md) instead. It's a JSON file you can import and share.

## Quick start

1. Copy [`src/plugins/_template.tsx`](../src/plugins/_template.tsx) to `src/plugins/<name>.tsx`. It is a small working plugin that touches the most common extension points.
2. Change `ID`, the name, the emoji, the category, and the description. Delete what you don't use.
3. Add the export to `PLUGINS` in [`src/plugins/registry.ts`](../src/plugins/registry.ts). The order there is the order in Settings, within each category.
4. Add any styles to the end of [`src/plugins.css`](../src/plugins.css) under a `/* ——— Your plugin ——— */` heading.
5. Run `npm run dev`, turn the plugin on in **Settings**, and check it in light and dark mode.
6. Run `npm run build` and commit as `feat(plugins): Add <name> plugin`.

## The plugin object

`PlannerPlugin` is defined in [`src/plugins/types.ts`](../src/plugins/types.ts).

| Field | Purpose |
|---|---|
| `id` | Stable, kebab-case. Also the namespace for stored data, so never rename it once released. |
| `name`, `emoji`, `description` | The name labels the plugin's card in Settings and setup. The description is its tooltip and screen-reader text: what the user gets, in one short sentence. |
| `Preview` | A small animated mock-up on the plugin's card, about 300×130 and faded at the bottom. Build it from the `pv-` classes in `src/previews/previews.css`. Without one, the card shows the emoji. Built-in previews live in `src/previews/previews.tsx`. |
| `category` | `Layout`, `Planning`, `Focus & review`, `Organize`, `Notes`, `Integrations`, `AI`, or `Appearance`. It decides which first-run setup screen offers the plugin (see `STEPS` in `src/Setup.tsx`). |
| `defaultEnabled` | On for new users. Keep this for the core layout. |
| `independentOfPresets` | Keeps the plugin's current toggle when the user switches templates. |
| `requires` | Plugin ids this one needs. Turning it on turns them on; turning one of them off turns this off. |
| `conflicts` | Plugin ids that cannot run alongside it. Turning it on turns them off. |
| `privacy` | Required when the plugin sends anything off the device. Name what is sent and to whom. |
| `pages` | Full pages. See [Pages](#pages). |
| `Settings` | A form shown from the gear on the plugin's card in Settings, and inline in setup for AI and Appearance. |
| `onTaskCompleted(task, planner)` | Runs when any to-do is checked off. |
| `parseTitle(text, today)` | Turns typed to-do text into fields. The first enabled plugin with a parser wins. |
| `noteCommands` | Entries for the `/` menu in rich text and Markdown notes. `insert` returns Markdown. |
| `decorations(events)` | Hatched time ranges drawn on the calendar, such as buffers. |
| `PlannedFor` | Replaces the core "Planned for" field in the to-do panel. The first enabled plugin with one wins. |
| Slot components | See below. |

## Slots

A slot is a place in the interface that renders the matching component from every enabled plugin, in registry order. Each contribution is wrapped in an error boundary, so a crash shows a small notice instead of breaking the page.

| Slot | Props | Where it appears |
|---|---|---|
| `SidebarTop` | none | Sidebar, above the page links. For a layout's own views. |
| `SidebarSection` | none | Sidebar, below the page links |
| `DayProperty` | `day` | A compact icon-and-value item under the day title (Today, My Day). Use `Property`; its label becomes a tooltip. |
| `DayPanel` | `day` | Between the day properties and the to-do list |
| `DayNotes` | `day` | Replaces the default notes section on a day page |
| `DayFooter` | `day` | Below the day's notes |
| `ListToolbar` | `day?`, `listId?` | Buttons beside a to-do list heading |
| `TaskBadges` | `task`, `day?` | Small badges after a to-do's title |
| `TaskActions` | `task` | Hover actions on a to-do row |
| `TaskFields` | `task` | Fields in the to-do detail panel |
| `CalendarPanel` | none | Calendar side column |
| `CalendarHeader` | `day` | Buttons in the Calendar page header, such as Plan my day |
| `EventActions` | `event` | Controls in the calendar's event editor, such as filling a focus block |
| `OverviewDay` | `day` | Under each day in the week view |
| `OverviewSummary` | `start`, `end` | Above the week and month views, for the range shown |
| `Background` | none | Renders nothing visible. Use it for sync timers and document-level effects. Clean up in the effect's return. |
| `Overlay` | none | Floating UI such as the focus timer |
| `Settings` | none | The plugin's own settings form |
| `ConnectionSettings` | none | The Connections section on the main Settings page |

Return `null` when a slot has nothing to show. Read `day` from props rather than assuming today.

To add a new slot, add it to `SlotProps` in `types.ts`, render `<Slot name="..." />` where it belongs, and list it in this table.

## Pages

```ts
pages: [{ id: 'board', label: 'Board', Icon: Columns3, emoji: '🗂️', wide: true, Component: Board }]
```

- `Icon` is a `lucide-react` icon for the sidebar.
- `wide` drops the reading-width limit, for boards and grids.
- `hidden` keeps the page out of the sidebar. Reach it with `usePlanner().navigate(id, param)`.
- `crumb(param)` sets the breadcrumb for pages that take a parameter.
- `Component` receives `{ param }`. Start it with `<PageHeader title=... subtitle=... actions=... />`. Put controls in `actions`, and only the ones the page needs.

## Data

The planner stores data in the browser and must stay fully usable without an account or network. The optional Supabase sync plugin can copy supported data to an encrypted cloud workspace.

**Your plugin's own data.** Use `usePluginData(id, key, fallback)` in components, and `readPluginData` / `writePluginData` elsewhere. Values are JSON, stored under `open-planner:plugin:<id>:<key>`, shared live across components and tabs, and included in backups. Define fallbacks as module-level constants.

**Secrets.** Store API keys and tokens under a key containing `token`, `secret`, or `api-key`, such as `usePluginData('my-plugin', 'api-key', '')`. Those keys are left out of exports and kept on restore. Use `type="password"` inputs, and say in the settings that the key stays in this browser.

**Shared planner data** comes from [`src/planner.tsx`](../src/planner.tsx). Don't write the storage keys directly.

| Need | Use |
|---|---|
| To-dos | `useTasks()`, `getTasks()`, `addTask({ title, ... })`, `updateTask(id, patch)`, `deleteTask(id)`, `setTaskCompleted(id, done)`, `sortTasks(tasks)` |
| Day notes | `useEntries()`, `notesForDay(entry)`, `setNotes(day, text)`, `appendNotes(day, text, title?)` |
| Individual notes | `addDayNote(day, { title, text })`, `updateDayNote(day, id, patch)`, `deleteDayNote(day, id)` |
| Lists and projects | `useLists()`, `getLists()`, `addList`, `updateList`, `deleteList` |
| Calendar | `usePlanner().events` (all sources), `saveEvent(draft)`, `deleteEvent(event)`, `useLocalEvents()`, `updateLocalEvents(fn)` |
| Other plugins | `usePluginOn(id)`, `isPluginOn(id)` |
| Navigation | `usePlanner()`: `today`, `day`, `openDay(day)`, `navigate(page, param)`, `selectTask(id)`, `schedule(task)` |

`appendNotes` creates an individual note when Note sections is enabled. Otherwise it appends to the day's single note.

A to-do has a planned day (`date`) and a due date (`due`). With the Multi-day plugin on, `workDays` holds further planned days. To ask whether a to-do belongs on a day, use `isPlannedOn(task, day)` and `plannedDays(task)` from `planner.tsx`, never `task.date === day`. Change the days with `setPlannedDays(id, days)`, and bring unfinished work forward with `carryOver(task, day)`. `due` is the deadline and is separate from the planned days.

To-dos and calendar events are separate. Link them with `event.taskId`; never assume a to-do has an event or the reverse. Days are `YYYY-MM-DD` strings from `dayKey(date)` in local time. Use `shiftDay`, `addDays`, and `dateFromDay` from [`src/model.ts`](../src/model.ts) rather than date math on strings.

If a plugin needs a new field on `Task`, add it as optional in `model.ts` so existing data keeps working.

## Interface

The look is Notion's: quiet colors, system font, no borders where spacing will do. The layout is a to-do app's. Keep it minimal: add an element only if the feature can't work without it, and prefer a plugin setting over a visible control.

Reuse what exists before adding CSS:

- Components in [`src/ui.tsx`](../src/ui.tsx): `PageHeader`, `Property`, `Menu`, `MenuItem`, `Toggle`, `SettingsSection`, `EmojiGrid`.
- `Checkbox` and `setTaskDrag` in `src/tasks/TaskRow.tsx`; `NoteEditor` for any notes field.
- Classes: `button`, `button-primary`, `button-outline`, `icon-button`, `badge`, `field`, `field-row`, `field-help`, `button-row`, `callout`, `review-card`, `panel-empty`, `muted`.
- Colors come from the CSS variables in `src/styles.css` (`--ink`, `--muted`, `--line`, `--accent`, `--hover`, and so on), which already switch for dark mode. Don't hard-code text or background colors.
- Charts: `PairedBars`, `HorizontalBars`, and `RatingLines` in `src/plugins/charts.tsx`.
- Icons come from `lucide-react` at size 13–16.

Write interface text in sentence case, address the user as "you", and call tasks "to-dos".

## Network and AI

- Fetch from the browser only. Handle failure with a visible, specific message, and never block the planner on a request.
- Load large libraries with `await import(...)` inside the function that needs them so they stay out of the main bundle. See `src/plugins/ai.tsx`.
- For AI, call `askAI(prompt, schema)` from `src/plugins/ai.tsx` and use `AiSettings` as the plugin's settings. It handles the provider choice (Anthropic or OpenRouter), keys, and structured output, so plugins never ask for their own key.
- Fill in `privacy` on the plugin.

## Checklist

- [ ] The plugin works with no other plugins on, or declares `requires`.
- [ ] Turning it off leaves no stray UI or document attributes, and other features keep working.
- [ ] Data is under the plugin's id; secrets use a secret-named key.
- [ ] It looks right in light and dark mode and at a narrow window width.
- [ ] `privacy` is set if anything leaves the device.
- [ ] It is listed in `registry.ts`, and `npm run build` passes.
