// @vitest-environment jsdom
import { webcrypto } from 'node:crypto'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Editor, { type Props } from './Editor'
import { demoStore } from './demo'
import { ConflictError } from './github'
import { connected, convertRecord, newRecord, type Kind, type RecordFile } from './model'

let root: Root
let container: HTMLDivElement
let props: Props
let initial: RecordFile
const button = (text: string) => [...document.querySelectorAll<HTMLButtonElement>('button')].find(element => element.textContent?.trim() === text)!
const preview = (label: string) => container.querySelector<HTMLElement>(`[aria-label="Edit ${label}"]`)!
const input = (label: string) => document.querySelector<HTMLInputElement | HTMLTextAreaElement>(`input[aria-label="${label}"],textarea[aria-label="${label}"]`)!
const labeledButton = (label: string) => [...document.querySelectorAll<HTMLButtonElement>('button')].find(element => element.getAttribute('aria-label') === label)!
const draftKey = () => `alex-tasks:draft:v1:example/workspace:main:${initial.meta.id}`
const click = async (element: HTMLElement) => { expect(element).toBeTruthy(); await act(async () => element.click()) }
async function fill(label: string, value: string) {
  const element = input(label)
  await act(async () => {
    Object.getOwnPropertyDescriptor(element instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype, 'value')!.set!.call(element, value)
    element.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
async function key(label: string, value: string, ctrlKey = false) {
  await act(async () => input(label).dispatchEvent(new KeyboardEvent('keydown', { key: value, ctrlKey, bubbles: true, cancelable: true })))
}
async function render(overrides: Partial<Props> = {}) {
  props = { ...props, ...overrides }
  await act(async () => root.render(<Editor {...props}/>))
}

beforeEach(async () => {
  vi.stubGlobal('crypto', webcrypto)
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { callback(0); return 0 })
  Element.prototype.scrollIntoView = vi.fn()
  sessionStorage.clear()
  container = document.createElement('div'); document.body.append(container); root = createRoot(container)
  const snapshot = await demoStore().load()
  initial = snapshot.records.find(record => record.meta.title === 'Follow up on the environment request')!
  initial.body = '## Original notes\n\nKeep this source material.'
  initial.meta.extra_context = { keep: 'unknown metadata' }
  props = {
    initial, records: snapshot.records, repository: 'example/workspace', branch: 'main',
    save: vi.fn(async record => record), convert: vi.fn(async (record, kind) => convertRecord(record, kind)),
    refresh: vi.fn(async () => {}), close: vi.fn(), open: vi.fn(), jiraConfig: snapshot.jiraConfig, jira: snapshot.jira,
  }
})
afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

describe('preview-first task and note editor', () => {
  it('edits assessments only in the draft, restores them, and saves explicit clearing', async () => {
    initial.meta.priority = undefined; initial.meta.size = undefined
    await render()
    expect(labeledButton('Edit priority: Not set').textContent).toBe('')
    expect(labeledButton('Edit size: Not set').textContent).toBe('—')
    await click(labeledButton('Edit priority: Not set'))
    expect(labeledButton('Priority: Not set').getAttribute('aria-pressed')).toBe('true')
    await click(labeledButton('Priority: Critical'))
    expect(document.querySelector('[data-slot="popover-content"]')).toBeNull()
    await vi.waitFor(() => expect(document.activeElement).toBe(labeledButton('Edit priority: Critical')))
    await click(labeledButton('Edit size: Not set')); await click(labeledButton('Size: XL'))
    expect(props.save).not.toHaveBeenCalled()
    expect(JSON.parse(sessionStorage.getItem(draftKey())!).meta).toMatchObject({ priority: 'Critical', size: 'XL', focus: initial.meta.focus, due: initial.meta.due })
    await act(async () => root.unmount()); root = createRoot(container)
    await render()
    expect(labeledButton('Edit priority: Critical')).toBeTruthy()
    expect(labeledButton('Edit size: XL').textContent).toBe('XL')
    await click(button('Save changes'))
    expect(props.save).toHaveBeenCalledWith(expect.objectContaining({ meta: expect.objectContaining({ priority: 'Critical', size: 'XL' }) }))
    const saved = vi.mocked(props.save).mock.calls[0][0]
    await act(async () => root.unmount()); root = createRoot(container)
    await render({ initial: saved })
    await click(labeledButton('Edit priority: Critical')); await click(labeledButton('Priority: Not set'))
    await vi.waitFor(() => expect(document.activeElement).toBe(labeledButton('Edit priority: Not set')))
    await click(labeledButton('Edit size: XL')); await click(labeledButton('Size: Not set'))
    // Omitted fields in a stored draft must not revert to the saved task's values on remount.
    await act(async () => root.unmount()); root = createRoot(container)
    await render()
    expect(labeledButton('Edit priority: Not set')).toBeTruthy()
    expect(labeledButton('Edit size: Not set').textContent).toBe('—')
    await click(button('Save changes'))
    const cleared = vi.mocked(props.save).mock.calls[1][0]
    expect(cleared.meta.priority).toBeUndefined()
    expect(cleared.meta.size).toBeUndefined()
    expect(cleared.body).toBe(initial.body)
  })

  it('hides retained assessments on notes and does not copy them into a new linked task', async () => {
    const note = convertRecord({ ...initial, meta: { ...initial.meta, priority: 'Critical', size: 'XL' } }, 'note')
    await render({ initial: note })
    expect(labeledButton('Edit priority: Critical')).toBeUndefined()
    expect(labeledButton('Edit size: XL')).toBeUndefined()
    await click(button('Create linked task'))
    const created = vi.mocked(props.open).mock.calls[0][0]
    expect(created.meta.kind).toBe('task')
    expect(created.meta.priority).toBeUndefined()
    expect(created.meta.size).toBeUndefined()
    expect(created.meta.related).toContain(note.meta.id)
  })
  it('closes an assessment picker with Escape without closing the task or changing its draft', async () => {
    initial.meta.priority = 'High'
    await render()
    const trigger = labeledButton('Edit priority: High')
    await click(trigger)
    await act(async () => labeledButton('Priority: Critical').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })))
    expect(document.querySelector('[data-slot="popover-content"]')).toBeNull()
    expect(props.close).not.toHaveBeenCalled()
    expect(props.save).not.toHaveBeenCalled()
    expect(labeledButton('Edit priority: High')).toBeTruthy()
    await vi.waitFor(() => expect(document.activeElement).toBe(trigger))
  })
  it('connects each record kind in the draft and saves the correct IDs without changing source records', async () => {
    await render()
    const expected: Partial<Record<'people' | 'teams' | 'topics' | 'related', string[]>> = {}
    for (const kind of ['person', 'team', 'topic', 'task', 'note'] as Kind[]) {
      const candidate = props.records.find(other => other.meta.kind === kind && other.meta.id !== initial.meta.id && !connected(initial, other))!
      const field = kind === 'person' ? 'people' : kind === 'team' ? 'teams' : kind === 'topic' ? 'topics' : 'related'
      await click(labeledButton(`Add ${kind}`))
      expect(document.activeElement?.tagName).toBe('INPUT')
      await click(labeledButton(`Connect: ${candidate.meta.title}`))
      expect(document.querySelector('[data-slot="popover-content"]')).toBeNull()
      await vi.waitFor(() => expect(document.activeElement).toBe(labeledButton(`Add ${kind}`)))
      expected[field] = [...(expected[field] ?? initial.meta[field]), candidate.meta.id]
      expect(JSON.parse(sessionStorage.getItem(draftKey())!).meta[field]).toEqual(expected[field])
    }
    expect(props.save).not.toHaveBeenCalled()
    await click(button('Save changes'))
    expect(props.save).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ sha: initial.sha, body: initial.body, meta: expect.objectContaining({ ...expected, extra_context: initial.meta.extra_context, jira_seen: {} }) }))
  })

  it('validates links, rejects duplicates, and keeps Enter/Escape inside the picker', async () => {
    await render()
    await click(labeledButton('Add link'))
    await fill('Link URL', 'javascript:alert(1)')
    expect(button('Add link').disabled).toBe(true)
    await key('Link URL', 'Enter')
    expect(props.save).not.toHaveBeenCalled()
    await fill('Link URL', initial.meta.links[0])
    expect(button('Add link').disabled).toBe(true)
    expect(document.body.textContent).toContain('This link is already connected.')
    await fill('Link URL', ' https://example.test/decision ')
    await key('Link URL', 'Enter')
    expect(JSON.parse(sessionStorage.getItem(draftKey())!).meta.links).toEqual([...initial.meta.links, 'https://example.test/decision'])
    expect(props.save).not.toHaveBeenCalled()
    await vi.waitFor(() => expect(document.activeElement).toBe(labeledButton('Add link')))
    await click(labeledButton('Add person'))
    await key('Search people', 'Escape')
    expect(document.querySelector('[data-slot="popover-content"]')).toBeNull()
    expect(props.close).not.toHaveBeenCalled()
    await vi.waitFor(() => expect(document.activeElement).toBe(labeledButton('Add person')))
  })

  it('stages new records, restores them after remount, and keeps them after a failed atomic save', async () => {
    await render({ save: vi.fn(async () => { throw new ConflictError() }) })
    await click(labeledButton('Add person')); await fill('Search people', 'Taylor Example')
    await click(button('Create “Taylor Example” & connect'))
    expect(props.save).not.toHaveBeenCalled()
    const draft = JSON.parse(sessionStorage.getItem(draftKey())!)
    expect(draft.pendingConnections).toHaveLength(1)
    const created = draft.pendingConnections[0]
    expect(created.meta).toMatchObject({ kind: 'person', title: 'Taylor Example' })
    expect(draft.meta.people).toContain(created.meta.id)
    await act(async () => root.unmount()); root = createRoot(container)
    await render()
    expect(container.querySelector('.reading-relations')?.textContent).toContain('Taylor Example')
    await click(button('Save changes'))
    expect(props.save).toHaveBeenCalledWith(expect.objectContaining({ sha: initial.sha, meta: expect.objectContaining({ people: [created.meta.id] }) }), [created])
    expect(JSON.parse(sessionStorage.getItem(draftKey())!).pendingConnections).toEqual([created])
    expect(props.close).not.toHaveBeenCalled()
  })

  it('drops an unlinked new record and discards new records without writing them', async () => {
    await render()
    await click(labeledButton('Add note')); await fill('Search notes', 'New discussion')
    await click(button('Create “New discussion” & connect'))
    await click(labeledButton('Remove connection: New discussion'))
    expect(sessionStorage.getItem(draftKey())).toBeNull()
    await click(labeledButton('Add team')); await fill('Search teams', 'New group')
    await click(button('Create “New group” & connect'))
    await click(button('Discard draft'))
    await click([...document.querySelectorAll<HTMLButtonElement>('[role="alertdialog"] button')].find(element => element.textContent === 'Discard draft')!)
    expect(props.save).not.toHaveBeenCalled()
    expect(sessionStorage.getItem(draftKey())).toBeNull()
    expect(props.close).toHaveBeenCalledOnce()
  })

  it('recognizes incoming connections and leaves their source untouched', async () => {
    const incoming = newRecord('person', 'Linked from elsewhere')
    incoming.meta.related = [initial.meta.id]
    await render({ records: [...props.records, incoming] })
    expect(labeledButton('Remove connection: Linked from elsewhere')).toBeUndefined()
    await click(labeledButton('Add person'))
    expect(labeledButton('Already connected: Linked from elsewhere').disabled).toBe(true)
    expect(incoming.meta.related).toEqual([initial.meta.id])
    expect(props.save).not.toHaveBeenCalled()
  })

  it('shows the source and discussion expanded without acknowledging it, with grouped incoming links', async () => {
    const incoming = newRecord('note', 'Incoming conversation', 'Original conversation')
    incoming.meta.related = [initial.meta.id]
    await render({ records: [...props.records, incoming] })
    expect(container.querySelector('.reading-body h2')?.textContent).toBe('Original notes')
    expect(input('Notes and context')).toBeNull()
    const sources = container.querySelector('.reading-sources')!
    expect(sources.parentElement?.className).toBe('reading-main')
    expect(sources.textContent).toContain('The requested details are now available.')
    const comments = [...sources.querySelectorAll('h5')].find(element => element.textContent?.startsWith('Recent discussion'))!
    expect(comments.closest('details')).toBeNull()
    expect(sources.textContent).not.toContain('Marking an update reviewed takes effect')
    expect(sessionStorage.getItem(draftKey())).toBeNull()
    expect(props.save).not.toHaveBeenCalled()
    const linked = [...container.querySelectorAll<HTMLButtonElement>('.reading-relation-row')].find(element => element.textContent?.includes('Incoming conversation'))!
    expect(linked.textContent).toContain('links here')
    await click(linked)
    expect(document.querySelector('[role=dialog]')?.textContent).toContain('Original conversation')
    expect(props.open).not.toHaveBeenCalled()
    await click(button('Open record'))
    expect(props.open).toHaveBeenCalledWith(incoming)
  })

  it('edits a recoverable draft, cancels individual fields, and saves the original SHA and unknown metadata', async () => {
    await render()
    await click(preview('Title')); await fill('Title', 'Revised title'); await key('Title', 'Enter', true)
    await click(preview('Next action')); await fill('Next action', 'Temporary action'); await key('Next action', 'Escape')
    expect(preview('Next action').textContent).toContain(initial.meta.next_action)
    expect(props.close).not.toHaveBeenCalled()
    await click(preview('Notes and context')); await fill('Notes and context', `${initial.body}\n\nAppended outcome.`)
    await act(async () => input('Notes and context').blur())
    expect(input('Notes and context')).toBeNull()
    expect(container.querySelector('.reading-body')?.textContent).toContain('Appended outcome.')
    await click(container.querySelector<HTMLButtonElement>('.reading-properties button[aria-label="Open"]')!)
    await click(container.querySelector<HTMLButtonElement>('.reading-properties button[aria-label="Observe"]')!)
    expect(props.save).not.toHaveBeenCalled()
    expect(JSON.parse(sessionStorage.getItem(draftKey())!).meta.title).toBe('Revised title')
    await click(button('Save changes'))
    expect(props.save).toHaveBeenCalledWith(expect.objectContaining({
      sha: initial.sha, path: initial.path, body: `${initial.body}\n\nAppended outcome.`,
      meta: expect.objectContaining({ id: initial.meta.id, title: 'Revised title', status: 'Open', responsibility: 'Observe', next_action: initial.meta.next_action, extra_context: initial.meta.extra_context, jira_seen: {} }),
    }))
    expect(props.close).toHaveBeenCalledOnce()
    expect(sessionStorage.getItem(draftKey())).toBeNull()
  })

  it('restores a draft in preview mode and keeps it after a rejected stale-SHA save', async () => {
    const restored = { ...initial, body: `${initial.body}\n\nUnsaved draft.` }
    sessionStorage.setItem(draftKey(), JSON.stringify(restored))
    await render({ save: vi.fn(async () => { throw new ConflictError() }) })
    expect(container.querySelector('.reading-body')?.textContent).toContain('Unsaved draft.')
    await click(button('Save changes'))
    expect(container.textContent).toContain('Compare before replacing')
    expect(props.close).not.toHaveBeenCalled()
    expect(JSON.parse(sessionStorage.getItem(draftKey())!).body).toBe(restored.body)
    const latest = { ...initial, sha: 'new-sha', body: 'Remote edit' }
    await render({ records: props.records.map(record => record.meta.id === initial.meta.id ? latest : record) })
    await click(button('I have reconciled my draft'))
    await click(button('Use reconciled draft'))
    expect(JSON.parse(sessionStorage.getItem(draftKey())!).sha).toBe('new-sha')
    expect(JSON.parse(sessionStorage.getItem(draftKey())!).body).toBe(restored.body)
  })

  it('marks Jira reviewed only on explicit action and persists that review with Save', async () => {
    await render()
    await click(button('Mark updates reviewed'))
    expect(props.save).not.toHaveBeenCalled()
    expect(JSON.parse(sessionStorage.getItem(draftKey())!).meta.jira_seen).toEqual({ 'DEMO-1': 'synthetic-version-1' })
    await click(button('Save changes'))
    expect(props.save).toHaveBeenCalledWith(expect.objectContaining({ meta: expect.objectContaining({ jira_seen: { 'DEMO-1': 'synthetic-version-1' }, status: 'Waiting', follow_up: initial.meta.follow_up }) }))
  })

  it('keeps note links as references and converts the edited note without losing its body or ID', async () => {
    const note = { ...convertRecord(initial, 'note'), sha: 'saved-note-sha' }
    await render({ initial: note, records: props.records.map(record => record.meta.id === initial.meta.id ? note : record) })
    expect(container.textContent).toContain('Jira links on notes are not synced.')
    expect(container.querySelector('[aria-label="Linked Jira tickets"]')).toBeNull()
    expect(container.querySelector('.responsibility-track')).toBeNull()
    await click(preview('Notes and context')); await fill('Notes and context', `${note.body}\n\nNew note.`); await key('Notes and context', 'Enter', true)
    await click(button('Save & convert to task'))
    expect(props.convert).toHaveBeenCalledWith(expect.objectContaining({ body: `${note.body}\n\nNew note.`, sha: note.sha, meta: expect.objectContaining({ id: note.meta.id }) }), 'task')
    expect(props.open).toHaveBeenCalledWith(expect.objectContaining({ meta: expect.objectContaining({ id: note.meta.id, kind: 'task' }) }))
  })

  it('starts a new capture with an editable title and prevents an empty-title save', async () => {
    await render({ initial: newRecord('task'), isNew: true })
    expect(document.activeElement).toBe(input('Title'))
    expect(button('Save changes').disabled).toBe(true)
    await fill('Title', 'New capture'); await key('Title', 'Enter', true)
    expect(props.save).not.toHaveBeenCalled()
    await click(button('Save changes'))
    expect(props.save).toHaveBeenCalledWith(expect.objectContaining({ meta: expect.objectContaining({ title: 'New capture', kind: 'task' }) }))
  })

  it('shows only note statuses and files a note with its original SHA and task state intact', async () => {
    const note = { ...convertRecord(initial, 'note'), sha: 'note-sha' }
    note.meta.note_status = 'Draft'
    await render({ initial: note, records: [note] })
    expect([...container.querySelectorAll('.task-status-option')].map(element => element.textContent)).toEqual(['Draft', 'Filed', 'Archived'])
    expect(container.querySelector('.task-status-summary')?.getAttribute('aria-label')).toContain('Note status: Draft')
    await click(button('File note'))
    expect(props.save).toHaveBeenCalledWith(expect.objectContaining({ sha: 'note-sha', body: initial.body, meta: expect.objectContaining({ status: 'Waiting', note_status: 'Filed', extra_context: initial.meta.extra_context }) }))
    expect(props.close).toHaveBeenCalledOnce()
  })

  it('retains a failed File note draft and lets archived notes return to Draft', async () => {
    const note = { ...convertRecord(initial, 'note'), sha: 'note-sha' }
    note.meta.note_status = 'Draft'
    await render({ initial: note, records: [note], save: vi.fn(async () => { throw new ConflictError() }) })
    await click(button('File note'))
    expect(props.close).not.toHaveBeenCalled()
    expect(JSON.parse(sessionStorage.getItem(draftKey())!).meta).toMatchObject({ status: 'Waiting', note_status: 'Filed' })
    await click(container.querySelector<HTMLButtonElement>('.task-status-option[aria-label="Archived"]')!)
    expect(container.querySelector('.task-status-summary')?.getAttribute('aria-label')).toContain('Note status: Archived')
    await click(container.querySelector<HTMLButtonElement>('.task-status-option[aria-label="Draft"]')!)
    expect(button('File note')).toBeTruthy()
    // Returning exactly to the saved record clears the now-unnecessary local draft.
    expect(sessionStorage.getItem(draftKey())).toBeNull()
  })
})
