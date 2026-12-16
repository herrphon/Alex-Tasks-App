// @vitest-environment jsdom
import { webcrypto } from 'node:crypto'
import { act, StrictMode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { newRecord, type RecordFile } from './model'
import { editorLocation, locationHash, recordReference } from './navigation'
import { useWorkspaceNavigation } from './use-workspace-navigation'

let root: Root
let navigation: ReturnType<typeof useWorkspaceNavigation>
const task = { ...newRecord('task', 'Synthetic task'), sha: 'original-blob' }
const person = { ...newRecord('person', 'Example Person'), sha: 'person-blob' }
const role = { ...newRecord('role', 'Architecture'), sha: 'role-blob' }
const records = [task, person, role]

function Harness({ records }: { records: RecordFile[] | null }) {
  navigation = useWorkspaceNavigation(records)
  return null
}

async function render(records: RecordFile[] | null) {
  await act(async () => { root.render(<StrictMode><Harness records={records}/></StrictMode>) })
  if (records) await settled(() => expect(navigation.restoring).toBe(false))
}

async function settled(assertion: () => void) {
  await vi.waitFor(async () => {
    // Let native Web Crypto finish, then flush React before checking rendered state.
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) })
    assertion()
  })
}

async function traverse(direction: 'back' | 'forward') {
  await act(async () => {
    await new Promise<void>(resolve => {
      window.addEventListener('popstate', () => resolve(), { once: true })
      window.history[direction]()
    })
  })
  await settled(() => expect(navigation.restoring).toBe(false))
}

beforeEach(() => {
  vi.stubGlobal('crypto', webcrypto)
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  window.history.replaceState(null, '', '/Alex-Tasks-App/?demo=1')
  root = createRoot(document.createElement('div'))
})

