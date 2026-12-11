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

/** Recognize browse links independently of whether the containing record is synced. */
export function jiraBrowseLinks(record: RecordFile, config?: JiraConfig): { key: string; url: string }[] {
  const base = config ? new URL(`${config.base_url}/`) : undefined
  const links = record.meta.links.flatMap(link => {
    try {
      const url = new URL(link)
      if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return []
      const browsePath = base ? `${base.pathname}browse/` : undefined
      if (base && (url.origin !== base.origin || !url.pathname.startsWith(browsePath!))) return []
      const key = browsePath ? url.pathname.slice(browsePath.length).replace(/\/$/, '') : url.pathname.match(/\/browse\/([^/]+)\/?$/)?.[1]
      const parsed = jiraKeySchema.safeParse(key)
      return parsed.success ? [{ key: parsed.data, url: url.href }] : []
    } catch { return [] }
  })
  const unique = new Map<string, { key: string; url: string }>()
  for (const link of links) if (!unique.has(link.key)) unique.set(link.key, link)
  return [...unique.keys()].sort().map(key => unique.get(key)!)
}

export function jiraLinkKeys(record: RecordFile, config?: JiraConfig): string[] {
  return jiraBrowseLinks(record, config).map(link => link.key)
}

/** Only explicit browse links on eligible tasks select tickets for synchronization. */
export function jiraKeys(record: RecordFile, config?: JiraConfig): string[] {
  return config && isOpen(record) ? jiraLinkKeys(record, config) : []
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
