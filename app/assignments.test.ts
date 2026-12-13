import { describe, expect, it, vi } from 'vitest'
import { newRecord, parseRecord, serializeRecord, type RecordFile } from './model'
import { AssignmentRejectedError, type AssignmentClient, type AssignmentIssue } from './assignment-types'
import { assignmentBrief, assignmentStatus, createAssignment, linkAssignment, needsAssignmentReview, parseIssueUrl, parseReport, recoverAssignment, reportMarker, requestMarker } from './assignments'
import { ConflictError } from './github'

const repository = 'example/private'
const issue: AssignmentIssue = { number: 42, title: 'Draft the guide', body: '', url: `https://github.com/${repository}/issues/42`, state: 'open', stateReason: null, updatedAt: '2026-12-01T10:00:00Z', fetchedAt: '2026-12-01T10:00:00Z' }
function fixture() {
  let record = newRecord('task', 'Prepare onboarding', 'Keep the original context.\n')
  record.sha = 'sha-0'; record.meta.status = 'Waiting'; record.meta.due = '2026-12-20'; record.meta.extra = { preserve: true }
  let writes = 0
  const save = vi.fn(async (next: RecordFile) => {
    if (next.sha !== record.sha) throw new ConflictError()
    record = { ...next, sha: `sha-${++writes}` }
    return record
  })
  const client: AssignmentClient = { checkCreate: vi.fn(async () => {}), create: vi.fn(async (_title, body) => ({ ...issue, body })), find: vi.fn(async () => issue), read: vi.fn(async () => issue) }
  return { get record() { return record }, save, client }
}
const draft = { title: 'Draft the guide', body: 'Write a guide and return it for review.' }

describe('assignment creation and partial-failure recovery', () => {
  it('journals and claims the request before POST, then links without changing personal state', async () => {
    const f = fixture()
    const original = structuredClone(f.record)
    const receipt = vi.fn(() => { expect(f.record.meta.assignments?.[0].phase).toBe('submitted') })
    vi.mocked(f.client.create).mockImplementation(async (_title, body) => {
      expect(f.record.meta.assignments?.[0].phase).toBe('submitted')
      expect(body).toContain(requestMarker(f.record.meta.assignments![0], original.meta.id))
      return { ...issue, body }
    })
    const saved = await createAssignment(f.client, f.record, repository, draft, f.save, receipt)
    expect(f.save.mock.calls.map(([record]) => record.meta.assignments?.[0].phase)).toEqual(['prepared', 'submitted', 'linked'])
    expect(saved.meta).toMatchObject({ status: 'Waiting', due: original.meta.due, extra: { preserve: true }, assignments: [{ issue_number: 42, phase: 'linked' }] })
    expect(saved.body).toBe(original.body)
    expect(original.meta.assignments).toBeUndefined()
    expect(receipt).toHaveBeenCalledOnce()
  })

  it('recovers after issue creation succeeds but linking conflicts, retaining newer parent edits', async () => {
    const f = fixture()
    const save = vi.fn(async (record: RecordFile) => {
      if (record.meta.assignments?.[0].phase === 'linked') throw new ConflictError()
      return f.save(record)
    })
    let created: AssignmentIssue | undefined
    await expect(createAssignment(f.client, f.record, repository, draft, save, value => { created = value })).rejects.toBeInstanceOf(ConflictError)
    expect(created?.number).toBe(42)
    const concurrent = await f.save({ ...f.record, body: `${f.record.body}A newer owner note.\n` })
    const recovered = await recoverAssignment(f.client, concurrent, concurrent.meta.assignments![0], f.save)
    expect(recovered.body).toContain('A newer owner note.')
    expect(recovered.meta.assignments?.[0].issue_number).toBe(42)
    expect(f.client.create).toHaveBeenCalledOnce()
  })

  it('never repeats an ambiguous POST, including when recovery finds no issue yet', async () => {
    const f = fixture()
    vi.mocked(f.client.create).mockRejectedValue(new Error('Response lost'))
    await expect(createAssignment(f.client, f.record, repository, draft, f.save, () => {})).rejects.toThrow('Response lost')
    vi.mocked(f.client.find).mockResolvedValue(undefined)
    await expect(recoverAssignment(f.client, f.record, f.record.meta.assignments![0], f.save)).rejects.toThrow('outcome is unknown')
    await expect(createAssignment(f.client, f.record, repository, draft, f.save, () => {})).rejects.toThrow('pending assignment')
    expect(f.client.create).toHaveBeenCalledOnce()
    expect(f.record.meta.assignments![0].phase).toBe('submitted')
  })

  it('allows a definitive rejection to retry with the same request ID', async () => {
    const f = fixture()
    vi.mocked(f.client.create).mockRejectedValueOnce(new AssignmentRejectedError('Missing permission'))
    await expect(createAssignment(f.client, f.record, repository, draft, f.save, () => {})).rejects.toThrow('Missing permission')
    const request = f.record.meta.assignments![0]
    expect(request.phase).toBe('prepared')
    await createAssignment(f.client, f.record, repository, draft, f.save, () => {}, request)
    expect(f.record.meta.assignments![0].request_id).toBe(request.request_id)
  })

  it('fences concurrent tabs at the submitted SHA claim', async () => {
    const f = fixture()
    vi.mocked(f.client.create).mockRejectedValueOnce(new AssignmentRejectedError('Try later'))
    await expect(createAssignment(f.client, f.record, repository, draft, f.save, () => {})).rejects.toThrow()
    vi.mocked(f.client.create).mockClear()
    const record = f.record
    const request = record.meta.assignments![0]
    const results = await Promise.allSettled([
      createAssignment(f.client, record, repository, draft, f.save, () => {}, request),
      createAssignment(f.client, record, repository, draft, f.save, () => {}, request),
    ])
    expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(1)
    expect(f.client.create).toHaveBeenCalledOnce()
  })

  it('does not create issues when preparation cannot be saved', async () => {
    const f = fixture()
    await expect(createAssignment(f.client, f.record, repository, draft, async () => { throw new ConflictError() }, () => {})).rejects.toBeInstanceOf(ConflictError)
    expect(f.client.create).not.toHaveBeenCalled()
  })

  it('links multiple existing assignments and rejects duplicates or nonmatching pending recovery', async () => {
    const f = fixture()
    await linkAssignment(f.client, f.record, issue.url, f.save)
    await expect(linkAssignment(f.client, f.record, issue.url.toUpperCase().replace('HTTPS://GITHUB.COM', 'https://github.com').replace('/ISSUES/', '/issues/'), f.save)).rejects.toThrow('already linked')
    await linkAssignment(f.client, f.record, 'https://github.com/example/other/issues/7', f.save)
    expect(f.record.meta.assignments).toHaveLength(2)
    expect(f.record.meta.status).toBe('Waiting')
    await expect(linkAssignment(f.client, f.record, 'https://github.com/example/other/issues/8', f.save, { ...f.record.meta.assignments![0], phase: 'submitted', issue_number: undefined })).rejects.toThrow('request identity')
  })
})

