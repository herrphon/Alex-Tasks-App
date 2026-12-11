import { describe, expect, it, vi } from 'vitest'
import { newRecord } from '../../app/model'
import { hasJiraUpdate, jiraBrowseLinks, jiraConfigSchema, jiraKeys, jiraLinkKeys, jiraReviewVersions, type JiraTicket } from '../../app/jira'
import { JiraRequestError } from './jira-client'
import { syncJira } from './jira-sync'

const config = jiraConfigSchema.parse({ schema: 1, base_url: 'https://jira.example.test/jira/' })
const firstTime = '2026-12-06T09:00:00.000Z'
const secondTime = '2026-12-06T09:30:00.000Z'
const ticket = (): JiraTicket => ({
  key: 'DEMO-1', summary: 'A selected source', status: 'Open', status_category: 'new',
  assignee: null, reporter: { id: 'reporter', name: 'Example Reporter' }, updated_at: firstTime,
  comment_total: 0, comments: [],
})
const task = () => {
  const record = newRecord('task', 'Ask for an answer', 'Keep this original note exactly.\n')
  record.meta.links = ['https://jira.example.test/jira/browse/DEMO-1']
  record.meta.status = 'Waiting'; record.meta.follow_up = '2026-12-08'
  return record
}

describe('explicit Jira selection', () => {
  it('keeps source URLs for overview links, deduplicated and independent of sync eligibility', () => {
    const record = task()
    const url = 'https://jira.example.test/jira/browse/DEMO-2?focusedCommentId=10#comment-10'
    record.meta.links = [url, 'https://jira.example.test/jira/browse/DEMO-2', ...record.meta.links]
    record.meta.status = 'Done'
    const original = structuredClone(record)
    expect(jiraBrowseLinks(record, config)).toEqual([
      { key: 'DEMO-1', url: 'https://jira.example.test/jira/browse/DEMO-1' },
      { key: 'DEMO-2', url },
    ])
    expect(jiraKeys(record, config)).toEqual([])
    expect(record).toEqual(original)
    record.meta.kind = 'note'
    expect(jiraBrowseLinks(record)).toHaveLength(2)
    expect(jiraKeys(record, config)).toEqual([])
  })
  it('only exposes safe matching browse links, including without configured sync', () => {
    const record = task()
    record.meta.links.push('https://other.example/browse/OTHER-2', 'javascript:alert(1)',
      'https://user:password@jira.example.test/jira/browse/DEMO-3', 'not a URL',
      'https://jira.example.test/jira/browse/DEMO-4/extra')
    expect(jiraBrowseLinks(record, config)).toEqual([{ key: 'DEMO-1', url: record.meta.links[0] }])
    expect(jiraBrowseLinks(record)).toEqual([
      { key: 'DEMO-1', url: record.meta.links[0] },
      { key: 'OTHER-2', url: 'https://other.example/browse/OTHER-2' },
    ])
  })
  it('recognizes Jira links on notes for warnings without selecting the notes for sync', () => {
    const note = newRecord('note', 'A Jira reference')
    note.meta.links = ['https://jira.example.test/jira/browse/DEMO-1', 'https://other.example/browse/OTHER-2', 'https://example.test/docs']
    expect(jiraLinkKeys(note)).toEqual(['DEMO-1', 'OTHER-2'])
    expect(jiraLinkKeys(note, config)).toEqual(['DEMO-1'])
    expect(jiraKeys(note, config)).toEqual([])
    note.meta.kind = 'task'; note.meta.status = 'Open'
    expect(jiraKeys(note, config)).toEqual(['DEMO-1'])
  })
  it('matches only browse URLs for the configured origin and context path', () => {
    const record = task()
    record.meta.links.push(
      'https://jira.example.test/jira/browse/DEMO-1?focusedCommentId=10#comment-10',
      'https://elsewhere.example/jira/browse/DEMO-2',
      'https://jira.example.test/browse/DEMO-3',
      'https://jira.example.test/jira/browse/DEMO-4/extra',
      'https://user:password@jira.example.test/jira/browse/DEMO-5',
    )
    expect(jiraKeys(record, config)).toEqual(['DEMO-1'])
    record.meta.status = 'Done'
    expect(jiraKeys(record, config)).toEqual([])
  })
  it('selects tasks and excludes notes and context records', () => {
    const record = task()
    expect(jiraKeys(record, config)).toEqual(['DEMO-1'])
    record.meta.kind = 'note'
    expect(jiraKeys(record, config)).toEqual([])
    record.meta.kind = 'topic'
    expect(jiraKeys(record, config)).toEqual([])
  })
})

