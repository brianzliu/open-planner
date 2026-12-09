# Plugin files

A plugin file is a small JSON file that adds a feature to Open Planner without any code. Write one, import it, and send it to anyone. They import it the same way. For features that need code, such as new pages or network access, [build a plugin](PLUGINS.md) instead.

A plugin file can add four things:

| Key | Adds | Where it shows |
|---|---|---|
| `cards` | A reminder or prompt | A card on each day page. It can show on certain weekdays only, and can rotate through several texts. |
| `snippets` | A `/` command in notes | The slash menu in rich text and Markdown notes. It inserts Markdown. |
| `routines` | A set of to-dos | A button on the day page that adds the to-dos to that day. It skips ones already there. |
| `badges` | A label on to-dos | A small icon after any to-do whose title contains the word, or that has the tag. |

Plugin files can't run code or use the network. A file that sets anything else is rejected.

## Make one

1. Open **Settings → Plugins**, turn on **Plugin files**, and choose **Configure**.
2. Select **New plugin**. The editor opens with the [template](../src/plugins/custom/template.json) and checks it as you type. The preview shows what the plugin adds.
3. Edit the JSON, then select **Install plugin**. It appears in the plugin list under its category, off until you turn it on. Select **Turn it on** to try it.

You can also **Download the template**, edit it in any text editor, and import the file.

## Share one

- **Export** saves `<id>.plugin.json`. **Copy as JSON** puts the same text on your clipboard for a message or a Gist.
- To use one someone sent you, choose **Import a file** (or paste into **New plugin**). Read what it adds in the preview, then install it. Imported plugins start off.
- To publish yours, add the file to a GitHub repository or open a pull request adding it to [`docs/plugin-examples`](plugin-examples).

Plugin files are saved in your browser, included in backups, and synced when sync is on.

## Format

```json
{
  "format": "open-planner-plugin",
  "version": 1,
  "plugin": {
    "id": "my-plugin",
    "name": "My plugin",
    "emoji": "🧩",
    "description": "One short sentence about what this adds.",
    "category": "Organize",
    "author": "Your name",
    "version": "1.0.0",
    "cards": [{ "title": "Friday wrap-up", "text": "Check off what you finished.", "days": ["fri"] }],
    "snippets": [{ "label": "Meeting notes", "hint": "Add a template", "keywords": "agenda", "text": "## Meeting on {{long-date}}\n\n- [ ] " }],
    "routines": [{ "name": "Morning start", "emoji": "☀️", "todos": ["Check the calendar", "Pick the top three"] }],
    "badges": [{ "match": "call", "badge": "📞", "label": "Call" }]
  }
}
```

| Field | Rules |
|---|---|
| `format`, `version` | Always `"open-planner-plugin"` and `1`. |
| `id` | Lowercase letters, numbers, and hyphens, up to 40 characters. Optional; it defaults to the name. Never change it after you share the plugin, because installing a file with the same id replaces the plugin. |
| `name`, `description` | Required. The name is up to 48 characters, the description up to 200. Write the description as what the user gets, in one sentence. |
| `emoji` | Shown on the plugin's card and day cards. |
| `category` | `Planning`, `Organize`, `Notes`, or `Focus & review`. Defaults to `Organize`. |
| `author`, `version` | Optional. Shown in the plugin list. |
| `cards[].text` | A string, or a list of strings. With a list, one shows each day and they take turns. |
| `cards[].days` | Any of `sun`, `mon`, `tue`, `wed`, `thu`, `fri`, `sat`. Leave out for every day. |
| `snippets[]` | `label` and `text` are required. `hint` is the grey text in the menu. `keywords` help the menu's search. |
| `routines[]` | `name` and a list of `todos`, up to 30 of them. |
| `badges[].match` | Matches inside a to-do's title, or a tag, without regard to case. `badge` is a short emoji or word. |

Each list holds up to 20 entries. A plugin needs at least one of the four.

### Date variables

Text in `cards` and `snippets` can use these. They are filled in for the day being viewed.

| Variable | Example |
|---|---|
| `{{date}}` | `2026-12-09` |
| `{{weekday}}` | `Wednesday` |
| `{{month}}` | `December` |
| `{{year}}` | `2026` |
| `{{long-date}}` | `Wednesday, December 9, 2026` |

## Examples

- [Study week](plugin-examples/study-week.plugin.json)
- [Shutdown ritual](plugin-examples/shutdown-ritual.plugin.json)

## Safety

Plugin files hold only text, so an imported file can't run anything. A file can still contain text you wouldn't want in your notes, so read the preview before you install a file from someone you don't know. Files are checked when you install them and again each time the planner starts, so a hand-edited backup can't smuggle in anything else.

## For contributors

The format is defined in [`src/plugins/custom/pack.ts`](../src/plugins/custom/pack.ts). `compile.tsx` turns a validated file into a normal `PlannerPlugin`, so it uses the same slots as built-in plugins. To let files do more, add a field to `PluginPack`, validate it in `parsePack`, handle it in `compilePack`, and document it here.
