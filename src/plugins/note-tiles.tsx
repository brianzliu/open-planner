import { DayNoteCollection } from '../notes/DayNoteCollection'
import type { PlannerPlugin } from './types'

export const noteTiles: PlannerPlugin = {
  id: 'note-tiles',
  name: 'Note tiles',
  emoji: '',
  category: 'Notes',
  description: 'Keep multiple notes per day in a grid, with the newest notes first.',
  defaultEnabled: true,
  Preview: () => <>
    <div className="pv-title">Notes</div>
    <div className="pv-row"><span className="pv-text">Meeting notes</span></div>
    <div className="pv-row"><span className="pv-text">Ideas for next week</span></div>
  </>,
  DayNotes: ({ day }) => <DayNoteCollection key={day} day={day} tiled />,
}
