// @vitest-environment jsdom
import { webcrypto } from 'node:crypto'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { newRecord, type RecordFile } from './model'

const store = vi.hoisted(() => ({ load: vi.fn(), save: vi.fn() }))
vi.mock('./github', async importOriginal => ({
  ...await importOriginal<typeof import('./github')>(),
  readConnection: () => ({ repository: 'example/workspace', branch: 'main', token: '', remember: false }),
  GitHubStore: class { load = store.load; save = store.save },
}))
// Assert the real App's recovery/editor handoff without duplicating editor tests.
vi.mock('./Editor', () => ({ default: ({ initial, initialUnsaved, close }: { initial: RecordFile; initialUnsaved: boolean; close: () => void }) => <div data-editor-sha={initial.sha} data-pending={initialUnsaved}><span>{initial.meta.status}</span><button onClick={close}>Back to workspace</button></div> }))

let root: Root
let container: HTMLDivElement
let task: RecordFile
beforeEach(() => {
  vi.stubGlobal('crypto', webcrypto)
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  window.history.replaceState(null, '', '/#kanban?layout=matrix&group=none')
  container = document.createElement('div'); document.body.append(container)
  root = createRoot(container)
  task = { ...newRecord('task', 'Example task', 'Original notes'), sha: 'original-blob' }
  task.meta.status = 'Open'; task.meta.follow_up = '2026-12-10'; task.meta.due = '2026-12-20'
  task.meta.custom = { preserved: true }; task.meta.jira_seen = { 'DEMO-1': 'reviewed-version' }
  store.load.mockResolvedValue({ records: [task], warnings: [], commit: 'commit', loadedAt: new Date().toISOString() })
  store.save.mockImplementation(async (record: RecordFile) => ({ ...record, sha: 'saved-blob' }))
})
afterEach(async () => {
  await act(async () => root.unmount())
  container.remove(); vi.clearAllMocks(); vi.unstubAllGlobals()
})
async function render() {
  await act(async () => root.render(<App/>))
  await vi.waitFor(async () => {
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) })
    expect(container.querySelector('.kb-matrix')).not.toBeNull()
  })
}
function button(label: string) { return container.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)! }
async function switchView(value: string) {
  await act(async () => container.querySelector<HTMLButtonElement>(`[role="tab"][id$="trigger-${value}"]`)!.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 })))
}

