import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { ArrowDownToLine, ArrowLeft, ArrowRightLeft, BookOpen, Check, Copy, ExternalLink, FileText, Folder, LayoutList, MessageSquare, Save, Star, Users } from 'lucide-react'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { agentBrief, connected, isTask, newRecord, pathFor, roles, serializeRecord, type ConvertibleKind, type Kind, type Meta, type RecordFile } from './model'
import { ConflictError } from './github'
import { Button } from './components/ui/button'
import { Input } from './components/ui/input'
import { Textarea } from './components/ui/textarea'
import { Label } from './components/ui/label'
import { Toggle } from './components/ui/toggle'
import { Tabs, TabsList, TabsTrigger } from './components/ui/tabs'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from './components/ui/alert-dialog'
import { Choice, Field, Notice, StatusBadge } from './components/workspace-ui'
import { JiraPanel } from './components/jira-panel'
import { jiraLinkKeys, type JiraConfig, type JiraSnapshot } from './jira'
import { MobileRecordStatus, RecordStatusPicker } from './components/record-status-picker'
import { ResponsibilityPicker } from './components/responsibility-picker'

const recordIcons = {
  task: LayoutList, note: MessageSquare, person: Users, team: Folder, topic: BookOpen, candidate: ArrowDownToLine,
} satisfies Record<Kind, typeof FileText>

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
  convert: (record: RecordFile, kind: ConvertibleKind) => Promise<RecordFile>
  refresh: () => Promise<void>
  close: () => void
  open: (record: RecordFile) => void
  isNew?: boolean
  initialUnsaved?: boolean
  jiraConfig?: JiraConfig
  jira?: JiraSnapshot
}

