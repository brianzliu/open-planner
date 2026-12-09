// Demo account for the README trailer: a fictional ML grad student, Wednesday 2026-12-09.
// Everything is relative to TODAY so the clock can be pinned when recording.
export const TODAY = '2026-12-09'
export const NOW = new Date('2026-12-09T10:12:00')

const pad = (n) => String(n).padStart(2, '0')
const key = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const day = (offset) => { const d = new Date(`${TODAY}T12:00:00`); d.setDate(d.getDate() + offset); return key(d) }
const at = (offset, hh, mm = 0) => { const d = new Date(`${day(offset)}T00:00:00`); d.setHours(hh, mm); return d.toISOString() }
const stamp = (offset, hh, mm = 0) => new Date(at(offset, hh, mm)).getTime()

export const P = 'open-planner:'

/* ——— Projects (lists) ——— */
const lists = [
  { id: 'l-thesis', name: 'Thesis', emoji: '🧪', color: '#9065b0' },
  { id: 'l-news', name: 'Field Notes', emoji: '✉️', color: '#d9730d' },
  { id: 'l-ta', name: 'CS 229 TA', emoji: '🎓', color: '#2383e2' },
  { id: 'l-life', name: 'Life', emoji: '🌿', color: '#448361' },
]

/* ——— To-dos ——— */
let order = 0
const t = (title, extra = {}) => ({ id: `t-${++order}`, title, completed: false, createdAt: at(-3, 9), order, ...extra })
const tasks = [
  t('Derive the ELBO for the appendix', { date: day(0), listId: 'l-thesis', duration: 90, priority: 1, tags: ['writing'],
    subtasks: [{ id: 's1', title: 'Jensen step', completed: true }, { id: 's2', title: 'Reparameterization', completed: false }, { id: 's3', title: 'Check against Kingma & Welling', completed: false }] }),
  t('Reply to Prof. Okafor’s comments on §3', { date: day(0), listId: 'l-thesis', duration: 30, priority: 2 }),
  t('Draft issue #14 of Field Notes', { date: day(0), workDays: [day(1)], due: day(2), listId: 'l-news', duration: 120, priority: 3 }),
  t('Grade problem set 5', { date: day(0), listId: 'l-ta', duration: 60, completed: true, completedAt: at(0, 9, 40) }),
  t('Run cosine-schedule sweep on 4×A100', { date: day(0), listId: 'l-thesis', duration: 45, completed: true, completedAt: at(0, 8, 55) }),
  t('Call Grandma', { date: day(0), listId: 'l-life', duration: 15, recurrence: 'weekly' }),
  t('Book train to Boston', { date: day(1), listId: 'l-life', duration: 15 }),
  t('Prep reading group: Flow Matching', { date: day(1), listId: 'l-thesis', duration: 60, priority: 2 }),
  t('Office hours slides', { date: day(2), listId: 'l-ta', duration: 45 }),
  t('Ablation: KL warm-up length', { date: day(-1), workDays: [day(0), day(1)], listId: 'l-thesis', duration: 180, priority: 1 }),
  t('Rebuttal outline', { date: day(3), due: day(5), listId: 'l-thesis', duration: 90, priority: 1 }),
  t('Laundry', { date: day(-1), listId: 'l-life', completed: true, completedAt: at(-1, 20) }),
  t('Read “Elucidating the Design Space…”', { date: day(-2), listId: 'l-thesis', duration: 60, completed: true, completedAt: at(-2, 16) }),
  t('Send issue #13', { date: day(-6), listId: 'l-news', duration: 30, completed: true, completedAt: at(-6, 11) }),
  t('Renew library books', { date: day(4), listId: 'l-life', duration: 10 }),
  t('Climbing gym with Jun', { date: day(3), listId: 'l-life' }),
]

