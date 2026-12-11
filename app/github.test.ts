import { describe, expect, it, vi } from 'vitest'
import { ConflictError, GitHubStore, decodeUtf8, encodeUtf8 } from './github'
import { newRecord, serializeRecord } from './model'

const connection = { repository: 'example/private', branch: 'main', token: 'test-token', remember: false }
const response = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status })

describe('atomic task and note conversion', () => {
  const source = () => {
    const record = newRecord('note', 'Original note', 'Preserve this conversation.\n')
    record.sha = 'source-sha'
    return record
  }
  function prepare(record: ReturnType<typeof source>, options: { stale?: boolean; occupied?: boolean; race?: boolean } = {}) {
    return vi.fn<typeof fetch>()
      .mockResolvedValueOnce(response({ private: true }))
      .mockResolvedValueOnce(response({ object: { sha: 'observed-head' } }))
      .mockResolvedValueOnce(response({ tree: { sha: 'observed-tree' } }))
      .mockResolvedValueOnce(response({ truncated: false, tree: [
        { path: record.path, sha: options.stale ? 'someone-elses-edit' : record.sha, type: 'blob', mode: '100644' },
        ...(options.occupied ? [{ path: `data/tasks/${record.meta.id}.md`, sha: 'occupied', type: 'blob', mode: '100644' }] : []),
      ] }))
      .mockResolvedValueOnce(response({ sha: 'converted-blob' }))
      .mockResolvedValueOnce(response({ sha: 'converted-tree' }))
      .mockResolvedValueOnce(response({ sha: 'converted-commit' }))
      .mockResolvedValueOnce(options.race ? response({ message: 'Update is not a fast forward' }, 422) : response({ object: { sha: 'converted-commit' } }))
  }
  it('deletes the old path and creates the new path in one non-force branch update', async () => {
    const record = source()
    const request = prepare(record)
    const result = await new GitHubStore(connection, request).convert(record, 'task')
    expect(result.meta.id).toBe(record.meta.id)
    expect(result.meta.kind).toBe('task')
    expect(result.body).toBe(record.body)
    expect(result.sha).toBe('converted-blob')
    const tree = JSON.parse(request.mock.calls[5][1]!.body as string)
    expect(tree).toEqual({ base_tree: 'observed-tree', tree: [
      { path: record.path, mode: '100644', type: 'blob', sha: null },
      { path: result.path, mode: '100644', type: 'blob', sha: 'converted-blob' },
    ] })
    expect(JSON.parse(request.mock.calls[6][1]!.body as string).parents).toEqual(['observed-head'])
    expect(JSON.parse(request.mock.calls[7][1]!.body as string)).toEqual({ sha: 'converted-commit', force: false })
    expect(request.mock.calls.filter(([, init]) => init?.method === 'PATCH')).toHaveLength(1)
    expect(request.mock.calls.some(([url]) => String(url).includes('/contents/'))).toBe(false)
  })
  it('does not stage writes when the source changed or the destination is occupied', async () => {
    const record = source()
    const stale = prepare(record, { stale: true })
    await expect(new GitHubStore(connection, stale).convert(record, 'task')).rejects.toBeInstanceOf(ConflictError)
    expect(stale).toHaveBeenCalledTimes(4)
    const occupied = prepare(record, { occupied: true })
    await expect(new GitHubStore(connection, occupied).convert(record, 'task')).rejects.toThrow('already exists')
    expect(occupied).toHaveBeenCalledTimes(4)
  })
  it('does not force or retry after a competing branch update', async () => {
    const record = source()
    const request = prepare(record, { race: true })
    await expect(new GitHubStore(connection, request).convert(record, 'task')).rejects.toBeInstanceOf(ConflictError)
    expect(request).toHaveBeenCalledTimes(8)
    expect(record.sha).toBe('source-sha')
    expect(record.meta.kind).toBe('note')
  })
})

