/*
 * Demo mode. Open the planner with `?demo` to run the real app on a made-up account, entirely in memory:
 * nothing is read from or written to this browser, and the AI chat answers from a script. The website embeds it.
 * This module must be the first import so the in-memory store is in place before any planner code reads storage.
 */
// @ts-expect-error The recording script's demo account is plain JavaScript.
import { seed, day, NOW } from '../scripts/readme-media/seed.mjs'

export const DEMO = new URLSearchParams(location.search).has('demo')

const ANSWER = `You settled it in your 1:1 with Prof. Okafor on @${day(-15)}: **switch to cosine decay with a 2k-step warmup**. The old step schedule was behind the loss spike after epoch 3.

Your sweep on @${day(-12)} backed it up:
- no spike after epoch 3
- validation loss **0.14 lower** at 40k steps
- peak learning rate up to 3×10⁻⁴ without diverging`

function installDemo() {
  // The planner's clock: Wednesday, December 9, 2026, shortly after 10 AM, then running normally.
  const RealDate = Date
  const offset = NOW.getTime() - RealDate.now()
  class DemoDate extends RealDate {
    constructor(...args: unknown[]) {
      if (args.length === 0) super(RealDate.now() + offset)
      else super(...(args as [number]))
    }
    static now() { return RealDate.now() + offset }
  }
  window.Date = DemoDate as DateConstructor

  // The website embeds this page in a frame. Focusing a field or scrolling an element into view inside a frame also scrolls the page around it,
  // so the page would jump whenever a recording moved on. Keep both movements inside the frame.
  const focus = HTMLElement.prototype.focus
  HTMLElement.prototype.focus = function (options?: FocusOptions) { focus.call(this, { ...options, preventScroll: true }) }
  Element.prototype.scrollIntoView = function (arg?: boolean | ScrollIntoViewOptions) {
    const options = typeof arg === 'object' && arg ? arg : { block: arg === false ? 'end' : 'start' } as ScrollIntoViewOptions
    const box = this.getBoundingClientRect()
    for (let parent = this.parentElement; parent; parent = parent.parentElement) {
      if (parent.scrollHeight <= parent.clientHeight || !/(auto|scroll)/.test(getComputedStyle(parent).overflowY)) continue
      const area = parent.getBoundingClientRect()
      const top = box.top - area.top
      const bottom = box.bottom - area.bottom
      const place = options.block === 'center' ? top - (area.height - box.height) / 2 : options.block === 'end' ? bottom : options.block === 'nearest' ? (top < 0 ? top : bottom > 0 ? bottom : 0) : top
      parent.scrollBy({ top: place, behavior: options.behavior })
      return
    }
    const place = options.block === 'center' ? box.top - (innerHeight - box.height) / 2 : options.block === 'end' ? box.bottom - innerHeight : options.block === 'nearest' ? (box.top < 0 ? box.top : box.bottom > innerHeight ? box.bottom - innerHeight : 0) : box.top
    window.scrollBy({ top: place, behavior: options.behavior })
  }

  const data = new Map<string, string>()
  const flags = { 'daily-page': true, overview: true, 'note-tiles': true, 'rich-text': true, 'supabase-sync': false }
  for (const [key, value] of Object.entries(seed({ plugins: flags }))) data.set(key, JSON.stringify(value))
  const memory = {
    get length() { return data.size },
    key: (index: number) => [...data.keys()][index] ?? null,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => { data.set(key, String(value)) },
    removeItem: (key: string) => { data.delete(key) },
    clear: () => data.clear(),
  }
  Object.defineProperty(window, 'localStorage', { value: memory, configurable: true })

  const realFetch = window.fetch.bind(window)
  window.fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    if (!url.includes('api.anthropic.com')) return realFetch(input, init)
    const body = JSON.parse(String(init?.body ?? '{}'))
    const reply = /schedule/i.test(JSON.stringify(body.messages?.at(-1) ?? '')) ? ANSWER : 'That’s in your notes. Ask about the learning-rate schedule to see how answers cite their days.'
    const encoder = new TextEncoder()
    const event = (type: string, payload: object) => encoder.encode(`event: ${type}\ndata: ${JSON.stringify({ type, ...payload })}\n\n`)
    const chunks = reply.match(/\S+\s*|\s+/g) ?? []
    const stream = new ReadableStream({
      async start(controller) {
        await new Promise((resolve) => setTimeout(resolve, 600))
        controller.enqueue(event('message_start', { message: { id: 'msg_demo', type: 'message', role: 'assistant', model: body.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 900, output_tokens: 1 } } }))
        controller.enqueue(event('content_block_start', { index: 0, content_block: { type: 'text', text: '' } }))
        for (let index = 0; index < chunks.length; index += 2) {
          controller.enqueue(event('content_block_delta', { index: 0, delta: { type: 'text_delta', text: chunks.slice(index, index + 2).join('') } }))
          await new Promise((resolve) => setTimeout(resolve, 55))
        }
        controller.enqueue(event('content_block_stop', { index: 0 }))
        controller.enqueue(event('message_delta', { delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 120 } }))
        controller.enqueue(event('message_stop', {}))
        controller.close()
      },
    })
    return new Response(stream, { status: 200, headers: { 'content-type': 'text/event-stream', 'request-id': 'req_demo' } })
  }
}

if (DEMO) installDemo()
