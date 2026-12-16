import { describe, expect, it } from 'vitest'
import { addDays, agentBrief, closedTasks, connected, convertRecord, isInbox, isTask, newRecord, noteStatus, parseRecord, pathFor, recordStatus, serializeRecord, statuses, todaySections } from './model'

describe('Git-backed record contract', () => {
  it('round-trips Unicode Markdown and preserves agent-added metadata', () => {
    const record = newRecord('note', 'Gespräch ☎️', '# Original\n\nGrüße — keep this exactly.\n')
    record.meta.agent_result = { status: 'Needs review', files: ['src/main.ts'] }
    const parsed = parseRecord(serializeRecord(record), record.path, 'original-sha')
    expect(parsed.body).toBe(record.body)
    expect(parsed.meta).toEqual(record.meta)
    expect(parsed.sha).toBe('original-sha')
  })
  it('rejects invalid dates, unsafe links and mismatched file locations', () => {
    const record = newRecord('task', 'Review')
    record.meta.due = '2026-02-30'
    expect(() => serializeRecord(record)).toThrow()
    record.meta.due = null
    record.meta.links = ['javascript:alert(1)']
    expect(() => serializeRecord(record)).toThrow()
    record.meta.links = []
    expect(() => parseRecord(serializeRecord(record), 'data/tasks/other.md')).toThrow('Record must be stored')
  })
  it('preserves a migrated task identity and source independently from personal status', () => {
    const task = newRecord('task', 'Old issue')
    task.meta.id = 'import-example-9'
    task.path = pathFor(task.meta)
    task.meta.source = { number: 9, url: 'https://github.com/example/repo/issues/9', state: 'closed', parent: 7, labels: ['epic'] }
    task.meta.status = 'Waiting'
    const parsed = parseRecord(serializeRecord(task), task.path)
    expect(isTask(parsed)).toBe(true)
    expect(parsed.meta.id).toBe('import-example-9')
    expect(parsed.meta.status).toBe('Waiting')
    expect(parsed.meta.source?.state).toBe('closed')
  })
})

describe('role records', () => {
  it('stores roles as wiki records and resolves legacy role names to their IDs', () => {
    expect(pathFor({ id: 'role-architecture', kind: 'role' })).toBe('data/wiki/roles/role-architecture.md')
    const task = parseRecord('---\nschema: 1\nid: task-a\nkind: task\ntitle: A\ncreated_at: 2026-12-01T00:00:00.000Z\nupdated_at: 2026-12-01T00:00:00.000Z\nroles: [Architecture, People Management, role-custom]\n---\n', 'data/tasks/task-a.md')
    expect(task.meta.roles).toEqual(['role-architecture', 'role-people-management', 'role-custom'])
    const role = { ...newRecord('role', 'Architecture'), path: 'data/wiki/roles/role-architecture.md' }
    role.meta.id = 'role-architecture'
    expect(connected(task, role)).toBe(true)
  })
})

describe('note lifecycle', () => {
  it.each(statuses)('reads legacy %s notes without mutating their source and persists a separate note status', status => {
    const note = newRecord('note', 'Legacy note', 'Original source\n')
    delete note.meta.note_status
    note.meta.status = status
    const original = structuredClone(note)
    expect(noteStatus(note.meta)).toBe(status === 'Inbox' ? 'Draft' : 'Filed')
    expect(isInbox(note)).toBe(status === 'Inbox')
    const parsed = parseRecord(serializeRecord(note), note.path)
    expect(parsed.meta.note_status).toBe(status === 'Inbox' ? 'Draft' : 'Filed')
    expect(parsed.meta.status).toBe(status)
    expect(parsed.body).toBe(note.body)
    expect(note).toEqual(original)
  })

  it('uses only note status for Inbox, including reopening an archive', () => {
    const note = newRecord('note', 'Reference')
    expect(recordStatus(note.meta)).toBe('Draft')
    expect(isInbox(note)).toBe(true)
    note.meta.note_status = 'Filed'
    expect(isInbox(note)).toBe(false)
    note.meta.note_status = 'Archived'
    expect(todaySections([note]).inbox).toEqual([])
    note.meta.status = 'Done'
    note.meta.note_status = 'Draft'
    expect(isInbox(note)).toBe(true)
    expect(recordStatus(note.meta)).toBe('Draft')
  })

  it('keeps task and note statuses independent through edits and conversion round trips', () => {
    const task = newRecord('task', 'Follow up')
    task.meta.status = 'Waiting'
    const note = convertRecord(task, 'note')
    expect(note.meta.note_status).toBe('Filed')
    note.meta.note_status = 'Archived'
    const restored = convertRecord(parseRecord(serializeRecord(note), note.path), 'task')
    expect(recordStatus(restored.meta)).toBe('Waiting')
    expect(restored.meta.note_status).toBe('Archived')
    restored.meta.status = 'Done'
    expect(recordStatus(convertRecord(restored, 'note').meta)).toBe('Archived')
  })
})