describe('atomic creation of connected records', () => {
  function fixture(options: { stale?: boolean; occupied?: boolean; race?: boolean; truncated?: boolean; fresh?: boolean; public?: boolean } = {}) {
    const record = newRecord('task', 'Connect context', 'Original notes remain intact.\n')
    if (!options.fresh) record.sha = 'observed-source'
    record.meta.custom = { preserve: true }
    const person = newRecord('person', 'Taylor Example')
    const note = newRecord('note', 'Discussion')
    record.meta.people = [person.meta.id]; record.meta.related = [note.meta.id]
    const request = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(response({ private: !options.public }))
      .mockResolvedValueOnce(response({ object: { sha: 'observed-head' } }))
      .mockResolvedValueOnce(response({ tree: { sha: 'observed-tree' } }))
      .mockResolvedValueOnce(response({ truncated: !!options.truncated, tree: [
        ...(options.fresh ? [] : [{ path: record.path, sha: options.stale ? 'remote-edit' : record.sha, type: 'blob', mode: '100644' }]),
        ...(options.occupied ? [{ path: person.path, sha: 'occupied', type: 'blob', mode: '100644' }] : []),
        { path: 'data/notes/unrelated.md', sha: 'keep-this', type: 'blob', mode: '100644' },
      ] }))
      .mockResolvedValueOnce(response({ sha: 'saved-parent' }))
      .mockResolvedValueOnce(response({ sha: 'saved-person' }))
      .mockResolvedValueOnce(response({ sha: 'saved-note' }))
      .mockResolvedValueOnce(response({ sha: 'new-tree' }))
      .mockResolvedValueOnce(response({ sha: 'new-commit' }))
      .mockResolvedValueOnce(options.race ? response({ message: 'Update is not a fast forward' }, 422) : response({ object: { sha: 'new-commit' } }))
    return { record, creations: [person, note], request }
  }
  it.each([false, true])('publishes the parent and new records together (new parent: %s)', async fresh => {
    const { record, creations, request } = fixture({ fresh })
    const saved = await new GitHubStore(connection, request).saveConnected(record, creations)
    expect(saved.map(item => item.sha)).toEqual(['saved-parent', 'saved-person', 'saved-note'])
    expect(saved[0]).toMatchObject({ body: record.body, meta: { custom: { preserve: true }, people: record.meta.people, related: record.meta.related } })
    const tree = JSON.parse(request.mock.calls[7][1]!.body as string)
    expect(tree.base_tree).toBe('observed-tree')
    expect(tree.tree.map((item: { path: string }) => item.path)).toEqual([record.path, ...creations.map(item => item.path)])
    expect(JSON.parse(request.mock.calls[8][1]!.body as string).parents).toEqual(['observed-head'])
    expect(JSON.parse(request.mock.calls[9][1]!.body as string)).toEqual({ sha: 'new-commit', force: false })
    expect(record.sha).toBe(fresh ? undefined : 'observed-source')
    expect(creations.every(item => !item.sha)).toBe(true)
  })
  it.each(['stale', 'occupied', 'truncated'] as const)('does not stage writes for %s data', async problem => {
    const { record, creations, request } = fixture({ [problem]: true })
    await expect(new GitHubStore(connection, request).saveConnected(record, creations)).rejects.toThrow()
    expect(request).toHaveBeenCalledTimes(4)
  })
  it('rejects a competing branch update without forcing, retrying, or changing the draft', async () => {
    const { record, creations, request } = fixture({ race: true })
    await expect(new GitHubStore(connection, request).saveConnected(record, creations)).rejects.toBeInstanceOf(ConflictError)
    expect(request).toHaveBeenCalledTimes(10)
    expect(record.sha).toBe('observed-source')
    expect(creations.every(item => !item.sha)).toBe(true)
  })
  it('rejects public repositories and unlinked or duplicate new records', async () => {
    const { record, creations, request } = fixture({ public: true })
    await expect(new GitHubStore(connection, request).saveConnected(record, creations)).rejects.toThrow('no longer private')
    expect(request).toHaveBeenCalledTimes(1)
    const unused = vi.fn<typeof fetch>()
    const store = new GitHubStore(connection, unused)
    await expect(store.saveConnected(record, [...creations, creations[0]])).rejects.toThrow('distinct')
    await expect(store.saveConnected(record, [newRecord('team', 'Not linked')])).rejects.toThrow('linked')
    expect(unused).not.toHaveBeenCalled()
  })
})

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
  it('batches multiple missing blobs via GraphQL and falls back to REST when GraphQL fails', async () => {
    const first = newRecord('task', 'First batched task')
    const second = newRecord('note', 'Second batched note')
    const sha1 = '1'.repeat(40)
    const sha2 = '2'.repeat(40)
    const jiraSha = '3'.repeat(40)
    const gqlRequest = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(response({ private: true }))
      .mockResolvedValueOnce(response({ sha: 'tree-gql', truncated: false, tree: [
        { type: 'blob', path: first.path, sha: sha1 },
        { type: 'blob', path: second.path, sha: sha2 },
        { type: 'blob', path: 'config/jira.json', sha: jiraSha },
      ] }))
      .mockResolvedValueOnce(response({ data: { repository: {
        b0: { oid: sha1, text: serializeRecord(first) },
        b1: { oid: sha2, text: serializeRecord(second) },
        b2: { oid: jiraSha, text: JSON.stringify({ schema: 1, base_url: 'https://jira.example.test' }) },
      } } }))
    const loaded = await new GitHubStore(connection, gqlRequest).load()
    expect(loaded.records).toHaveLength(2)
    expect(loaded.jiraConfig?.base_url).toBe('https://jira.example.test')
    expect(gqlRequest).toHaveBeenCalledTimes(3)
    expect(String(gqlRequest.mock.calls[2][0])).toBe('https://api.github.com/graphql')

    // Automatic fallback to REST when GraphQL fails or omits a blob
    const fallbackRequest = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(response({ private: true }))
      .mockResolvedValueOnce(response({ sha: 'tree-fallback', truncated: false, tree: [
        { type: 'blob', path: first.path, sha: sha1 },
        { type: 'blob', path: second.path, sha: sha2 },
      ] }))
      .mockResolvedValueOnce(response({ message: 'GraphQL unavailable' }, 502))
      .mockResolvedValueOnce(response({ encoding: 'base64', content: encodeUtf8(serializeRecord(first)) }))
      .mockResolvedValueOnce(response({ encoding: 'base64', content: encodeUtf8(serializeRecord(second)) }))
    const fallback = await new GitHubStore(connection, fallbackRequest).load()
    expect(fallback.records).toHaveLength(2)
    expect(fallbackRequest).toHaveBeenCalledTimes(5)
    expect(fallbackRequest.mock.calls[3][1]?.cache).toBe('default')
    expect(fallbackRequest.mock.calls[1][1]?.cache).toBe('no-store')
  })
  it('uses persistent SHA blob cache across store instances and prunes stale entries', async () => {
    const memory = new Map<string, string>([['stale'.padEnd(40, '0'), 'old content']])
    const persistentCache = {
      async getMany(shas: string[]) {
        const out = new Map<string, string>()
        for (const sha of shas) { const hit = memory.get(sha); if (hit !== undefined) out.set(sha, hit) }
        return out
      },
      async setMany(entries: Iterable<[string, string]>) { for (const [k, v] of entries) memory.set(k, v) },
      async prune(active: Set<string>) { for (const key of Array.from(memory.keys())) if (!active.has(key)) memory.delete(key) },
      async clear() { memory.clear() },
    }
    const task = newRecord('task', 'Cached across reloads')
    const sha = 'a'.repeat(40)
    const coldRequest = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(response({ private: true }))
      .mockResolvedValueOnce(response({ sha: 'tree-1', truncated: false, tree: [{ type: 'blob', path: task.path, sha }] }))
      .mockResolvedValueOnce(response({ encoding: 'base64', content: encodeUtf8(serializeRecord(task)) }))
    const cold = await new GitHubStore(connection, coldRequest, persistentCache).load()
    expect(cold.records).toHaveLength(1)
    expect(coldRequest).toHaveBeenCalledTimes(3)
    expect(memory.has(sha)).toBe(true)
    expect(memory.has('stale'.padEnd(40, '0'))).toBe(false)

    // New GitHubStore instance (simulating page reload) hits persistent cache with 0 blob fetches
    const warmRequest = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(response({ private: true }))
      .mockResolvedValueOnce(response({ sha: 'tree-1', truncated: false, tree: [{ type: 'blob', path: task.path, sha }] }))
    const warm = await new GitHubStore(connection, warmRequest, persistentCache).load()
    expect(warm.records).toHaveLength(1)
    expect(warm.records[0].meta.title).toBe('Cached across reloads')
    expect(warmRequest).toHaveBeenCalledTimes(2)
  })
})
