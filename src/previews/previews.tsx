import type { CSSProperties, FC, ReactNode } from 'react'
import type { PlannerPlugin } from '../plugins/types'
import './previews.css'

/*
 * Small animated mock-ups of what each plugin adds, shown on its card in setup and Settings.
 * They are drawn with markup so they follow the theme and accent color. Plugins from elsewhere
 * can set `Preview` on themselves; without one, the card shows the plugin's emoji.
 */

const delay = (seconds: number): CSSProperties => ({ animationDelay: `${seconds}s` })

function Box({ checked, anim, at = 0 }: { checked?: boolean; anim?: boolean; at?: number }) {
  return <span className={`pv-box${checked ? ' is-on' : ''}${anim ? ' pv-anim-check' : ''}`} style={anim ? delay(at) : undefined} />
}

function Row({ children, checked, anim, at, badge, className = '', style }: {
  children: ReactNode; checked?: boolean; anim?: boolean; at?: number; badge?: ReactNode; className?: string; style?: CSSProperties
}) {
  return (
    <div className={`pv-row ${className}`} style={style}>
      <Box checked={checked} anim={anim} at={at} />
      <span className={`pv-text${checked ? ' is-done' : ''}${anim ? ' pv-anim-strike' : ''}`} style={anim ? delay(at ?? 0) : undefined}>{children}</span>
      {badge}
    </div>
  )
}

const Badge = ({ children, tone = '', className = '', style }: { children: ReactNode; tone?: string; className?: string; style?: CSSProperties }) =>
  <span className={`pv-badge ${tone} ${className}`} style={style}>{children}</span>
const Line = ({ width, className = '', style }: { width: number; className?: string; style?: CSSProperties }) =>
  <span className={`pv-line ${className}`} style={{ width: `${width}%`, ...style }} />
const Title = ({ children }: { children: ReactNode }) => <div className="pv-title">{children}</div>
const Label = ({ children }: { children: ReactNode }) => <div className="pv-label">{children}</div>

function Week({ children, labels = ['M', 'T', 'W', 'T', 'F'] }: { children?: ReactNode; labels?: string[] }) {
  return <div className="pv-week" style={{ '--cols': labels.length } as CSSProperties}>{labels.map((label, index) => <span key={index} className="pv-week-day">{label}</span>)}{children}</div>
}

function Hours({ children }: { children: ReactNode }) {
  return <div className="pv-hours">{['9', '10', '11', '12', '1'].map((hour) => <span key={hour}>{hour}</span>)}<div className="pv-hours-track">{children}</div></div>
}

const Event = ({ top, height, children, className = '', style }: { top: number; height: number; children?: ReactNode; className?: string; style?: CSSProperties }) =>
  <div className={`pv-event ${className}`} style={{ top: `${top}%`, height: `${height}%`, ...style }}>{children}</div>

