import { chromium } from 'playwright-core'
import fs from 'node:fs'
import path from 'node:path'
import { seed, NOW } from './seed.mjs'

// Any Chromium works. Set CHROME to its binary, or install one with `npx playwright install chromium`.
const EXE = process.env.CHROME ?? `${process.env.HOME}/Library/Caches/ms-playwright/chromium-1200/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`
const APP = 'http://127.0.0.1:5199/'
const HERE = path.dirname(new URL(import.meta.url).pathname)
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/** Scripted, streamed Claude replies so the chat can run without a key. Matched by a word in the question. */
function mockAnthropic(replies) {
  if (location.port !== '5199') return
  const real = window.fetch
  window.fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input.url
    if (!url.includes('api.anthropic.com')) return real(input, init)
    const body = JSON.parse(init?.body ?? '{}')
    const last = body.messages?.at(-1)?.content
    const question = typeof last === 'string' ? last : Array.isArray(last) ? last.filter((b) => b.type === 'text').map((b) => b.text).join(' ') : ''
    const reply = replies.find((r) => question.toLowerCase().includes(r.match))?.text ?? 'Okay.'
    const enc = new TextEncoder()
    const sse = (type, data) => enc.encode(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`)
    const chunks = reply.match(/\S+\s*|\s+/g)
    const stream = new ReadableStream({
      async start(controller) {
        await new Promise((r) => setTimeout(r, 700))
        controller.enqueue(sse('message_start', { message: { id: 'msg_demo', type: 'message', role: 'assistant', model: body.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 900, output_tokens: 1 } } }))
        controller.enqueue(sse('content_block_start', { index: 0, content_block: { type: 'text', text: '' } }))
        for (let i = 0; i < chunks.length; i += 2) {
          controller.enqueue(sse('content_block_delta', { index: 0, delta: { type: 'text_delta', text: chunks.slice(i, i + 2).join('') } }))
          await new Promise((r) => setTimeout(r, 55))
        }
        controller.enqueue(sse('content_block_stop', { index: 0 }))
        controller.enqueue(sse('message_delta', { delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 120 } }))
        controller.enqueue(sse('message_stop', {}))
        controller.close()
      },
    })
    return new Response(stream, { status: 200, headers: { 'content-type': 'text/event-stream', 'request-id': 'req_demo' } })
  }
}

export async function open({ data = seed(), dark = false, replies = [], glow, kicker } = {}) {
  const browser = await chromium.launch({ executablePath: EXE, args: ['--disable-features=IsolateOrigins,site-per-process', '--disable-site-isolation-trials', '--force-device-scale-factor=2'] })
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2, colorScheme: dark ? 'dark' : 'light' })
  await context.clock.setFixedTime(NOW)
  await context.addInitScript((d) => {
    if (location.port !== '5199') return
    localStorage.clear()
    for (const [k, v] of Object.entries(d)) localStorage.setItem(k, JSON.stringify(v))
  }, data)
  await context.addInitScript(mockAnthropic, replies)
  const page = await context.newPage()
  await page.goto(`file://${HERE}/stage.html`)
  if (glow || kicker) await page.evaluate((o) => stage.theme(o), { glow, kicker })
  await page.evaluate((src) => stage.setApp(src), APP)
  await page.waitForFunction(() => document.querySelector('#app').contentDocument === null || true)
  const frame = await waitFrame(page)
  await frame.waitForSelector('.app-shell')
  await sleep(1200)
  return new Director(browser, page, frame)
}

async function waitFrame(page) {
  for (;;) {
    const frame = page.frames().find((f) => f.url().startsWith('http://127.0.0.1:5199'))
    if (frame) return frame
    await sleep(50)
  }
}

export class Director {
  constructor(browser, page, frame) {
    this.browser = browser; this.page = page; this.frame = frame; this.frames = []; this.t0 = 0
  }

  /* ——— Recording ——— */
  async record() {
    this.cdp = await this.page.context().newCDPSession(this.page)
    this.cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
      this.frames.push({ t: metadata.timestamp, data })
      this.cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {})
    })
    await this.cdp.send('Page.startScreencast', { format: 'png', everyNthFrame: 1 })
    this.t0 = Date.now() / 1000
  }

  async stop(name) {
    const end = Date.now() / 1000
    await this.cdp.send('Page.stopScreencast')
    const dir = path.join(HERE, 'out', name)
    fs.rmSync(dir, { recursive: true, force: true })
    fs.mkdirSync(dir, { recursive: true })
    const frames = this.frames.filter((f) => f.t >= this.t0 - 0.05)
    const lines = []
    frames.forEach((f, i) => {
      const file = `f${String(i).padStart(5, '0')}.png`
      fs.writeFileSync(path.join(dir, file), Buffer.from(f.data, 'base64'))
      const next = frames[i + 1]?.t ?? end
      lines.push(`file '${file}'`, `duration ${Math.max(0.001, next - f.t).toFixed(4)}`)
    })
    lines.push(`file 'f${String(frames.length - 1).padStart(5, '0')}.png'`)
    fs.writeFileSync(path.join(dir, 'list.txt'), lines.join('\n'))
    console.log(`${name}: ${frames.length} frames over ${(end - frames[0].t).toFixed(1)}s`)
    await this.browser.close()
  }

  /* ——— Stage ——— */
  caption(kicker, headline) { return this.page.evaluate(([k, h]) => stage.caption(k, h), [kicker, headline]) }
  note(text) { return this.page.evaluate((t) => stage.note(t), text) }
  theme(o) { return this.page.evaluate((v) => stage.theme(v), o) }
  keys(list, ms) { return this.page.evaluate(([l, m]) => stage.keys(l, m), [list, ms]) }
  fade(to, ms) { return this.page.evaluate(([t, m]) => stage.fade(t, m), [to, ms]) }
  camera(target, ms = 900) { return this.page.evaluate(([t, m]) => stage.camera(t, m), [target, ms]) }
  reset(ms = 900) { return this.camera({ x: 0, y: 0, s: 1 }, ms) }

  /** App-space rect of a locator in the app frame. */
  async rect(locator) {
    const box = await locator.evaluate((el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height } })
    return box
  }
  /** Zoom onto a locator (or a union with extra padding). */
  async focus(locator, s = 1.5, ms = 1000, pad = 0) {
    const r = await this.rect(locator)
    return this.page.evaluate(([rect, scale, m]) => stage.focus(rect, scale, m), [{ x: r.x - pad, y: r.y - pad, width: r.width + 2 * pad, height: r.height + 2 * pad }, s, ms])
  }
  focusRect(rect, s = 1.5, ms = 1000) { return this.page.evaluate(([r, scale, m]) => stage.focus(r, scale, m), [rect, s, ms]) }

  /* ——— Cursor ——— */
  async moveTo(x, y, ms = 650) {
    const from = await this.page.evaluate(() => stage.cursor)
    if (from.x < 0) { await this.page.evaluate(([a, b]) => stage.setCursor(a, b), [x + 160, y + 120]); from.x = x + 160; from.y = y + 120 }
    const steps = Math.max(8, Math.round(ms / 16))
    // A slight arc reads as a hand, not a robot.
    const bend = { x: (y - from.y) * 0.12, y: (from.x - x) * 0.12 }
    const t0 = Date.now()
    for (let i = 1; i <= steps; i++) {
      const k = i / steps
      const e = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2
      const arc = Math.sin(Math.PI * e)
      const px = from.x + (x - from.x) * e + bend.x * arc
      const py = from.y + (y - from.y) * e + bend.y * arc
      await this.page.evaluate(([a, b]) => stage.setCursor(a, b), [px, py])
      await this.page.mouse.move(px, py)
      const wait = t0 + (ms * i) / steps - Date.now()
      if (wait > 0) await sleep(wait)
    }
  }
  async stagePoint(locator, dx = 0.5, dy = 0.5) {
    const r = await this.rect(locator)
    return this.page.evaluate(([x, y]) => stage.toStage(x, y), [r.x + r.width * dx, r.y + r.height * dy])
  }
  async stable(locator, dx, dy) {
    let last = null
    for (let i = 0; i < 20; i++) {
      const p = await this.stagePoint(locator, dx, dy)
      if (last && Math.abs(p.x - last.x) < 0.5 && Math.abs(p.y - last.y) < 0.5) return p
      last = p
      await sleep(60)
    }
    return last
  }
  /** Smoothly scroll the app so the element sits inside what the camera shows. */
  async ensureVisible(locator) {
    const r = await this.rect(locator)
    const cam = await this.page.evaluate(() => stage.cam)
    const top = cam.y + 24, bottom = cam.y + 596 / cam.s - 24
    if (r.y >= top && r.y + r.height <= bottom) return
    const target = r.y + r.height / 2 - (cam.y + 596 / cam.s / 2)
    await this.scroll(target, 700)
    await sleep(120)
  }
  async hover(locator, ms = 650, dx, dy) {
    await locator.waitFor()
    await this.ensureVisible(locator)
    let p = await this.stable(locator, dx, dy)
    await this.moveTo(p.x, p.y, ms)
    const q = await this.stable(locator, dx, dy)
    if (Math.hypot(q.x - p.x, q.y - p.y) > 2) { await this.moveTo(q.x, q.y, 160); p = q }
    return p
  }
  async click(locator, { ms = 650, dx, dy, pause = 120 } = {}) {
    const p = await this.hover(locator, ms, dx, dy)
    await sleep(pause)
    await this.page.evaluate(() => stage.press(true))
    await this.page.mouse.down()
    await this.page.evaluate(([x, y]) => stage.ripple(x, y), [p.x, p.y])
    await sleep(90)
    await this.page.mouse.up()
    await this.page.evaluate(() => stage.press(false))
  }
  async type(text, delay = 55) {
    for (const ch of text) {
      await this.page.keyboard.type(ch)
      await sleep(delay * (ch === ' ' ? 1.4 : 0.7 + Math.random() * 0.6))
    }
  }
  /** Scroll the app smoothly by dy pixels. */
  async scroll(dy, ms = 900, selector = null) {
    await this.frame.evaluate(([d, m, sel]) => new Promise((done) => {
      const el = sel ? document.querySelector(sel) : document.scrollingElement
      const from = el.scrollTop, t0 = performance.now()
      const step = (now) => { const t = Math.min(1, (now - t0) / m); const e = t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; el.scrollTop = from + d * e; t < 1 ? requestAnimationFrame(step) : done() }
      requestAnimationFrame(step)
    }), [dy, ms, selector])
  }
  async scrollTo(locator, offset = 0, ms = 900) {
    const top = await locator.evaluate((el) => el.getBoundingClientRect().top)
    await this.scroll(top - offset, ms)
  }
  $(selector) { return this.frame.locator(selector) }
  role(role, name, opts = {}) { return this.frame.getByRole(role, { name, exact: true, ...opts }) }
}

/** Run a scene; on failure save a screenshot and the first lines of the error. */
export async function scene(d, fn) {
  try { await fn() } catch (error) {
    await d.page.screenshot({ path: path.join(HERE, 'fail.png') }).catch(() => {})
    console.log('FAILED:', String(error.message).split('\n').slice(0, 4).join('\n'))
    await d.browser.close()
    process.exit(1)
  }
}
