import { z } from 'zod'
import { jiraConfigSchema, jiraKeySchema, jiraTicketSchema, type JiraConfig, type JiraErrorInfo, type JiraTicket } from '../../app/jira.ts'

export class JiraRequestError extends Error {
  constructor(public info: JiraErrorInfo) { super(info.message) }
}
const userSchema = z.object({ key: z.string().optional(), name: z.string().optional(), displayName: z.string().optional() }).passthrough()
const commentSchema = z.object({
  id: z.string(), author: userSchema.optional(), body: z.string(), created: z.string(), updated: z.string().optional(),
}).passthrough()
const pageSchema = z.object({
  startAt: z.number().int().nonnegative(), total: z.number().int().nonnegative(),
  maxResults: z.number().int().positive(), comments: z.array(commentSchema),
}).passthrough()
const issueSchema = z.object({ key: jiraKeySchema, fields: z.object({
  summary: z.string(), updated: z.string(),
  status: z.object({ name: z.string(), statusCategory: z.object({ key: z.string() }) }),
  assignee: userSchema.nullable(), reporter: userSchema.nullable().optional(),
}) }).passthrough()

const errorForStatus = (status: number): JiraErrorInfo => {
  if (status === 401) return { code: 'unauthorized', message: 'Jira authentication failed. Replace or renew the Actions token.' }
  if (status === 403) return { code: 'forbidden', message: 'The sync account does not have access to this Jira resource.' }
  if (status === 404) return { code: 'not_found', message: 'The Jira issue was not found or is not visible to the sync account.' }
  if (status === 429) return { code: 'rate_limited', message: 'Jira rate-limited this sync. The next scheduled run can retry.' }
  if (status >= 300 && status < 400) return { code: 'redirect', message: 'Jira redirected the API request. Check the base URL and bearer-token/SSO configuration.' }
  return { code: 'server_error', message: `Jira returned HTTP ${status}. The previous successful snapshot is retained.` }
}

export class JiraClient {
  private config: JiraConfig
  constructor(config: JiraConfig, private token: string, private request: typeof fetch = (input, init) => fetch(input, init)) {
    this.config = jiraConfigSchema.parse(config)
    if (!token.trim()) throw new JiraRequestError({ code: 'auth_missing', message: 'Configure the JIRA_API_TOKEN Actions secret in the private data repository.' })
  }

  private async get<T>(path: string, schema: { parse: (value: unknown) => T }): Promise<T> {
    const url = new URL(`rest/api/2/${path}`, `${this.config.base_url}/`)
    let response: Response
    try {
      response = await this.request(url, {
        method: 'GET', redirect: 'manual', signal: AbortSignal.timeout(25_000),
        headers: { Accept: 'application/json', Authorization: `Bearer ${this.token}` },
      })
    } catch { throw new JiraRequestError({ code: 'network', message: 'Jira could not be reached or timed out. The previous successful snapshot is retained.' }) }
    if (!response.ok) throw new JiraRequestError(errorForStatus(response.status))
    try { return schema.parse(await response.json()) }
    catch { throw new JiraRequestError({ code: 'invalid_response', message: 'Jira returned an unexpected API response. Check API access and the Data Center version.' }) }
  }

  async ticket(key: string): Promise<JiraTicket> {
    jiraKeySchema.parse(key)
    const issue = await this.get(`issue/${key}?fields=summary,status,assignee,reporter,updated`, issueSchema)
    const commentPath = `issue/${key}/comment`
    const first = await this.get(`${commentPath}?startAt=0&maxResults=1`, pageSchema)
    const comments: z.infer<typeof commentSchema>[] = []
    let start = Math.max(0, first.total - this.config.comment_limit)
    const target = first.total
    // Jira DC may cap maxResults below the requested size. Follow the actual page size.
    while (start < target) {
      const page = start === 0 && target <= 1 ? first : await this.get(`${commentPath}?startAt=${start}&maxResults=${this.config.comment_limit}`, pageSchema)
      if (page.startAt !== start || !page.comments.length) throw new JiraRequestError({ code: 'invalid_response', message: 'Jira comments changed during pagination. Retry on the next sync.' })
      comments.push(...page.comments)
      start += page.comments.length
    }
    const person = (user: z.infer<typeof userSchema> | null | undefined) => user ? {
      id: user.key || user.name || user.displayName || 'unknown', name: user.displayName || user.name || 'Unknown user',
    } : null
    try {
      return jiraTicketSchema.parse({
        key: issue.key, summary: issue.fields.summary, status: issue.fields.status.name,
        status_category: issue.fields.status.statusCategory.key,
        assignee: person(issue.fields.assignee), reporter: person(issue.fields.reporter),
        updated_at: new Date(issue.fields.updated).toISOString(), comment_total: first.total,
        comments: comments.slice(-this.config.comment_limit).map(comment => ({
          id: comment.id, author: person(comment.author)?.name || 'Unknown user',
          created_at: new Date(comment.created).toISOString(), updated_at: new Date(comment.updated || comment.created).toISOString(),
          body: comment.body.slice(0, 16000), truncated: comment.body.length > 16000,
        })),
      })
    } catch { throw new JiraRequestError({ code: 'invalid_response', message: 'Jira returned invalid issue or comment metadata.' }) }
  }
}
