import { createHash } from 'node:crypto'
import { jiraKeys, jiraSnapshotSchema, type JiraConfig, type JiraEntry, type JiraSnapshot, type JiraTicket } from '../../app/jira.ts'
import { type RecordFile } from '../../app/model.ts'
import { JiraRequestError } from './jira-client.ts'

export function changesBetween(previous: JiraTicket | null, next: JiraTicket): string[] {
  if (!previous) return ['Initial snapshot']
  const changes: string[] = []
  if (previous.status !== next.status || previous.status_category !== next.status_category) changes.push(`Status: ${previous.status} → ${next.status}`)
  if (JSON.stringify(previous.assignee) !== JSON.stringify(next.assignee)) changes.push('Assignee changed')
  if (previous.comment_total !== next.comment_total || JSON.stringify(previous.comments) !== JSON.stringify(next.comments)) changes.push('Discussion updated')
  if (previous.summary !== next.summary) changes.push('Summary changed')
  if (previous.updated_at !== next.updated_at && changes.length === 0) changes.push('Ticket updated')
  return changes
}

export async function syncJira({ config, records, previous, fetchTicket, now = new Date().toISOString(), runUrl = null }: {
  config: JiraConfig; records: RecordFile[]; previous?: JiraSnapshot;
  fetchTicket?: (key: string) => Promise<JiraTicket>; now?: string; runUrl?: string | null
}): Promise<JiraSnapshot> {
  const compatible = previous?.base_url === config.base_url ? previous : undefined
  const keys = [...new Set(records.flatMap(record => jiraKeys(record, config)))].sort()
  const retained = Object.fromEntries(keys.flatMap(key => compatible?.issues[key] ? [[key, compatible.issues[key]]] : []))
  const base = {
    schema: 1 as const, base_url: config.base_url, issues: retained,
    last_attempt_at: compatible?.last_attempt_at ?? null, last_success_at: compatible?.last_success_at ?? null,
    run_url: runUrl, error: null,
  }
  if (!config.enabled) return { ...base, state: 'disabled' }
  if (!fetchTicket) return { ...base, state: 'not_configured', error: {
    code: 'auth_missing', message: 'Configure the JIRA_API_TOKEN Actions secret in the private data repository.',
  } }
  const issues: Record<string, JiraEntry> = {}
  for (const key of keys) {
    const old = compatible?.issues[key]
    try {
      const ticket = await fetchTicket(key)
      const version = createHash('sha256').update(JSON.stringify(ticket)).digest('hex')
      const changed = old?.version !== version
      issues[key] = {
        key, url: `${config.base_url}/browse/${ticket.key}`, ticket, version,
        changed_at: changed ? now : old?.changed_at ?? now,
        changes: changed ? changesBetween(old?.ticket ?? null, ticket) : old?.changes ?? [],
        last_attempt_at: now, last_success_at: now, error: null,
      }
    } catch (error) {
      issues[key] = {
        key, url: old?.url ?? `${config.base_url}/browse/${key}`, ticket: old?.ticket ?? null,
        version: old?.version ?? null, changed_at: old?.changed_at ?? null, changes: old?.changes ?? [],
        last_attempt_at: now, last_success_at: old?.last_success_at ?? null,
        error: error instanceof JiraRequestError ? error.info : { code: 'invalid_response', message: 'The Jira snapshot could not be refreshed. The previous successful data is retained.' },
      }
    }
  }
  const failures = Object.values(issues).filter(entry => entry.error)
  return jiraSnapshotSchema.parse({
    ...base, issues, last_attempt_at: now,
    last_success_at: failures.length === 0 ? now : base.last_success_at,
    state: failures.length === 0 ? 'ready' : failures.length === keys.length ? 'error' : 'partial',
    error: failures[0]?.error ?? null,
  })
}
