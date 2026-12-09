import { open, scene, sleep } from './director.mjs'
import { day } from './seed.mjs'

const QUESTION = 'What did I decide about the learning-rate schedule?'
const ANSWER = `You settled it in your 1:1 with Prof. Okafor on @${day(-15)}: **switch to cosine decay with a 2k-step warmup**. The old step schedule was behind the loss spike after epoch 3.

Your sweep on @${day(-12)} backed it up:
- no spike after epoch 3
- validation loss **0.14 lower** at 40k steps
- peak learning rate up to 3×10⁻⁴ without diverging`

const d = await open({ glow: '#2383e2', kicker: '#8fc1f2', replies: [{ match: 'schedule', text: ANSWER }] })
await scene(d, async () => {
  await d.record()
  await d.caption('', 'Ask your notes <em>anything</em>.')
  await d.moveTo(700, 560, 10)
  await sleep(500)
  await d.click(d.role('button', 'New chat'), { ms: 700 })
  await sleep(400)
  await d.focusRect({ x: 232, y: 60, width: 904, height: 420 }, 1.2, 800)
  await d.click(d.role('textbox', 'Message'), { ms: 500 })
  await d.type(QUESTION, 42)
  await sleep(250)
  await d.page.keyboard.press('Enter')
  await sleep(300)
  await d.caption('', 'Answers come <em>from your own notes</em>.')
  await d.focusRect({ x: 300, y: 40, width: 720, height: 360 }, 1.32, 900)
  await d.frame.waitForSelector('.chat-source', { timeout: 20000 })
  await sleep(1600)
  await d.caption('', 'Every answer links to its <em>source</em>.')
  const source = d.$('.chat-source').first()
  await d.focus(d.$('.chat-assistant').last(), 1.3, 700, 16)
  await sleep(300)
  await d.click(source, { ms: 800, pause: 450 })
  await sleep(500)
  await d.reset(10)
  await d.caption('', 'Straight back to the <em>note</em> it came from.')
  await d.focus(d.$('.notes-panel'), 1.3, 900, 10)
  await d.click(d.$('.day-note-toggle').filter({ hasText: 'Okafor' }), { ms: 600 })
  await sleep(500)
  await d.focus(d.$('.notes-panel'), 1.3, 700, 10)
  await d.moveTo(1180, 740, 800)
  await sleep(2600)
  await d.stop('chat')
})
