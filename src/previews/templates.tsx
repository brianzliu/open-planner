import type { CSSProperties, FC, ReactNode } from 'react'
import { ArrowUp, Sparkles } from 'lucide-react'
import './previews.css'

/*
 * Animated scenes for the templates in Settings and setup. Each one shows the template's plugins
 * working together on a small mock-up of the planner, drawn with the same `pv-` pieces as the plugin previews.
 */

const delay = (seconds: number): CSSProperties => ({ animationDelay: `${seconds}s` })

function Row({ children, anim, at = 0, badge, className = '', style }: {
  children: ReactNode; anim?: boolean; at?: number; badge?: ReactNode; className?: string; style?: CSSProperties
}) {
  return (
    <div className={`pv-row ${className}`} style={style}>
      <span className={`pv-box${anim ? ' pv-anim-check' : ''}`} style={anim ? delay(at) : undefined} />
      <span className={`pv-text${anim ? ' pv-anim-strike' : ''}`} style={anim ? delay(at) : undefined}>{children}</span>
      {badge}
    </div>
  )
}

const Badge = ({ children, tone = '', className = '', style }: { children: ReactNode; tone?: string; className?: string; style?: CSSProperties }) =>
  <span className={`pv-badge ${tone} ${className}`} style={style}>{children}</span>
const Line = ({ width, at = 0 }: { width: number; at?: number }) => <span className="pv-line pv-anim-type" style={{ width: `${width}%`, ...delay(at) }} />

function Week({ labels, children }: { labels: string[]; children: ReactNode }) {
  return <div className="pv-week" style={{ '--cols': labels.length } as CSSProperties}>{labels.map((label, index) => <span key={index} className="pv-week-day">{label}</span>)}{children}</div>
}

function Hours({ children }: { children: ReactNode }) {
  return <div className="pv-hours">{['9', '10', '11', '12', '1'].map((hour) => <span key={hour}>{hour}</span>)}<div className="pv-hours-track">{children}</div></div>
}

const Event = ({ top, height, children, className = '', style }: { top: number; height: number; children?: ReactNode; className?: string; style?: CSSProperties }) =>
  <div className={`pv-event ${className}`} style={{ top: `${top}%`, height: `${height}%`, ...style }}>{children}</div>

