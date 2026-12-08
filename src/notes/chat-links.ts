const CHAT_TARGET = String.raw`#chat/([\w-]+)(?:/(\d+))?`
const chatTarget = new RegExp(`^${CHAT_TARGET}$`)

export const CHAT_LINK = String.raw`\[((?:\\.|[^\]\\\n])+)\]\(` + CHAT_TARGET + String.raw`\)`
const chatLink = new RegExp(`^${CHAT_LINK}$`)
const punctuation = /[!-\/:-@\[-`{-~]/
export const ESCAPED_PUNCTUATION = new RegExp(String.raw`\\(` + punctuation.source + ')', 'g')
const labelTokens = new RegExp(ESCAPED_PUNCTUATION.source + '|&(?:amp|lt|gt);', 'g')
const entities: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>' }

export function chatTargetFromHref(href: string | null) {
  const match = href?.match(chatTarget)
  if (!match) return
  const [, id, message] = match
  const index = message === undefined ? undefined : Number(message)
  if (index !== undefined && !Number.isSafeInteger(index)) return
  return { id, index }
}

export function readChatLink(markdown: string) {
  const match = markdown.match(chatLink)
  if (!match) return
  const [, label, id, message] = match
  const href = message === undefined ? `#chat/${id}` : `#chat/${id}/${message}`
  return { label: label.replace(labelTokens, (token, escaped) => escaped ?? entities[token]), href }
}

function escapeMarkdown(text: string) {
  return text.replace(new RegExp(punctuation, 'g'), '\\$&')
}

export function chatNoteReference(chat: { id: string; title: string }, selection?: { text: string; index: number }) {
  const label = (selection?.text ?? chat.title).replace(/\s+/g, ' ').trim() || 'Untitled chat'
  const message = selection ? `/${selection.index}` : ''
  return `[${escapeMarkdown(label)}](#chat/${chat.id}${message})`
}
