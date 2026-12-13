import { describe, expect, it, vi } from 'vitest'
import { GitHubAssignments } from './github-assignments'
import { AssignmentRejectedError, type Assignment } from './assignment-types'
import { reportMarker, requestMarker } from './assignments'

const connection = { repository: 'example/private', branch: 'main', token: 'test-token', remember: false }
const response = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })
const issue = { number: 7, title: 'Review the guide', body: 'Scope', state: 'open', updated_at: '2026-12-01T10:00:00Z' }
const request: Assignment = { request_id: 'f08700c9-85ea-4f36-96ac-219f468a9889', repository: connection.repository, requested_at: '2026-12-01T10:00:00Z', phase: 'submitted' }

describe('GitHub assignment transport', () => {
  it('creates only in the private data repository, without assigning an agent', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(response({ private: true, has_issues: true })).mockResolvedValueOnce(response(issue, 201))
    const created = await new GitHubAssignments(connection, fetcher).create('Review the guide', 'Bounded scope')
    expect(created.url).toBe('https://github.com/example/private/issues/7')
    expect(JSON.parse(fetcher.mock.calls[1][1]!.body as string)).toEqual({ title: 'Review the guide', body: 'Bounded scope' })
    expect(fetcher.mock.calls.every(([url]) => String(url).startsWith('https://api.github.com/repos/example/private'))).toBe(true)
    expect(fetcher.mock.calls.every(([url]) => !String(url).includes(connection.token))).toBe(true)
  })
  it('rejects a visibility change before POST', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(response({ private: false, has_issues: true }))
    await expect(new GitHubAssignments(connection, fetcher).create('Title', 'Body')).rejects.toBeInstanceOf(AssignmentRejectedError)
    expect(fetcher).toHaveBeenCalledOnce()
  })
  it.each([403, 422, 429])('distinguishes definitive HTTP %s rejection from an ambiguous response', async status => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(response({ private: true, has_issues: true })).mockResolvedValueOnce(response({}, status))
    await expect(new GitHubAssignments(connection, fetcher).create('Title', 'Body')).rejects.toBeInstanceOf(AssignmentRejectedError)
  })
  it('does not classify a lost response or server failure as a safe-to-repeat rejection', async () => {
    for (const failure of [Promise.resolve(response({}, 503)), Promise.resolve(null)]) {
      const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(response({ private: true, has_issues: true })).mockImplementationOnce(async () => {
        const result = await failure
        if (!result) throw new TypeError('Network lost')
        return result
      })
      try { await new GitHubAssignments(connection, fetcher).create('Title', 'Body'); expect.fail('Expected a failure') }
      catch (error) { expect(error).toBeInstanceOf(Error); expect(error).not.toBeInstanceOf(AssignmentRejectedError) }
    }
  })
  it('recovers a closed issue beyond the first page without relying on search indexing', async () => {
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(response(Array.from({ length: 100 }, (_, i) => ({ ...issue, number: i + 1 }))))
      .mockResolvedValueOnce(response([{ ...issue, number: 123, state: 'closed', state_reason: 'completed', body: `${requestMarker(request, 'task-example')}\n\nOriginal scope` }]))
    const recovered = await new GitHubAssignments(connection, fetcher).find(request, 'task-example')
    expect(recovered).toMatchObject({ number: 123, state: 'closed', stateReason: 'completed' })
    expect(fetcher.mock.calls[1][0]).toContain('state=all&sort=created&direction=asc&per_page=100&page=2')
    expect(fetcher.mock.calls.some(([url]) => String(url).includes('/search'))).toBe(false)
  })
  it('does not choose an arbitrary issue when request markers are duplicated', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(response([7, 8].map(number => ({ ...issue, number, body: requestMarker(request, 'task-example') }))))
    await expect(new GitHubAssignments(connection, fetcher).find(request, 'task-example')).rejects.toThrow('Multiple issues')
  })
  it('reads all result pages and a new running attempt supersedes a previous ready result', async () => {
    const comments = Array.from({ length: 100 }, (_, index) => ({ id: index + 1, body: index ? 'Ordinary comment' : `${reportMarker('run-1')}\nReady.`, created_at: issue.updated_at, user: { login: 'example-agent' } }))
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(response(issue))
      .mockResolvedValueOnce(response(comments))
      .mockResolvedValueOnce(response([{ id: 101, body: `${reportMarker('run-2', 'running')}\nRevising the draft.`, created_at: issue.updated_at, user: { login: 'example-agent' } }]))
    const result = await new GitHubAssignments(connection, fetcher).read('example/private', 7)
    expect(result.report).toMatchObject({ attempt: 'run-2', outcome: 'running', url: 'https://github.com/example/private/issues/7#issuecomment-101' })
  })
  it('does not return a partial success when comments cannot be read', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValueOnce(response(issue)).mockResolvedValueOnce(response({}, 403))
    await expect(new GitHubAssignments(connection, fetcher).read('example/private', 7)).rejects.toThrow('Issues permissions')
  })
  it('rejects PRs and malformed repository paths before sending credentials', async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(response({ ...issue, pull_request: {} }))
    await expect(new GitHubAssignments(connection, fetcher).read('example/private', 7)).rejects.toThrow('not a pull request')
    fetcher.mockClear()
    await expect(new GitHubAssignments(connection, fetcher).read('example/../../evil.test', 7)).rejects.toThrow()
    expect(fetcher).not.toHaveBeenCalled()
  })
})