describe('task and note conversion', () => {
  it('moves the record while preserving its stable identity, original content and incoming links', () => {
    const note = newRecord('note', 'A conversation', '# Original\nGrüße ☎️\n')
    note.sha = 'old-blob'
    note.meta.status = 'Open'
    note.meta.links = ['https://jira.example.test/browse/DEMO-1']
    note.meta.custom_context = { original: true }
    const other = newRecord('task', 'Linked action'); other.meta.related = [note.meta.id]
    const original = structuredClone(note)
    const task = convertRecord(note, 'task')
    expect(task.path).toBe(`data/tasks/${note.meta.id}.md`)
    expect(task.meta.id).toBe(note.meta.id)
    expect(task.meta.created_at).toBe(note.meta.created_at)
    expect(task.meta.custom_context).toEqual({ original: true })
    expect(task.meta.links).toEqual(note.meta.links)
    expect(task.body).toBe(note.body)
    expect(task.sha).toBeUndefined()
    expect(connected(task, other)).toBe(true)
    expect(note).toEqual(original)
    const restored = convertRecord(task, 'note')
    expect(restored.path).toBe(note.path)
    expect(restored.body).toBe(note.body)
    expect(restored.meta.id).toBe(note.meta.id)
  })
  it('retains task settings for a round trip but excludes notes from task attention', () => {
    const task = newRecord('task', 'Follow up')
    task.meta.status = 'Waiting'; task.meta.focus = true
    task.meta.follow_up = '2026-12-01'; task.meta.due = '2026-12-08'
    const note = convertRecord(task, 'note')
    const attention = todaySections([note], '2026-12-07')
    expect(attention.focus).toHaveLength(0)
    expect(attention.followUps).toHaveLength(0)
    expect(attention.dueSoon).toHaveLength(0)
    const restored = convertRecord(note, 'task')
    expect(restored.meta.status).toBe('Waiting')
    expect(restored.meta.follow_up).toBe('2026-12-01')
    expect(restored.meta.due).toBe('2026-12-08')
    expect(restored.meta.focus).toBe(true)
  })
  it('does not convert context pages or silently change an already matching kind', () => {
    expect(() => convertRecord(newRecord('person', 'Example'), 'task')).toThrow('Only tasks and notes')
    expect(() => convertRecord(newRecord('note', 'Example'), 'note')).toThrow('already')
  })
})