export const PREVIEWS: Record<string, FC> = {
  'daily-page': () => <>
    <Title>Today</Title>
    <Row anim at={0.6}>Reply to Sam</Row>
    <Row>Ship the update</Row>
    <Label>Notes</Label>
    <Line width={80} className="pv-anim-type" /><Line width={56} className="pv-anim-type" style={delay(0.8)} />
  </>,
  'task-lists': () => (
    <div className="pv-split">
      <div className="pv-side">
        {['☀️ My Day', '🗓️ Next 7', '📥 Inbox', '📁 Work'].map((item, index) => <span key={item} className="pv-side-item pv-anim-select" style={delay(index * 1)}>{item}</span>)}
      </div>
      <div><Row anim at={1.2}>Renew passport</Row><Row>Book dentist</Row><Row>Pay rent</Row></div>
    </div>
  ),
  overview: () => (
    <Week labels={['M', 'T', 'W', 'T', 'F', 'S', 'S']}>
      <span className="pv-chip" style={{ gridColumn: 1, gridRow: 2 }}>Gym</span>
      <span className="pv-chip pv-anim-hop" style={{ gridColumn: 2, gridRow: 2 }}>Essay</span>
      <span className="pv-chip" style={{ gridColumn: 4, gridRow: 3 }}>Call</span>
      <span className="pv-chip" style={{ gridColumn: 6, gridRow: 2 }}>Hike</span>
      <span className="pv-chip pv-chip-due" style={{ gridColumn: 5, gridRow: 3 }}>🔔 Rent</span>
    </Week>
  ),
  estimates: () => <>
    <Row badge={<Badge>30m</Badge>}>Inbox zero</Row>
    <Row badge={<Badge>2h</Badge>}>Write report</Row>
    <Row badge={<Badge>1h</Badge>}>Review PRs</Row>
    <div className="pv-meter"><span className="pv-anim-fill" /></div>
    <div className="pv-caption">3h 30m of 8h</div>
  </>,
  'multi-day': () => (
    <Week>
      <span className="pv-span pv-anim-grow" style={{ gridColumn: '1 / span 4', gridRow: 2 }}>Thesis · Day 2 of 4</span>
      <span className="pv-chip pv-chip-due" style={{ gridColumn: 5, gridRow: 2 }}>Due</span>
      <span className="pv-chip" style={{ gridColumn: 2, gridRow: 3 }}>Gym</span>
    </Week>
  ),
  'auto-schedule': () => (
    <div className="pv-split">
      <div>{['Report', 'Email', 'Slides'].map((title, index) => <span key={title} className="pv-chip pv-anim-fly" style={delay(index * 0.5)}>{title}</span>)}</div>
      <Hours>
        <Event top={0} height={18} className="pv-event-gray">Standup</Event>
        <Event top={22} height={26} className="pv-anim-land" style={delay(0)}>Report</Event>
        <Event top={52} height={14} className="pv-anim-land" style={delay(0.5)}>Email</Event>
        <Event top={70} height={22} className="pv-anim-land" style={delay(1)}>Slides</Event>
      </Hours>
    </div>
  ),
  'time-blocking': () => (
    <Hours>
      <Event top={8} height={70} className="pv-block">Deep work</Event>
      <Event top={20} height={18} className="pv-anim-land pv-inset">Draft</Event>
      <Event top={42} height={22} className="pv-anim-land pv-inset" style={delay(0.6)}>Edit</Event>
    </Hours>
  ),
  buffers: () => (
    <Hours>
      <Event top={6} height={12} className="pv-hatch">Travel</Event>
      <Event top={18} height={8} className="pv-hatch pv-hatch-light" />
      <Event top={26} height={30} className="pv-event-gray">Dentist</Event>
      <Event top={56} height={8} className="pv-hatch pv-hatch-light" />
    </Hours>
  ),
  recurring: () => <>
    <Label>Today</Label>
    <Row anim at={0.4} badge={<Badge>↻ Weekly</Badge>}>Water plants</Row>
    <Label>Next week</Label>
    <Row className="pv-anim-appear" style={delay(0.4)} badge={<Badge>↻ Weekly</Badge>}>Water plants</Row>
  </>,
  rollover: () => <>
    <Label>Yesterday</Label>
    <Row className="pv-anim-drop">Call the bank</Row>
    <Label>Today</Label>
    <Row>Plan sprint</Row>
    <Row className="pv-anim-appear" style={delay(0.6)}>Call the bank</Row>
  </>,
  'natural-language': () => <>
    <div className="pv-input"><span className="pv-anim-typing">Call mom tomorrow 3pm !1</span></div>
    <div className="pv-chips">
      <Badge tone="pv-blue" className="pv-anim-appear" style={delay(1.4)}>Tomorrow</Badge>
      <Badge tone="pv-blue" className="pv-anim-appear" style={delay(1.6)}>3:00 PM</Badge>
      <Badge tone="pv-red" className="pv-anim-appear" style={delay(1.8)}>High</Badge>
    </div>
  </>,
  focus: () => (
    <div className="pv-center">
      <span className="pv-ring"><span className="pv-anim-ring" /></span>
      <div><strong className="pv-big">24:59</strong><div className="pv-caption">Write report</div></div>
    </div>
  ),
  'daily-review': () => <>
    <Title>🌙 Daily review</Title>
    <div className="pv-meter"><span className="pv-anim-fill" /></div>
    <div className="pv-caption">3 of 4 done</div>
    <Label>What went well?</Label>
    <Line width={70} className="pv-anim-type" />
  </>,
  'weekly-review': () => (
    <div className="pv-bars">{[50, 80, 40, 90, 70, 30, 20].map((height, index) => (
      <span key={index} className="pv-bar-pair">
        <span className="pv-bar pv-anim-rise" style={{ height: `${height}%`, ...delay(index * 0.1) }} />
        <span className="pv-bar pv-bar-done pv-anim-rise" style={{ height: `${height * 0.7}%`, ...delay(index * 0.1 + 0.3) }} />
      </span>
    ))}</div>
  ),
  habits: () => <>{[['📚 Read', 5], ['🏃 Run', 3], ['🧘 Meditate', 6]].map(([name, count], row) => (
    <div className="pv-habit" key={name}>
      <span>{name}</span>
      {Array.from({ length: 7 }, (_, index) => <span key={index} className={`pv-dot${index < (count as number) ? ' pv-anim-dot' : ''}`} style={delay(index * 0.15 + row * 0.2)} />)}
    </div>
  ))}</>,
  mood: () => (
    <div className="pv-stack">
      <div className="pv-scale">{['😞', '🙁', '😐', '🙂', '😄'].map((emoji, index) => <span key={emoji} className={index === 3 ? 'pv-anim-pick' : ''}>{emoji}</span>)}</div>
      <div className="pv-scale pv-energy">{Array.from({ length: 5 }, (_, index) => <span key={index} className={index < 4 ? 'pv-anim-dot' : ''} style={delay(index * 0.15)}>⚡</span>)}</div>
    </div>
  ),
  projects: () => <>
    <Row badge={<Badge tone="pv-blue">#work</Badge>}>Quarterly plan</Row>
    <Row badge={<Badge tone="pv-green">#home</Badge>}>Fix the sink</Row>
    <Row badge={<Badge tone="pv-purple">📁 Thesis</Badge>}>Chapter 3</Row>
  </>,
  priority: () => (
    <div className="pv-reorder">
      <Row className="pv-anim-down">Tidy desk</Row>
      <Row className="pv-anim-down">Read news</Row>
      <Row className="pv-anim-up" badge={<Badge tone="pv-red">!1</Badge>}>Submit grant</Row>
    </div>
  ),
  subtasks: () => <>
    <Row badge={<Badge>2/3</Badge>}>Launch site</Row>
    <div className="pv-indent">
      <Row checked>Write copy</Row>
      <Row checked>Pick domain</Row>
      <Row anim at={0.8}>Deploy</Row>
    </div>
  </>,
  board: () => (
    <div className="pv-board">
      {['To do', 'Doing', 'Done'].map((column) => <div key={column} className="pv-column"><span>{column}</span><span className="pv-card" /></div>)}
      <span className="pv-card pv-card-moving pv-anim-slide">Essay</span>
    </div>
  ),
  templates: () => <>
    <div className="pv-template">📋 Morning routine</div>
    {['Stretch', 'Journal', 'Plan the day'].map((title, index) => <Row key={title} className="pv-anim-appear" style={delay(0.5 + index * 0.25)}>{title}</Row>)}
  </>,
  'rich-text': () => <>
    <Title>Plan</Title>
    <div className="pv-paragraph">Make it <span className="pv-anim-bold">bold</span> <kbd className="pv-key pv-anim-press">⌘B</kbd></div>
    <Row anim at={1.2}>Send the deck</Row>
    <div className="pv-paragraph">• Ship v2</div>
  </>,
  markdown: () => (
    <div className="pv-swap">
      <div className="pv-source pv-anim-out"><div>## Plan</div><div>- [ ] Send the deck</div><div>**bold** and _italic_</div></div>
      <div className="pv-anim-in"><Title>Plan</Title><Row>Send the deck</Row><div className="pv-paragraph"><b>bold</b> and <i>italic</i></div></div>
    </div>
  ),
  latex: () => (
    <div className="pv-swap">
      <div className="pv-source pv-anim-out"><div>{'$E = mc^2$'}</div><div>{'$$\\int_0^1 x\\,dx$$'}</div></div>
      <div className="pv-anim-in pv-math"><div><i>E</i> = <i>mc</i><sup>2</sup></div><div className="pv-math-big">∫<sub>0</sub><sup>1</sup> <i>x</i> d<i>x</i></div></div>
    </div>
  ),
  journal: () => <>
    <Title>What are you grateful for?</Title>
    <Line width={85} className="pv-anim-type" /><Line width={60} className="pv-anim-type" style={delay(0.7)} /><Line width={72} className="pv-anim-type" style={delay(1.4)} />
  </>,
  backlinks: () => <>
    <div className="pv-paragraph">Follow up on <span className="pv-link pv-anim-pulse">@Dec 9</span></div>
    <Label>Linked from</Label>
    <div className="pv-paragraph pv-muted">Dec 2 · “Follow up on…”</div>
    <div className="pv-paragraph pv-muted">Prep slides · “see @Dec 9”</div>
  </>,
  ics: () => (
    <Hours>
      <Event top={4} height={20}>Standup</Event>
      <Event top={30} height={26} className="pv-green pv-anim-appear" style={delay(0.3)}>Team</Event>
      <Event top={62} height={22} className="pv-orange pv-anim-appear" style={delay(0.7)}>Class</Event>
    </Hours>
  ),
  issues: () => <>
    <Row badge={<Badge>GitHub #142</Badge>}>Fix login redirect</Row>
    <Row badge={<Badge>Linear ENG-9</Badge>}>Faster search</Row>
    <Row anim at={1} badge={<Badge>GitHub #150</Badge>}>Update docs</Row>
  </>,
  weather: () => (
    <div className="pv-center">
      <span className="pv-sun pv-anim-spin">☀️</span>
      <div><strong className="pv-big">18°</strong><div className="pv-caption">Sunrise 6:52 · Sunset 16:41</div></div>
    </div>
  ),
  data: () => (
    <div className="pv-center">
      <span className="pv-file">{'{ }'}<span className="pv-arrow pv-anim-bob">↓</span></span>
      <div><strong>planner.json</strong><div className="pv-caption">Backup, restore, Markdown</div></div>
    </div>
  ),
  'ai-plan': () => <>
    <span className="pv-button pv-anim-press">✨ Plan my day</span>
    {[['9:00', 'Deep work on report'], ['11:00', 'Reply to email'], ['14:00', 'Review PRs']].map(([time, title], index) => (
      <div key={title} className="pv-row pv-anim-appear" style={delay(0.6 + index * 0.3)}><Badge tone="pv-blue">{time}</Badge><span className="pv-text">{title}</span></div>
    ))}
  </>,
  'ai-breakdown': () => <>
    <Row badge={<Badge tone="pv-blue" className="pv-anim-press">✨ Break down</Badge>}>Plan the trip</Row>
    <div className="pv-indent">{['Pick dates', 'Book flights', 'Find a hotel'].map((title, index) => <Row key={title} className="pv-anim-appear" style={delay(0.8 + index * 0.25)}>{title}</Row>)}</div>
  </>,
  themes: () => (
    <div className="pv-stack pv-anim-hue">
      <div className="pv-swatches">{Array.from({ length: 5 }, (_, index) => <span key={index} />)}</div>
      <Row checked>Themed checkbox</Row>
      <span className="pv-button">Button</span>
    </div>
  ),
  density: () => <div className="pv-anim-density">{['Comfortable', 'or compact', 'spacing'].map((title) => <Row key={title}>{title}</Row>)}</div>,
}

export function PluginPreview({ plugin }: { plugin: PlannerPlugin }) {
  const Preview = plugin.Preview ?? PREVIEWS[plugin.id]
  return (
    <div className="pv" aria-hidden="true">
      {Preview ? <Preview /> : <div className="pv-emoji">{plugin.emoji}</div>}
    </div>
  )
}
