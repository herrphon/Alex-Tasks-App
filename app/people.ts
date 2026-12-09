import { connected, isOpen, type RecordFile } from './model'

const byTitle = (a: RecordFile, b: RecordFile) => a.meta.title.localeCompare(b.meta.title)

/** Resolve both incoming and outgoing context links without changing source records. */
export function peopleDirectory(records: RecordFile[], query = '', role = 'All roles', team = 'All teams') {
  const teams = records.filter(record => record.meta.kind === 'team').sort(byTitle)
  const needle = query.trim().toLocaleLowerCase()
  const people = records.filter(record => record.meta.kind === 'person').sort(byTitle).map(person => {
    const linked = records.filter(record => record.meta.id !== person.meta.id && connected(person, record))
    return {
      person,
      teams: teams.filter(record => connected(person, record)),
      topics: linked.filter(record => record.meta.kind === 'topic').sort(byTitle),
      notes: linked.filter(record => record.meta.kind === 'note').sort((a, b) => b.meta.created_at.localeCompare(a.meta.created_at)),
      tasks: linked.filter(isOpen).sort(byTitle),
    }
  })
  const visible = people.filter(entry =>
    (!needle || [entry.person.meta.title, entry.person.body, entry.person.meta.id, ...entry.person.meta.links, ...entry.teams.map(r => r.meta.title), ...entry.topics.map(r => r.meta.title)].join(' ').toLocaleLowerCase().includes(needle))
    && (role === 'All roles' || entry.person.meta.roles.some(value => value === role))
    && (team === 'All teams' || entry.teams.some(record => record.meta.id === team)))
  const groups = [
    ...teams.map(record => ({ id: record.meta.id, title: record.meta.title, people: visible.filter(entry => entry.teams.includes(record)) })),
    { id: 'unassigned', title: 'No team assigned', people: visible.filter(entry => !entry.teams.length) },
  ].filter(group => group.people.length)
  return { teams, people, visible, groups }
}
