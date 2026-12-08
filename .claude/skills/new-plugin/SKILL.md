---
name: new-plugin
description: Create a new Open Planner plugin from the template. Use when asked to add a plugin, a planner feature that users can turn on and off, a new slot contribution, or an integration.
---

# Create an Open Planner plugin

1. Read `docs/PLUGINS.md` in full. It lists the slots, data APIs, styling rules, and the checklist.
2. Read `src/plugins/_template.tsx`, then the closest existing plugin in `src/plugins/` for the kind of feature asked for (for example `board.tsx` for a page, `weather.tsx` for a network integration, `ai.tsx` for AI features, `appearance.tsx` for a document-level effect).
3. Copy the template to `src/plugins/<kebab-name>.tsx`, choose a stable `id`, and keep only the extension points the feature needs.
4. Register the export in `src/plugins/registry.ts` and add styles to the end of `src/plugins.css`.
5. If the feature needs a slot that does not exist, add it to `SlotProps` in `src/plugins/types.ts`, render it with `<Slot name=... />`, and document it in `docs/PLUGINS.md`.
6. Give the plugin a `Preview` for its card: a small animated mock-up of what it adds, built from the `pv-` classes in `src/previews/previews.css`.
7. Run `npm run build`. Then run the app, turn the plugin on in Settings, and check it and its card in light and dark mode.
8. Commit as `feat(plugins): Add <name> plugin`, following `AGENTS.md`.

Keep the planner usable without an account or network, keep secrets in secret-named keys (`token`, `secret`, `api-key`), and set `privacy` when data leaves the device.