describe('daily attention', () => {
  it('places overlapping tasks once by priority and keeps complete workload totals', () => {
    const focus = newRecord('task', 'Focus'); focus.meta.focus = true
    const followUp = newRecord('task', 'Follow-up')
    for (const record of [focus, followUp]) record.meta.follow_up = '2026-12-01'
    const due = newRecord('task', 'Deadline')
    for (const record of [focus, followUp, due]) record.meta.due = '2026-12-12'
    const jira = newRecord('task', 'Source update')
    const inbox = newRecord('task', 'Unsorted')
    const note = newRecord('note', 'Original note')
    const records = [focus, followUp, due, jira, inbox, note]
    const original = structuredClone(records)
    const updatedIds = new Set([focus, followUp, due, jira].map(r => r.meta.id))
    const result = todaySections(records, '2026-12-05', r => updatedIds.has(r.meta.id))
    expect(result.focus).toEqual([focus])
    expect(result.followUps).toEqual([followUp])
    expect(result.dueSoon).toEqual([due])
    expect(result.jiraUpdates).toEqual([jira])
    expect(result.inbox).toEqual([inbox, note])
    expect(result.totals).toEqual({ focus: 1, followUps: 2, inbox: 6 })
    expect(records).toEqual(original)
  })
  it('uses stable IDs, retaining distinct tasks that share a title and Jira ticket', () => {
    const first = newRecord('task', 'Shared title')
    const second = newRecord('task', 'Shared title')
    for (const record of [first, second]) {
      record.meta.links = ['https://jira.example.test/browse/DEMO-1']
      record.meta.focus = true
    }
    const result = todaySections([first, second, structuredClone(first)], '2026-12-05', () => true)
    expect(result.focus).toEqual([first, second])
    expect(result.jiraUpdates).toEqual([])
    expect(result.inbox).toEqual([])
  })
  it('preserves date ordering and fills the Inbox preview after removing higher-priority tasks', () => {
    const focused = newRecord('task', 'New capture in focus')
    focused.meta.focus = true; focused.meta.created_at = '2026-12-05T12:00:00.000Z'
    const remaining = Array.from({ length: 6 }, (_, index) => {
      const record = newRecord(index % 2 ? 'note' : 'task', `Capture ${index}`)
      record.meta.created_at = `2026-12-0${index + 1}T10:00:00.000Z`
      return record
    })
    const earlier = newRecord('task', 'Earlier follow-up'); earlier.meta.follow_up = '2026-12-01'
    const later = newRecord('task', 'Later follow-up'); later.meta.follow_up = '2026-12-04'
    const dueEarlier = newRecord('task', 'Overdue'); dueEarlier.meta.due = '2026-12-02'
    const dueLater = newRecord('task', 'Due soon'); dueLater.meta.due = '2026-12-12'
    const result = todaySections([focused, later, dueLater, ...remaining, earlier, dueEarlier], '2026-12-05')
    expect(result.followUps).toEqual([earlier, later])
    expect(result.dueSoon).toEqual([dueEarlier, dueLater])
    expect(result.inbox.slice(0, 5)).toEqual([...remaining].reverse().slice(0, 5))
    expect(result.inbox).toHaveLength(6)
  })
  it('keeps closed personal tasks discoverable, newest update first, until reopened', () => {
    const older = newRecord('task', 'Previously completed')
    older.meta.status = 'Done'; older.meta.updated_at = '2026-12-01T10:00:00.000Z'
    const recent = newRecord('task', 'Recently completed task')
    recent.meta.status = 'Done'; recent.meta.updated_at = '2026-12-09T10:00:00.000Z'
    const note = newRecord('note', 'Completed note'); note.meta.status = 'Done'
    const externalClosed = newRecord('task', 'Externally closed, still waiting')
    externalClosed.meta.status = 'Waiting'
    externalClosed.meta.source = { number: 1, url: 'https://github.com/example/repo/issues/1', state: 'closed', parent: null, labels: [] }
    const records = [older, note, recent, externalClosed]
    expect(closedTasks(records)).toEqual([recent, older])
    expect(records[0]).toBe(older)
    recent.meta.status = 'Open'
    expect(closedTasks(records)).toEqual([older])
  })
  it('retains overdue follow-ups, separates deadlines and excludes Done', () => {
    const waiting = newRecord('task', 'Ask again')
    waiting.meta.status = 'Waiting'; waiting.meta.follow_up = '2026-12-01'
    const deadline = newRecord('task', 'Deliver')
    deadline.meta.status = 'Open'; deadline.meta.due = '2026-12-12'
    const done = newRecord('task', 'Finished')
    done.meta.status = 'Done'; done.meta.follow_up = '2026-01-01'; done.meta.focus = true
    const nextWeek = newRecord('task', 'Later'); nextWeek.meta.due = '2026-12-13'
    const result = todaySections([waiting, deadline, done, nextWeek], '2026-12-05')
    expect(result.followUps.map(r => r.meta.title)).toEqual(['Ask again'])
    expect(result.dueSoon.map(r => r.meta.title)).toEqual(['Deliver'])
    expect(result.focus).toHaveLength(0)
  })
  it('handles year boundaries as calendar dates', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
  })
  it('includes linked people and notes in agent context without inventing source instructions', () => {
    const person = newRecord('person', 'Example Person')
    const task = newRecord('task', 'Prepare conversation'); task.meta.people = [person.meta.id]
    expect(agentBrief(task, [task, person], 'example/data')).toContain(person.path)
    expect(agentBrief(task, [task, person], 'example/data')).toContain('do not set Done automatically')
  })
})
