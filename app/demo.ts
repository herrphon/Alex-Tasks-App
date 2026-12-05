import { addDays, localDate, newRecord, type RecordFile } from './model'
import { type Store } from './github'

// Synthetic development fixtures only. Vite eliminates this module from production.
export function demoStore(): Store {
  const today = localDate()
  const team = newRecord('team', 'Platform Team', 'Shared infrastructure and developer experience.')
  team.meta.id = 'team-platform'; team.path = 'data/wiki/teams/team-platform.md'
  const person = newRecord('person', 'Sam Example', 'Topics for the next conversation.')
  person.meta.id = 'person-sam'; person.path = 'data/wiki/people/person-sam.md'
  const topic = newRecord('topic', 'Developer experience', 'A connected view of our developer workflow.')
  topic.meta.id = 'topic-dx'; topic.path = 'data/wiki/topics/topic-dx.md'
  const review = newRecord('task', 'Review the architecture proposal', '## Outcome\nA short recommendation and the questions still worth asking.')
  review.meta = { ...review.meta, status: 'In Progress', focus: true, roles: ['Architecture'], teams: [team.meta.id], topics: [topic.meta.id], next_action: 'Read the revised decision record' }
  const followUp = newRecord('task', 'Follow up on the environment request', 'Waiting for an answer from the service desk.')
  followUp.meta = { ...followUp.meta, status: 'Waiting', responsibility: 'Follow up', follow_up: addDays(today, -1), teams: [team.meta.id], next_action: 'Ask whether the missing details are enough' }
  const conversation = newRecord('task', 'Prepare the next team conversation', 'Bring open questions and the recent feedback.')
  conversation.meta = { ...conversation.meta, status: 'Open', focus: true, people: [person.meta.id], roles: ['People Management'], next_action: 'Collect the talking points', due: addDays(today, 2) }
  const check = newRecord('task', 'Check the new build workflow', 'Compare the before and after timings.')
  check.meta = { ...check.meta, status: 'Open', roles: ['Development'], due: today, teams: [team.meta.id] }
  const note = newRecord('note', 'Notes from the platform catch-up', 'A useful question about simplifying local setup. Revisit with the team.')
  note.meta.teams = [team.meta.id]
  const idea = newRecord('task', 'Look into the onboarding feedback')
  const candidate = newRecord('candidate', 'Revisit the shared tooling roadmap', 'Existing issue context remains available.')
  candidate.meta.source = { url: 'https://github.com/example/workspace/issues/1', number: 1, state: 'open', parent: null, labels: ['epic'] }
  let records = [team, person, topic, review, followUp, conversation, check, note, idea, candidate].map(r => ({ ...r, sha: crypto.randomUUID() }))
  return {
    async load() { return { records: structuredClone(records), warnings: [], commit: 'demo', loadedAt: new Date().toISOString() } },
    async save(record: RecordFile) {
      const next = { ...record, sha: crypto.randomUUID(), meta: { ...record.meta, updated_at: new Date().toISOString() } }
      records = [...records.filter(r => r.meta.id !== record.meta.id), next]
      return next
    },
  }
}
