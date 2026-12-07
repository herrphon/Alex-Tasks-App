import { describe, expect, it, vi } from 'vitest'
import { ConflictError, GitHubStore, decodeUtf8, encodeUtf8 } from './github'
import { newRecord, serializeRecord } from './model'

const connection = { repository: 'example/private', branch: 'main', token: 'test-token', remember: false }
const response = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status })

describe('GitHub persistence', () => {
  it('does not bind native browser fetch to the store instance', async () => {
    let calls = 0
    vi.stubGlobal('fetch', function (this: unknown) {
      if (this !== undefined && this !== globalThis) throw new TypeError('Illegal invocation')
      return Promise.resolve(response(++calls === 1 ? { private: true } : { sha: 'tree', truncated: false, tree: [] }))
    })
    try {
      await expect(new GitHubStore(connection).load()).resolves.toMatchObject({ records: [] })
      expect(calls).toBe(2)
    } finally { vi.unstubAllGlobals() }
  })
  it('uses the observed blob SHA for writes and never retries a conflict with a newer SHA', async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValueOnce(response({ private: true })).mockResolvedValue(response({}, 409))
    const record = newRecord('task', 'Preserve someone else’s changes'); record.sha = 'observed-version'
    const store = new GitHubStore(connection, request)
    await expect(store.save(record)).rejects.toBeInstanceOf(ConflictError)
    expect(request).toHaveBeenCalledTimes(2)
    const init = request.mock.calls[1][1]!
    const payload = JSON.parse(init.body as string)
    expect(payload.sha).toBe('observed-version')
    expect(payload.branch).toBe('main')
    expect(payload.content).not.toContain('test-token')
  })
  it('distinguishes stale-SHA 422 responses from invalid requests', async () => {
    const record = newRecord('task', 'Check errors'); record.sha = 'old'
    const stale = vi.fn<typeof fetch>().mockResolvedValueOnce(response({ private: true })).mockResolvedValue(response({ message: 'abc does not match def' }, 422))
    await expect(new GitHubStore(connection, stale).save(record)).rejects.toBeInstanceOf(ConflictError)
    const invalid = vi.fn<typeof fetch>().mockResolvedValueOnce(response({ private: true })).mockResolvedValue(response({ message: 'Invalid request' }, 422))
    const error = await new GitHubStore(connection, invalid).save(record).catch(e => e)
    expect(error).not.toBeInstanceOf(ConflictError)
    expect(error.message).toContain('Invalid request')
  })
  it('creates without SHA, preserves Unicode and returns the confirmed revision', async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValueOnce(response({ private: true })).mockResolvedValue(response({ content: { sha: 'saved' } }))
    const record = newRecord('note', 'Notiz ☎️', 'Grüße aus dem Gespräch')
    const result = await new GitHubStore(connection, request).save(record)
    expect(result.sha).toBe('saved')
    const payload = JSON.parse(request.mock.calls[1][1]!.body as string)
    expect(payload).not.toHaveProperty('sha')
    expect(decodeUtf8(payload.content)).toContain(record.body)
  })
  it('reads only data records, caches immutable blobs and reports malformed records', async () => {
    const record = newRecord('task', 'A real record')
    const request = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(response({ private: true }))
      .mockResolvedValueOnce(response({ sha: 'tree-1', truncated: false, tree: [
        { type: 'blob', path: record.path, sha: 'valid-blob' },
        { type: 'blob', path: 'data/tasks/broken.md', sha: 'invalid-blob' },
        { type: 'blob', path: 'README.md', sha: 'not-data' },
      ] }))
      .mockResolvedValueOnce(response({ encoding: 'base64', content: encodeUtf8(serializeRecord(record)) }))
      .mockResolvedValueOnce(response({ encoding: 'base64', content: encodeUtf8('broken content') }))
      .mockResolvedValueOnce(response({ sha: 'tree-2', truncated: false, tree: [{ type: 'blob', path: record.path, sha: 'valid-blob' }] }))
    const store = new GitHubStore(connection, request)
    const first = await store.load()
    expect(first.records).toHaveLength(1)
    expect(first.warnings).toHaveLength(1)
    const second = await store.load()
    expect(second.records[0].sha).toBe('valid-blob')
    expect(request).toHaveBeenCalledTimes(5)
    expect(request.mock.calls[2][0]).toContain('/git/blobs/valid-blob')
  })
  it('refuses partial trees rather than silently hiding tasks', async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValueOnce(response({ private: true })).mockResolvedValue(response({ truncated: true, tree: [] }))
    await expect(new GitHubStore(connection, request).load()).rejects.toThrow('too large')
  })
  it('loads Jira configuration from private blobs and reports a malformed snapshot without dropping tasks', async () => {
    const request = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(response({ private: true }))
      .mockResolvedValueOnce(response({ sha: 'tree', truncated: false, tree: [
        { type: 'blob', path: 'config/jira.json', sha: 'config' },
        { type: 'blob', path: 'data/integrations/jira.json', sha: 'snapshot' },
      ] }))
      .mockResolvedValueOnce(response({ encoding: 'base64', content: encodeUtf8(JSON.stringify({ schema: 1, base_url: 'https://jira.example.test' })) }))
      .mockResolvedValueOnce(response({ encoding: 'base64', content: encodeUtf8('malformed JSON') }))
    const result = await new GitHubStore(connection, request).load()
    expect(result.jiraConfig?.base_url).toBe('https://jira.example.test')
    expect(result.jira).toBeUndefined()
    expect(result.warnings).toHaveLength(1)
    expect(result.records).toEqual([])
  })
  it('refuses writes to a public repository before transmitting any record content', async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(response({ private: false }))
    await expect(new GitHubStore(connection, request).save(newRecord('note', 'Private conversation'))).rejects.toThrow('no longer private')
    expect(request).toHaveBeenCalledTimes(1)
    expect(request.mock.calls[0][1]?.body).toBeUndefined()
  })
})
