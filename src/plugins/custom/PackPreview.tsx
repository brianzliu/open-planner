import { useState } from 'react'
import { ListPlus } from 'lucide-react'
import { dayKey } from '../../model'
import { badgesFor, visibleCards } from './compile'
import { expandText, type PluginPack } from './pack'

const SAMPLES = ['Call the dentist', 'Gym after work', 'Write the report']

/**
 * A small, self-contained picture of what a plugin file adds to the planner, drawn from the same
 * helpers the real plugin uses. It reads and writes nothing, so it is safe in the editor and on the website.
 */
export function PackPreview({ pack, day = dayKey(new Date()) }: { pack: PluginPack; day?: string }) {
  const [added, setAdded] = useState<string[]>([])
  const cards = visibleCards(pack.cards, day)
  const unmatched = pack.badges.filter((badge) => !SAMPLES.some((title) => badgesFor([badge], { title }).length)).slice(0, 3)
  const routineTodos = pack.routines.filter((routine) => added.includes(routine.name)).flatMap((routine) => routine.todos.slice(0, 3))
  const todos = [...SAMPLES, ...unmatched.map((badge) => `Your “${badge.match}” to-do`), ...routineTodos]
  const commands = pack.snippets.slice(0, 4)

  return (
    <div className="pk" aria-label={`Preview of ${pack.name}`}>
      <div className="pk-title">{expandText('{{weekday}}', day)}</div>
      {cards.map((card, index) => (
        <div className="callout" key={index} data-added="true">
          <span aria-hidden="true">{pack.emoji}</span>
          <div>{card.title && <strong>{card.title}</strong>}<p>{card.text}</p></div>
        </div>
      ))}
      {pack.routines.length > 0 && (
        <div className="pk-actions" data-added="true">
          {pack.routines.slice(0, 3).map((routine) => {
            const done = added.includes(routine.name)
            return (
              <button type="button" key={routine.name} className="pk-button" disabled={done}
                onClick={() => setAdded((previous) => [...previous, routine.name])}>
                <ListPlus size={13} aria-hidden="true" /> {done ? `${routine.emoji ?? ''} ${routine.name} added`.trim() : `Add ${routine.emoji ? `${routine.emoji} ` : ''}${routine.name}`}
              </button>
            )
          })}
        </div>
      )}
      <ul className="pk-todos">
        {todos.map((title, index) => (
          <li key={`${title}-${index}`}>
            <span className="pk-box" aria-hidden="true" />
            <span>{title}</span>
            {badgesFor(pack.badges, { title }).map((badge, position) => <span key={position} className="badge" data-added="true" title={badge.label ?? badge.match}>{badge.badge}</span>)}
          </li>
        ))}
      </ul>
      {commands.length > 0 && (
        <div className="pk-menu" role="presentation" data-added="true">
          <span className="pk-menu-head">Type <kbd>/</kbd> in a note</span>
          {commands.map((command) => <span className="pk-menu-item" key={command.label}><strong>{command.label}</strong>{command.hint && <small>{command.hint}</small>}</span>)}
        </div>
      )}
    </div>
  )
}
