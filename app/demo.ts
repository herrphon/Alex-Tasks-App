import { addDays, convertRecord, localDate, newRecord, type RecordFile } from './model'
import { type Store } from './github'
import { jiraConfigSchema, type JiraSnapshot } from './jira'

// Synthetic development fixtures only. Vite eliminates this module from production.
export function demoStore(): Store {
  const today = localDate()
  const team = newRecord('team', 'Platform Team', 'Shared infrastructure and developer experience.')
  team.meta.id = 'team-platform'; team.path = 'data/wiki/teams/team-platform.md'
  const person = newRecord('person', 'Sam Example', 'Topics for the next conversation.')
  person.meta.id = 'person-sam'; person.path = 'data/wiki/people/person-sam.md'
  const topic = newRecord('topic', 'Developer experience', 'A connected view of our developer workflow.')
  topic.meta.id = 'topic-dx'; topic.path = 'data/wiki/topics/topic-dx.md'
  topic.meta.pinned = true; topic.meta.roles = ['Architecture', 'Development']; topic.meta.teams = [team.meta.id]
  person.meta.teams = [team.meta.id]; person.meta.topics = [topic.meta.id]
  person.meta.roles = ['People Management']
  const product = newRecord('team', 'Product Team', 'Product discovery and delivery.')
  const robin = newRecord('person', 'Robin Demo', 'A sounding board for operational questions and service ownership.')
  team.meta.people = [robin.meta.id]
  const casey = newRecord('person', 'Casey Sample', 'Collects customer questions and turns them into discovery topics.')
  casey.meta.teams = [product.meta.id]
  const morgan = newRecord('person', 'Morgan Example', 'Recently joined. Team and topics still need to be added.')
  const conversations = ['A smaller first-day setup', 'Developer workflow catch-up', 'A useful way to share feedback'].map((title, index) => {
    const record = newRecord('note', title, 'Keep the original conversation alongside any follow-up decisions. Bring open questions to the next discussion.')
    record.meta.people = [person.meta.id]; record.meta.topics = [topic.meta.id]
    record.meta.status = 'Open'; record.meta.created_at = `${addDays(today, -index - 1)}T12:00:00.000Z`
    return record
  })
  const review = newRecord('task', 'Review the architecture proposal', '## Outcome\nA short recommendation and the questions still worth asking.')
  review.meta = { ...review.meta, status: 'In Progress', focus: true, roles: ['Architecture'], teams: [team.meta.id], topics: [topic.meta.id], next_action: 'Read the revised decision record' }
  review.meta.links = ['https://jira.example.test/browse/DEMO-42', 'https://jira.example.test/browse/PLATFORM-128']
  const followUp = newRecord('task', 'Follow up on the environment request', 'Waiting for an answer from the service desk.')
  followUp.meta = { ...followUp.meta, status: 'Waiting', responsibility: 'Follow up', follow_up: addDays(today, -1), teams: [team.meta.id], next_action: 'Ask whether the missing details are enough' }
  followUp.meta.links = ['https://jira.example.test/browse/DEMO-1']
  const conversation = newRecord('task', 'Prepare the next team conversation', 'Bring open questions and the recent feedback.')
  conversation.meta = { ...conversation.meta, status: 'Open', focus: true, people: [person.meta.id], roles: ['People Management'], next_action: 'Collect the talking points', due: addDays(today, 2) }
  const check = newRecord('task', 'Check the new build workflow', 'Compare the before and after timings.')
  check.meta = { ...check.meta, status: 'Open', roles: ['Development'], due: today, teams: [team.meta.id] }
  check.meta.links = ['https://jira.example.test/browse/BUILD-907']
  const note = newRecord('note', 'Notes from the platform catch-up', 'A useful question about simplifying local setup. Revisit with the team.')
  note.meta.teams = [team.meta.id]
  note.meta.links = ['https://jira.example.test/browse/DEMO-1']
  const idea = newRecord('task', 'Look into the onboarding feedback')
  const completed = newRecord('task', 'Document the local setup', 'The setup guide is ready for the next onboarding session.')
  completed.meta.status = 'Done'
  completed.meta.teams = [team.meta.id]
  completed.meta.topics = [topic.meta.id]
  completed.meta.links = ['https://jira.example.test/browse/DEMO-18']
  const libraryTopics = [
    newRecord('topic', 'Build reliability', '## A dependable path to delivery\n\nKeep feedback fast and failures understandable.\n\n- Compare recurring failures\n- Document useful recovery steps\n\nOriginal observations stay in connected notes.'),
    newRecord('topic', 'Service ownership'),
    newRecord('topic', 'Architecture decisions', 'Keep the reasoning, tradeoffs, and open questions close to the work they inform.'),
    newRecord('topic', 'Learning together', 'Share discoveries and make room for questions across the team.'),
    newRecord('topic', 'A long-running exploration of simpler onboarding across tools and teams', 'Collect the small improvements that make a first day feel less overwhelming.'),
    newRecord('topic', 'Product discovery', 'Connect customer questions to experiments and what we learn from them.'),
  ]
  libraryTopics[0].meta.pinned = true
  libraryTopics[0].meta.roles = ['Development']
  libraryTopics[0].meta.teams = [team.meta.id]
  libraryTopics[2].meta.roles = ['Architecture']
  libraryTopics[3].meta.roles = ['People Management']
  libraryTopics[5].meta.teams = [product.meta.id]
  libraryTopics[0].meta.related = [followUp.meta.id, check.meta.id, note.meta.id, topic.meta.id]
  // Richer synthetic detail-view specimens, only when the throwaway prototype is requested.
  if (new URLSearchParams(location.search).has('variant')) {
    followUp.meta.id = 'prototype-task'; followUp.path = 'data/tasks/prototype-task.md'
    note.meta.id = 'prototype-note'; note.path = 'data/notes/prototype-note.md'
    followUp.meta.title = 'Unblock the shared development environment'
    followUp.meta.roles = ['Architecture']; followUp.meta.people = [person.meta.id, robin.meta.id]
    followUp.meta.topics = [topic.meta.id]; followUp.meta.related = [note.meta.id, review.meta.id, completed.meta.id]
    followUp.meta.next_action = 'Ask Sam to confirm access before the next team check-in'
    followUp.meta.links.push('https://example.com/decisions/shared-environment')
    followUp.body = '## Why this matters\n\nThe team needs a **shared environment** to try the new setup without disrupting day-to-day work. The request is with the service desk; our next step is to confirm access.\n\n### What we know\n\n- The initial configuration has been agreed.\n- The missing details were sent to the service desk.\n- Access still needs to be verified by the team.\n\n> Keep the first trial small: one workflow, two people, clear feedback.\n\n### Next conversation\n\n- [x] Share the configuration notes\n- [ ] Confirm who will run the first trial\n- [ ] Capture any remaining access gaps\n\n### Original observation\n\nA shared starting point could make onboarding easier. Revisit the setup guide after the first trial.'
    note.meta.title = 'A simpler starting point for the team'
    note.meta.status = 'Open'; note.meta.people = [person.meta.id, robin.meta.id]; note.meta.topics = [topic.meta.id]
    note.meta.roles = ['People Management']; note.meta.related = [review.meta.id, conversations[0].meta.id]
    note.body = '## The conversation\n\nWe talked about the small points of friction in the **first-day experience**. Most of the time goes into understanding the setup, rather than doing the first useful piece of work.\n\n> “It would help to have one starting point we know is working.”\n\n### Ideas worth keeping\n\n- Start with a shared environment and a short walkthrough.\n- Keep the setup guide close to the actual workflow.\n- Ask a new team member to describe what was unclear.\n\n### Open question\n\nHow much should be preconfigured, and what is valuable to learn by doing?\n\n### Follow-on context\n\nThe environment request is tracked as a separate task. These notes preserve the original conversation; they are not a commitment or a deadline.'
    // One incoming-only link demonstrates that reciprocal edits are unnecessary.
    check.meta.related = [followUp.meta.id]
  }
  let records = [team, person, topic, ...libraryTopics, product, robin, casey, morgan, ...conversations, review, followUp, conversation, check, note, idea, completed].map(r => ({ ...r, sha: crypto.randomUUID() }))
  const now = new Date().toISOString()
  const jiraConfig = jiraConfigSchema.parse({ schema: 1, base_url: 'https://jira.example.test' })
  const jira: JiraSnapshot = {
    schema: 1, base_url: jiraConfig.base_url, state: 'ready', last_attempt_at: now, last_success_at: now, run_url: null, error: null,
    issues: { 'DEMO-1': {
      key: 'DEMO-1', url: `${jiraConfig.base_url}/browse/DEMO-1`, version: 'synthetic-version-1', changed_at: now,
      changes: ['Discussion updated'], last_attempt_at: now, last_success_at: now, error: null,
      ticket: { key: 'DEMO-1', summary: 'Provision the shared environment', status: 'Waiting for support', status_category: 'indeterminate',
        assignee: { id: 'support', name: 'Example Support' }, reporter: { id: 'reporter', name: 'Example Reporter' }, updated_at: now,
        comment_total: 1, comments: [{ id: '1', author: 'Example Reporter', body: 'The requested details are now available. Please review the next step.', created_at: now, updated_at: now, truncated: false }],
      },
    } },
  }
  return {
    async load() { return { records: structuredClone(records), warnings: [], commit: 'demo', loadedAt: new Date().toISOString(), jiraConfig, jira } },
    async save(record: RecordFile) {
      const next = { ...record, sha: crypto.randomUUID(), meta: { ...record.meta, updated_at: new Date().toISOString() } }
      records = [...records.filter(r => r.meta.id !== record.meta.id), next]
      return next
    },
    async convert(record, kind) {
      const next = { ...convertRecord(record, kind), sha: crypto.randomUUID() }
      records = [...records.filter(r => r.meta.id !== record.meta.id), next]
      return next
    },
  }
}