/* ——— Day notes (Markdown, the format notes are stored in) ——— */
const note = (id, offset, hh, title, text) => [day(offset), { id, title, text, createdAt: stamp(offset, hh) }]
const notes = [
  note('n-okafor', -15, 15, '1:1 with Prof. Okafor', [
    '## Decisions',
    '- **Switch to cosine decay with a 2k-step warmup.** The step schedule is why loss spikes after epoch 3.',
    '- Cut the dataset-size ablation; it doesn’t change the story in §4.',
    '- Aim for the March workshop deadline, not the main track.',
    '',
    '## Follow up',
    '- [x] Send her the KL-annealing plots',
    '- [ ] Rewrite the §3 intro around the bound, not the architecture',
    '- [ ] Ask Jun for the 70B baseline numbers',
  ].join('\n')),
  note('n-sweep', -12, 18, 'Cosine sweep results', [
    'Cosine + 2k warmup fixed it: no spike after epoch 3, and val loss is **0.14 lower** at 40k steps.',
    '',
    '| schedule | peak LR | val loss |',
    '| --- | --- | --- |',
    '| step | $1\\times10^{-4}$ | 2.31 |',
    '| cosine | $3\\times10^{-4}$ | 2.17 |',
    '',
    'Peak LR can go to $3\\times10^{-4}$ now without diverging. Told Prof. Okafor; follow-up from @' + day(-15) + '.',
  ].join('\n')),
  note('n-lecture13', -7, 11, 'Lecture 13 — Score matching', [
    'Instead of the density, learn its gradient, the **score** $s_\\theta(x) \\approx \\nabla_x \\log p(x)$.',
    '',
    '$$',
    'J(\\theta) = \\tfrac{1}{2}\\,\\mathbb{E}_{p(x)}\\big[\\lVert s_\\theta(x) - \\nabla_x \\log p(x) \\rVert^2\\big]',
    '$$',
    '',
    'Denoising version: perturb with $\\sigma$ and regress onto $-(\\tilde x - x)/\\sigma^2$. Same trick as the diffusion loss.',
  ].join('\n')),
  note('n-ideas', -5, 21, 'Ideas for Field Notes', [
    '- Why every grad student should keep a **lab notebook**, even a messy one',
    '- Reading list: five papers that changed how I think about priors',
    '- “The ELBO, drawn as a picture” — try it as an illustrated issue',
    '- Interview Jun about switching from physics to ML',
  ].join('\n')),
  note('n-grateful', -2, 8, 'What small win are you proud of from this week?', 'Got the sweep running on the cluster before reading group, and finally understood why the KL term collapses early. Also: ran 3 mornings in a row.'),
  note('n-standup', -1, 10, 'Lab meeting', [
    '- Jun’s 70B baseline is in: **61.4** on the held-out set',
    '- Maya will share the eval harness; link in #lab',
    '- My slot next week: KL warm-up ablation',
    '- [ ] Pull Jun’s numbers into Table 2',
  ].join('\n')),
  note('n-lecture14', 0, 11, 'Lecture 14 — Variational inference', 'Fit an easy $q(z)$ to the posterior when $p(z \\mid x)$ is intractable.'),
  note('n-today-plan', 0, 8, 'Plan for today', 'Big rock: the ELBO derivation for the appendix. Reply to Okafor before lunch, then reading group at 4.'),
]
const entries = {}
for (const [d, n] of notes) (entries[d] ??= { cards: [] }).cards.push(n)

/* ——— Calendar events ——— */
let eid = 0
const ev = (offset, h1, m1, h2, m2, title, extra = {}) => ({ id: `e-${++eid}`, title, start: at(offset, h1, m1), end: at(offset, h2, m2), allDay: false, calendarId: 'local', ...extra })
const events = [
  ev(0, 9, 30, 10, 0, 'Lab standup', { color: '#787774' }),
  ev(0, 13, 0, 14, 0, '1:1 with Prof. Okafor', { color: '#9065b0', location: 'Gates 392' }),
  ev(0, 16, 0, 17, 30, 'Reading group', { color: '#2383e2' }),
  ev(1, 11, 0, 12, 0, 'CS 229 office hours', { color: '#2383e2' }),
  ev(1, 17, 30, 19, 0, 'Run club', { color: '#448361' }),
  ev(-1, 10, 0, 11, 0, 'Lab meeting', { color: '#787774' }),
  ev(-2, 14, 0, 15, 30, 'CS 229 section', { color: '#2383e2' }),
  ev(2, 10, 0, 11, 30, 'Thesis writing block', { color: '#9065b0' }),
  ev(2, 15, 0, 16, 0, 'Coffee with Jun', { color: '#d9730d', location: 'Coupa Café' }),
  ev(3, 18, 30, 20, 30, 'Climbing gym', { color: '#448361' }),
  ev(-6, 9, 30, 10, 0, 'Lab standup', { color: '#787774' }),
  ev(4, 9, 0, 12, 0, 'Train to Boston', { color: '#d9730d' }),
]

