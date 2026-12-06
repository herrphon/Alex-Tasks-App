import { describe, expect, it, vi } from 'vitest'
import { jiraConfigSchema } from '../../app/jira'
import { JiraClient } from './jira-client'

const config = jiraConfigSchema.parse({ schema: 1, base_url: 'https://jira.example.test/jira', comment_limit: 2 })
const response = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })
const issue = { key: 'DEMO-1', fields: {
  summary: 'Source title', updated: '2026-12-06T10:00:00.000+0100',
  status: { name: 'Waiting for reporter', statusCategory: { key: 'indeterminate' } },
  assignee: null, reporter: { name: 'reporter', displayName: 'Example Reporter' },
} }
const comment = (id: string) => ({ id, body: 'Source wiki text {code}example{code}', author: { displayName: 'Example Author' }, created: '2026-12-06T09:00:00.000+0000' })

describe('Jira Data Center REST client', () => {
  it('reads the last comments even when the server caps pagination; uses GET and bearer auth only', async () => {
    const request = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(response(issue))
      .mockResolvedValueOnce(response({ startAt: 0, maxResults: 1, total: 4, comments: [comment('1')] }))
      .mockResolvedValueOnce(response({ startAt: 2, maxResults: 1, total: 4, comments: [comment('3')] }))
      .mockResolvedValueOnce(response({ startAt: 3, maxResults: 1, total: 4, comments: [comment('4')] }))
    const result = await new JiraClient(config, 'test-secret', request).ticket('DEMO-1')
    expect(result.comments.map(item => item.id)).toEqual(['3', '4'])
    expect(result.updated_at).toBe('2026-12-06T09:00:00.000Z')
    expect(result.assignee).toBeNull()
    for (const [url, options] of request.mock.calls) {
      expect(String(url)).toMatch(/^https:\/\/jira\.example\.test\/jira\/rest\/api\/2\/issue\/DEMO-1/)
      expect(options?.method).toBe('GET')
      expect(options?.redirect).toBe('manual')
      expect(options?.headers).toMatchObject({ Authorization: 'Bearer test-secret' })
      expect(options?.body).toBeUndefined()
    }
  })
  it('does not follow login redirects or expose returned bodies in errors', async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(response({ private: 'Do not log this response' }, 302))
    await expect(new JiraClient(config, 'test-secret', request).ticket('DEMO-1')).rejects.toMatchObject({ info: { code: 'redirect' } })
    expect(request).toHaveBeenCalledTimes(1)
  })
  it('sanitizes network failures and rejects credential-bearing base URLs', async () => {
    const request = vi.fn<typeof fetch>().mockRejectedValue(new Error('request failed with test-secret'))
    await expect(new JiraClient(config, 'test-secret', request).ticket('DEMO-1')).rejects.not.toThrow('test-secret')
    expect(() => jiraConfigSchema.parse({ schema: 1, base_url: 'https://user:password@jira.example.test' })).toThrow()
  })
  it('rejects HTML login pages that return HTTP 200', async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(new Response('<html>Sign in</html>'))
    await expect(new JiraClient(config, 'test-secret', request).ticket('DEMO-1')).rejects.toMatchObject({ info: { code: 'invalid_response' } })
  })
})
