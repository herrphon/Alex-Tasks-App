import { describe, expect, it } from 'vitest'
import { newRecord, parseRecord, serializeRecord, todaySections } from './model'
import { filterTopics, newTopicRecord, topicEntries } from './topics'

describe('topic library relationships', () => {
  it('counts direct links in either direction once, without inheriting work through a team', () => {
    const topic = newRecord('topic', 'Delivery')
    const team = newRecord('team', 'Platform')
    topic.meta.teams = [team.meta.id]
    topic.meta.related = [topic.meta.id]
    const waiting = newRecord('task', 'Await decision')
    waiting.meta.status = 'Waiting'; waiting.meta.topics = [topic.meta.id]
    waiting.meta.updated_at = '2026-12-10T12:00:00.000Z'
    waiting.meta.source = { url: 'https://example.test/issues/1', number: 1, state: 'closed', parent: null, labels: [] }
    topic.meta.related.push(waiting.meta.id)
    const done = newRecord('task', 'Finished work')
    done.meta.status = 'Done'; topic.meta.related.push(done.meta.id)
    done.meta.updated_at = '2026-12-09T12:00:00.000Z'
    const note = newRecord('note', 'Original context')
    note.meta.status = 'Done'; note.meta.related = [topic.meta.id]
    const unrelated = newRecord('task', 'Team work')
    unrelated.meta.teams = [team.meta.id]
    const records = [topic, team, waiting, done, note, unrelated]
    const original = structuredClone(records)
    const entry = topicEntries(records)[0]
    expect(entry.tasks).toEqual([waiting, done])
    expect(entry.openTasks).toEqual([waiting])
    expect(entry.notes).toEqual([note])
    expect(entry.context).toEqual([team])
    expect(records).toEqual(original)
  })

  it('filters multi-valued roles and bidirectional teams separately, searching descriptions and sorting by open work', () => {
    const first = newRecord('topic', 'Alpha', 'Build pipelines')
    const second = newRecord('topic', 'Beta', 'Build reliability')
    first.meta.roles = ['Architecture', 'Development']; first.meta.pinned = true
    second.meta.roles = ['Development']
    const one = newRecord('team', 'One')
    const two = newRecord('team', 'Two')
    first.meta.teams = [one.meta.id]; two.meta.topics = [first.meta.id]
    const task = newRecord('task', 'Investigate'); task.meta.topics = [second.meta.id]
    const entries = topicEntries([first, second, one, two, task])
    expect(filterTopics(entries, '  PIPELINES ', 'Development', two.meta.id, 'Pinned', 'Title').map(e => e.topic)).toEqual([first])
    expect(filterTopics(entries, '', 'Architecture', 'All teams', 'With open tasks', 'Title')).toEqual([])
    expect(filterTopics(entries, 'build', 'Development', 'All teams', 'All topics', 'Open tasks').map(e => e.topic)).toEqual([second, first])
    expect(filterTopics([], '', 'All roles', 'All teams', 'All topics', 'Title')).toEqual([])
  })

  it('persists pins independently from task Focus, preserving source content and unknown metadata', () => {
    const topic = newRecord('topic', 'Pinned reference', '# Original\n\nKeep this exactly.\n')
    topic.meta.custom = { context: ['original'] }
    topic.meta.pinned = true
    const parsed = parseRecord(serializeRecord(topic), topic.path, 'original-sha')
    expect(parsed.meta).toEqual(topic.meta)
    expect(parsed.body).toBe(topic.body)
    expect(parsed.sha).toBe('original-sha')
    expect(todaySections([parsed]).focus).toEqual([])
    const oldTopic = newRecord('topic', 'Without pin metadata')
    expect(parseRecord(serializeRecord(oldTopic), oldTopic.path).meta.pinned).toBeUndefined()
  })

  it('creates distinct linked notes and tasks without inheriting commitments or changing the topic', () => {
    const topic = newRecord('topic', 'Research')
    topic.meta.status = 'Done'; topic.meta.due = '2026-12-12'; topic.meta.focus = true
    const original = structuredClone(topic)
    const task = newTopicRecord(topic, 'task')
    const note = newTopicRecord(topic, 'note')
    expect(task.meta.topics).toEqual([topic.meta.id])
    expect(note.meta.topics).toEqual([topic.meta.id])
    expect(task.meta.id).not.toBe(note.meta.id)
    expect(task.meta.status).toBe('Inbox')
    expect(task.meta.due).toBeNull()
    expect(task.meta.focus).toBe(false)
    expect(topic).toEqual(original)
  })
})
