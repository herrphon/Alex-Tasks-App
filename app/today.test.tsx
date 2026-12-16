// @vitest-environment jsdom
import { webcrypto } from 'node:crypto'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { demoStore } from './demo'
import { addDays, localDate, newRecord, type RecordFile, type Snapshot } from './model'

const store = vi.hoisted(() => ({ load: vi.fn(), save: vi.fn() }))
vi.mock('./github', async importOriginal => ({
  ...await importOriginal<typeof import('./github')>(),
  readConnection: () => ({ repository: 'example/workspace', branch: 'main', token: '', remember: false }),
  GitHubStore: class { load = store.load; save = store.save },
}))

let root: Root
let container: HTMLDivElement
let snapshot: Snapshot
const today = localDate()

beforeEach(async () => {
  vi.stubGlobal('crypto', webcrypto)
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  window.history.replaceState(null, '', '/#today')
  container = document.createElement('div')
  root = createRoot(container)
  snapshot = await demoStore().load()
  store.load.mockImplementation(async () => snapshot)
  store.save.mockImplementation(async (record: RecordFile) => record)
})

afterEach(async () => {
  await act(async () => root.unmount())
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

function section(title: string) {
  return [...container.querySelectorAll('[role="region"]')].find(region => region.querySelector('h2')?.textContent === title)
}

function updatedTask(title: string) {
  const task = newRecord('task', title)
  task.meta.links = ['https://jira.example.test/browse/DEMO-1']
  return task
}

async function render(records: RecordFile[]) {
  snapshot.records = records
  await act(async () => root.render(<App/>))
  await vi.waitFor(async () => {
    // URL restoration hashes record IDs with native Web Crypto, outside React's act queue.
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) })
    expect(container.querySelector('.page-heading h1')).not.toBeNull()
  })
}

