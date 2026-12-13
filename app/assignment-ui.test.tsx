// @vitest-environment jsdom
import { webcrypto } from 'node:crypto'
import { act, useState } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Editor from './Editor'
import { newRecord, type RecordFile } from './model'
import type { AssignmentClient, AssignmentIssue } from './assignment-types'
import { useAssignments } from './use-assignments'
import { assignmentKey } from './assignments'
import { AssignmentReviewQueue } from './components/assignment-review-queue'
import { ConflictError } from './github'

let root: Root
let container: HTMLDivElement
const repository = 'example/private'
const issue: AssignmentIssue = { number: 7, title: 'Write the guide', body: '', url: `https://github.com/${repository}/issues/7`, state: 'open', stateReason: null, updatedAt: '2026-12-01T10:00:00Z', fetchedAt: '2026-12-01T10:00:00Z' }
const button = (text: string) => [...document.querySelectorAll<HTMLButtonElement>('button')].find(element => element.textContent?.trim() === text)!
const click = async (element: HTMLElement) => { expect(element).toBeTruthy(); await act(async () => element.click()) }
beforeEach(() => {
  vi.stubGlobal('crypto', webcrypto); vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  Element.prototype.scrollIntoView = vi.fn()
  sessionStorage.clear()
  container = document.createElement('div'); document.body.append(container); root = createRoot(container)
})
afterEach(async () => { await act(async () => root.unmount()); container.remove(); vi.restoreAllMocks(); vi.unstubAllGlobals() })
function source() {
  const record = newRecord('task', 'Prepare onboarding', 'Original notes.')
  record.sha = 'sha-0'; record.meta.status = 'Waiting'; record.meta.follow_up = '2026-12-10'
  record.meta.extra = { preserve: true }
  return record
}
function client(): AssignmentClient {
  return { checkCreate: vi.fn(async () => {}), create: vi.fn(async (_title, body) => ({ ...issue, body })), read: vi.fn(async () => issue), find: vi.fn(async () => issue) }
}

describe('assignment editor round trip', () => {
  it('creates an assignment without closing the editor or changing personal state; recovers a failed final link save', async () => {
    const initial = source()
    const api = client()
    const writes: RecordFile[] = []
    let failLink = true
    const close = vi.fn()
    function Harness() {
      const [records, setRecords] = useState([initial])
      const assignments = useAssignments(api, records)
      return <Editor initial={initial} records={records} repository={repository} branch="main" save={async record => {
        if (failLink && record.meta.assignments?.[0].phase === 'linked') throw new ConflictError()
        const next = { ...record, sha: `sha-${writes.length + 1}` }; writes.push(next); setRecords([next]); return next
      }} convert={vi.fn()} refresh={vi.fn()} close={close} open={vi.fn()} assignmentClient={api} assignmentReads={assignments.entries} assignmentsLoading={assignments.loading} refreshAssignments={assignments.refresh}/>
    }
    await act(async () => root.render(<Harness/>))
    await click(button('Create assignment'))
    expect(document.querySelector('[aria-label="Assignment brief"]')).toBeTruthy()
    await click(button('Create issue and link'))
    expect(document.body.textContent).toContain('This file changed in GitHub')
    expect(document.body.textContent).toContain('Issue created: #7')
    expect(writes.map(record => record.meta.assignments![0].phase)).toEqual(['prepared', 'submitted'])
    for (const record of writes) expect(record).toMatchObject({ body: initial.body, meta: { status: 'Waiting', follow_up: initial.meta.follow_up, extra: initial.meta.extra } })
    const dismiss = document.querySelector<HTMLButtonElement>('[data-slot="dialog-content"] button[data-slot="dialog-close"]') ?? [...document.querySelectorAll<HTMLButtonElement>('[data-slot="dialog-content"] button')].find(element => element.textContent === 'Close')!
    await click(dismiss)
    failLink = false
    await click(button('Recover issue link'))
    expect(api.create).toHaveBeenCalledOnce()
    expect(writes.at(-1)?.meta.assignments?.[0]).toMatchObject({ phase: 'linked', issue_number: 7 })
    expect(document.body.textContent).toContain('Open · no execution report')
    expect(close).not.toHaveBeenCalled()
  })

  it('requires saving a dirty personal task before creating or linking assignments', async () => {
    const record = source()
    await act(async () => root.render(<Editor initial={record} initialUnsaved records={[record]} repository={repository} branch="main" save={vi.fn()} convert={vi.fn()} refresh={vi.fn()} close={vi.fn()} open={vi.fn()} assignmentClient={client()} refreshAssignments={vi.fn()}/>))
    expect(button('Create assignment').disabled).toBe(true)
    expect(button('Link existing issue').disabled).toBe(true)
    expect(document.body.textContent).toContain('Save and reconcile')
  })
})

describe('read-only result queue', () => {
  it('keeps the previous result visibly stale on refresh failure and clears it across connections', async () => {
    const record = source()
    record.meta.assignments = [{ request_id: crypto.randomUUID(), repository, requested_at: issue.updatedAt, phase: 'linked', issue_number: 7 }]
    const api = client()
    vi.mocked(api.read).mockResolvedValue({ ...issue, report: { attempt: 'run-1', outcome: 'ready_for_review', body: 'Guide ready.', url: `${issue.url}#issuecomment-1`, author: 'example-agent', createdAt: issue.updatedAt } })
    function Harness({ current }: { current: AssignmentClient }) {
      const state = useAssignments(current, [record])
      return <><AssignmentReviewQueue records={[record]} reads={state.entries} loading={state.loading} refresh={state.refresh} open={vi.fn()}/><output>{JSON.stringify(state.entries[assignmentKey(record.meta.assignments![0])])}</output></>
    }
    await act(async () => root.render(<Harness current={api}/>))
    expect(container.textContent).toContain('Ready for review')
    vi.mocked(api.read).mockRejectedValue(new Error('Permission denied'))
    await click(button('Refresh assignments'))
    expect(container.textContent).toContain('may be stale')
    expect(container.textContent).toContain('Ready for review')
    expect(container.textContent).toContain('Permission denied')
    const other = client()
    vi.mocked(other.read).mockRejectedValue(new Error('Other workspace unavailable'))
    await act(async () => root.render(<Harness current={other}/>))
    expect(container.textContent).not.toContain('Guide ready')
    expect(container.textContent).not.toContain('Ready for review')
    expect(record.meta.status).toBe('Waiting')
    expect(record.meta.follow_up).toBe('2026-12-10')
  })
})
