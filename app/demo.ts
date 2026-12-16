import { addDays, convertRecord, legacyRoleIds, localDate, newRecord, pathFor, type RecordFile } from './model'
import { type Store } from './github'
import { jiraConfigSchema, type JiraSnapshot } from './jira'
import type { AssignmentIssue } from './assignment-types'
import { issueUrl, requestMarker } from './assignments'

// Synthetic development fixtures only. Vite eliminates this module from production.
export function demoStore(): Store {
  const today = localDate()
  const roleRecords = Object.entries(legacyRoleIds).map(([title, id]) => {
    const role = newRecord('role', title)
    role.meta.id = id; role.path = pathFor(role.meta)
    return role
  })
  const team = newRecord('team', 'Platform Team', 'Shared infrastructure and developer experience.')
  team.meta.id = 'team-platform'; team.path = 'data/wiki/teams/team-platform.md'
  const person = newRecord('person', 'Sam Example', 'Topics for the next conversation.')
  person.meta.id = 'person-sam'; person.path = 'data/wiki/people/person-sam.md'
  const topic = newRecord('topic', 'Developer experience', 'A connected view of our developer workflow.')
  topic.meta.id = 'topic-dx'; topic.path = 'data/wiki/topics/topic-dx.md'
  topic.meta.pinned = true; topic.meta.roles = ['role-architecture', 'role-development']; topic.meta.teams = [team.meta.id]
  person.meta.teams = [team.meta.id]; person.meta.topics = [topic.meta.id]
  person.meta.roles = ['role-people-management']
  const product = newRecord('team', 'Product Team', 'Product discovery and delivery.')
  const robin = newRecord('person', 'Robin Demo', 'A sounding board for operational questions and service ownership.')
  team.meta.people = [robin.meta.id]
  const casey = newRecord('person', 'Casey Sample', 'Collects customer questions and turns them into discovery topics.')
  casey.meta.teams = [product.meta.id]
  const morgan = newRecord('person', 'Morgan Example', 'Recently joined. Team and topics still need to be added.')
  const conversations = ['A smaller first-day setup', 'Developer workflow catch-up', 'A useful way to share feedback'].map((title, index) => {
    const record = newRecord('note', title, 'Keep the original conversation alongside any follow-up decisions. Bring open questions to the next discussion.')
    record.meta.people = [person.meta.id]; record.meta.topics = [topic.meta.id]
    record.meta.note_status = index === 2 ? 'Archived' : 'Filed'; record.meta.created_at = `${addDays(today, -index - 1)}T12:00:00.000Z`
    return record
  })
  const review = newRecord('task', 'Review the architecture proposal', '## Outcome\nA short recommendation and the questions still worth asking.')
  if (import.meta.env.DEV && new URLSearchParams(location.search).has('variant')) {
    review.meta.id = 'task-prototype-assessment-gaps'; review.path = pathFor(review.meta)
  }
  review.meta = { ...review.meta, status: 'In Progress', focus: true, roles: ['role-architecture'], teams: [team.meta.id], topics: [topic.meta.id], next_action: 'Read the revised decision record' }
  review.meta.links = ['https://jira.example.test/browse/DEMO-42', 'https://jira.example.test/browse/PLATFORM-128']
  review.meta.priority = 'High'; review.meta.size = 'L'
  review.meta.assignments = [{ request_id: crypto.randomUUID(), requested_at: new Date().toISOString(), repository: 'demo/workspace', phase: 'linked', issue_number: 1 }]
  const followUp = newRecord('task', 'Follow up on the environment request', 'Waiting for an answer from the service desk.')
  followUp.meta = { ...followUp.meta, status: 'Waiting', responsibility: 'Follow up', follow_up: addDays(today, -1), teams: [team.meta.id], next_action: 'Ask whether the missing details are enough' }
  followUp.meta.links = ['https://jira.example.test/browse/DEMO-1']
  followUp.meta.priority = 'Critical'; followUp.meta.size = 'S'
  const conversation = newRecord('task', 'Prepare the next team conversation', 'Bring open questions and the recent feedback.')
  conversation.meta = { ...conversation.meta, status: 'Open', focus: true, people: [person.meta.id], roles: ['role-people-management'], next_action: 'Collect the talking points', due: addDays(today, 2) }
  conversation.meta.priority = 'Medium'; conversation.meta.size = 'M'
  const check = newRecord('task', 'Check the new build workflow', 'Compare the before and after timings.')
  check.meta = { ...check.meta, status: 'Open', roles: ['role-development'], due: today, teams: [team.meta.id] }
  check.meta.links = ['https://jira.example.test/browse/BUILD-907']
  check.meta.priority = 'Low'; check.meta.size = 'XL'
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
  libraryTopics[0].meta.roles = ['role-development']
  libraryTopics[0].meta.teams = [team.meta.id]
  libraryTopics[2].meta.roles = ['role-architecture']
  libraryTopics[3].meta.roles = ['role-people-management']
  libraryTopics[5].meta.teams = [product.meta.id]
  libraryTopics[0].meta.related = [followUp.meta.id, check.meta.id, note.meta.id, topic.meta.id]
  let records = [...roleRecords, team, person, topic, ...libraryTopics, product, robin, casey, morgan, ...conversations, review, followUp, conversation, check, note, idea, completed].map(r => ({ ...r, sha: crypto.randomUUID() }))
  const now = new Date().toISOString()
  const issues = new Map<number, AssignmentIssue>([[1, {
    number: 1, title: 'Compare the two architecture options', body: 'Synthetic assignment context.', url: issueUrl('demo/workspace', 1), state: 'open', stateReason: null, updatedAt: now, fetchedAt: now,
    report: { attempt: 'demo-run-1', outcome: 'ready_for_review', author: 'example-agent', createdAt: now, url: `${issueUrl('demo/workspace', 1)}#issuecomment-1`, body: '## Result\n\nThe comparison is ready.\n\n## Deliverables\n\nA recommendation to start with the simpler option.\n\n## Verification\n\nChecked the two proposals against the acceptance criteria.\n\n## Open questions\n\nConfirm the operational owner before proceeding.' },
  }]])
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
    assignments: {
      async checkCreate() {},
      async create(title, body) {
        const number = issues.size + 1
        const issue: AssignmentIssue = { number, title, body, url: issueUrl('demo/workspace', number), state: 'open', stateReason: null, updatedAt: new Date().toISOString(), fetchedAt: new Date().toISOString() }
        issues.set(number, issue)
        return structuredClone(issue)
      },
      async find(request, parentId) { return [...issues.values()].find(issue => issue.body.startsWith(requestMarker(request, parentId))) },
      async read(repository, number) {
        if (repository !== 'demo/workspace' || !issues.has(number)) throw new Error('This synthetic issue is not available in the preview.')
        return { ...structuredClone(issues.get(number)!), fetchedAt: new Date().toISOString() }
      },
    },
    async load() { return { records: structuredClone(records), warnings: [], commit: 'demo', loadedAt: new Date().toISOString(), jiraConfig, jira } },
    async save(record: RecordFile) {
      const next = { ...record, sha: crypto.randomUUID(), meta: { ...record.meta, updated_at: new Date().toISOString() } }
      records = [...records.filter(r => r.meta.id !== record.meta.id), next]
      return next
    },
    async saveConnected(record, creations) {
      const saved = [record, ...creations].map(item => ({ ...item, sha: crypto.randomUUID(), meta: { ...item.meta, updated_at: new Date().toISOString() } }))
      records = [...records.filter(item => !saved.some(next => next.meta.id === item.meta.id)), ...saved]
      return saved
    },
    async convert(record, kind) {
      const next = { ...convertRecord(record, kind), sha: crypto.randomUUID() }
      records = [...records.filter(r => r.meta.id !== record.meta.id), next]
      return next
    },
  }
}
