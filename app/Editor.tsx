import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { ArrowLeft, ArrowRightLeft, BookOpen, Check, Copy, ExternalLink, FileText, Folder, LayoutList, MessageSquare, Save, Users } from 'lucide-react'
import { agentBrief, connected, isTask, newRecord, noteStatus, pathFor, recordStatus, roles, serializeRecord, type ConvertibleKind, type Kind, type Meta, type RecordFile } from './model'
import { ConflictError } from './github'
import { Button } from './components/ui/button'
import { Input } from './components/ui/input'
import { Textarea } from './components/ui/textarea'
import { Label } from './components/ui/label'
import { Toggle } from './components/ui/toggle'
import { Tabs, TabsList, TabsTrigger } from './components/ui/tabs'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from './components/ui/alert-dialog'
import { Field, Notice, StatusBadge } from './components/workspace-ui'
import { type JiraConfig, type JiraSnapshot } from './jira'
import { MobileRecordStatus } from './components/record-status-picker'
import { MarkdownBody } from './components/markdown-body'
import { TaskNoteDetail } from './components/task-note-detail'
import { AssignmentPanel } from './components/assignment-panel'
import type { AssignmentClient } from './assignment-types'
import type { AssignmentReads } from './use-assignments'

const recordIcons = {
  task: LayoutList, note: MessageSquare, person: Users, team: Folder, topic: BookOpen,
} satisfies Record<Kind, typeof FileText>

export type Props = {
  initial: RecordFile
  records: RecordFile[]
  repository: string
  branch: string
  save: (record: RecordFile, creations?: RecordFile[]) => Promise<RecordFile>
  convert: (record: RecordFile, kind: ConvertibleKind) => Promise<RecordFile>
  refresh: () => Promise<void>
  close: () => void
  open: (record: RecordFile) => void
  isNew?: boolean
  initialUnsaved?: boolean
  jiraConfig?: JiraConfig
  jira?: JiraSnapshot
  assignmentClient?: AssignmentClient
  assignmentReads?: AssignmentReads
  assignmentsLoading?: boolean
  refreshAssignments?: () => Promise<void>
}