afterEach(async () => {
  await act(async () => root.unmount())
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('workspace history integration', () => {
  it('keeps independent sorts through navigation, editor return, history and refresh', async () => {
    await render(records)
    await act(async () => { navigation.navigate('Tasks'); navigation.setSort('priority') })
    await settled(() => expect(window.location.hash).toBe('#tasks?sort=priority'))
    await act(async () => navigation.navigate('Kanban'))
    await settled(() => expect(window.location.hash).toBe('#kanban'))
    expect(navigation.boardSort).toBe('default')
    await act(async () => navigation.setSort('priority'))
    await settled(() => expect(window.location.hash).toBe('#kanban?sort=priority'))
    await act(async () => { navigation.navigate('Tasks'); navigation.open(task) })
    await settled(() => expect(window.location.hash).toContain('#tasks?sort=priority&record='))
    await render([{ ...task, sha: 'saved-blob' }, person, role])
    await act(async () => navigation.close(navigation.editor!))
    await settled(() => expect(window.location.hash).toBe('#tasks?sort=priority'))
    await act(async () => navigation.setSort('default'))
    await settled(() => expect(window.location.hash).toBe('#tasks'))
    await act(async () => navigation.navigate('Kanban'))
    await settled(() => expect(window.location.hash).toBe('#kanban?sort=priority'))
    await traverse('back')
    expect(navigation).toMatchObject({ view: 'Tasks', tasksSort: 'default', boardSort: 'priority' })
    await traverse('forward')
    await act(async () => root.unmount()); root = createRoot(document.createElement('div'))
    await render(records)
    expect(navigation).toMatchObject({ view: 'Kanban', boardSort: 'priority' })
  })
  it('keeps Kanban filters and search across layout changes, saves and editor return', async () => {
    await render(records)
    await act(async () => {
      navigation.navigate('Kanban')
      navigation.setQuery('private search')
      navigation.filter('role', role.meta.id)
      navigation.setBoard({ boardLayout: 'matrix', boardGrouping: 'teams', boardFocus: true })
      navigation.open(task)
    })
    await settled(() => expect(window.location.hash).toContain('record='))
    expect(window.location.hash).not.toContain('private')
    await render([{ ...task, sha: 'saved-blob' }, person, role])
    await act(async () => navigation.close(navigation.editor!))
    expect(navigation).toMatchObject({ view: 'Kanban', query: 'private search', role: role.meta.id, boardLayout: 'matrix', boardGrouping: 'teams', boardFocus: true })
    const roleRef = await recordReference(role.meta.id)
    await settled(() => expect(window.location.hash).toBe(`#kanban?layout=matrix&group=teams&focus=true&role=${roleRef}`))
    await act(async () => navigation.setBoard({ boardLayout: 'swimlanes' }))
    expect(navigation.query).toBe('private search')
    expect(navigation.boardGrouping).toBe('teams')
  })
  it('keeps a deep link intact before connection and resolves it after loading', async () => {
    const hash = `#people?person=${await recordReference(person.meta.id)}`
    window.history.replaceState(null, '', hash)
    await render(null)
    expect(window.location.hash).toBe(hash)
    expect(navigation.restoring).toBe(true)
    await render(records)
    expect(navigation.selectedPerson).toBe(person.meta.id)
    expect(navigation.view).toBe('People')
    expect(window.location.hash).toBe(hash)
  })

  it('pushes navigation, replaces filters and restores Back/Forward including connected records', async () => {
    await render(records)
    const initialLength = window.history.length
    await act(async () => navigation.navigate('Tasks'))
    await settled(() => expect(window.location.hash).toBe('#tasks'))
    await act(async () => navigation.filter('status', 'Waiting'))
    await settled(() => expect(window.location.hash).toBe('#tasks?status=Waiting'))
    expect(window.history.length).toBe(initialLength + 1)
    await act(async () => navigation.open(task))
    await settled(() => expect(window.location.hash).toContain('record='))
    const taskHash = window.location.hash
    await act(async () => navigation.openFromEditor(navigation.editor!, person))
    await settled(() => expect(window.location.hash).not.toBe(taskHash))
    await traverse('back')
    expect(navigation.editor?.record.meta.id).toBe(task.meta.id)
    await traverse('back')
    expect(navigation).toMatchObject({ view: 'Tasks', status: 'Waiting', editor: null })
    await traverse('forward')
    expect(navigation.editor?.record.meta.id).toBe(task.meta.id)
    expect(window.location.hash).toBe(taskHash)
  })

  it('restores the same URL on a fresh mount and returns directly to its filtered workspace', async () => {
    await render(records)
    await act(async () => { navigation.navigate('Tasks', 'Done'); navigation.open(task) })
    await settled(() => expect(window.location.hash).toContain('record='))
    const hash = window.location.hash
    await act(async () => root.unmount())
    root = createRoot(document.createElement('div'))
    await render(records)
    expect(navigation).toMatchObject({ view: 'Tasks', status: 'Done', editor: editorLocation(task) })
    expect(window.location.hash).toBe(hash)
    await act(async () => navigation.close(navigation.editor!))
    await settled(() => expect(window.location.hash).toBe('#tasks?status=Done'))
  })

  it('keeps source SHA and query on refresh, but reads latest data when returning through history', async () => {
    await render(records)
    await act(async () => { navigation.navigate('Tasks'); navigation.open(task); navigation.setQuery('private search') })
    await settled(() => expect(window.location.hash).toContain('record='))
    const changed = { ...task, sha: 'new-remote-blob' }
    await render([changed, person])
    expect(navigation.editor?.record.sha).toBe('original-blob')
    expect(navigation.query).toBe('private search')
    await act(async () => navigation.navigate('Notes'))
    await settled(() => expect(window.location.hash).toBe('#notes'))
    await traverse('back')
    expect(navigation.editor?.record.sha).toBe('new-remote-blob')
    expect(navigation.query).toBe('')
  })

  it('does not let a late save close a different destination', async () => {
    await render(records)
    await act(async () => navigation.open(task))
    const original = navigation.editor!
    await act(async () => navigation.open(person))
    await act(async () => navigation.close(original))
    await settled(() => expect(window.location.hash).toBeTruthy())
    expect(navigation.editor?.record.meta.id).toBe(person.meta.id)
  })

  it('coalesces overlapping hashes without losing push semantics or person return context', async () => {
    await render(records)
    await act(async () => { navigation.navigate('People'); navigation.selectPerson(person.meta.id); navigation.open(task); navigation.filter('role', role.meta.id) })
    await settled(() => expect(window.location.hash).toContain('record='))
    expect(window.location.hash).toBe(await locationHash(navigation))
    await traverse('back')
    expect(navigation.view).toBe('Today')
    await traverse('forward')
    expect(navigation).toMatchObject({ view: 'People', selectedPerson: person.meta.id, role: role.meta.id })
  })

  it('supports direct fragment edits and preserves the destination through disconnect/reconnect', async () => {
    await render(records)
    await act(async () => {
      window.history.pushState(null, '', '#tasks?status=Waiting')
      window.dispatchEvent(new HashChangeEvent('hashchange'))
    })
    await settled(() => expect(navigation.status).toBe('Waiting'))
    await render(null)
    expect(navigation.editor).toBeNull()
    expect(window.location.hash).toBe('#tasks?status=Waiting')
    await render(records)
    expect(navigation).toMatchObject({ view: 'Tasks', status: 'Waiting' })
  })
})