describe('read-only snapshot synchronization', () => {
  it('deduplicates requests and never edits personal status, dates or source notes', async () => {
    const records = [task(), task()]
    const original = structuredClone(records)
    const fetchTicket = vi.fn().mockResolvedValue({ ...ticket(), status: 'Done', status_category: 'done' })
    const result = await syncJira({ config, records, fetchTicket, now: firstTime })
    expect(fetchTicket).toHaveBeenCalledTimes(1)
    expect(result.issues['DEMO-1'].ticket?.status).toBe('Done')
    expect(result.state).toBe('ready')
    expect(records).toEqual(original)
    expect(hasJiraUpdate(records[0], config, result)).toBe(true)
    records[0].meta.jira_seen = jiraReviewVersions(Object.values(result.issues))
    expect(hasJiraUpdate(records[0], config, result)).toBe(false)
    expect(records[0].meta.follow_up).toBe('2026-12-08')
  })
  it('keeps acknowledgement valid across unchanged syncs and flags a new discussion', async () => {
    const record = task()
    const first = await syncJira({ config, records: [record], fetchTicket: async () => ticket(), now: firstTime })
    record.meta.jira_seen = jiraReviewVersions(Object.values(first.issues))
    const next = await syncJira({ config, records: [record], previous: first, fetchTicket: async () => ticket(), now: secondTime })
    expect(next.issues['DEMO-1'].version).toBe(first.issues['DEMO-1'].version)
    expect(next.issues['DEMO-1'].changed_at).toBe(firstTime)
    expect(hasJiraUpdate(record, config, next)).toBe(false)
    const changed = await syncJira({ config, records: [record], previous: next, fetchTicket: async () => ({ ...ticket(), comment_total: 1, comments: [
      { id: 'c1', author: 'Example Reporter', body: 'Here is the missing detail.', created_at: secondTime, updated_at: secondTime, truncated: false },
    ] }), now: secondTime })
    expect(changed.issues['DEMO-1'].changes).toEqual(['Discussion updated'])
    expect(hasJiraUpdate(record, config, changed)).toBe(true)
    expect(record.meta.status).toBe('Waiting')
  })
  it('retains last good content on failure and prunes deselected tickets', async () => {
    const record = task()
    const first = await syncJira({ config, records: [record], fetchTicket: async () => ticket(), now: firstTime })
    const failed = await syncJira({ config, records: [record], previous: first, now: secondTime, fetchTicket: async () => {
      throw new JiraRequestError({ code: 'unauthorized', message: 'Authentication failed.' })
    } })
    expect(failed.state).toBe('error')
    expect(failed.issues['DEMO-1'].ticket).toEqual(first.issues['DEMO-1'].ticket)
    expect(failed.issues['DEMO-1'].last_success_at).toBe(firstTime)
    expect(failed.issues['DEMO-1'].last_attempt_at).toBe(secondTime)
    expect(jiraReviewVersions(Object.values(failed.issues))).toEqual({})
    const removed = await syncJira({ config, records: [], previous: first, fetchTicket: async () => ticket(), now: secondTime })
    expect(removed.issues).toEqual({})
  })
  it('does not reuse snapshots from a different instance and reports missing credentials', async () => {
    const record = task()
    const first = await syncJira({ config, records: [record], fetchTicket: async () => ticket(), now: firstTime })
    const result = await syncJira({ config, records: [record], previous: { ...first, base_url: 'https://other.example.test' } })
    expect(result.state).toBe('not_configured')
    expect(result.issues).toEqual({})
    expect(result.last_success_at).toBeNull()
  })
})
