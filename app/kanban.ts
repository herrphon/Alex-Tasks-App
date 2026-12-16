import { comparePriority, isTask, type RecordFile, type TaskSort } from './model'

export const boardLayouts = ['swimlanes', 'matrix'] as const
export type BoardLayout = typeof boardLayouts[number]
export const boardGroups = ['roles', 'teams', 'people', 'topics', 'responsibility', 'none'] as const
export type BoardGrouping = typeof boardGroups[number]
export const boardGroupOptions = [
  { value: 'roles', label: 'Role' }, { value: 'teams', label: 'Team' },
  { value: 'people', label: 'Person' }, { value: 'topics', label: 'Topic' },
  { value: 'responsibility', label: 'Responsibility' }, { value: 'none', label: 'No grouping' },
] satisfies { value: BoardGrouping; label: string }[]
export type TaskGroup = { id: string; label: string; tasks: RecordFile[] }

export function boardTasks(records: RecordFile[], filters: { query: string; role: string; team: string; focusOnly: boolean; sort?: TaskSort }): RecordFile[] {
  const titles = new Map(records.map(record => [record.meta.id, record.meta.title]))
  const query = filters.query.trim().toLocaleLowerCase()
  return records.filter(isTask).filter(record => {
    const meta = record.meta
    const context = [...meta.teams, ...meta.people, ...meta.topics].map(id => titles.get(id) ?? '').join(' ')
    return (!query || `${meta.title} ${meta.next_action} ${record.body} ${meta.links.join(' ')} ${context}`.toLocaleLowerCase().includes(query))
      && (filters.role === 'All roles' || meta.roles.some(role => role === filters.role))
      && (filters.team === 'All teams' || meta.teams.includes(filters.team))
      && (!filters.focusOnly || meta.focus && meta.status !== 'Done')
  }).sort((a, b) => (filters.sort === 'priority' ? comparePriority(a, b) : 0) || a.meta.title.localeCompare(b.meta.title) || a.meta.id.localeCompare(b.meta.id))
}

/** Group only explicit task metadata; never infer ownership from team membership. */
export function groupTasks(tasks: RecordFile[], records: RecordFile[], grouping: BoardGrouping): TaskGroup[] {
  if (grouping === 'none') return [{ id: 'all', label: 'All tasks', tasks }]
  const titles = new Map(records.map(record => [record.meta.id, record.meta.title]))
  const keys = (record: RecordFile): string[] => grouping === 'responsibility' ? [record.meta.responsibility] : record.meta[grouping]
  const ids = grouping === 'responsibility' ? ['Do', 'Follow up', 'Observe'] : [...new Set(tasks.flatMap(keys))]
  const groups = ids.map(id => ({ id: `${grouping}:${id}`, label: titles.get(id) ?? id, tasks: tasks.filter(record => keys(record).includes(id)) }))
  if (grouping !== 'responsibility') groups.sort((a, b) => a.label.localeCompare(b.label))
  const unassigned = tasks.filter(record => !keys(record).length)
  if (unassigned.length) groups.push({ id: `unassigned:${grouping}`, label: `No ${boardGroupOptions.find(option => option.value === grouping)!.label.toLowerCase()}`, tasks: unassigned })
  return groups.filter(group => group.tasks.length)
}