export const TEMPLATE_PREVIEWS: Record<string, FC> = {
  // A day page with notes, beside the week it belongs to.
  simple: () => (
    <div className="pv-tpl-split">
      <div>
        <div className="pv-title">Today</div>
        <Row anim at={0.5}>Reply to Sam</Row>
        <Row>Buy groceries</Row>
        <div className="pv-label">Notes</div>
        <Line width={86} /><Line width={60} at={0.7} />
      </div>
      <Week labels={['M', 'T', 'W']}>
        <span className="pv-chip" style={{ gridColumn: 1, gridRow: 2 }}>Gym</span>
        <span className="pv-chip pv-anim-hop-1" style={{ gridColumn: 2, gridRow: 2 }}>Sam</span>
        <span className="pv-chip" style={{ gridColumn: 3, gridRow: 3 }}>Call</span>
      </Week>
    </div>
  ),
  // Sized to-dos fly onto the calendar around meetings, inside a focus block.
  'time-blocker': () => (
    <div className="pv-tpl-split pv-tpl-narrow">
      <div className="pv-tpl-queue">
        {[['Report', '2h'], ['Email', '30m'], ['Slides', '1h']].map(([title, size], index) => (
          <div key={title} className="pv-row pv-anim-fly" style={delay(index * 0.45)}><span className="pv-box" /><span className="pv-text">{title}</span><Badge>{size}</Badge></div>
        ))}
      </div>
      <Hours>
        <Event top={0} height={17} className="pv-event-gray">Standup</Event>
        <Event top={20} height={74} className="pv-block" />
        <Event top={22} height={30} className="pv-anim-land pv-inset" style={delay(0)}>Report</Event>
        <Event top={55} height={13} className="pv-anim-land pv-inset" style={delay(0.45)}>Email</Event>
        <Event top={71} height={20} className="pv-anim-land pv-inset" style={delay(0.9)}>Slides</Event>
      </Hours>
    </div>
  ),
  // A multi-day stretch toward a deadline, prioritized to-dos, and math in notes.
  student: () => <>
    <Week labels={['Mon', 'Tue', 'Wed', 'Thu', 'Fri']}>
      <span className="pv-span pv-anim-grow" style={{ gridColumn: '1 / span 4', gridRow: 2 }}>Midterm prep</span>
      <span className="pv-chip pv-chip-due" style={{ gridColumn: 5, gridRow: 2 }}>Exam</span>
    </Week>
    <div className="pv-tpl-split pv-tpl-even">
      <div>
        <Row anim at={0.9} badge={<Badge tone="pv-red">Due Fri</Badge>}>Problem set 4</Row>
        <Row badge={<Badge>1h</Badge>}>Read ch. 5</Row>
      </div>
      <div className="pv-swap pv-tpl-math">
        <div className="pv-source pv-anim-out">{'$\\int_0^1 x^2\\,dx$'}</div>
        <div className="pv-anim-in pv-math">∫<sub>0</sub><sup>1</sup> <i>x</i><sup>2</sup> d<i>x</i></div>
      </div>
    </div>
  </>,
  // A prompt to write to, then habits and mood filling in.
  journal: () => <>
    <div className="pv-title pv-tpl-prompt">What went well today?</div>
    <Line width={90} /><Line width={64} at={0.6} />
    <div className="pv-tpl-split pv-tpl-even pv-tpl-gap">
      <div>
        {[['Read', 5], ['Run', 3]].map(([name, count], row) => (
          <div className="pv-habit pv-tpl-habit" key={name}>
            <span>{name}</span>
            {Array.from({ length: 7 }, (_, index) => <span key={index} className={`pv-dot${index < (count as number) ? ' pv-anim-dot' : ''}`} style={delay(1 + index * 0.12 + row * 0.2)} />)}
          </div>
        ))}
      </div>
      <div>
        <div className="pv-label">Mood</div>
        <div className="pv-tpl-mood">{Array.from({ length: 5 }, (_, index) => <span key={index} className={index === 3 ? 'pv-anim-pick-dot' : ''} style={delay(1.4)} />)}</div>
      </div>
    </div>
  </>,
  // Tagged work moving across a board.
  projects: () => <>
    <div className="pv-chips pv-tpl-tags">
      <Badge tone="pv-blue">#work</Badge><Badge tone="pv-green">#home</Badge><Badge tone="pv-purple">Thesis</Badge><Badge>GitHub #142</Badge>
    </div>
    <div className="pv-board pv-tpl-board">
      {['To do', 'Doing', 'Done'].map((column, index) => <div key={column} className="pv-column"><span>{column}</span>{index !== 1 && <span className="pv-card" />}</div>)}
      <span className="pv-card pv-card-moving pv-anim-slide">Chapter 3</span>
    </div>
  </>,
  // A question about the week, answered from your notes.
  ai: () => (
    <div className="pv-tpl-chat">
      <div className="pv-tpl-bubble pv-anim-appear">What’s due this week?</div>
      <div className="pv-tpl-answer">
        <Sparkles size={11} className="pv-tpl-spark" />
        <div><Line width={92} at={1} /><Line width={70} at={1.4} /></div>
      </div>
      <div className="pv-tpl-source pv-anim-appear" style={delay(2)}>From Dec 3 · Dec 4</div>
      <div className="pv-tpl-composer"><span>Ask anything</span><span className="pv-tpl-send"><ArrowUp size={10} strokeWidth={2.5} /></span></div>
    </div>
  ),
}

export function TemplatePreview({ id }: { id: string }) {
  const Preview = TEMPLATE_PREVIEWS[id]
  return <div className="pv pv-tpl" aria-hidden="true">{Preview && <Preview />}</div>
}
