import { connected, isOpen, isTask, newRecord, type RecordFile, type roles } from './model'

export type TopicEntry = ReturnType<typeof topicEntries>[number]
export type TopicLibraryState = { selected: string; tab: string; scope: string; sort: string }
export const initialTopicLibraryState: TopicLibraryState = { selected: '', tab: 'overview', scope: 'All topics', sort: 'Title' }

/** Only direct, bidirectional connections count; shared teams do not imply shared work. */
export function topicEntries(records: RecordFile[]) {
  return records.filter(record => record.meta.kind === 'topic').map(topic => {
    const links = records.filter(record => record.meta.id !== topic.meta.id && connected(topic, record))
    const tasks = links.filter(isTask).sort((a, b) => b.meta.updated_at.localeCompare(a.meta.updated_at))
    return {
      topic, tasks, openTasks: tasks.filter(isOpen),
      notes: links.filter(record => record.meta.kind === 'note').sort((a, b) => b.meta.updated_at.localeCompare(a.meta.updated_at)),
      context: links.filter(record => !isTask(record) && record.meta.kind !== 'note'),
    }
  })
}

export function filterTopics(entries: TopicEntry[], query: string, role: string, team: string, scope: string, sort: string) {
  const needle = query.trim().toLocaleLowerCase()
  return entries.filter(({ topic, context, openTasks }) =>
    (!needle || `${topic.meta.title} ${topic.body}`.toLocaleLowerCase().includes(needle))
    && (role === 'All roles' || topic.meta.roles.includes(role as typeof roles[number]))
    && (team === 'All teams' || context.some(record => record.meta.kind === 'team' && record.meta.id === team))
    && (scope !== 'Pinned' || topic.meta.pinned === true)
    && (scope !== 'With open tasks' || openTasks.length > 0))
    .sort((a, b) => (sort === 'Open tasks' ? b.openTasks.length - a.openTasks.length : 0) || a.topic.meta.title.localeCompare(b.topic.meta.title) || a.topic.meta.id.localeCompare(b.topic.meta.id))
}

export function newTopicRecord(topic: RecordFile, kind: 'task' | 'note') {
  const record = newRecord(kind)
  record.meta.topics = [topic.meta.id]
  return record
}