describe('Today presentation', () => {
  it('shows task assessments in Today and task lists, sorts Tasks from the URL and hides retained note values', async () => {
    const high = newRecord('task', 'High importance'); high.meta.priority = 'High'; high.meta.size = 'L'; high.meta.focus = true
    const critical = newRecord('task', 'Critical importance'); critical.meta.priority = 'Critical'; critical.meta.size = 'S'
    const unassessed = newRecord('task', 'Unassessed')
    const note = newRecord('note', 'Retained note'); note.meta.priority = 'Critical'; note.meta.size = 'XL'
    await render([high, critical, unassessed, note])
    expect(section('Focus')?.querySelector('[aria-label="Priority: High"]')).not.toBeNull()
    expect(section('Focus')?.querySelector('[aria-label="Size: L"]')).not.toBeNull()
    expect(section('Inbox')?.querySelector('[aria-label="Priority: Critical"]')).not.toBeNull()
    expect(container.querySelector('[aria-label="Size: XL"]')).toBeNull()
    await act(async () => {
      window.history.pushState(null, '', '#tasks?sort=priority')
      window.dispatchEvent(new HashChangeEvent('hashchange'))
    })
    await vi.waitFor(async () => {
      await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)) })
      expect([...container.querySelectorAll('.task-title')].map(el => el.textContent)).toEqual(['Critical importance', 'High importance', 'Unassessed'])
    })
    expect(container.querySelector('[aria-label="Sort tasks"]')?.textContent).toContain('Priority: highest first')
  })
  it('keeps draft notes in Inbox and archived notes searchable outside the current Notes list', async () => {
    const draft = newRecord('note', 'Draft reference')
    const filed = newRecord('note', 'Filed reference'); filed.meta.note_status = 'Filed'
    const archived = newRecord('note', 'Archived reference'); archived.meta.note_status = 'Archived'
    // Task-only settings retained after conversion must not leak into note presentation.
    filed.meta.status = 'Done'; filed.meta.due = today; filed.meta.next_action = 'Retained task action'
    await render([draft, filed, archived])
    expect(section('Inbox')?.textContent).toContain(draft.meta.title)
    expect(section('Inbox')?.textContent).not.toContain(filed.meta.title)
    expect(section('Inbox')?.textContent).not.toContain(archived.meta.title)
    await act(async () => [...container.querySelectorAll<HTMLButtonElement>('.nav-link')].find(button => button.textContent === 'Notes')!.click())
    const titles = () => [...container.querySelectorAll('.task-title')].map(element => element.textContent)
    expect(titles().sort()).toEqual([draft.meta.title, filed.meta.title].sort())
    expect(container.querySelector('.task-row.completed')).toBeNull()
    expect(container.querySelector('.date-tag')).toBeNull()
    expect(container.textContent).not.toContain('Retained task action')
    const search = container.querySelector<HTMLInputElement>('input[aria-label="Search workspace"]')!
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(search, 'Archived')
      search.dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect(titles()).toEqual([archived.meta.title])
    expect(container.querySelector('.row-labels')?.textContent).toBe('Archived')
  })

  it('opens the Archived filter without including current notes', async () => {
    window.history.replaceState(null, '', '/#notes?status=Archived')
    const archived = newRecord('note', 'Old reference'); archived.meta.note_status = 'Archived'
    await render([newRecord('note', 'Current draft'), archived])
    expect([...container.querySelectorAll('.task-title')].map(element => element.textContent)).toEqual([archived.meta.title])
  })

  it('renders each task once with its signals, separate counts, and a filled Inbox preview', async () => {
    const focus = updatedTask('Focused overlap')
    focus.meta.focus = true; focus.meta.follow_up = addDays(today, -2); focus.meta.due = addDays(today, -1)
    const followUp = updatedTask('Follow-up overlap')
    followUp.meta.follow_up = today; followUp.meta.due = today
    const due = updatedTask('Deadline overlap'); due.meta.due = today
    const jira = updatedTask('Update only')
    const inbox = Array.from({ length: 6 }, (_, index) => {
      const record = newRecord(index % 2 ? 'note' : 'task', `Inbox capture ${index}`)
      record.meta.created_at = `${addDays(today, -index - 1)}T12:00:00.000Z`
      return record
    })
    inbox[0].meta.follow_up = addDays(today, 3); inbox[0].meta.due = addDays(today, 10)
    const closed = newRecord('task', 'Closed task'); closed.meta.status = 'Done'; closed.meta.focus = true
    await render([focus, followUp, due, jira, ...inbox, closed])

    expect([...container.querySelectorAll('h2')].map(h => h.textContent)).toEqual(['Focus', 'Follow-ups', 'Due Soon', 'Jira Updates', 'Inbox', 'Recently closed'])
    for (const [title, record] of [['Focus', focus], ['Follow-ups', followUp], ['Due Soon', due], ['Jira Updates', jira]] as const) {
      expect(section(title)?.querySelectorAll('.task-row')).toHaveLength(1)
      expect(section(title)?.querySelector('.task-title')?.textContent).toBe(record.meta.title)
      expect(section(title)?.textContent).toContain('Jira update')
      expect(section(title)?.querySelector('h2')?.nextElementSibling?.textContent).toBe('1')
    }
    expect(section('Focus')?.querySelectorAll('.date-tag.overdue')).toHaveLength(2)
    expect([...container.querySelectorAll('.overview-number')].map(el => el.textContent)).toEqual(['1', '2', '0'])
    expect(section('Inbox')?.querySelectorAll('.inbox-item')).toHaveLength(5)
    expect(section('Inbox')?.textContent).not.toContain('Inbox capture 5')
    expect(section('Inbox')?.querySelector('h2')?.nextElementSibling?.textContent).toBe('6')
    expect(section('Inbox')?.querySelectorAll('.date-tag')).toHaveLength(2)
    expect(container.querySelector('.nav-link:nth-child(2)')?.textContent).toBe('Inbox10')
    expect(section('Recently closed')?.querySelectorAll('.closed-task-preview')).toHaveLength(1)
    expect(section('Recently closed')?.parentElement).toBe(section('Inbox')?.parentElement)

    // The full Inbox still includes tasks placed in higher-priority Today sections.
    await act(async () => (container.querySelector('.nav-link:nth-child(2)') as HTMLButtonElement).click())
    expect(container.querySelectorAll('.task-row')).toHaveLength(10)
    expect([...container.querySelectorAll('.task-title')].map(el => el.textContent)).toContain(focus.meta.title)
  })

  it('hides absorbed sections and reassigns a task when Focus changes without reviewing Jira', async () => {
    const task = updatedTask('Move between sections')
    task.meta.focus = true; task.meta.follow_up = today; task.meta.due = today
    await render([task])
    expect(section('Follow-ups')).toBeUndefined()
    expect(section('Due Soon')).toBeUndefined()
    expect(section('Jira Updates')).toBeUndefined()
    expect(section('Inbox')?.textContent).toContain('Your Inbox tasks are shown above')
    expect(section('Inbox')?.querySelector('h2')?.nextElementSibling?.textContent).toBe('0')
    await act(async () => (section('Focus')?.querySelector('.focus-button') as HTMLButtonElement).click())
    expect(section('Focus')?.textContent).toContain('Star a task')
    expect(section('Follow-ups')?.textContent).toContain('Move between sections')
    expect(section('Follow-ups')?.textContent).toContain('Jira update')
    expect(container.querySelectorAll('.task-row')).toHaveLength(1)
    expect(store.save).toHaveBeenCalledOnce()
    expect(store.save.mock.calls[0][0].meta).toMatchObject({ focus: false, follow_up: today, due: today, jira_seen: {} })
  })
})
