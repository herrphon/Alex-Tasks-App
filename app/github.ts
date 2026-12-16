import { convertRecord, parseRecord, serializeRecord, type ConvertibleKind, type RecordFile, type Snapshot } from './model'
import { jiraConfigPath, jiraSnapshotPath, jiraConfigSchema, jiraSnapshotSchema } from './jira'
import { clearAllBlobCaches, createIndexedDbBlobCache, type BlobCache } from './blob-cache'
import { GitHubAssignments } from './github-assignments'
import type { AssignmentClient } from './assignment-types'

export type Connection = { repository: string; branch: string; token: string; remember: boolean }
export interface Store {
  assignments?: AssignmentClient
  load(): Promise<Snapshot>
  save(record: RecordFile): Promise<RecordFile>
  saveConnected(record: RecordFile, creations: RecordFile[]): Promise<RecordFile[]>
  convert(record: RecordFile, kind: ConvertibleKind): Promise<RecordFile>
}
export class ConflictError extends Error {
  constructor() { super('This file changed in GitHub. Your draft is preserved. Reload the latest version and compare before saving again.'); this.name = 'ConflictError' }
}

export function encodeUtf8(value: string) {
  return btoa(Array.from(new TextEncoder().encode(value), byte => String.fromCharCode(byte)).join(''))
}
export function decodeUtf8(value: string) {
  return new TextDecoder().decode(Uint8Array.from(atob(value.replace(/\s/g, '')), char => char.charCodeAt(0)))
}

const gitShaPattern = /^[0-9a-f]{40}$/i
const graphqlBatchSize = 100
const restBlobBatchSize = 6

export class GitHubStore implements Store {
  readonly assignments: AssignmentClient
  private base: string
  private owner: string
  private repoName: string
  private cache = new Map<string, RecordFile>()
  private jsonCache = new Map<string, { sha: string; value: unknown }>()
  private verifiedPrivate = false
  constructor(
    private connection: Connection,
    private request: typeof fetch = (input, init) => fetch(input, init),
    private persistentCache: BlobCache | null = connection.remember ? createIndexedDbBlobCache(connection.repository) : null,
  ) {
    if (!/^[\w.-]+\/[\w.-]+$/.test(connection.repository)) throw new Error('Use owner/repository')
    if (!connection.branch.trim()) throw new Error('A branch is required')
    const [owner, repoName] = connection.repository.split('/')
    this.owner = owner
    this.repoName = repoName
    this.base = `https://api.github.com/repos/${connection.repository}`
    this.assignments = new GitHubAssignments(connection, request)
  }

