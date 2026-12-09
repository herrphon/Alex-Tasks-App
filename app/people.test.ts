import { describe, expect, it } from 'vitest'
import { newRecord } from './model'
import { peopleDirectory } from './people'

describe('team directory', () => {
  it('groups both link directions, multiple memberships and unassigned people without rewriting records', () => {
    const outgoing = newRecord('team', 'Shared name')
    const incoming = newRecord('team', 'Shared name')
    const member = newRecord('person', 'Sam Example')
    const unassigned = newRecord('person', 'Robin Example')
    member.meta.teams = [outgoing.meta.id, 'team-missing']
    incoming.meta.people = [member.meta.id]
    unassigned.meta.teams = ['team-missing']
    const records = [outgoing, incoming, member, unassigned]
    const original = structuredClone(records)
    const directory = peopleDirectory(records)
    expect(directory.groups.map(group => [group.id, group.people.map(entry => entry.person.meta.id)])).toEqual([
      [outgoing.meta.id, [member.meta.id]],
      [incoming.meta.id, [member.meta.id]],
      ['unassigned', [unassigned.meta.id]],
    ])
    expect(directory.visible).toHaveLength(2)
    expect(records).toEqual(original)
  })

  it('searches context and filters incoming team membership independently from role', () => {
    const team = newRecord('team', 'Platform Team')
    const topic = newRecord('topic', 'Developer experience')
    const person = newRecord('person', 'Sam Example')
    team.meta.related = [person.meta.id]
    topic.meta.people = [person.meta.id]
    person.meta.roles = ['Architecture']
    const records = [team, topic, person]
    expect(peopleDirectory(records, '  DEVELOPER ', 'Architecture', team.meta.id).visible.map(entry => entry.person)).toEqual([person])
    expect(peopleDirectory(records, 'Platform').visible).toHaveLength(1)
    expect(peopleDirectory(records, '', 'People Management', team.meta.id).visible).toHaveLength(0)
    expect(peopleDirectory(records, 'no match').groups).toEqual([])
  })

  it('shows directly linked notes newest first and only active personal work', () => {
    const person = newRecord('person', 'Sam Example')
    const older = newRecord('note', 'Original conversation')
    older.meta.created_at = '2026-01-01T12:00:00.000Z'
    older.meta.people = [person.meta.id]
    const newer = newRecord('note', 'Recent conversation')
    newer.meta.created_at = '2026-02-01T12:00:00.000Z'
    newer.meta.status = 'Done'
    person.meta.related = [newer.meta.id]
    const waiting = newRecord('task', 'Waiting for an answer')
    waiting.meta.status = 'Waiting'
    waiting.meta.people = [person.meta.id]
    const done = newRecord('task', 'Completed')
    done.meta.status = 'Done'; done.meta.people = [person.meta.id]
    const pending = newRecord('candidate', 'Undecided import')
    pending.meta.people = [person.meta.id]
    const active = newRecord('candidate', 'Activated import')
    active.meta.people = [person.meta.id]; active.meta.disposition = 'Active'
    const unrelated = newRecord('note', 'Unrelated conversation')
    const entry = peopleDirectory([person, older, newer, waiting, done, pending, active, unrelated]).people[0]
    expect(entry.notes).toEqual([newer, older])
    expect(entry.tasks).toEqual([active, waiting])
  })

  it('supports an empty workspace', () => {
    expect(peopleDirectory([])).toEqual({ teams: [], people: [], visible: [], groups: [] })
  })
})
