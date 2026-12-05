import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Check, Copy, ExternalLink, FileText, Save, X } from 'lucide-react'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { agentBrief, connected, isTask, newRecord, pathFor, roles, serializeRecord, statuses, type Kind, type Meta, type RecordFile } from './model'
import { ConflictError } from './github'

export function MarkdownBody({ body }: { body: string }) {
  return <div className="markdown"><Markdown remarkPlugins={[remarkGfm]} components={{
    a: ({ children, href }) => /^https?:\/\//i.test(href ?? '')
      ? <a href={href} target="_blank" rel="noopener noreferrer">{children}</a> : <span>{children}</span>,
    img: ({ alt }) => <span className="muted">[Image: {alt || 'attachment'}]</span>,
  }}>{body || '*No notes yet.*'}</Markdown></div>
}

type Props = {
  initial: RecordFile
  records: RecordFile[]
  repository: string
  branch: string
  save: (record: RecordFile) => Promise<RecordFile>
  refresh: () => Promise<void>
  close: () => void
  open: (record: RecordFile) => void
  isNew?: boolean
  initialUnsaved?: boolean
}

export default function Editor({ initial, records, repository, branch, save, refresh, close, open, isNew, initialUnsaved }: Props) {
  const draftKey = `alex-tasks:draft:v1:${repository}:${branch}:${isNew ? ['task', 'note'].includes(initial.meta.kind) ? 'capture' : `new-${initial.meta.kind}` : initial.meta.id}`
  const [record, setRecord] = useState<RecordFile>(() => {
    try {
      const saved = sessionStorage.getItem(draftKey)
      if (saved) {
        const parsed = JSON.parse(saved) as RecordFile
        // Validate stored drafts without rejecting a deliberately blank capture title.
        serializeRecord({ ...parsed, meta: { ...parsed.meta, title: parsed.meta.title || 'Untitled draft' } })
        return parsed
      }
    } catch { /* The original record remains available if storage is unavailable. */ }
    return structuredClone(initial)
  })
  const [editing, setEditing] = useState(!!isNew)
  const [error, setError] = useState('')
  const [conflict, setConflict] = useState(false)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const [storageError, setStorageError] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const starting = useRef(JSON.stringify(initial))
  const dirty = !!initialUnsaved || JSON.stringify(record) !== starting.current
  const saved = useRef(false)
  const meta = record.meta

  useEffect(() => {
    dialog.current?.showModal()
    return () => dialog.current?.close()
  }, [])
  useEffect(() => {
    if (saved.current || !dirty) return
    try { sessionStorage.setItem(draftKey, JSON.stringify(record)) }
    catch { setStorageError(true) }
  }, [record, draftKey, dirty])
  useEffect(() => {
    const guard = (event: BeforeUnloadEvent) => { if (dirty) { event.preventDefault(); event.returnValue = '' } }
    window.addEventListener('beforeunload', guard)
    return () => window.removeEventListener('beforeunload', guard)
  }, [dirty])

  const update = (values: Partial<Meta>) => setRecord(current => ({ ...current, meta: { ...current.meta, ...values } }))
  const related = records.filter(other => other.meta.id !== meta.id && connected(record, other))
  const entities = (kind: Kind) => records.filter(r => r.meta.kind === kind).sort((a, b) => a.meta.title.localeCompare(b.meta.title))
  const toggle = (key: 'roles' | 'people' | 'teams' | 'topics' | 'related', value: string) => {
    const values = meta[key] as string[]
    update({ [key]: values.includes(value) ? values.filter(v => v !== value) : [...values, value] })
  }
  const discard = () => {
    if (dirty && !window.confirm('Discard this unsaved draft?')) return
    sessionStorage.removeItem(draftKey)
    saved.current = true
    close()
  }
  const handleSave = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true); setError(''); setConflict(false)
    try {
      await save({ ...record, meta: { ...record.meta, links: record.meta.links.map(link => link.trim()).filter(Boolean) } })
      saved.current = true
      sessionStorage.removeItem(draftKey)
      close()
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not save. Your draft is preserved.')
      setConflict(error instanceof ConflictError)
    } finally { setBusy(false) }
  }
  const copyBrief = async () => {
    try { await navigator.clipboard.writeText(agentBrief(record, records, repository)); setCopied(true) }
    catch { setError('Clipboard access is unavailable. Use the Agent brief text below.') }
  }
  const useLatest = async () => {
    setBusy(true)
    try { await refresh() } catch (error) { setError(String(error)) }
    finally { setBusy(false) }
  }
  const latest = records.find(r => r.meta.id === meta.id)
  const changedRemotely = !!latest && latest.sha !== record.sha

  return <dialog ref={dialog} className="editor" aria-labelledby="editor-heading" onCancel={event => { event.preventDefault(); if (!busy) close() }}>
    <form onSubmit={handleSave}>
      <header className="editor-header">
        <div><span className="eyebrow">{isNew ? 'Quick capture' : meta.kind === 'candidate' ? 'Import candidate' : meta.kind}</span><h2 id="editor-heading">{isNew ? ['task', 'note'].includes(meta.kind) ? 'Make room in your head.' : `New ${meta.kind}` : initial.meta.title}</h2></div>
        <button type="button" className="icon-button" aria-label="Close editor" disabled={busy} onClick={close}><X size={20} /></button>
      </header>
      <div className="editor-content">
        {dirty && !isNew && <div className="notice">Unsaved draft restored or in progress. Save to update GitHub.</div>}
        {storageError && <div className="notice">Device storage is unavailable. Keep this window open until your draft is saved.</div>}
        {isNew && ['task', 'note'].includes(meta.kind) && <div className="segmented" aria-label="Capture type">{(['task', 'note'] as const).map(kind => <button type="button" key={kind} className={meta.kind === kind ? 'selected' : ''} onClick={() => setRecord(r => {
          const nextMeta = { ...r.meta, kind }; return { ...r, meta: nextMeta, path: pathFor(nextMeta) }
        })}>{kind === 'task' ? 'Task' : 'Note'}</button>)}</div>}
        <label>Title<input required maxLength={300} autoFocus={isNew} value={meta.title} placeholder="What needs your attention?" onChange={e => update({ title: e.target.value })} /></label>
        {meta.kind === 'candidate' && <>
          <label>Import decision<select value={meta.disposition} onChange={e => update({ disposition: e.target.value as Meta['disposition'], ...(e.target.value === 'Active' && meta.disposition !== 'Active' ? { status: 'Open' } : {}) })}>
            <option value="Pending">Pending — decide later</option><option value="Active">Active — track as a task</option><option value="Reference">Reference — keep for context</option><option value="Ignored">Ignored — leave out of active work</option>
          </select></label>
          {meta.source && <p className="source-line">Source #{meta.source.number} · {meta.source.state}{meta.source.parent ? ` · Parent #${meta.source.parent}` : ''} · <a href={meta.source.url} target="_blank" rel="noreferrer">Open GitHub issue <ExternalLink size={12}/></a></p>}
        </>}
        {(isTask(record) || meta.kind === 'candidate' || meta.kind === 'note') && <div className="form-grid">
          <label>Status<select value={meta.status} onChange={e => update({ status: e.target.value as Meta['status'] })}>{statuses.map(status => <option key={status}>{status}</option>)}</select></label>
          {meta.kind !== 'note' && <label>Responsibility<select value={meta.responsibility} onChange={e => update({ responsibility: e.target.value as Meta['responsibility'] })}>{['Do', 'Follow up', 'Observe'].map(value => <option key={value}>{value}</option>)}</select></label>}
          {meta.kind !== 'note' && <><label>Follow-up<input type="date" value={meta.follow_up ?? ''} onChange={e => update({ follow_up: e.target.value || null })} /></label>
          <label>Due date<input type="date" value={meta.due ?? ''} onChange={e => update({ due: e.target.value || null })} /></label></>}
        </div>}
        {isTask(record) && <><label>Next action<input value={meta.next_action} placeholder="The next concrete step you can take" onChange={e => update({ next_action: e.target.value })} /></label>
          <label className="checkbox-label"><input type="checkbox" checked={meta.focus} onChange={e => update({ focus: e.target.checked })} /> Keep in Focus</label></>}
        <fieldset><legend>Roles</legend><div className="chips">{roles.map(role => <button type="button" className={`chip ${meta.roles.includes(role) ? 'active' : ''}`} key={role} aria-pressed={meta.roles.includes(role)} onClick={() => toggle('roles', role)}>{role}</button>)}</div></fieldset>
        {(['person', 'team', 'topic'] as const).map(kind => {
          const field = kind === 'person' ? 'people' : kind === 'team' ? 'teams' : 'topics'
          const options = entities(kind).filter(r => r.meta.id !== meta.id)
          return options.length > 0 && <fieldset key={kind}><legend>{field}</legend><div className="chips">{options.map(option => <button type="button" className={`chip ${meta[field].includes(option.meta.id) ? 'active' : ''}`} key={option.meta.id} aria-pressed={meta[field].includes(option.meta.id)} onClick={() => toggle(field, option.meta.id)}>{option.meta.title}</button>)}</div></fieldset>
        })}
        <label>Links <span className="field-hint">One HTTP(S) URL per line</span><textarea rows={2} value={meta.links.join('\n')} onChange={e => update({ links: e.target.value.split('\n') })} onBlur={() => update({ links: meta.links.map(s => s.trim()).filter(Boolean) })} placeholder="https://…" /></label>
        <div className="notes-header"><label htmlFor="record-body">Notes & context</label><button type="button" className="text-button" onClick={() => setEditing(!editing)}>{editing ? 'Preview' : 'Edit Markdown'}</button></div>
        {editing ? <textarea id="record-body" className="body-editor" rows={10} value={record.body} onChange={e => setRecord(r => ({ ...r, body: e.target.value }))} placeholder="Capture the conversation, decision, question, or useful context…" /> : <MarkdownBody body={record.body} />}
        {related.length > 0 && <section className="related"><h3>Connected context</h3>{related.map(other => <button key={other.meta.id} type="button" className="related-item" onClick={() => open(other)}><FileText size={15}/><span>{other.meta.title}</span><span className="muted">{other.meta.kind}</span></button>)}</section>}
        {meta.kind === 'note' && !isNew && <button type="button" className="secondary" onClick={() => {
          const task = newRecord('task', meta.title)
          task.meta = { ...task.meta, roles: [...meta.roles], people: [...meta.people], teams: [...meta.teams], topics: [...meta.topics], links: [...meta.links], related: [meta.id] }
          open(task)
        }}>Create linked task</button>}
        {isTask(record) && <details className="agent-details"><summary>Agent handoff</summary><button type="button" className="secondary" onClick={copyBrief}>{copied ? <Check size={15}/> : <Copy size={15}/>} {copied ? 'Copied' : 'Copy Agent Brief'}</button><textarea readOnly rows={8} aria-label="Agent brief" value={agentBrief(record, records, repository)} /></details>}
        {!isNew && <p className="file-path"><a href={`https://github.com/${repository}/blob/${encodeURIComponent(branch)}/${record.path}`} target="_blank" rel="noreferrer">{record.path} <ExternalLink size={12}/></a></p>}
        {error && <div className="error" role="alert">{error}</div>}
        {(conflict || changedRemotely) && <div className="conflict">
          <h3>Compare before replacing</h3><p>Your draft remains above. Load the current GitHub version, then deliberately reconcile the changes.</p>
          <button type="button" className="secondary" disabled={busy} onClick={useLatest}>Load latest version</button>
          {changedRemotely && latest && <><details><summary>Latest GitHub content</summary><pre>{serializeRecord(latest)}</pre></details><button type="button" className="secondary" onClick={() => {
            if (window.confirm('Have you reconciled the latest GitHub content with your draft? The next save will replace that version.')) {
              setRecord(r => ({ ...r, sha: latest.sha })); setConflict(false); setError('')
            }
          }}>I have reconciled my draft</button></>}
        </div>}
      </div>
      <footer className="editor-footer"><button type="button" className="text-button" disabled={busy} onClick={discard}>{dirty || isNew ? 'Discard draft' : 'Close'}</button><span className="save-hint">{busy ? 'Saving to GitHub…' : dirty || isNew ? 'Not saved to GitHub yet' : 'Saved in GitHub'}</span><button className="primary" disabled={busy || !meta.title.trim()}><Save size={16}/>{busy ? 'Saving…' : 'Save'}</button></footer>
    </form>
  </dialog>
}