  private async api<T>(path: string, init?: RequestInit): Promise<T> {
    const isImmutableBlob = (!init?.method || init.method === 'GET') && /^\/git\/blobs\/[^/]+$/.test(path)
    let response: Response
    try {
      response = await this.request(`${this.base}${path}`, {
        ...init,
        cache: isImmutableBlob ? 'default' : 'no-store',
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${this.connection.token}`,
          'X-GitHub-Api-Version': '2022-11-28',
          ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
        },
      })
    } catch { throw new Error('GitHub could not be reached. Check your connection; your draft has not been discarded.') }
    if (!response.ok) {
      if (response.status === 401) throw new Error('Your token has expired or is invalid. Disconnect and reconnect with a new token.')
      if (response.status === 403 || response.status === 429) throw new Error('GitHub denied access or its rate limit was reached. Check token permissions, organization approval, and try again later.')
      if (response.status === 404) throw new Error('Repository, branch or file not found. Check the repository name and token access.')
      if (response.status === 409) throw new ConflictError()
      if (response.status === 422 && init?.method === 'PUT') {
        const detail = await response.json().catch(() => ({})) as { message?: string }
        // GitHub also answers a stale SHA with 422 ("does not match"); other 422s are invalid requests.
        if (/does not match|sha/i.test(detail.message ?? '')) throw new ConflictError()
        throw new Error(`GitHub rejected the save${detail.message ? `: ${detail.message}` : ''}. Your draft is preserved.`)
      }
      if (response.status === 422 && init?.method === 'PATCH' && path.startsWith('/git/refs/')) {
        const detail = await response.json().catch(() => ({})) as { message?: string }
        if (/fast.?forward|reference update failed/i.test(detail.message ?? '')) throw new ConflictError()
        throw new Error(`GitHub rejected the update${detail.message ? `: ${detail.message}` : ''}. Your draft is preserved.`)
      }
      throw new Error(`GitHub returned ${response.status}. Your unsaved changes are still available.`)
    }
    return response.json() as Promise<T>
  }

  private async fetchBlobsViaGraphQL(shas: string[]): Promise<Map<string, string>> {
    const resolved = new Map<string, string>()
    const eligible = shas.filter(sha => gitShaPattern.test(sha))
    for (let index = 0; index < eligible.length; index += graphqlBatchSize) {
      const chunk = eligible.slice(index, index + graphqlBatchSize)
      const aliases = chunk.map((sha, offset) => `b${offset}: object(oid: "${sha}") { ... on Blob { oid text } }`).join('\n')
      const query = `query($owner: String!, $name: String!) { repository(owner: $owner, name: $name) { ${aliases} } }`
      let response: Response
      try {
        response = await this.request('https://api.github.com/graphql', {
          method: 'POST',
          cache: 'no-store',
          headers: {
            Accept: 'application/vnd.github+json',
            Authorization: `Bearer ${this.connection.token}`,
            'X-GitHub-Api-Version': '2022-11-28',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ query, variables: { owner: this.owner, name: this.repoName } }),
        })
      } catch {
        return resolved
      }
      if (response.status === 401) throw new Error('Your token has expired or is invalid. Disconnect and reconnect with a new token.')
      if (!response.ok) return resolved
      const payload = await response.json().catch(() => null) as { data?: { repository?: Record<string, { oid?: string; text?: string | null } | null> } } | null
      const repository = payload?.data?.repository
      if (!repository) return resolved
      chunk.forEach((sha, offset) => {
        const blob = repository[`b${offset}`]
        if (blob && blob.oid === sha && typeof blob.text === 'string') resolved.set(sha, blob.text)
      })
    }
    return resolved
  }

  private async fetchBlobs(shas: string[]): Promise<{ texts: Map<string, string>; errors: Map<string, string> }> {
    const unique = Array.from(new Set(shas))
    const texts = new Map<string, string>()
    const errors = new Map<string, string>()
    if (!unique.length) return { texts, errors }

    if (this.persistentCache) {
      const cached = await this.persistentCache.getMany(unique)
      for (const [sha, text] of cached) texts.set(sha, text)
    }

    const uncached = unique.filter(sha => !texts.has(sha))
    const fetched = new Map<string, string>()

    if (uncached.length >= 2) {
      const batched = await this.fetchBlobsViaGraphQL(uncached)
      for (const [sha, text] of batched) {
        texts.set(sha, text)
        fetched.set(sha, text)
      }
    }

    const remaining = uncached.filter(sha => !texts.has(sha))
    // Small batches avoid a burst of API requests when falling back to REST.
    for (let index = 0; index < remaining.length; index += restBlobBatchSize) {
      const batch = await Promise.all(remaining.slice(index, index + restBlobBatchSize).map(async sha => {
        const blob = await this.api<{ content: string; encoding: string }>(`/git/blobs/${sha}`)
        try {
          if (blob.encoding !== 'base64') throw new Error('Unsupported file encoding')
          return { sha, text: decodeUtf8(blob.content) }
        } catch (error) {
          return { sha, error: error instanceof Error ? error.message : 'Invalid record' }
        }
      }))
      for (const item of batch) {
        if (item.text !== undefined) {
          texts.set(item.sha, item.text)
          fetched.set(item.sha, item.text)
        } else {
          errors.set(item.sha, item.error ?? 'Invalid record')
        }
      }
    }

    if (this.persistentCache && fetched.size > 0) {
      await this.persistentCache.setMany(fetched)
    }
    return { texts, errors }
  }

  async load(): Promise<Snapshot> {
    const [repository, tree] = await Promise.all([
      this.verifiedPrivate ? Promise.resolve(null) : this.api<{ private: boolean }>(''),
      this.api<{ sha: string; truncated: boolean; tree: { path: string; sha: string; type: string }[] }>(
        `/git/trees/${encodeURIComponent(this.connection.branch)}?recursive=1`),
    ])
    if (repository) {
      if (repository.private !== true) throw new Error('Choose a private data repository. The public application repository is not a place to store personal records.')
      this.verifiedPrivate = true
    }
    if (tree.truncated) throw new Error('The repository tree is too large to load completely. No partial view was loaded.')
    const entries = tree.tree.filter(item => item.type === 'blob' && /^data\/(tasks|notes|wiki\/(people|teams|topics|roles))\/[^/]+\.md$/.test(item.path))
    const jiraConfigEntry = tree.tree.find(item => item.type === 'blob' && item.path === jiraConfigPath)
    const jiraSnapshotEntry = tree.tree.find(item => item.type === 'blob' && item.path === jiraSnapshotPath)

    const missingShas: string[] = []
    for (const entry of entries) {
      if (this.cache.get(entry.path)?.sha !== entry.sha) missingShas.push(entry.sha)
    }
    if (jiraConfigEntry && this.jsonCache.get(jiraConfigPath)?.sha !== jiraConfigEntry.sha) missingShas.push(jiraConfigEntry.sha)
    if (jiraSnapshotEntry && this.jsonCache.get(jiraSnapshotPath)?.sha !== jiraSnapshotEntry.sha) missingShas.push(jiraSnapshotEntry.sha)

    const { texts, errors } = await this.fetchBlobs(missingShas)

    const records: RecordFile[] = []
    const warnings: string[] = []
    const ids = new Set<string>()
    for (const entry of entries) {
      const cached = this.cache.get(entry.path)
      let record: RecordFile | undefined
      let error: string | undefined
      if (cached?.sha === entry.sha) {
        record = cached
      } else if (errors.has(entry.sha)) {
        error = errors.get(entry.sha)
      } else {
        const text = texts.get(entry.sha)
        try {
          if (text === undefined) throw new Error('Invalid record')
          record = parseRecord(text, entry.path, entry.sha)
        } catch (err) {
          error = err instanceof Error ? err.message : 'Invalid record'
        }
      }
      if (!record) { warnings.push(`${entry.path}: ${error}`); continue }
      if (ids.has(record.meta.id)) { warnings.push(`Duplicate ID: ${record.meta.id}`); continue }
      ids.add(record.meta.id)
      records.push(record)
    }
    this.cache = new Map(records.map(record => [record.path, record]))

    const parseJsonEntry = <T>(path: string, entry: { sha: string } | undefined, schema: { parse: (value: unknown) => T }): T | undefined => {
      if (!entry) return undefined
      try {
        const cached = this.jsonCache.get(path)
        if (cached?.sha === entry.sha) return schema.parse(cached.value)
        const text = texts.get(entry.sha)
        if (text === undefined) throw new Error('Missing Jira blob')
        const value = schema.parse(JSON.parse(text))
        this.jsonCache.set(path, { sha: entry.sha, value })
        return value
      } catch { warnings.push(`${path}: Jira integration data could not be loaded. Check its format and refresh.`); return undefined }
    }
    const jiraConfig = parseJsonEntry(jiraConfigPath, jiraConfigEntry, jiraConfigSchema)
    const jira = parseJsonEntry(jiraSnapshotPath, jiraSnapshotEntry, jiraSnapshotSchema)

    if (this.persistentCache) {
      const activeShas = new Set<string>(entries.map(entry => entry.sha))
      if (jiraConfigEntry) activeShas.add(jiraConfigEntry.sha)
      if (jiraSnapshotEntry) activeShas.add(jiraSnapshotEntry.sha)
      void this.persistentCache.prune(activeShas)
    }

    return { records, warnings, commit: tree.sha, loadedAt: new Date().toISOString(), jiraConfig, jira }
  }

  async save(record: RecordFile): Promise<RecordFile> {
    // Recheck before each write: visibility may have changed since the workspace was opened.
    const repository = await this.api<{ private: boolean }>('')
    if (repository.private !== true) throw new Error('Saving stopped because the data repository is no longer private. Your draft is preserved.')
    const next = { ...record, meta: { ...record.meta, updated_at: new Date().toISOString() } }
    const serialized = serializeRecord(next)
    const result = await this.api<{ content: { sha: string } }>(`/contents/${record.path.split('/').map(encodeURIComponent).join('/')}`, {
      method: 'PUT',
      body: JSON.stringify({
        message: `${record.sha ? 'Update' : 'Create'} ${record.meta.kind}: ${record.meta.title}`,
        content: encodeUtf8(serialized), branch: this.connection.branch,
        ...(record.sha ? { sha: record.sha } : {}),
      }),
    })
    const saved = { ...next, sha: result.content.sha }
    this.cache.set(record.path, saved)
    if (this.persistentCache && saved.sha) void this.persistentCache.setMany([[saved.sha, serialized]])
    return saved
  }

  async saveConnected(record: RecordFile, creations: RecordFile[]): Promise<RecordFile[]> {
    if (!creations.length) return [await this.save(record)]
    const originals = [record, ...creations]
    const references = [...record.meta.related, ...record.meta.people, ...record.meta.teams, ...record.meta.topics, ...record.meta.roles]
    if (new Set(originals.map(item => item.path)).size !== originals.length || new Set(originals.map(item => item.meta.id)).size !== originals.length
      || creations.some(item => item.sha || !references.includes(item.meta.id))) throw new Error('New connections must be distinct, unsaved records linked from this draft.')
    const now = new Date().toISOString()
    const next = originals.map(item => ({ ...item, meta: { ...item.meta, updated_at: now } }))
    const contents = next.map(serializeRecord)
    const repository = await this.api<{ private: boolean }>('')
    if (repository.private !== true) throw new Error('Saving stopped because the data repository is no longer private. Your draft is preserved.')
    const branch = this.connection.branch.split('/').map(encodeURIComponent).join('/')
    const head = await this.api<{ object: { sha: string } }>(`/git/ref/heads/${branch}`)
    const parent = await this.api<{ tree: { sha: string } }>(`/git/commits/${head.object.sha}`)
    const tree = await this.api<{ truncated: boolean; tree: { path: string; sha: string; type: string; mode: string }[] }>(`/git/trees/${parent.tree.sha}?recursive=1`)
    if (tree.truncated) throw new Error('The repository tree is too large to verify these connections. Nothing was changed.')
    for (const item of originals) {
      const entry = tree.tree.find(entry => entry.path === item.path)
      if (item.sha ? !entry || entry.type !== 'blob' || entry.mode !== '100644' || entry.sha !== item.sha : !!entry) throw new ConflictError()
      if (!item.sha && tree.tree.some(entry => entry.type === 'blob' && entry.path.startsWith('data/') && entry.path.endsWith(`/${item.meta.id}.md`))) throw new ConflictError()
    }
    // Publish the draft and all its new records in one non-force branch update.
    const blobs = await Promise.all(contents.map(content => this.api<{ sha: string }>('/git/blobs', { method: 'POST', body: JSON.stringify({ content, encoding: 'utf-8' }) })))
    const replacement = await this.api<{ sha: string }>('/git/trees', { method: 'POST', body: JSON.stringify({ base_tree: parent.tree.sha, tree: next.map((item, index) => ({ path: item.path, mode: '100644', type: 'blob', sha: blobs[index].sha })) }) })
    const commit = await this.api<{ sha: string }>('/git/commits', { method: 'POST', body: JSON.stringify({ message: `Save ${record.meta.kind} and ${creations.length} new connection(s): ${record.meta.title}`, tree: replacement.sha, parents: [head.object.sha] }) })
    await this.api(`/git/refs/heads/${branch}`, { method: 'PATCH', body: JSON.stringify({ sha: commit.sha, force: false }) })
    const saved = next.map((item, index) => ({ ...item, sha: blobs[index].sha }))
    saved.forEach(item => this.cache.set(item.path, item))
    if (this.persistentCache) void this.persistentCache.setMany(saved.map((item, index) => [item.sha, contents[index]]))
    return saved
  }

  async convert(record: RecordFile, kind: ConvertibleKind): Promise<RecordFile> {
    if (!record.sha) throw new Error('Save this record before converting it.')
    const next = convertRecord(record, kind)
    const repository = await this.api<{ private: boolean }>('')
    if (repository.private !== true) throw new Error('Conversion stopped because the data repository is no longer private. Your draft is preserved.')
    const branch = this.connection.branch.split('/').map(encodeURIComponent).join('/')
    const head = await this.api<{ object: { sha: string } }>(`/git/ref/heads/${branch}`)
    const parent = await this.api<{ tree: { sha: string } }>(`/git/commits/${head.object.sha}`)
    const tree = await this.api<{ truncated: boolean; tree: { path: string; sha: string; type: string; mode: string }[] }>(`/git/trees/${parent.tree.sha}?recursive=1`)
    if (tree.truncated) throw new Error('The repository tree is too large to verify this conversion. Nothing was changed.')
    const source = tree.tree.find(entry => entry.path === record.path)
    if (!source || source.type !== 'blob' || source.mode !== '100644' || source.sha !== record.sha) throw new ConflictError()
    if (tree.tree.some(entry => entry.path === next.path)) throw new Error('A file already exists at the conversion destination. Refresh and resolve that record first; nothing was overwritten.')

    // Stage a deletion and creation in ONE tree/commit. No half-converted record is ever visible.
    const serialized = serializeRecord(next)
    const blob = await this.api<{ sha: string }>('/git/blobs', {
      method: 'POST', body: JSON.stringify({ content: serialized, encoding: 'utf-8' }),
    })
    const replacement = await this.api<{ sha: string }>('/git/trees', {
      method: 'POST', body: JSON.stringify({ base_tree: parent.tree.sha, tree: [
        { path: record.path, mode: '100644', type: 'blob', sha: null },
        { path: next.path, mode: '100644', type: 'blob', sha: blob.sha },
      ] }),
    })
    const commit = await this.api<{ sha: string }>('/git/commits', {
      method: 'POST', body: JSON.stringify({ message: `Convert ${record.meta.kind} to ${kind}: ${record.meta.title}`, tree: replacement.sha, parents: [head.object.sha] }),
    })
    // A competing push makes this non-fast-forward. Never force or silently retry an old draft.
    await this.api(`/git/refs/heads/${branch}`, { method: 'PATCH', body: JSON.stringify({ sha: commit.sha, force: false }) })
    const saved = { ...next, sha: blob.sha }
    this.cache.delete(record.path)
    this.cache.set(saved.path, saved)
    if (this.persistentCache && saved.sha) void this.persistentCache.setMany([[saved.sha, serialized]])
    return saved
  }
}

const key = `alex-tasks:connection:v1:${import.meta.env.BASE_URL}`
export function readConnection(): Connection | null {
  try {
    const raw = localStorage.getItem(key) || sessionStorage.getItem(key)
    if (!raw) return null
    const value = JSON.parse(raw)
    if (typeof value.repository !== 'string' || !/^[\w.-]+\/[\w.-]+$/.test(value.repository) || typeof value.branch !== 'string' || !value.branch.trim() || typeof value.token !== 'string' || typeof value.remember !== 'boolean') return null
    return value
  } catch { return null }
}
export function persistConnection(connection: Connection) {
  localStorage.removeItem(key)
  sessionStorage.removeItem(key)
  if (!connection.remember) void clearAllBlobCaches()
  const storage = connection.remember ? localStorage : sessionStorage
  storage.setItem(key, JSON.stringify(connection))
}
export function forgetConnection() {
  localStorage.removeItem(key)
  sessionStorage.removeItem(key)
  void clearAllBlobCaches()
}
