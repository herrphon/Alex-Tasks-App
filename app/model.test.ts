import { describe, expect, it } from 'vitest'
import { addDays, agentBrief, isTask, newRecord, parseRecord, pathFor, serializeRecord, todaySections } from './model'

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
  it('keeps imported source status independent from personal task activation', () => {
    const candidate = newRecord('candidate', 'Old issue')
    candidate.meta.source = { number: 9, url: 'https://github.com/example/repo/issues/9', state: 'closed', parent: 7, labels: ['epic'] }
    expect(isTask(candidate)).toBe(false)
    expect(todaySections([candidate]).inbox).toHaveLength(0)
    candidate.meta.disposition = 'Active'
    candidate.meta.status = 'Waiting'
    expect(isTask(candidate)).toBe(true)
    expect(parseRecord(serializeRecord(candidate), pathFor(candidate.meta)).meta.source?.state).toBe('closed')
  })
})

describe('daily attention', () => {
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