describe('saved Kanban interactions', () => {
  it('shows priority and size in both layouts and retains priority ordering across a status save', async () => {
    task.meta.priority = 'Low'; task.meta.size = 'XL'
    const critical = { ...newRecord('task', 'Z critical'), sha: 'critical-blob' }
    critical.meta.priority = 'Critical'; critical.meta.size = 'S'; critical.meta.status = 'Open'
    store.load.mockResolvedValue({ records: [task, critical], warnings: [], commit: 'commit', loadedAt: new Date().toISOString() })
    window.history.replaceState(null, '', '/#kanban?layout=matrix&group=none&sort=priority')
    await render()
    expect([...container.querySelectorAll('.kb-matrix-task .task-assessment')].map(el => el.querySelector('[role="img"]')?.getAttribute('aria-label'))).toEqual(['Priority: Critical', 'Priority: Low'])
    expect(container.querySelector('[aria-label="Size: XL"]')).not.toBeNull()
    await act(async () => button('Move Example task to Waiting').click())
    expect(store.save.mock.calls[0][0].meta).toMatchObject({ priority: 'Low', size: 'XL', status: 'Waiting' })
    await switchView('swimlanes')
    expect(container.querySelector('.kb-task [aria-label="Priority: Critical"]')).not.toBeNull()
    expect(container.querySelector('.kb-task [aria-label="Size: S"]')).not.toBeNull()
    expect(window.location.hash).toContain('sort=priority')
  })
  it('saves status with the original SHA and metadata, then uses the returned SHA for the next edit', async () => {
    await render()
    expect([...container.querySelectorAll('.nav-link')].slice(0, 4).map(node => node.textContent)).toEqual(['Today', 'Inbox', 'Kanban', 'Tasks'])
    await act(async () => button('Move Example task to Waiting').click())
    expect(store.save).toHaveBeenCalledWith({ ...task, meta: { ...task.meta, status: 'Waiting' } })
    expect(button('Move Example task to Waiting').getAttribute('aria-pressed')).toBe('true')
    expect(container.textContent).toContain('Saved to GitHub')
    await switchView('swimlanes')
    expect(container.querySelector('.kb-swimlanes')).not.toBeNull()
    expect(window.location.hash).toBe('#kanban?group=none')
    await act(async () => button('Add to Focus: Example task').click())
    expect(store.save.mock.calls[1][0]).toEqual({ ...task, sha: 'saved-blob', meta: { ...task.meta, status: 'Waiting', focus: true } })
    await switchView('matrix')
    expect(button('Move Example task to Waiting').getAttribute('aria-pressed')).toBe('true')
    expect(button('Remove from Focus: Example task').getAttribute('aria-pressed')).toBe('true')
  })

  it('disables mutations while saving and does not change displayed status before confirmation', async () => {
    let resolve!: (record: RecordFile) => void
    store.save.mockImplementation(() => new Promise<RecordFile>(done => { resolve = done }))
    await render()
    await act(async () => button('Move Example task to Done').click())
    expect(button('Move Example task to Open').getAttribute('aria-pressed')).toBe('true')
    expect(button('Move Example task to Waiting').disabled).toBe(true)
    expect(button('Add to Focus: Example task').disabled).toBe(true)
    await act(async () => button('Move Example task to Waiting').click())
    expect(store.save).toHaveBeenCalledOnce()
    await act(async () => resolve({ ...task, sha: 'confirmed-blob', meta: { ...task.meta, status: 'Done' } }))
    expect(button('Move Example task to Done').getAttribute('aria-pressed')).toBe('true')
    expect(button('Move Example task to Waiting').disabled).toBe(false)
  })

  it('preserves a rejected change as an editor draft with the stale SHA and unchanged board snapshot', async () => {
    store.save.mockRejectedValue(new Error('Changed remotely. Refresh and compare.'))
    await render()
    await act(async () => button('Move Example task to Done').click())
    await vi.waitFor(() => expect(container.querySelector('[data-editor-sha="original-blob"]')).not.toBeNull())
    expect(container.querySelector('[data-pending="true"]')?.textContent).toContain('Done')
    await act(async () => container.querySelector<HTMLButtonElement>('[data-editor-sha] button')!.click())
    expect(button('Move Example task to Open').getAttribute('aria-pressed')).toBe('true')
    expect(container.textContent).toContain('Changed remotely')
    expect(window.location.hash).toBe('#kanban?layout=matrix&group=none')
    expect(store.save).toHaveBeenCalledOnce()
  })

  it('ignores external drops and changes only status for a board drag', async () => {
    await render(); await switchView('swimlanes')
    const cell = container.querySelector('[aria-label="All tasks: Waiting"]')!
    const data = new Map<string, string>()
    const transfer = { setData: (type: string, value: string) => data.set(type, value), getData: (type: string) => data.get(type) ?? '' }
    const drag = (element: Element, type: string) => { const event = new Event(type, { bubbles: true, cancelable: true }); Object.defineProperty(event, 'dataTransfer', { value: transfer }); element.dispatchEvent(event) }
    data.set('application/x-alex-task', task.meta.id)
    await act(async () => drag(cell, 'drop'))
    expect(store.save).not.toHaveBeenCalled()
    await act(async () => drag(container.querySelector('.kb-task')!, 'dragstart'))
    await act(async () => drag(cell, 'drop'))
    expect(store.save).toHaveBeenCalledWith({ ...task, meta: { ...task.meta, status: 'Waiting' } })
  })
})
