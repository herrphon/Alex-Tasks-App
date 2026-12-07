import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowRightLeft, Check, Copy, ExternalLink, FileText, Save, X } from 'lucide-react'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { agentBrief, connected, isTask, newRecord, pathFor, roles, serializeRecord, statuses, type ConvertibleKind, type Kind, type Meta, type RecordFile } from './model'
import { ConflictError } from './github'
import { Button } from './components/ui/button'
import { Checkbox } from './components/ui/checkbox'
import { Input } from './components/ui/input'
import { Textarea } from './components/ui/textarea'
import { Label } from './components/ui/label'
import { Toggle } from './components/ui/toggle'
import { Tabs, TabsList, TabsTrigger } from './components/ui/tabs'
import { Dialog, DialogContent, DialogTitle, DialogDescription } from './components/ui/dialog'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from './components/ui/alert-dialog'
import { Choice, Field, Notice, StatusBadge } from './components/workspace-ui'
import { JiraPanel } from './components/jira-panel'
import { jiraLinkKeys, type JiraConfig, type JiraSnapshot } from './jira'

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
  // A blank Quick Capture shares one recoverable slot; prefilled new records (e.g. linked tasks) keep their own draft.
  const blankCapture = isNew && ['task', 'note'].includes(initial.meta.kind) && !initial.meta.title && !initial.body && !initial.meta.related.length
  const draftKey = `alex-tasks:draft:v1:${repository}:${branch}:${blankCapture ? 'capture' : initial.meta.id}`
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
  const [confirmation, setConfirmation] = useState<'discard' | 'reconcile' | null>(null)
  const returnFocus = useRef(document.activeElement)
  const starting = useRef(JSON.stringify(initial))
  const dirty = !!initialUnsaved || JSON.stringify(record) !== starting.current
  const saved = useRef(false)
  const meta = record.meta
  const noteJiraKeys = meta.kind === 'note' ? jiraLinkKeys(record) : []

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

  return <Dialog open onOpenChange={value => { if (!value && !busy) close() }}>
    <DialogContent showCloseButton={false} className="editor flex max-h-dvh max-w-full flex-col gap-0 overflow-hidden rounded-none bg-card p-0 sm:max-h-[calc(100dvh-3rem)] sm:max-w-[760px] sm:rounded-xl"
      onInteractOutside={event => event.preventDefault()}
      onEscapeKeyDown={event => { if (busy || confirmation) event.preventDefault() }}
      onCloseAutoFocus={event => { event.preventDefault(); if (returnFocus.current instanceof HTMLElement && returnFocus.current.isConnected) returnFocus.current.focus() }}>
      <form onSubmit={handleSave} aria-busy={busy} className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <header className="flex shrink-0 items-start justify-between gap-4 border-b p-5 sm:px-7">
          <div className="min-w-0"><span className="eyebrow">{isNew ? 'Quick capture' : meta.kind === 'candidate' ? 'Import candidate' : meta.kind}</span>
            <DialogTitle className="text-xl leading-snug break-words">{isNew ? ['task', 'note'].includes(meta.kind) ? 'Make room in your head.' : `New ${meta.kind}` : initial.meta.title}</DialogTitle>
            <DialogDescription className="sr-only">Edit this record and save it to your private GitHub repository. Unsaved drafts stay in this browser session.</DialogDescription>
          </div>
          <Button type="button" variant="ghost" size="icon" aria-label="Close editor" disabled={busy} onClick={close}><X /></Button>
        </header>
        <div inert={busy} className="editor-content flex min-h-0 flex-col gap-5 overflow-y-auto overscroll-contain p-5 sm:p-7">
          {dirty && !isNew && <Notice className="mb-0">Unsaved draft restored or in progress. Save to update GitHub.</Notice>}
          {storageError && <Notice className="mb-0">Device storage is unavailable. Keep this window open until your draft is saved.</Notice>}
          {isNew && ['task', 'note'].includes(meta.kind) && <Tabs value={meta.kind} onValueChange={value => setRecord(r => {
            const kind = value as 'task' | 'note'; const nextMeta = { ...r.meta, kind, id: r.meta.id.replace(/^(task|note)-/, `${kind}-`) }; return { ...r, meta: nextMeta, path: pathFor(nextMeta) }
          })}><TabsList aria-label="Capture type"><TabsTrigger value="task">Task</TabsTrigger><TabsTrigger value="note">Note</TabsTrigger></TabsList></Tabs>}
          <Field label="Title"><Input required maxLength={300} autoFocus={isNew} value={meta.title} placeholder="What needs your attention?" onChange={e => update({ title: e.target.value })} /></Field>
          {!isNew && (meta.kind === 'task' || meta.kind === 'note') && <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted/30 p-3">
            <div className="min-w-0 flex-1"><p className="text-xs font-medium">Record type: {meta.kind === 'task' ? 'Task' : 'Note'}</p><p className="mt-1 text-xs text-muted-foreground">Convert this record while keeping its content, identity and connections.</p></div>
            <Button type="button" variant="outline" size="sm" disabled={busy || movedRemotely || !meta.title.trim()} onClick={handleConvert}><ArrowRightLeft/>{dirty ? 'Save & convert' : 'Convert'} to {meta.kind === 'task' ? 'note' : 'task'}</Button>
          </div>}
          {meta.kind === 'candidate' && <>
            <Field label="Import decision"><Choice label="Import decision" value={meta.disposition} onValueChange={value => update({ disposition: value as Meta['disposition'], ...(value === 'Active' && meta.disposition !== 'Active' ? { status: 'Open' } : {}) })} options={[
              { value: 'Pending', label: 'Pending — decide later' }, { value: 'Active', label: 'Active — track as a task' }, { value: 'Reference', label: 'Reference — keep for context' }, { value: 'Ignored', label: 'Ignored — leave out of active work' },
            ]}/></Field>
            {meta.source && <p className="source-line">Source #{meta.source.number} · {meta.source.state}{meta.source.parent ? ` · Parent #${meta.source.parent}` : ''} · <a href={meta.source.url} target="_blank" rel="noreferrer">Open GitHub issue <ExternalLink size={12}/></a></p>}
          </>}
          {(isTask(record) || meta.kind === 'candidate' || meta.kind === 'note') && <div className="grid grid-cols-2 gap-4">
            <Field label="Status"><Choice label="Status" value={meta.status} onValueChange={value => update({ status: value as Meta['status'] })} options={statuses}/></Field>
            {meta.kind !== 'note' && <Field label="Responsibility"><Choice label="Responsibility" value={meta.responsibility} onValueChange={value => update({ responsibility: value as Meta['responsibility'] })} options={['Do', 'Follow up', 'Observe']}/></Field>}
            {meta.kind !== 'note' && <>
              <Field label="Follow-up"><Input type="date" value={meta.follow_up ?? ''} onChange={e => update({ follow_up: e.target.value || null })}/></Field>
              <Field label="Due date"><Input type="date" value={meta.due ?? ''} onChange={e => update({ due: e.target.value || null })}/></Field>
            </>}
          </div>}
          {isTask(record) && <>
            <Field label="Next action"><Input value={meta.next_action} placeholder="The next concrete step you can take" onChange={e => update({ next_action: e.target.value })}/></Field>
            <div className="flex items-center gap-2.5"><Checkbox id="task-focus" checked={meta.focus} onCheckedChange={checked => update({ focus: checked === true })}/><Label htmlFor="task-focus">Keep in Focus</Label></div>
          </>}
          <fieldset><legend>Roles</legend><div className="flex flex-wrap gap-2">{roles.map(role => <Toggle key={role} type="button" variant="outline" size="sm" pressed={meta.roles.includes(role)} onPressedChange={() => toggle('roles', role)}>{role}</Toggle>)}</div></fieldset>
          {(['person', 'team', 'topic'] as const).map(kind => {
            const field = kind === 'person' ? 'people' : kind === 'team' ? 'teams' : 'topics'
            const options = entities(kind).filter(r => r.meta.id !== meta.id)
            return options.length > 0 && <fieldset key={kind}><legend>{field}</legend><div className="flex flex-wrap gap-2">{options.map(option => <Toggle key={option.meta.id} type="button" variant="outline" size="sm" pressed={meta[field].includes(option.meta.id)} onPressedChange={() => toggle(field, option.meta.id)}>{option.meta.title}</Toggle>)}</div></fieldset>
          })}
          <div className="grid gap-2"><Field label="Links"><Textarea rows={2} value={meta.links.join('\n')} onChange={e => update({ links: e.target.value.split('\n') })} onBlur={() => update({ links: meta.links.map(s => s.trim()).filter(Boolean) })} placeholder="https://…"/></Field><p className="text-xs text-muted-foreground">One HTTP(S) URL per line.{jiraConfig && meta.kind !== 'note' && ` Jira tracking: ${jiraConfig.base_url}/browse/PROJECT-123. Save the task to include it in the next sync.`}</p></div>
          {noteJiraKeys.length > 0 && <Notice className="mb-0 border-amber-300 bg-amber-50 [&_[data-slot=alert-description]]:text-amber-900"><strong>Jira links on notes are not synced.</strong><span>{noteJiraKeys.join(', ')} will not be fetched for this note. Convert it to a task to track these tickets. Only tasks not marked Done with links to your configured Jira instance are synced.</span></Notice>}
          {jiraConfig && <JiraPanel record={record} config={jiraConfig} snapshot={jira} markReviewed={versions => update({ jira_seen: { ...meta.jira_seen, ...versions } })}/>}
          <div className="flex items-center justify-between"><Label htmlFor="record-body">Notes & context</Label><Button type="button" variant="ghost" size="sm" onClick={() => setEditing(!editing)}>{editing ? 'Preview' : 'Edit Markdown'}</Button></div>
          {editing ? <Textarea id="record-body" className="min-h-48 font-mono" rows={10} value={record.body} onChange={e => setRecord(r => ({ ...r, body: e.target.value }))} placeholder="Capture the conversation, decision, question, or useful context…"/> : <MarkdownBody body={record.body}/>}
          {related.length > 0 && <section><h3 className="mb-2 text-sm font-medium">Connected context</h3>{related.map(other => <Button key={other.meta.id} type="button" variant="ghost" className="h-auto w-full justify-start whitespace-normal border-b py-3 text-left" onClick={() => open(other)}><FileText/><span className="flex-1">{other.meta.title}</span>{isTask(other) ? <StatusBadge status={other.meta.status}/> : <span className="text-xs text-muted-foreground">{other.meta.kind}</span>}</Button>)}</section>}
          {meta.kind === 'note' && !isNew && <Button type="button" variant="outline" className="self-start" onClick={() => {
            const task = newRecord('task', meta.title)
            task.meta = { ...task.meta, roles: [...meta.roles], people: [...meta.people], teams: [...meta.teams], topics: [...meta.topics], links: [...meta.links], related: [meta.id] }
            open(task)
          }}>Create linked task</Button>}
          {isTask(record) && <details className="agent-details"><summary>Agent handoff</summary><Button type="button" variant="outline" onClick={copyBrief}>{copied ? <Check/> : <Copy/>}{copied ? 'Copied' : 'Copy Agent Brief'}</Button><Textarea readOnly rows={8} aria-label="Agent brief" className="mt-3 font-mono text-xs" value={agentBrief(record, records, repository)}/></details>}
          {!isNew && <p className="file-path"><a href={`https://github.com/${repository}/blob/${encodeURIComponent(branch)}/${record.path}`} target="_blank" rel="noreferrer">{record.path} <ExternalLink size={12}/></a></p>}
          {error && <Notice destructive className="mb-0">{error}</Notice>}
          {(conflict || changedRemotely) && <div className="conflict">
            <h3>Compare before replacing</h3><p>Your draft remains above. Load the current GitHub version, then deliberately reconcile the changes.</p>
            {movedRemotely && latest && <p>This record was converted to a {latest.meta.kind} in GitHub. Reconciling keeps that record type and location while preserving your draft content.</p>}
            <Button type="button" variant="outline" disabled={busy} onClick={useLatest}>Load latest version</Button>
            {changedRemotely && latest && <><details><summary>Latest GitHub content</summary><pre>{serializeRecord(latest)}</pre></details><Button type="button" variant="outline" onClick={() => setConfirmation('reconcile')}>I have reconciled my draft</Button></>}
          </div>}
        </div>
        <footer className="editor-footer flex shrink-0 items-center gap-3 border-t bg-muted/40 p-4 sm:px-7">
          <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => dirty ? setConfirmation('discard') : discard()}>{dirty || isNew ? 'Discard draft' : 'Close'}</Button>
          <span className="ml-auto text-right text-[11px] text-muted-foreground">{busy ? 'Saving to GitHub…' : dirty || isNew ? 'Not saved to GitHub yet' : 'Saved in GitHub'}</span>
          <Button type="submit" disabled={busy || movedRemotely || !meta.title.trim()}><Save/>{busy ? 'Saving…' : 'Save'}</Button>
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
    </DialogContent>
  </Dialog>
}
