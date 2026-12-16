import { noteStatuses, statuses, type Kind, type RecordFile, type TaskSort } from './model'
import { boardGroups, boardLayouts, type BoardGrouping, type BoardLayout } from './kanban'

export const views = ['Today', 'Inbox', 'Kanban', 'Tasks', 'Notes', 'People', 'Teams', 'Topics', 'Roles'] as const
export type View = typeof views[number]
export type EditorLocation = { record: RecordFile; isNew: boolean; key: string; pending?: boolean }
export type WorkspaceLocation = {
  view: View
  status: string
  role: string
  team: string
  selectedPerson: string
  editor: EditorLocation | null
  query: string
  message: string
  boardLayout: BoardLayout
  boardGrouping: BoardGrouping
  boardFocus: boolean
  tasksSort: TaskSort
  boardSort: TaskSort
}

export function workspaceLocation(view: View = 'Today'): WorkspaceLocation {
  return { view, status: 'Active', role: 'All roles', team: 'All teams', selectedPerson: '', editor: null, query: '', message: '', boardLayout: 'swimlanes', boardGrouping: 'roles', boardFocus: false, tasksSort: 'default', boardSort: 'default' }
}

export function editorLocation(record: RecordFile, pending = false): EditorLocation {
  return { record, isNew: !record.sha, key: `${record.meta.id}:${record.path}`, pending }
}

// Legacy IDs can contain names. Hash every ID, including team filters, rather than
// putting IDs, file paths or titles in browser history. This is not authorization.
export async function recordReference(id: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`alex-tasks:location:v1:${id}`))
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
}

export async function locationHash(state: WorkspaceLocation): Promise<string> {
  const params = new URLSearchParams()
  if (state.view === 'Kanban') {
    if (state.boardLayout !== 'swimlanes') params.set('layout', state.boardLayout)
    if (state.boardGrouping !== 'roles') params.set('group', state.boardGrouping)
    if (state.boardFocus) params.set('focus', 'true')
  }
  if (['Tasks', 'Notes'].includes(state.view) && state.status !== 'Active') params.set('status', state.status)
  if (state.view === 'Tasks' && state.tasksSort === 'priority' || state.view === 'Kanban' && state.boardSort === 'priority') params.set('sort', 'priority')
  if (!['Today', 'Roles'].includes(state.view) && state.role !== 'All roles') params.set('role', await recordReference(state.role))
  if (!['Today', 'Teams', 'Roles'].includes(state.view) && state.team !== 'All teams') params.set('team', await recordReference(state.team))
  if (state.view === 'People' && state.selectedPerson) params.set('person', await recordReference(state.selectedPerson))
  // Unsaved captures have no portable destination. Keep their workspace URL.
  if (state.editor && !state.editor.isNew) params.set('record', await recordReference(state.editor.record.meta.id))
  return `#${state.view.toLowerCase()}${params.size ? `?${params}` : ''}`
}

const naturalView: Record<Kind, View> = { task: 'Tasks', note: 'Notes', person: 'People', team: 'Teams', topic: 'Topics', role: 'Roles' }

/** Resolve only after loading the connected workspace, never against a partial list. */
export async function resolveLocation(hash: string, records: RecordFile[]): Promise<WorkspaceLocation> {
  const [section, search = ''] = hash.replace(/^#/, '').split('?')
  const view = views.find(view => view.toLowerCase() === section)
  const state = workspaceLocation(view)
  if (section && !view) {
    state.message = 'This section is unavailable. Showing Today.'
    return state
  }
  const params = new URLSearchParams(search)
  if (state.view === 'Kanban') {
    state.boardLayout = boardLayouts.find(value => value === params.get('layout')) ?? 'swimlanes'
    state.boardGrouping = boardGroups.find(value => value === params.get('group')) ?? 'roles'
    state.boardFocus = params.get('focus') === 'true'
  }
  const messages: string[] = []
  const references = new Map(await Promise.all(records.map(async record => [await recordReference(record.meta.id), record] as const)))
  const record = references.get(params.get('record') ?? '')
  if (!section && record) state.view = naturalView[record.meta.kind]
  if (params.get('sort') === 'priority') {
    if (state.view === 'Tasks') state.tasksSort = 'priority'
    if (state.view === 'Kanban') state.boardSort = 'priority'
  }
  const status = params.get('status')
  const role = params.get('role')
  if (state.view === 'Tasks' && status && ['Active', 'All statuses', ...statuses].includes(status)) state.status = status
  if (state.view === 'Notes' && status && ['Active', 'All statuses', ...noteStatuses].includes(status)) state.status = status
  if (!['Today', 'Roles'].includes(state.view) && role) {
    const match = references.get(role)
    if (match?.meta.kind === 'role') state.role = match.meta.id
    else messages.push('The linked role filter is unavailable. Showing all roles.')
  }
  if (!['Today', 'Teams', 'Roles'].includes(state.view) && params.has('team')) {
    const team = references.get(params.get('team')!)
    if (team?.meta.kind === 'team') state.team = team.meta.id
    else messages.push('The linked team filter is unavailable. Showing all teams.')
  }
  if (state.view === 'People' && params.has('person')) {
    const person = references.get(params.get('person')!)
    if (person?.meta.kind === 'person') state.selectedPerson = person.meta.id
    else messages.push('The linked person is unavailable in this workspace.')
  }
  if (params.has('record')) {
    if (record) state.editor = editorLocation(record)
    else messages.push('The linked record is unavailable in this workspace. It may have been deleted, or you may be connected to a different repository or branch.')
  }
  state.message = messages.join(' ')
  return state
}
