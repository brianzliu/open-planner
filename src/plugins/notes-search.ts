import { addDays, dateFromDay, dayKey, noteMarkdown, notesForDay, shiftDay, type Entries, type Task } from '../model'
import { isPlannedOn } from '../planner'

/**
 * Local retrieval over daily notes: BM25 keyword scoring plus date phrases such as
 * "last week" or "Dec 3". Nothing leaves the browser until the chosen passages are sent with a question.
 */

export type Passage = { day: string; text: string }

const STOP = new Set(('a an and are as at be but by did do does for from had has have how i in is it its me my of on or our so that the their them then there these they this to was we were what when where which who why will with you your about into than too very can just also not no yes any all some more most other over out up down off again been being both each few own same such only own s t ve ll d m re what\'s im').split(' '))
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
const MAX_CHARS = 700
const PERSONAL = /\b(i|i'm|i've|me|my|mine|we|our|notes?|journal|to-?dos?|tasks?|plan(?:ned)?|schedule|week|month|today|yesterday|lately|recently|summari[sz]e)\b/i

function stem(word: string) {
  if (word.length > 5 && word.endsWith('ing')) return word.slice(0, -3)
  if (word.length > 4 && word.endsWith('ed')) return word.slice(0, -2)
  if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss')) return word.slice(0, -1)
  return word
}

export function tokenize(text: string) {
  return text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((word) => word.length > 1 && !STOP.has(word)).map(stem)
}

/** Day notes split into passages of a few paragraphs, plus one passage per day listing its to-dos. */
export function buildPassages(entries: Entries, tasks: Task[]): Passage[] {
  const passages: Passage[] = []
  for (const [day, entry] of Object.entries(entries)) {
    for (const note of notesForDay(entry)) {
      const notes = noteMarkdown(note).trim()
      if (!notes) continue
      let chunk = ''
      for (const paragraph of notes.split(/\n\s*\n|\n(?=#)/)) {
        if (chunk && chunk.length + paragraph.length > MAX_CHARS) { passages.push({ day, text: chunk.trim() }); chunk = '' }
        chunk += `${paragraph}\n\n`
      }
      if (chunk.trim()) passages.push({ day, text: chunk.trim() })
    }
  }
  const byDay = new Map<string, string[]>()
  for (const task of tasks) {
    for (const day of [task.date, ...(task.workDays ?? [])].filter((value): value is string => !!value)) {
      if (!isPlannedOn(task, day)) continue
      byDay.set(day, [...(byDay.get(day) ?? []), `${task.completed ? '[x]' : '[ ]'} ${task.title}`])
    }
  }
  for (const [day, lines] of byDay) passages.push({ day, text: `To-dos planned:\n${lines.join('\n')}` })
  return passages
}

type Range = { from: string; to: string }

function mostRecent(month: number, date: number | undefined, today: string): Range {
  const now = dateFromDay(today)
  let year = now.getFullYear()
  const candidate = new Date(year, month, date ?? 1)
  if (candidate > now) year--
  if (date) { const day = dayKey(new Date(year, month, date)); return { from: day, to: day } }
  return { from: dayKey(new Date(year, month, 1)), to: dayKey(new Date(year, month + 1, 0)) }
}

/** The days a question refers to, if it names any. */
export function dateRange(query: string, today: string): Range | null {
  const text = query.toLowerCase()
  const monday = (day: string) => shiftDay(day, -((dateFromDay(day).getDay() + 6) % 7))
  const iso = text.match(/\b(\d{4}-\d{2}-\d{2})\b/)
  if (iso) return { from: iso[1], to: iso[1] }
  if (/\btoday\b/.test(text)) return { from: today, to: today }
  if (/\byesterday\b/.test(text)) { const day = shiftDay(today, -1); return { from: day, to: day } }
  const days = text.match(/\b(?:past|last)\s+(\d+)\s+days?\b/)
  if (days) return { from: shiftDay(today, -Number(days[1])), to: today }
  const weeks = text.match(/\b(?:past|last)\s+(\d+)\s+weeks?\b/)
  if (weeks) return { from: shiftDay(today, -7 * Number(weeks[1])), to: today }
  if (/\bthis week\b/.test(text)) return { from: monday(today), to: today }
  if (/\blast week\b/.test(text)) { const start = shiftDay(monday(today), -7); return { from: start, to: shiftDay(start, 6) } }
  const now = dateFromDay(today)
  if (/\bthis month\b/.test(text)) return { from: dayKey(new Date(now.getFullYear(), now.getMonth(), 1)), to: today }
  if (/\blast month\b/.test(text)) return { from: dayKey(new Date(now.getFullYear(), now.getMonth() - 1, 1)), to: dayKey(new Date(now.getFullYear(), now.getMonth(), 0)) }
  const named = text.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?(?:\s+(\d{1,2})(?:st|nd|rd|th)?\b)?/)
  if (named && (named[2] || /\b(january|february|march|april|june|july|august|september|october|november|december)\b|\bin (jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/.test(text))) {
    return mostRecent(MONTHS.indexOf(named[1]), named[2] ? Number(named[2]) : undefined, today)
  }
  const weekday = text.match(/\b(?:on|last|this)\s+(sun|mon|tue|wed|thu|fri|sat)[a-z]*\b/)
  if (weekday) {
    const target = WEEKDAYS.indexOf(weekday[1])
    let date = addDays(now, -1)
    while (date.getDay() !== target) date = addDays(date, -1)
    const day = dayKey(date)
    return { from: day, to: day }
  }
  return null
}

/** The passages most relevant to a question, in date order. */
export function searchNotes(query: string, passages: Passage[], today: string, limit = 14): { passages: Passage[]; range: Range | null } {
  const range = dateRange(query, today)
  const terms = [...new Set(tokenize(query))]
  const docs = passages.map((passage) => tokenize(passage.text))
  const average = docs.reduce((sum, doc) => sum + doc.length, 0) / Math.max(1, docs.length)
  const frequency = new Map<string, number>()
  for (const doc of docs) for (const term of new Set(doc)) frequency.set(term, (frequency.get(term) ?? 0) + 1)
  const scored = passages.map((passage, index) => {
    const doc = docs[index]
    let score = 0
    for (const term of terms) {
      const count = doc.filter((word) => word === term).length
      if (!count) continue
      const idf = Math.log(1 + (passages.length - (frequency.get(term) ?? 0) + 0.5) / ((frequency.get(term) ?? 0) + 0.5))
      score += idf * (count * 2.2) / (count + 1.2 * (0.25 + 0.75 * doc.length / Math.max(1, average)))
    }
    const inRange = range && passage.day >= range.from && passage.day <= range.to
    if (inRange) score += 4
    // A gentle nudge toward recent days breaks ties.
    score += Math.max(0, 0.3 - (dateFromDay(today).getTime() - dateFromDay(passage.day).getTime()) / (86_400_000 * 365))
    return { passage, score, inRange }
  })
  let chosen = scored.filter((item) => item.inRange || item.score > 0.35).sort((a, b) => b.score - a.score).slice(0, limit)
  // With no keyword match, fall back to recent days only for questions about the user's own life or notes.
  if (!chosen.length && PERSONAL.test(query)) chosen = scored.filter((item) => item.passage.day <= today).sort((a, b) => b.passage.day.localeCompare(a.passage.day)).slice(0, limit)
  return { passages: chosen.map((item) => item.passage).sort((a, b) => a.day.localeCompare(b.day)), range }
}
