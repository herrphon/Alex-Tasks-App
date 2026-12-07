import { convertRecord, parseRecord, serializeRecord, type ConvertibleKind, type RecordFile, type Snapshot } from './model'
import { jiraConfigPath, jiraSnapshotPath, jiraConfigSchema, jiraSnapshotSchema } from './jira'

export type Connection = { repository: string; branch: string; token: string; remember: boolean }
export interface Store {
  load(): Promise<Snapshot>
  save(record: RecordFile): Promise<RecordFile>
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

export class GitHubStore implements Store {
  private base: string
  private cache = new Map<string, RecordFile>()
  private jsonCache = new Map<string, { sha: string; value: unknown }>()
  private verifiedPrivate = false
  constructor(private connection: Connection, private request: typeof fetch = (input, init) => fetch(input, init)) {
    if (!/^[\w.-]+\/[\w.-]+$/.test(connection.repository)) throw new Error('Use owner/repository')
    if (!connection.branch.trim()) throw new Error('A branch is required')
    this.base = `https://api.github.com/repos/${connection.repository}`
  }

  private async api<T>(path: string, init?: RequestInit): Promise<T> {
    let response: Response
    try {
      response = await this.request(`${this.base}${path}`, {
        ...init,
        cache: 'no-store',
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
        throw new Error(`GitHub rejected the conversion${detail.message ? `: ${detail.message}` : ''}. Your draft is preserved.`)
      }
      throw new Error(`GitHub returned ${response.status}. Your unsaved changes are still available.`)
    }
    return response.json() as Promise<T>
  }

  async load(): Promise<Snapshot> {
    if (!this.verifiedPrivate) {
      const repository = await this.api<{ private: boolean }>('')
      if (repository.private !== true) throw new Error('Choose a private data repository. The public application repository is not a place to store personal records.')
      this.verifiedPrivate = true
    }
    const tree = await this.api<{ sha: string; truncated: boolean; tree: { path: string; sha: string; type: string }[] }>(
      `/git/trees/${encodeURIComponent(this.connection.branch)}?recursive=1`)
    if (tree.truncated) throw new Error('The repository tree is too large to load completely. No partial view was loaded.')
    const entries = tree.tree.filter(item => item.type === 'blob' && /^data\/(tasks|notes|imports|wiki\/(people|teams|topics))\/[^/]+\.md$/.test(item.path))
    const records: RecordFile[] = []
    const warnings: string[] = []
    const ids = new Set<string>()
    // Small batches avoid a burst of API requests. Immutable blob SHAs form one consistent snapshot.
    for (let index = 0; index < entries.length; index += 6) {
      const batch = await Promise.all(entries.slice(index, index + 6).map(async entry => {
        const cached = this.cache.get(entry.path)
        if (cached?.sha === entry.sha) return { entry, record: cached }
        const blob = await this.api<{ content: string; encoding: string }>(`/git/blobs/${entry.sha}`)
        try {
          if (blob.encoding !== 'base64') throw new Error('Unsupported file encoding')
          return { entry, record: parseRecord(decodeUtf8(blob.content), entry.path, entry.sha) }
        } catch (error) { return { entry, error: error instanceof Error ? error.message : 'Invalid record' } }
      }))
      for (const result of batch) {
        if (!result.record) { warnings.push(`${result.entry.path}: ${result.error}`); continue }
        if (ids.has(result.record.meta.id)) { warnings.push(`Duplicate ID: ${result.record.meta.id}`); continue }
        ids.add(result.record.meta.id)
        records.push(result.record)
      }
    }
    this.cache = new Map(records.map(record => [record.path, record]))
    const readJson = async <T>(path: string, schema: { parse: (value: unknown) => T }): Promise<T | undefined> => {
      const entry = tree.tree.find(item => item.type === 'blob' && item.path === path)
      if (!entry) return undefined
      try {
        const cached = this.jsonCache.get(path)
        if (cached?.sha === entry.sha) return schema.parse(cached.value)
        const blob = await this.api<{ content: string; encoding: string }>(`/git/blobs/${entry.sha}`)
        if (blob.encoding !== 'base64') throw new Error('Unsupported file encoding')
        const value = schema.parse(JSON.parse(decodeUtf8(blob.content)))
        this.jsonCache.set(path, { sha: entry.sha, value })
        return value
      } catch { warnings.push(`${path}: Jira integration data could not be loaded. Check its format and refresh.`); return undefined }
    }
    const [jiraConfig, jira] = await Promise.all([readJson(jiraConfigPath, jiraConfigSchema), readJson(jiraSnapshotPath, jiraSnapshotSchema)])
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
    const blob = await this.api<{ sha: string }>('/git/blobs', {
      method: 'POST', body: JSON.stringify({ content: serializeRecord(next), encoding: 'utf-8' }),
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
  forgetConnection()
  const storage = connection.remember ? localStorage : sessionStorage
  storage.setItem(key, JSON.stringify(connection))
}
export function forgetConnection() {
  localStorage.removeItem(key)
  sessionStorage.removeItem(key)
}