export default function Editor({ initial, records, repository, branch, save, convert, refresh, close, open, isNew, initialUnsaved, jiraConfig, jira }: Props) {
  // Blank captures and person-linked notes have recoverable slots; other prefilled records keep their own draft.
  const emptyCapture = isNew && ['task', 'note'].includes(initial.meta.kind) && !initial.meta.title && !initial.body
  const blankCapture = emptyCapture
    && [initial.meta.related, initial.meta.people, initial.meta.teams, initial.meta.topics, initial.meta.roles, initial.meta.links].every(values => !values.length)
  const personCapture = emptyCapture && initial.meta.kind === 'note' && initial.meta.people.length === 1
    && [initial.meta.related, initial.meta.teams, initial.meta.topics, initial.meta.roles, initial.meta.links].every(values => !values.length)
  const draftKey = `alex-tasks:draft:v1:${repository}:${branch}:${blankCapture ? 'capture' : personCapture ? `person-note:${initial.meta.people[0]}` : initial.meta.id}`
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
  const [editing, setEditing] = useState(true)
  const [error, setError] = useState('')
  const [conflict, setConflict] = useState(false)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const [storageError, setStorageError] = useState(false)
  const [confirmation, setConfirmation] = useState<'discard' | 'reconcile' | null>(null)
  const headingId = useId()
  const statusPickerId = useId()
  const statusPicker = useRef<HTMLElement>(null)
  const documentScroller = useRef<HTMLDivElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const titleInput = useRef<HTMLTextAreaElement>(null)
  const errorNotice = useRef<HTMLDivElement>(null)
  const starting = useRef(JSON.stringify(initial))
  const dirty = !!initialUnsaved || JSON.stringify(record) !== starting.current
  const draftStored = useRef(dirty)
  const saved = useRef(false)
  const meta = record.meta
  const hasStatus = ['task', 'note', 'candidate'].includes(meta.kind)
  const statusLabel = meta.kind === 'note' ? 'Note status' : meta.kind === 'candidate' ? 'Personal import status' : 'Personal task status'
  const noteJiraKeys = meta.kind === 'note' ? jiraLinkKeys(record) : []

  useEffect(() => {
    if (isNew) titleInput.current?.focus()
    else heading.current?.focus({ preventScroll: true })
  }, [isNew])
  useEffect(() => {
    if (error) errorNotice.current?.scrollIntoView({ block: 'nearest' })
  }, [error])

  useEffect(() => {
    if (saved.current || !dirty && !draftStored.current) return
    try {
      if (dirty) sessionStorage.setItem(draftKey, JSON.stringify(record))
      else sessionStorage.removeItem(draftKey)
      draftStored.current = dirty
    }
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
  const handleConvert = async () => {
    const kind = meta.kind === 'note' ? 'task' : 'note'
    setBusy(true); setError(''); setConflict(false)
    try {
      const result = await convert({ ...record, meta: { ...meta, links: meta.links.map(link => link.trim()).filter(Boolean) } }, kind)
      saved.current = true
      sessionStorage.removeItem(draftKey)
      open(result)
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not convert. Your draft is preserved.')
      setConflict(error instanceof ConflictError)
    } finally { setBusy(false) }
  }
  const useLatest = async () => {
    setBusy(true)
    try { await refresh() } catch (error) { setError(String(error)) }
    finally { setBusy(false) }
  }
  const latest = records.find(r => r.meta.id === meta.id)
  const changedRemotely = !!latest && latest.sha !== record.sha
  const movedRemotely = !!latest && latest.path !== record.path
  const showStatusPicker = () => {
    const picker = statusPicker.current
    const scroller = documentScroller.current
    if (!picker || !scroller) return
    // Scroll only the document so mobile navigation and the status summary stay visible.
    scroller.scrollTop += picker.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 16
    picker.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus({ preventScroll: true })
  }

  return <main className="document-editor" aria-labelledby={headingId} onKeyDown={event => {
    if (event.key === 'Escape' && !event.defaultPrevented && !busy && !confirmation) { event.preventDefault(); close() }
  }}>
      <form onSubmit={handleSave} aria-busy={busy} className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {hasStatus && <MobileRecordStatus label={statusLabel} status={meta.status} disabled={busy} targetId={statusPickerId} onChangeRequested={showStatusPicker}/>}
        <div ref={documentScroller} inert={busy} className="document-layout">
          <article className="document-paper">
          <div className="flex items-center justify-between gap-4">
            <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={close}><ArrowLeft/>Back to workspace</Button>
            {isTask(record) && <Toggle type="button" aria-label="Keep in Focus" title="Keep in Focus" disabled={busy} pressed={meta.focus} onPressedChange={focus => update({ focus })} className="text-primary"><Star fill={meta.focus ? 'currentColor' : 'none'}/></Toggle>}
          </div>
          <h1 id={headingId} ref={heading} tabIndex={-1} className="eyebrow">{meta.kind === 'candidate' ? 'Import candidate' : meta.kind} / Working document<span className="sr-only"> — {initial.meta.title || `New ${meta.kind}`}</span></h1>
          {dirty && !isNew && <Notice className="mb-0">Unsaved draft restored or in progress. Save to update GitHub.</Notice>}
          {storageError && <Notice className="mb-0">Device storage is unavailable. Keep this window open until your draft is saved.</Notice>}
          {(error || conflict || changedRemotely) && <div ref={errorNotice}>
          {error && <Notice destructive className="mb-0">{error}</Notice>}
          {(conflict || changedRemotely) && <div className="conflict">
            <h3>Compare before replacing</h3><p>Your draft remains in this document. Load the current GitHub version, then deliberately reconcile the changes.</p>
            {movedRemotely && latest && <p>This record was converted to a {latest.meta.kind} in GitHub. Reconciling keeps that record type and location while preserving your draft content.</p>}
            <Button type="button" variant="outline" disabled={busy} onClick={useLatest}>Load latest version</Button>
            {changedRemotely && latest && <><details><summary>Latest GitHub content</summary><pre>{serializeRecord(latest)}</pre></details><Button type="button" variant="outline" onClick={() => setConfirmation('reconcile')}>I have reconciled my draft</Button></>}
          </div>}
          </div>}
          {isNew && ['task', 'note'].includes(meta.kind) && <Tabs value={meta.kind} onValueChange={value => setRecord(r => {
            const kind = value as 'task' | 'note'; const nextMeta = { ...r.meta, kind, id: r.meta.id.replace(/^(task|note)-/, `${kind}-`) }; return { ...r, meta: nextMeta, path: pathFor(nextMeta) }
          })}><TabsList aria-label="Capture type"><TabsTrigger value="task">Task</TabsTrigger><TabsTrigger value="note">Note</TabsTrigger></TabsList></Tabs>}
          <div><Label htmlFor="record-title" className="sr-only">Title</Label><Textarea id="record-title" ref={titleInput} required maxLength={300} rows={2} className="document-title min-h-24 resize-none border-transparent px-0 py-2 font-serif text-[28px] leading-tight font-normal tracking-tight shadow-none md:text-[35px]" value={meta.title} placeholder="What needs your attention?" onChange={e => update({ title: e.target.value })}/></div>
          {isTask(record) && <div className="document-action"><Field label="Next action"><Input value={meta.next_action} placeholder="The next concrete step you can take" onChange={e => update({ next_action: e.target.value })}/></Field></div>}
          <section className="document-notes" aria-label="Notes and context">
            <div className="flex items-center justify-between gap-3"><Label htmlFor="record-body"><FileText size={16}/>Notes & context</Label><Button type="button" variant="ghost" size="sm" onClick={() => setEditing(!editing)}>{editing ? 'Preview' : 'Edit Markdown'}</Button></div>
            {editing ? <Textarea id="record-body" className="mt-3 min-h-64 resize-y border-transparent px-0 py-3 text-[15px] leading-loose shadow-none md:text-[15px]" rows={10} value={record.body} onChange={e => setRecord(r => ({ ...r, body: e.target.value }))} placeholder="Capture the conversation, decision, question, or useful context…"/> : <MarkdownBody body={record.body}/>}
            <p className="mt-3 text-[11px] text-muted-foreground">Markdown supported · Keep original notes; append corrections and outcomes.</p>
          </section>
          {related.length > 0 && <section><h2 className="mb-2 text-sm font-medium">Connected records</h2>{related.map(other => {
            const Icon = recordIcons[other.meta.kind]
            return <Button key={other.meta.id} type="button" variant="ghost" className="h-auto w-full justify-start whitespace-normal border-b py-3 text-left" onClick={() => open(other)}><Icon aria-hidden="true"/><span className="flex-1">{other.meta.title}</span>{isTask(other) ? <StatusBadge status={other.meta.status}/> : <span className="text-xs text-muted-foreground">{other.meta.kind}</span>}</Button>
          })}</section>}
          <section className="document-sources" aria-label="Links and source context">
            <Field label="Links"><Textarea rows={2} value={meta.links.join('\n')} onChange={e => update({ links: e.target.value.split('\n') })} onBlur={() => update({ links: meta.links.map(s => s.trim()).filter(Boolean) })} placeholder="https://…"/></Field>
            <p className="text-xs text-muted-foreground">One HTTP(S) URL per line.{jiraConfig && meta.kind !== 'note' && ` Jira tracking: ${jiraConfig.base_url}/browse/PROJECT-123. Save the task to include it in the next sync.`}</p>
            {noteJiraKeys.length > 0 && <Notice className="mb-0 border-amber-300 bg-amber-50 [&_[data-slot=alert-description]]:text-amber-900"><strong>Jira links on notes are not synced.</strong><span>{noteJiraKeys.join(', ')} will not be fetched for this note. Convert it to a task to track these tickets. Only tasks not marked Done with links to your configured Jira instance are synced.</span></Notice>}
            {jiraConfig && <JiraPanel record={record} config={jiraConfig} snapshot={jira} markReviewed={versions => update({ jira_seen: { ...meta.jira_seen, ...versions } })}/>}
          </section>
          {isTask(record) && <details className="agent-details"><summary>Agent handoff</summary><Button type="button" variant="outline" onClick={copyBrief}>{copied ? <Check/> : <Copy/>}{copied ? 'Copied' : 'Copy Agent Brief'}</Button><Textarea readOnly rows={8} aria-label="Agent brief" className="mt-3 font-mono text-xs" value={agentBrief(record, records, repository)}/></details>}
          {!isNew && <p className="file-path"><a href={`https://github.com/${repository}/blob/${encodeURIComponent(branch)}/${record.path}`} target="_blank" rel="noreferrer">{record.path} <ExternalLink size={12}/></a></p>}
          </article>
          <aside className="document-properties" aria-label="Record properties">
           {meta.kind === 'person' && <div><Field label="Email"><Input type="email" value={typeof meta.email === 'string' ? meta.email : ''} onChange={event => update({ email: event.target.value })} placeholder="person@example.com"/></Field><p className="mt-1.5 text-[11px] text-muted-foreground">Used for a Gravatar photo when available; otherwise initials are shown.</p></div>}
          {hasStatus && <RecordStatusPicker label={statusLabel} id={statusPickerId} ref={statusPicker} status={meta.status} onChange={status => update({ status })} disabled={busy}/>}
          {meta.kind === 'candidate' && <>
            <Field label="Import decision"><Choice label="Import decision" value={meta.disposition} onValueChange={value => update({ disposition: value as Meta['disposition'], ...(value === 'Active' && meta.disposition !== 'Active' ? { status: 'Open' } : {}) })} options={[
              { value: 'Pending', label: 'Pending — decide later' }, { value: 'Active', label: 'Active — track as a task' }, { value: 'Reference', label: 'Reference — keep for context' }, { value: 'Ignored', label: 'Ignored — leave out of active work' },
            ]}/></Field>
            {meta.source && <p className="source-line">Source #{meta.source.number} · {meta.source.state}{meta.source.parent ? ` · Parent #${meta.source.parent}` : ''} · <a href={meta.source.url} target="_blank" rel="noreferrer">Open GitHub issue <ExternalLink size={12}/></a></p>}
          </>}
          {(isTask(record) || meta.kind === 'candidate') && <>
            <ResponsibilityPicker value={meta.responsibility} onChange={responsibility => update({ responsibility })} disabled={busy}/>
            <div className="document-property-fields">
              <div><Field label="Follow-up"><Input type="date" value={meta.follow_up ?? ''} onChange={e => update({ follow_up: e.target.value || null })}/></Field><p className="mt-1.5 text-[11px] text-muted-foreground">When to revisit</p></div>
              <div><Field label="Due date"><Input type="date" value={meta.due ?? ''} onChange={e => update({ due: e.target.value || null })}/></Field><p className="mt-1.5 text-[11px] text-muted-foreground">An actual deadline</p></div>
            </div>
          </>}
          <h2 className="border-t pt-6">Connected context</h2>
          <fieldset><legend>Roles</legend><div className="flex flex-wrap gap-2">{roles.map(role => <Toggle key={role} type="button" variant="outline" size="sm" pressed={meta.roles.includes(role)} onPressedChange={() => toggle('roles', role)}>{role}</Toggle>)}</div></fieldset>
          {(['person', 'team', 'topic'] as const).map(kind => {
            const field = kind === 'person' ? 'people' : kind === 'team' ? 'teams' : 'topics'
            const options = entities(kind).filter(r => r.meta.id !== meta.id)
            return options.length > 0 && <fieldset key={kind}><legend>{field}</legend><div className="flex flex-wrap gap-2">{options.map(option => <Toggle key={option.meta.id} type="button" variant="outline" size="sm" pressed={meta[field].includes(option.meta.id)} onPressedChange={() => toggle(field, option.meta.id)}>{option.meta.title}</Toggle>)}</div></fieldset>
          })}
          {!isNew && (meta.kind === 'task' || meta.kind === 'note') && <section className="grid gap-3 border-t pt-6">
            <h2>Record type: {meta.kind === 'task' ? 'Task' : 'Note'}</h2><p className="text-xs text-muted-foreground">Convert while keeping its content, identity and connections.</p>
            <Button type="button" variant="outline" size="sm" disabled={busy || movedRemotely || !meta.title.trim()} onClick={handleConvert}><ArrowRightLeft/>{dirty ? 'Save & convert' : 'Convert'} to {meta.kind === 'task' ? 'note' : 'task'}</Button>
          </section>}
          {meta.kind === 'note' && !isNew && <Button type="button" variant="outline" className="self-start" onClick={() => {
            const task = newRecord('task', meta.title)
            task.meta = { ...task.meta, roles: [...meta.roles], people: [...meta.people], teams: [...meta.teams], topics: [...meta.topics], links: [...meta.links], related: [meta.id] }
            open(task)
          }}>Create linked task</Button>}
          </aside>
        </div>
        <footer className="editor-footer document-footer">
          <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => dirty ? setConfirmation('discard') : discard()}>{dirty || isNew ? 'Discard draft' : 'Close'}</Button>
          <span role="status" className="ml-auto text-right text-[11px] text-muted-foreground">{repository === 'demo/workspace' ? busy ? 'Saving preview…' : dirty || isNew ? 'Unsaved preview draft' : 'In-memory preview' : busy ? 'Saving to GitHub…' : dirty || isNew ? 'Not saved to GitHub yet' : 'Saved in GitHub'}</span>
          <Button type="submit" disabled={busy || movedRemotely || !meta.title.trim()}><Save/>{busy ? 'Saving…' : 'Save changes'}</Button>
        </footer>
      </form>
      <AlertDialog open={confirmation !== null} onOpenChange={value => { if (!value) setConfirmation(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>{confirmation === 'discard' ? 'Discard this draft?' : 'Use your reconciled draft?'}</AlertDialogTitle>
            <AlertDialogDescription>{confirmation === 'discard' ? 'Your unsaved changes will be removed from this browser session. The saved GitHub record stays as it is.' : 'Confirm you compared the latest GitHub content with your draft. Your next save will replace that version.'}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Keep editing</AlertDialogCancel><AlertDialogAction variant={confirmation === 'discard' ? 'destructive' : 'default'} onClick={() => {
            if (confirmation === 'discard') discard()
            else if (latest) { setRecord(r => ({ ...r, sha: latest.sha, path: latest.path, meta: { ...r.meta, kind: latest.meta.kind } })); setConflict(false); setError(''); setConfirmation(null) }
          }}>{confirmation === 'discard' ? 'Discard draft' : 'Use reconciled draft'}</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
  </main>
}
