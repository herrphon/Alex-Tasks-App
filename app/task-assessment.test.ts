import { describe, expect, it } from 'vitest'
import { boardTasks, groupTasks } from './kanban'
import { convertRecord, newRecord, parseRecord, serializeRecord, sortTaskList, todaySections, type Meta } from './model'

function task(title: string, priority?: Meta['priority'], updated = '2026-12-01T00:00:00.000Z') {
  const record = newRecord('task', title)
  record.meta = { ...record.meta, priority, updated_at: updated, status: 'Open' }
  return record
}

describe('personal priority and effort', () => {
  it('leaves old and new tasks unassessed, round-trips values and removes cleared fields', () => {
    const record = newRecord('task', 'Example')
    const roundTrip = () => parseRecord(serializeRecord(record), record.path)
    expect(roundTrip().meta.priority).toBeUndefined()
    expect(roundTrip().meta.size).toBeUndefined()
    record.meta.priority = 'Critical'; record.meta.size = 'XL'
    record.meta.custom_context = 'Preserve this'
    expect(roundTrip().meta).toMatchObject({ priority: 'Critical', size: 'XL', custom_context: 'Preserve this', focus: false, due: null })
    record.meta.priority = undefined; record.meta.size = undefined
    expect(serializeRecord(record)).not.toMatch(/^(priority|size):/m)
    expect(roundTrip().meta.custom_context).toBe('Preserve this')
    expect(() => serializeRecord({ ...record, meta: { ...record.meta, size: 'XS' as Meta['size'] } })).toThrow()
    expect(() => serializeRecord({ ...record, meta: { ...record.meta, priority: 'Urgent' as Meta['priority'] } })).toThrow()
  })

  it('retains assessments on completion, reopening and task/note round trips without making notes actionable', () => {
    const record = task('Retained assessment', 'High')
    record.meta.size = 'L'; record.meta.status = 'Done'
    const note = convertRecord(record, 'note')
    expect(parseRecord(serializeRecord(note), note.path).meta).toMatchObject({ priority: 'High', size: 'L' })
    expect(boardTasks([note], { query: '', role: 'All roles', team: 'All teams', focusOnly: false, sort: 'priority' })).toEqual([])
    expect(todaySections([note]).focus).toEqual([])
    const restored = convertRecord(note, 'task')
    restored.meta.status = 'Open'
    expect(restored.meta).toMatchObject({ priority: 'High', size: 'L', status: 'Open' })
  })

  it('sorts assessed priorities first with view-specific ties and preserves existing default ordering', () => {
    const highA = task('A high', 'High')
    const highZ = task('Z high', 'High', '2026-12-02T00:00:00.000Z')
    const unset = task('A unassessed', undefined, '2026-12-03T00:00:00.000Z')
    const low = task('Low', 'Low'), medium = task('Medium', 'Medium'), critical = task('Z critical', 'Critical')
    const records = [unset, low, highA, medium, highZ, critical]
    const original = [...records]
    expect(sortTaskList(records, 'priority')).toEqual([critical, highZ, highA, medium, low, unset])
    expect(sortTaskList(records).slice(0, 2)).toEqual([unset, highZ])
    const filters = { query: '', role: 'All roles', team: 'All teams', focusOnly: false }
    const board = boardTasks(records, { ...filters, sort: 'priority' })
    expect(board).toEqual([critical, highA, highZ, medium, low, unset])
    expect(groupTasks(board, records, 'none')[0].tasks).toEqual(board)
    expect(boardTasks(records, filters)[0]).toBe(highA)
    expect(records).toEqual(original)
    // Critical does not promote a task into Today or override its section/date ordering.
    expect(todaySections(records).focus).toEqual([])
  })
})