describe('assignment contract and result semantics', () => {
  it('round-trips optional metadata, rejects invalid/duplicate links and preserves conversion metadata', async () => {
    const f = fixture()
    await linkAssignment(f.client, f.record, issue.url, f.save)
    f.record.meta.work_mode = 'Delegable'
    const decoded = parseRecord(serializeRecord(f.record), f.record.path)
    expect(decoded.meta.assignments).toEqual(f.record.meta.assignments)
    expect(decoded.meta.work_mode).toBe('Delegable')
    expect(() => serializeRecord({ ...f.record, meta: { ...f.record.meta, assignments: [...f.record.meta.assignments!, ...f.record.meta.assignments!] } })).toThrow()
  })
  it('only recognizes a leading report marker, requiring a result body and valid outcome', () => {
    expect(parseReport(`${reportMarker('run-1')}\n## Result\nThe draft is ready.`)).toMatchObject({ attempt: 'run-1', outcome: 'ready_for_review' })
    expect(parseReport(`\`\`\`text\n${reportMarker()}\nExample\n\`\`\``)).toBeUndefined()
    expect(parseReport(`${reportMarker('run-1', 'completed')}\nDone`)).toBeUndefined()
    expect(parseReport(reportMarker())).toBeUndefined()
    expect(parseReport('Agent finished successfully')).toBeUndefined()
  })
  it('separates reports, acceptance and abandonment', () => {
    const reported = { ...issue, report: { ...parseReport(`${reportMarker('run-1')}\nReady.`)!, author: 'agent', createdAt: issue.updatedAt, url: issue.url } }
    expect(assignmentStatus(reported)).toBe('Ready for review')
    expect(needsAssignmentReview(reported)).toBe(true)
    expect(needsAssignmentReview({ ...reported, state: 'closed' })).toBe(false)
    expect(assignmentStatus({ ...reported, state: 'closed', stateReason: 'not_planned' })).toBe('Closed without completion')
    expect(assignmentStatus({ ...reported, state: 'closed', stateReason: null })).toBe('Closed · reason unknown')
    expect(needsAssignmentReview({ ...reported, report: { ...reported.report, outcome: 'running', attempt: 'run-2' } })).toBe(false)
  })
  it('prepares scoped source references rather than copying all original private notes', () => {
    const f = fixture()
    const brief = assignmentBrief(f.record, [f.record], repository, 'feature/context')
    expect(brief.body).toContain(f.record.meta.id)
    expect(brief.body).toContain('feature%2Fcontext')
    expect(brief.body).toContain('Parent blob at preparation: sha-0')
    expect(brief.body).not.toContain(f.record.body)
    expect(brief.body).toContain('report on this issue rather than rewriting the personal task')
  })
  it.each(['https://evil.test/example/repo/issues/1', 'https://github.com@example.test/example/repo/issues/1', 'http://github.com/example/repo/issues/1', 'https://github.com/example/repo/pull/1', 'https://github.com/example/repo/issues/99999999999999999'])('rejects invalid issue references: %s', url => {
    expect(() => parseIssueUrl(url)).toThrow()
  })
})