export default function Editor({ initial, records, repository, branch, save, convert, refresh, close, open, isNew, initialUnsaved, jiraConfig, jira, assignmentClient, assignmentReads = {}, assignmentsLoading = false, refreshAssignments }: Props) {
  // Blank captures and person-linked notes have recoverable slots; other prefilled records keep their own draft.
  const emptyCapture = isNew && ['task', 'note'].includes(initial.meta.kind) && !initial.meta.title && !initial.body
  const blankCapture = emptyCapture
    && [initial.meta.related, initial.meta.people, initial.meta.teams, initial.meta.topics, initial.meta.roles, initial.meta.links].every(values => !values.length)
  const personCapture = emptyCapture && initial.meta.kind === 'note' && initial.meta.people.length === 1
    && [initial.meta.related, initial.meta.teams, initial.meta.topics, initial.meta.roles, initial.meta.links].every(values => !values.length)
  const draftKey = `alex-tasks:draft:v1:${repository}:${branch}:${blankCapture ? 'capture' : personCapture ? `person-note:${initial.meta.people[0]}` : initial.meta.id}`
  const [restored] = useState(() => {
    try {
      const saved = sessionStorage.getItem(draftKey)
      if (saved) {
        const { pendingConnections = [], ...parsed } = JSON.parse(saved) as RecordFile & { pendingConnections?: RecordFile[] }
        // Validate stored drafts without rejecting a deliberately blank capture title.
        serializeRecord({ ...parsed, meta: { ...parsed.meta, title: parsed.meta.title || 'Untitled draft' } })
        for (const pending of pendingConnections) { serializeRecord(pending); if (pending.sha) throw new Error('Expected a new connection') }
        return { record: parsed, pendingConnections }
      }
    } catch { /* The original record remains available if storage is unavailable. */ }
    return { record: structuredClone(initial), pendingConnections: [] as RecordFile[] }
  })
  const [record, setRecord] = useState<RecordFile>(restored.record)
  const [pendingConnections, setPendingConnections] = useState<RecordFile[]>(restored.pendingConnections)
  const allRecords = [...records, ...pendingConnections.filter(pending => !records.some(saved => saved.meta.id === pending.meta.id))]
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
  const dirty = !!initialUnsaved || pendingConnections.length > 0 || JSON.stringify(record) !== starting.current
  const draftStored = useRef(dirty)
  const saved = useRef(false)
  const meta = record.meta
  const hasStatus = ['task', 'note'].includes(meta.kind)
  const statusLabel = meta.kind === 'note' ? 'Note status' : 'Personal task status'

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
      if (dirty) sessionStorage.setItem(draftKey, JSON.stringify({ ...record, ...(pendingConnections.length ? { pendingConnections } : {}) }))
      else sessionStorage.removeItem(draftKey)
      draftStored.current = dirty
    }
    catch { setStorageError(true) }
  }, [record, pendingConnections, draftKey, dirty])
  useEffect(() => {
    const guard = (event: BeforeUnloadEvent) => { if (dirty) { event.preventDefault(); event.returnValue = '' } }
    window.addEventListener('beforeunload', guard)
    return () => window.removeEventListener('beforeunload', guard)
  }, [dirty])

  const update = (values: Partial<Meta>) => {
    const next = { ...record, meta: { ...record.meta, ...values } }
    setRecord(next)
    setPendingConnections(current => current.filter(other => connected(next, other)))
  }
  const createConnection = (kind: Kind, title: string) => {
    const created = newRecord(kind, title)
    const field = kind === 'person' ? 'people' : kind === 'team' ? 'teams' : kind === 'topic' ? 'topics' : 'related'
    setPendingConnections(current => [...current, created])
    setRecord(current => ({ ...current, meta: { ...current.meta, [field]: [...current.meta[field], created.meta.id] } }))
  }
  const related = allRecords.filter(other => other.meta.id !== meta.id && connected(record, other))
  const entities = (kind: Kind) => allRecords.filter(r => r.meta.kind === kind).sort((a, b) => a.meta.title.localeCompare(b.meta.title))
  const toggle = (key: 'roles' | 'people' | 'teams' | 'topics' | 'related', value: string) => {
    const values = meta[key] as string[]
    update({ [key]: values.includes(value) ? values.filter(v => v !== value) : [...values, value] })
  }
  const discard = () => {
    sessionStorage.removeItem(draftKey)
    saved.current = true
    close()
  }
  const handleSave = async (event: FormEvent, patch: Partial<Meta> = {}) => {
    event.preventDefault()
    const next = { ...record, meta: { ...record.meta, ...patch, links: record.meta.links.map(link => link.trim()).filter(Boolean) } }
    setRecord(next)
    setBusy(true); setError(''); setConflict(false)
    try {
      if (pendingConnections.length) await save(next, pendingConnections)
      else await save(next)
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
      let next = { ...record, meta: { ...meta, links: meta.links.map(link => link.trim()).filter(Boolean) } }
      if (pendingConnections.length) {
        next = await save(next, pendingConnections)
        setRecord(next); setPendingConnections([]); starting.current = JSON.stringify(next)
      }
      const result = await convert(next, kind)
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
  const saveAssignment = async (next: RecordFile) => {
    const result = await save(next)
    starting.current = JSON.stringify(result)
    setRecord(result)
    try { sessionStorage.removeItem(draftKey); draftStored.current = false } catch { setStorageError(true) }
    return result
  }
  const showStatusPicker = () => {
    const picker = statusPicker.current
    const scroller = documentScroller.current
    if (!picker || !scroller) return
    // Scroll only the document so mobile navigation and the status summary stay visible.
    scroller.scrollTop += picker.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 16
    picker.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus({ preventScroll: true })
  }

  const notices = <>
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
  </>
  const contextEditor = <>
    <fieldset><legend>Roles</legend><div className="flex flex-wrap gap-2">{roles.map(role => <Toggle key={role} type="button" variant="outline" size="sm" pressed={meta.roles.includes(role)} onPressedChange={() => toggle('roles', role)}>{role}</Toggle>)}</div></fieldset>
    {(['person', 'team', 'topic'] as const).map(kind => {
      const field = kind === 'person' ? 'people' : kind === 'team' ? 'teams' : 'topics'
      const options = entities(kind).filter(r => r.meta.id !== meta.id)
      return options.length > 0 && <fieldset key={kind}><legend>{field}</legend><div className="flex flex-wrap gap-2">{options.map(option => <Toggle key={option.meta.id} type="button" variant="outline" size="sm" pressed={meta[field].includes(option.meta.id)} onPressedChange={() => toggle(field, option.meta.id)}>{option.meta.title}</Toggle>)}</div></fieldset>
    })}
    {hasStatus && <details><summary>Tasks & notes</summary><div className="flex flex-wrap gap-2">{allRecords.filter(other => other.meta.id !== meta.id && ['task', 'note'].includes(other.meta.kind)).map(other => <Toggle key={other.meta.id} type="button" variant="outline" size="sm" pressed={meta.related.includes(other.meta.id)} onPressedChange={() => toggle('related', other.meta.id)}>{other.meta.title}</Toggle>)}</div></details>}
  </>
  const recordActions = <>
    {isTask(record) && assignmentClient && refreshAssignments && <AssignmentPanel record={record} records={records} repository={repository} branch={branch} client={assignmentClient} reads={assignmentReads} refreshing={assignmentsLoading} refresh={refreshAssignments} save={saveAssignment} disabled={busy || dirty || changedRemotely || !!isNew || !record.sha} setBusy={setBusy}/>}
    {isTask(record) && <details className="agent-details"><summary>Agent handoff</summary><Button type="button" variant="outline" onClick={copyBrief}>{copied ? <Check/> : <Copy/>}{copied ? 'Copied' : 'Copy Agent Brief'}</Button><Textarea readOnly rows={8} aria-label="Agent brief" className="mt-3 font-mono text-xs" value={agentBrief(record, records, repository)}/></details>}
    {!isNew && hasStatus && <details className="reading-manage"><summary>Record actions</summary><div className="grid gap-3">
      <Button type="button" variant="outline" size="sm" disabled={busy || movedRemotely || !meta.title.trim()} onClick={handleConvert}><ArrowRightLeft/>{dirty ? 'Save & convert' : 'Convert'} to {meta.kind === 'task' ? 'note' : 'task'}</Button>
      {meta.kind === 'note' && <Button type="button" variant="outline" onClick={() => {
        const task = newRecord('task', meta.title)
        task.meta = { ...task.meta, roles: [...meta.roles], people: [...meta.people], teams: [...meta.teams], topics: [...meta.topics], links: [...meta.links], related: [meta.id] }
        open(task)
      }}>Create linked task</Button>}
    </div></details>}
    {!isNew && <p className="file-path"><a href={`https://github.com/${repository}/blob/${encodeURIComponent(branch)}/${record.path}`} target="_blank" rel="noreferrer">{record.path} <ExternalLink size={12}/></a></p>}
  </>

  return <main className="document-editor" aria-labelledby={headingId} onKeyDown={event => {
    if (event.key === 'Escape' && !event.defaultPrevented && !busy && !confirmation) { event.preventDefault(); close() }
  }}>
      <form onSubmit={handleSave} aria-busy={busy} className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {hasStatus && <MobileRecordStatus label={statusLabel} status={recordStatus(meta)} disabled={busy} targetId={statusPickerId} onChangeRequested={showStatusPicker}/>}
        <div ref={documentScroller} inert={busy} className={`document-layout${hasStatus ? ' reading-desk-layout' : ''}`}>
          {hasStatus ? <>
            <div className="reading-toolbar"><Button type="button" variant="ghost" size="sm" disabled={busy} onClick={close}><ArrowLeft/>Workspace</Button><h2 id={headingId} ref={heading} tabIndex={-1} className="sr-only">{meta.kind} — {initial.meta.title || `New ${meta.kind}`}</h2></div>
            <TaskNoteDetail record={record} records={allRecords} update={update} setBody={body => setRecord(current => ({ ...current, body }))} open={open} createConnection={createConnection} pendingIds={pendingConnections.map(other => other.meta.id)}
              isNew={isNew} busy={busy} titleInput={titleInput} statusPickerId={statusPickerId} statusPicker={statusPicker} notices={notices} contextEditor={contextEditor} recordActions={recordActions} jiraConfig={jiraConfig} jira={jira}
              captureType={isNew && <Tabs value={meta.kind} onValueChange={value => setRecord(current => {
                const kind = value as 'task' | 'note'; const nextMeta = { ...current.meta, kind, ...(kind === 'note' ? { note_status: current.meta.note_status ?? 'Draft' as const } : {}), id: current.meta.id.replace(/^(task|note)-/, `${kind}-`) }; return { ...current, meta: nextMeta, path: pathFor(nextMeta) }
              })}><TabsList aria-label="Capture type"><TabsTrigger value="task">Task</TabsTrigger><TabsTrigger value="note">Note</TabsTrigger></TabsList></Tabs>}/>
          </> : <>
          <article className="document-paper">
          <div className="flex items-center justify-between gap-4">
            <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={close}><ArrowLeft/>Back to workspace</Button>
          </div>
          <h1 id={headingId} ref={heading} tabIndex={-1} className="eyebrow">{meta.kind} / Working document<span className="sr-only"> — {initial.meta.title || `New ${meta.kind}`}</span></h1>
          {notices}
          <div><Label htmlFor="record-title" className="sr-only">Title</Label><Textarea id="record-title" ref={titleInput} required maxLength={300} rows={2} className="document-title min-h-24 resize-none border-transparent px-0 py-2 font-serif text-[28px] leading-tight font-normal tracking-tight shadow-none md:text-[35px]" value={meta.title} placeholder="What needs your attention?" onChange={e => update({ title: e.target.value })}/></div>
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
            <p className="text-xs text-muted-foreground">One HTTP(S) URL per line.</p>
          </section>
          {recordActions}
          </article>
          <aside className="document-properties" aria-label="Record properties">
           {meta.kind === 'person' && <div><Field label="Email"><Input type="email" value={typeof meta.email === 'string' ? meta.email : ''} onChange={event => update({ email: event.target.value })} placeholder="person@example.com"/></Field><p className="mt-1.5 text-[11px] text-muted-foreground">Used for a Gravatar photo when available; otherwise initials are shown.</p></div>}
          <h2 className="border-t pt-6">Connected context</h2>
          {contextEditor}
          </aside>
          </>}
        </div>
        <footer className="editor-footer document-footer">
          <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => dirty ? setConfirmation('discard') : discard()}>{dirty || isNew ? 'Discard draft' : 'Close'}</Button>
          <span role="status" className="ml-auto text-right text-[11px] text-muted-foreground">{repository === 'demo/workspace' ? busy ? 'Saving preview…' : dirty || isNew ? 'Unsaved preview draft' : 'In-memory preview' : busy ? 'Saving to GitHub…' : dirty || isNew ? 'Not saved to GitHub yet' : 'Saved in GitHub'}</span>
          {meta.kind === 'note' && noteStatus(meta) === 'Draft' && <Button type="button" variant="outline" disabled={busy || movedRemotely || !meta.title.trim()} onClick={event => void handleSave(event, { note_status: 'Filed' })}>File note</Button>}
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
