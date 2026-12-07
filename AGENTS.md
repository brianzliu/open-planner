# Working in Open Planner

- Commit regularly. Make a small, focused commit after each coherent piece of work and its verification.
- Use lowercase commit types with a scope in parentheses, such as `feat(calendar): Add reusable task scheduling` and `doc(setup): Explain Google Calendar configuration`. Use `fix(scope)`, `test(scope)`, and `chore(scope)` where appropriate.
- Keep browser-local planner data usable without a Google account. Model tasks and calendar events independently.
- Run `npm run build` before handing off changes. Keep secrets and personal planner exports out of Git.
- Build features as plugins. Follow `docs/PLUGINS.md` and start from `src/plugins/_template.tsx`. Register new plugins in `src/plugins/registry.ts`.
