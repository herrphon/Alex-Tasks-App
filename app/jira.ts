import { z } from 'zod'
import { isOpen, type RecordFile } from './model'

export const jiraConfigPath = 'config/jira.json'
export const jiraSnapshotPath = 'data/integrations/jira.json'
export const jiraKeySchema = z.string().regex(/^[A-Z][A-Z0-9_]*-[1-9]\d*$/)
const timestamp = z.iso.datetime()
const baseUrl = z.string().url().refine(value => {
  const url = new URL(value)
  return url.protocol === 'https:' && !url.username && !url.password && !url.search && !url.hash
}, 'Use an HTTPS Jira base URL without credentials, query or fragment').transform(value => value.replace(/\/+$/, ''))

export const jiraConfigSchema = z.object({
  schema: z.literal(1),
  base_url: baseUrl,
  enabled: z.boolean().default(true),
  comment_limit: z.number().int().min(1).max(20).default(5),
})
export type JiraConfig = z.infer<typeof jiraConfigSchema>

const actor = z.object({ id: z.string(), name: z.string() })
export const jiraTicketSchema = z.object({
  key: jiraKeySchema,
  summary: z.string(),
  status: z.string(),
  status_category: z.string(),
  assignee: actor.nullable(),
  reporter: actor.nullable(),
  updated_at: timestamp,
  comment_total: z.number().int().nonnegative(),
  comments: z.array(z.object({
    id: z.string(), author: z.string(), created_at: timestamp, updated_at: timestamp,
    body: z.string(), truncated: z.boolean(),
  })),
})
export type JiraTicket = z.infer<typeof jiraTicketSchema>

export const jiraErrorSchema = z.object({
  code: z.enum(['auth_missing', 'automation_unavailable', 'unauthorized', 'forbidden', 'not_found', 'rate_limited', 'redirect', 'network', 'invalid_response', 'server_error']),
  message: z.string(),
})
export type JiraErrorInfo = z.infer<typeof jiraErrorSchema>
export const jiraEntrySchema = z.object({
  key: jiraKeySchema,
  url: z.string().url().startsWith('https://'),
  ticket: jiraTicketSchema.nullable(),
  version: z.string().nullable(),
  changed_at: timestamp.nullable(),
  changes: z.array(z.string()),
  last_attempt_at: timestamp,
  last_success_at: timestamp.nullable(),
  error: jiraErrorSchema.nullable(),
})
export type JiraEntry = z.infer<typeof jiraEntrySchema>
export const jiraSnapshotSchema = z.object({
  schema: z.literal(1),
  base_url: baseUrl,
  state: z.enum(['ready', 'partial', 'error', 'disabled', 'not_configured']),
  last_attempt_at: timestamp.nullable(),
  last_success_at: timestamp.nullable(),
  run_url: z.string().url().startsWith('https://github.com/').nullable(),
  error: jiraErrorSchema.nullable(),
  issues: z.record(jiraKeySchema, jiraEntrySchema),
})
export type JiraSnapshot = z.infer<typeof jiraSnapshotSchema>

/** Only explicit browse links to the configured Jira instance select tickets. */
export function jiraKeys(record: RecordFile, config?: JiraConfig): string[] {
  if (!config || !isOpen(record)) return []
  const base = new URL(`${config.base_url}/`)
  const browsePath = `${base.pathname}browse/`
  const keys = record.meta.links.flatMap(link => {
    try {
      const url = new URL(link)
      if (url.origin !== base.origin || url.username || url.password || !url.pathname.startsWith(browsePath)) return []
      const key = url.pathname.slice(browsePath.length).replace(/\/$/, '')
      return jiraKeySchema.safeParse(key).success ? [key] : []
    } catch { return [] }
  })
  return [...new Set(keys)].sort()
}

export function jiraEntries(record: RecordFile, config?: JiraConfig, snapshot?: JiraSnapshot): JiraEntry[] {
  if (!config || !snapshot || snapshot.base_url !== config.base_url) return []
  return jiraKeys(record, config).flatMap(key => snapshot.issues[key] ? [snapshot.issues[key]] : [])
}

export function hasJiraUpdate(record: RecordFile, config?: JiraConfig, snapshot?: JiraSnapshot): boolean {
  return jiraEntries(record, config, snapshot).some(entry => entry.version && entry.version !== record.meta.jira_seen[entry.key])
}

export function jiraReviewVersions(entries: JiraEntry[]): Record<string, string> {
  return Object.fromEntries(entries.filter(entry => entry.version && !entry.error).map(entry => [entry.key, entry.version!]))
}
