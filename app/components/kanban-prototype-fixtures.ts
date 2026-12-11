// THROWAWAY: synthetic board density, loaded only in development demo mode.
import { demoStore } from '../demo'
import { addDays, localDate, newRecord, type Meta } from '../model'

export async function kanbanDemoStore() {
  const store = demoStore()
  const snapshot = await store.load()
  const today = localDate()
  const platform = snapshot.records.find(r => r.meta.kind === 'team')!.meta.id
  const product = snapshot.records.find(r => r.meta.kind === 'team' && r.meta.id !== platform)!.meta.id
  const people = snapshot.records.filter(r => r.meta.kind === 'person').map(r => r.meta.id)
  const ownership = snapshot.records.find(r => r.meta.kind === 'topic' && r.meta.title === 'Service ownership')!.meta.id
  const learning = snapshot.records.find(r => r.meta.kind === 'topic' && r.meta.title === 'Learning together')!.meta.id
  const items: [string, Partial<Meta>][] = [
    ['Explore a shared component library', { roles: ['Development'], teams: [product], next_action: 'Decide whether this needs a task or a note' }],
    ['Review feedback from the engineering forum', { roles: ['Architecture'], teams: [platform] }],
    ['Map service ownership boundaries', { status: 'Open', roles: ['Architecture'], teams: [platform, product], people: [people[1]], topics: [ownership], next_action: 'Sketch the boundaries between the two services' }],
    ['Plan the next learning session', { status: 'Open', roles: ['People Management'], teams: [product], people: [people[0], people[2]], topics: [learning], next_action: 'Gather two topic suggestions' }],
    ['Simplify the release checklist', { status: 'In Progress', roles: ['Development'], teams: [platform], next_action: 'Try the shorter checklist on a sample release', focus: true, due: addDays(today, 3) }],
    ['Prepare growth conversation notes', { status: 'In Progress', roles: ['People Management'], teams: [product], people: [people[2]], topics: [learning], next_action: 'Write down specific feedback examples' }],
    ['Get feedback on the API boundaries', { status: 'Waiting', roles: ['Architecture', 'Development'], teams: [product], people: [people[0], people[1]], topics: [ownership, learning], responsibility: 'Follow up', follow_up: today, next_action: 'Ask the reviewers about the open tradeoff' }],
    ['Confirm the mentoring match', { status: 'Waiting', roles: ['People Management'], teams: [platform], responsibility: 'Follow up', follow_up: addDays(today, 2), next_action: 'Check whether both people have time' }],
    ['Track the shared runner rollout', { status: 'Waiting', roles: ['Development'], teams: [platform], responsibility: 'Observe', next_action: 'Review the next rollout update' }],
    ['Share the decision record template', { status: 'Done', roles: ['Architecture'], teams: [platform] }],
    ['Close the feedback loop', { status: 'Done', roles: ['People Management'], teams: [product] }],
  ]
  for (const [title, patch] of items) {
    const record = newRecord('task', title, 'Synthetic prototype task. Explore the layout and interactions; all changes stay in memory.')
    record.meta = { ...record.meta, ...patch }
    await store.save(record)
  }
  return store
}
