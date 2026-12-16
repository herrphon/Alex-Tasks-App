import { describe, expect, it } from 'vitest'
import { convertRecord, newRecord, pathFor } from './model'
import { editorLocation, locationHash, recordReference, resolveLocation, views, workspaceLocation } from './navigation'

const task = { ...newRecord('task', 'Synthetic task', 'Private example body'), sha: 'original-blob' }
task.meta.id = 'task-readable-example'; task.path = pathFor(task.meta)
const person = { ...newRecord('person', 'Example Person'), sha: 'person-blob' }
const team = { ...newRecord('team', 'Example Team'), sha: 'team-blob' }
const role = { ...newRecord('role', 'Architecture'), sha: 'role-blob' }
const records = [task, person, team, role]

describe('portable workspace locations', () => {
  it('round-trips priority sorting for Tasks and Kanban, ignoring unknown and unsupported sorts', async () => {
    for (const view of ['Tasks', 'Kanban'] as const) {
      const key = view === 'Tasks' ? 'tasksSort' : 'boardSort'
      const state = { ...workspaceLocation(view), [key]: 'priority' as const, editor: editorLocation(task) }
      const hash = await locationHash(state)
      expect(hash).toContain('sort=priority')
      expect(await resolveLocation(hash, records)).toEqual(state)
      expect((await resolveLocation(`#${view.toLowerCase()}?sort=unexpected`, records))[key]).toBe('default')
    }
    const state = { ...workspaceLocation('Notes'), tasksSort: 'priority' as const, boardSort: 'priority' as const }
    expect(await locationHash(state)).toBe('#notes')
    expect(await resolveLocation('#notes?sort=priority', records)).toEqual(workspaceLocation('Notes'))
  })
  it('restores Kanban layout, grouping and focus with an opaque editor return context', async () => {
    const state = { ...workspaceLocation('Kanban'), boardLayout: 'matrix' as const, boardGrouping: 'people' as const, boardFocus: true, team: team.meta.id, query: 'private search', editor: editorLocation(task) }
    const hash = await locationHash(state)
    expect(hash).toMatch(/^#kanban\?layout=matrix&group=people&focus=true&team=[a-f0-9]{64}&record=[a-f0-9]{64}$/)
    expect(await resolveLocation(hash, records)).toEqual({ ...state, query: '' })
    expect(await resolveLocation('#kanban?layout=unknown&group=unknown&focus=no', records)).toEqual(workspaceLocation('Kanban'))
    expect(await locationHash({ ...state, view: 'Today', editor: null })).toBe('#today')
  })
  it.each(views)('restores the %s section', async view => {
    expect(await resolveLocation(await locationHash(workspaceLocation(view)), records)).toEqual(workspaceLocation(view))
  })

  it('restores a record and its filtered return context without exposing source text or IDs', async () => {
    const state = { ...workspaceLocation('Tasks'), status: 'Waiting', role: role.meta.id, team: team.meta.id, query: 'private search', editor: editorLocation(task) }
    const hash = await locationHash(state)
    expect(hash).toMatch(/^#tasks\?status=Waiting&role=[a-f0-9]{64}&team=[a-f0-9]{64}&record=[a-f0-9]{64}$/)
    for (const value of [task.meta.id, task.meta.title, task.body, task.path, task.sha, team.meta.id, role.meta.id, state.query]) expect(hash).not.toContain(value)
    expect(await resolveLocation(hash, records)).toEqual({ ...state, query: '' })
  })

  it('restores person selection underneath a connected record editor', async () => {
    const state = { ...workspaceLocation('People'), selectedPerson: person.meta.id, team: team.meta.id, editor: editorLocation(task) }
    expect(await resolveLocation(await locationHash(state), records)).toEqual(state)
  })

  it('restores note filters and archived record links independently from task filters', async () => {
    const note = { ...newRecord('note', 'Archived reference'), sha: 'note-blob' }
    note.meta.note_status = 'Archived'
    const state = { ...workspaceLocation('Notes'), status: 'Archived', editor: editorLocation(note) }
    expect(await resolveLocation(await locationHash(state), [note])).toEqual(state)
    expect((await resolveLocation('#notes?status=Waiting', [note])).status).toBe('Active')
    expect((await resolveLocation('#tasks?status=Archived', [note])).status).toBe('Active')
  })

  it('uses the current kind and immutable ID for context-free links after conversion', async () => {
    const hash = `#?record=${await recordReference(task.meta.id)}`
    const converted = { ...convertRecord(task, 'note'), sha: 'converted-blob' }
    const state = await resolveLocation(hash, [converted])
    expect(state.view).toBe('Notes')
    expect(state.editor?.record).toEqual(converted)
    const contextual = await resolveLocation(`#tasks?record=${await recordReference(task.meta.id)}`, [converted])
    expect(contextual.view).toBe('Tasks')
  })

  it('falls back explicitly for missing records, people and team filters', async () => {
    const state = await resolveLocation('#people?record=missing&person=missing&team=missing', records)
    expect(state).toMatchObject({ view: 'People', editor: null, selectedPerson: '', team: 'All teams' })
    expect(state.message).toContain('linked record is unavailable')
    expect(state.message).toContain('linked person is unavailable')
    expect(state.message).toContain('linked team filter is unavailable')
  })

  it('validates reference types and ignores unsupported filter values and parameters', async () => {
    const taskRef = await recordReference(task.meta.id)
    const state = await resolveLocation(`#people?person=${taskRef}&team=${taskRef}&role=secret&token=secret&query=secret`, records)
    expect(state).toMatchObject({ selectedPerson: '', team: 'All teams', role: 'All roles', query: '' })
    const hash = await locationHash(state)
    expect(hash).toBe('#people')
    expect((await resolveLocation('#tasks?status=unknown', records)).status).toBe('Active')
  })

  it('opens Today for bare and unknown sections, including malformed fragments', async () => {
    expect(await resolveLocation('', records)).toEqual(workspaceLocation())
    for (const hash of ['#retired', '#%E0%A4%A', '#tasks/extra']) {
      const state = await resolveLocation(hash, records)
      expect(state.view).toBe('Today')
      expect(state.message).toContain('section is unavailable')
    }
  })

  it('omits unsupported filters, transient editor state and unsaved captures', async () => {
    const state = { ...workspaceLocation('Today'), role: role.meta.id, status: 'Done', team: team.meta.id, selectedPerson: person.meta.id, editor: editorLocation(newRecord()) }
    expect(await locationHash(state)).toBe('#today')
    expect(await locationHash({ ...state, view: 'Teams' })).toBe(`#teams?role=${await recordReference(role.meta.id)}`)
  })

  it('finds the same reference independently of record ordering, title or path', async () => {
    const hash = await locationHash({ ...workspaceLocation('Inbox'), editor: editorLocation(task) })
    const changed = { ...task, meta: { ...task.meta, title: 'Renamed' } }
    expect((await resolveLocation(hash, [team, person, changed])).editor?.record).toEqual(changed)
  })
})