/* ——— Habits and mood ——— */
const habits = [
  { id: 'h-run', name: 'Run', emoji: '🏃' },
  { id: 'h-read', name: 'Read 20 pages', emoji: '📚' },
  { id: 'h-med', name: 'Meditate', emoji: '🧘' },
]
const checks = {}
const moodLog = {}
const pattern = [[1, 1, 1], [0, 1, 1], [1, 1, 0], [1, 0, 1], [1, 1, 1], [0, 1, 1], [1, 1, 1]]
const moods = [3, 4, 3, 2, 4, 4, 5, 3, 4, 4, 3, 5, 4, 4, 3, 4, 5, 4, 3, 4, 4]
const energy = [2, 3, 3, 2, 3, 4, 4, 3, 3, 4, 2, 4, 4, 3, 3, 3, 4, 5, 3, 4, 4]
for (let i = -20; i <= -1; i++) {
  const p = pattern[(i + 70) % 7]
  checks[day(i)] = habits.filter((_, index) => p[index]).map((h) => h.id)
  moodLog[day(i)] = { mood: moods[i + 20], energy: energy[i + 20] }
}
checks[day(0)] = ['h-read']
moodLog[day(0)] = { mood: 4, energy: 4 }

/* ——— Chats ——— */
const chats = [
  { id: 'c-ablation', title: 'Which ablations did we cut?', pinned: true, createdAt: stamp(-4, 19), updatedAt: stamp(-4, 19, 5), messages: [
    { role: 'user', content: 'Which ablations did we cut?' },
    { role: 'assistant', content: `In your 1:1 on @${day(-15)} you cut the **dataset-size ablation** because it doesn’t change the story in §4. The KL warm-up ablation stayed in.`, sources: [day(-15)] },
  ] },
  { id: 'c-issue', title: 'Ideas for issue #14', createdAt: stamp(-3, 22), updatedAt: stamp(-3, 22, 4), messages: [
    { role: 'user', content: 'Ideas for issue #14?' },
    { role: 'assistant', content: `From your list on @${day(-5)}: the illustrated “ELBO, drawn as a picture” issue, or the interview with Jun.`, sources: [day(-5)] },
  ] },
  { id: 'c-score', title: 'Explain denoising score matching', createdAt: stamp(-6, 20), updatedAt: stamp(-6, 20, 3), messages: [
    { role: 'user', content: 'Explain denoising score matching like I’m in lecture' },
    { role: 'assistant', content: 'Add a little noise to each data point, then train a network to point back toward the clean data. That direction is the score.', sources: [] },
  ] },
]

const flags = {
  'daily-page': true, overview: true, 'note-tiles': true, 'rich-text': true, latex: true, backlinks: true,
  estimates: true, priority: true, subtasks: true, projects: true, 'multi-day': true, recurring: true,
  habits: true, mood: true, focus: true, 'ai-chat': true, 'weekly-review': false, 'daily-review': false, journal: false,
}

export function seed({ plugins = flags } = {}) {
  return {
    [`${P}onboarded:v1`]: true,
    [`${P}tasks:v2`]: tasks,
    [`${P}entries:v1`]: entries,
    [`${P}lists:v1`]: lists,
    [`${P}events:v1`]: events,
    [`${P}plugins:v1`]: plugins,
    [`${P}plugin:habits:items`]: habits,
    [`${P}plugin:habits:checks`]: checks,
    [`${P}plugin:mood:log`]: moodLog,
    [`${P}plugin:ai-chat:chats`]: chats,
    [`${P}plugin:ai:provider`]: 'anthropic',
    [`${P}plugin:ai:api-key`]: 'sk-ant-demo-key',
    [`${P}plugin:themes:settings`]: { accent: '#2383e2', font: 'default' },
  }
}

export const BASICS_FLAGS = Object.fromEntries(Object.keys(flags).map((k) => [k, ['daily-page', 'overview', 'note-tiles', 'rich-text'].includes(k)]))
export { day }
