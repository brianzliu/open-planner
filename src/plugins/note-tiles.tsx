import { DayNoteCollection } from '../notes/DayNoteCollection'
import type { PlannerPlugin } from './types'

export const noteTiles: PlannerPlugin = {
  id: 'note-tiles',
  name: 'Note sections',
  emoji: '',
  category: 'Notes',
  description: 'Keep as many notes per day as you like, as collapsible sections with the newest first.',
  defaultEnabled: true,
  Preview: () => <>
    <div className="pv-title">Notes</div>
    <div className="pv-row"><span className="pv-text">▾ Meeting notes</span></div>
    <span className="pv-line" style={{ width: "80%" }} /><span className="pv-line" style={{ width: "55%" }} />
    <div className="pv-row"><span className="pv-text">▸ Ideas for next week</span></div>
    <div className="pv-row"><span className="pv-text">▸ Reading list</span></div>
  </>,
  DayNotes: ({ day }) => <DayNoteCollection key={day} day={day} tiled />,
}
