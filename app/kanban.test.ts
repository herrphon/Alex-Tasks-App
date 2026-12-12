import { describe, expect, it } from 'vitest'
import { boardGroups, boardTasks, groupTasks } from './kanban'
import { newRecord } from './model'

describe('Kanban task selection and grouping', () => {
  it('keeps each task in every explicit group, with unassigned tasks and no note leakage', () => {
    const team = newRecord('team', 'Example team')
    const other = newRecord('team', 'Other team')
    const person = newRecord('person', 'Example person')
    const topic = newRecord('topic', 'Example topic')
    const task = newRecord('task', 'Linked task')
    task.meta.roles = ['Architecture', 'Development']
    task.meta.teams = [team.meta.id, other.meta.id]
    task.meta.people = [person.meta.id]
    task.meta.topics = [topic.meta.id]
    const unassigned = newRecord('task', 'Unassigned task')
    const note = newRecord('note', 'Retained task fields')
    note.meta.status = 'In Progress'; note.meta.focus = true
    // Incoming context does not imply an explicit task group membership.
    team.meta.related = [unassigned.meta.id]
    const records = [team, other, person, topic, task, unassigned, note]
    const tasks = boardTasks(records, { query: '', role: 'All roles', team: 'All teams', focusOnly: false })
    expect(tasks).toEqual([task, unassigned])
    for (const grouping of boardGroups) {
      const groups = groupTasks(tasks, records, grouping)
      expect(new Set(groups.flatMap(group => group.tasks.map(record => record.meta.id)))).toEqual(new Set([task.meta.id, unassigned.meta.id]))
    }
    const teams = groupTasks(tasks, records, 'teams')
    expect(teams.map(group => [group.label, group.tasks])).toEqual([['Example team', [task]], ['Other team', [task]], ['No team', [unassigned]]])
    expect(groupTasks(tasks, records, 'roles').map(group => group.label)).toEqual(['Architecture', 'Development', 'No role'])
    expect(groupTasks(tasks, records, 'none')).toEqual([{ id: 'all', label: 'All tasks', tasks }])
  })

  it('filters before grouping, searches context, excludes Done from Focus and never mutates source records', () => {
    const team = newRecord('team', 'Searchable context')
    const task = newRecord('task', 'Active task')
    task.meta.teams = [team.meta.id]; task.meta.roles = ['Architecture']; task.meta.focus = true
    const done = newRecord('task', 'Closed task')
    done.meta.status = 'Done'; done.meta.focus = true
    const records = [done, task, team]
    const original = structuredClone(records)
    const filters = { query: '', role: 'All roles', team: 'All teams', focusOnly: false }
    expect(boardTasks(records, filters)).toHaveLength(2)
    expect(boardTasks(records, { ...filters, query: 'SEARCHABLE context' })).toEqual([task])
    expect(boardTasks(records, { ...filters, focusOnly: true })).toEqual([task])
    expect(boardTasks(records, { ...filters, role: 'Development' })).toEqual([])
    expect(boardTasks(records, { ...filters, team: team.meta.id })).toEqual([task])
    expect(records).toEqual(original)
  })
})
