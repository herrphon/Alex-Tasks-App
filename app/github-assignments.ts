import type { Connection } from './github'
import { AssignmentRejectedError, repositorySchema, type Assignment, type AssignmentClient, type AssignmentIssue, type AssignmentReport } from './assignment-types'
import { issueUrl, parseReport, requestMarker } from './assignments'

type IssuePayload = { number: number; title: string; body: string | null; state: 'open' | 'closed'; state_reason?: string | null; updated_at: string; pull_request?: unknown }
type CommentPayload = { id: number; body: string; created_at: string; user: { login: string } | null }

export class GitHubAssignments implements AssignmentClient {
  constructor(private connection: Connection, private request: typeof fetch = (input, init) => fetch(input, init)) {}

  private async api<T>(repository: string, path: string, init?: RequestInit): Promise<T> {
    repositorySchema.parse(repository)
    let response: Response
    try {
      response = await this.request(`https://api.github.com/repos/${repository}${path}`, {
        ...init, cache: 'no-store', headers: {
          Accept: 'application/vnd.github+json', Authorization: `Bearer ${this.connection.token}`,
          'X-GitHub-Api-Version': '2022-11-28', ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
        },
      })
    } catch { throw new Error('GitHub could not be reached. A submitted creation may have succeeded; use recovery before trying another assignment.') }
    if (!response.ok) {
      const message = response.status === 401 ? 'Your GitHub token is invalid or expired.'
        : [403, 404, 429].includes(response.status) ? 'Assignment access failed. Check Issues permissions, repository access, organization approval and rate limits.'
        : `GitHub rejected the assignment request (${response.status}).`
      if (init?.method === 'POST' && response.status >= 400 && response.status < 500 && response.status !== 408) throw new AssignmentRejectedError(message)
      throw new Error(message)
    }
    return response.json() as Promise<T>
  }

  async checkCreate() {
    const repository = await this.api<{ private: boolean; has_issues: boolean }>(this.connection.repository, '')
    if (!repository.private) throw new Error('Create assignments in the connected private data repository.')
    if (!repository.has_issues) throw new Error('Enable GitHub Issues in the data repository before creating assignments.')
  }

  private issue(repository: string, value: IssuePayload): AssignmentIssue {
    if (value.pull_request) throw new Error('Link an issue, not a pull request. Deliverable PRs belong on the assignment.')
    if (!Number.isSafeInteger(value.number) || value.number < 1 || !['open', 'closed'].includes(value.state)) throw new Error('GitHub returned an invalid issue.')
    return { number: value.number, title: value.title, body: value.body ?? '', url: issueUrl(repository, value.number), state: value.state,
      stateReason: value.state_reason ?? null, updatedAt: value.updated_at, fetchedAt: new Date().toISOString() }
  }

  async create(title: string, body: string) {
    // The preparation/claim writes may have taken time; recheck visibility immediately before POST.
    try { await this.checkCreate() } catch (error) { throw new AssignmentRejectedError(error instanceof Error ? error.message : 'Could not verify the assignment repository.') }
    return this.issue(this.connection.repository, await this.api<IssuePayload>(this.connection.repository, '/issues', { method: 'POST', body: JSON.stringify({ title, body }) }))
  }

  async find(request: Assignment, parentId: string) {
    let found: AssignmentIssue | undefined
    // Use the source collection, not eventually indexed search. Stop with an error if coverage is incomplete.
    for (let page = 1; page <= 100; page++) {
      const issues = await this.api<IssuePayload[]>(request.repository, `/issues?state=all&sort=created&direction=asc&per_page=100&page=${page}`)
      for (const issue of issues) {
        if (!issue.pull_request && issue.body?.startsWith(requestMarker(request, parentId))) {
          if (found && found.number !== issue.number) throw new Error('Multiple issues match this request. Resolve the duplicate references in GitHub before linking.')
          found = this.issue(request.repository, issue)
        }
      }
      if (issues.length < 100) return found
    }
    throw new Error('Recovery could not inspect the full issue collection. Link the known issue explicitly; no new issue was created.')
  }

  async read(repository: string, number: number) {
    if (!Number.isSafeInteger(number) || number < 1) throw new Error('Invalid issue number')
    const issue = this.issue(repository, await this.api<IssuePayload>(repository, `/issues/${number}`))
    let report: AssignmentReport | undefined
    for (let page = 1; page <= 100; page++) {
      const comments = await this.api<CommentPayload[]>(repository, `/issues/${number}/comments?per_page=100&page=${page}`)
      for (const comment of comments) {
        const parsed = parseReport(comment.body)
        if (parsed) report = { ...parsed, url: `${issue.url}#issuecomment-${comment.id}`, createdAt: comment.created_at, author: comment.user?.login ?? 'Unknown author' }
      }
      if (comments.length < 100) return { ...issue, report, fetchedAt: new Date().toISOString() }
    }
    throw new Error('The complete assignment discussion could not be loaded. Review the issue in GitHub; the latest result is unknown.')
  }
}
