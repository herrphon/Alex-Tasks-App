import { useRef, useState } from 'react'
import { ExternalLink, Link2, Plus, RefreshCw } from 'lucide-react'
import type { RecordFile } from '../model'
import type { AssignmentClient, AssignmentDraft } from '../assignment-types'
import { assignmentBrief, assignmentKey, assignmentStatus, createAssignment, issueUrl, linkAssignment, parseIssueUrl, recoverAssignment, reportMarker } from '../assignments'
import type { AssignmentReads } from '../use-assignments'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { Textarea } from './ui/textarea'
import { Badge } from './ui/badge'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog'
import { Field, Notice } from './workspace-ui'
import { MarkdownBody } from './markdown-body'

export function AssignmentPanel({ record, records, repository, branch, client, reads, refreshing, refresh, save, disabled, setBusy }: {
  record: RecordFile; records: RecordFile[]; repository: string; branch: string; client: AssignmentClient;
  reads: AssignmentReads; refreshing: boolean; refresh: () => Promise<void>; save: (record: RecordFile) => Promise<RecordFile>;
  disabled: boolean; setBusy: (busy: boolean) => void
}) {
  const [dialog, setDialog] = useState<'create' | 'link' | null>(null)
  const [dialogMode, setDialogMode] = useState<'create' | 'link'>('create')
  const showDialog = (mode: 'create' | 'link') => { setDialogMode(mode); setDialog(mode) }
  const key = `alex-tasks:assignment-draft:v1:${repository}:${branch}:${record.meta.id}`
  const [draft, setDraft] = useState<AssignmentDraft>(() => {
    try { const value = JSON.parse(sessionStorage.getItem(key) || 'null'); if (typeof value?.title === 'string' && typeof value?.body === 'string') return value } catch { /* The task and remote request remain available. */ }
    return assignmentBrief(record, records, repository, branch)
  })
  const [url, setUrl] = useState('')
  const [error, setError] = useState('')
  const [storageError, setStorageError] = useState(false)
  const [receipt, setReceipt] = useState<{ number: number; url: string; requestId: string } | null>(() => {
    try {
      const value = JSON.parse(sessionStorage.getItem(`${key}:receipt`) || 'null')
      if (value && record.meta.assignments?.some(item => item.request_id === value.requestId)) {
        const parsed = parseIssueUrl(value.url)
        if (parsed.repository.toLowerCase() === repository.toLowerCase() && parsed.number === value.number) return value
      }
    } catch { /* Recovery can still locate the request marker remotely. */ }
    return null
  })
  const [working, setWorking] = useState(false)
  const inFlight = useRef(false)
  const assignments = record.meta.assignments ?? []
  const pending = assignments.find(item => item.phase !== 'linked')
  const editDraft = (next: AssignmentDraft) => {
    setDraft(next)
    try { sessionStorage.setItem(key, JSON.stringify(next)); setStorageError(false) } catch { setStorageError(true) }
  }
  const run = async (operation: () => Promise<unknown>) => {
    if (inFlight.current || disabled) return
    inFlight.current = true; setWorking(true); setBusy(true); setError('')
    try { await operation(); setDialog(null) }
    catch (error) { setError(error instanceof Error ? error.message : 'Assignment operation failed. Refresh the task before retrying.') }
    finally { inFlight.current = false; setWorking(false); setBusy(false) }
  }
  const create = () => run(async () => {
    // Save the editable brief before any remote side effect; the request journal lives in Markdown.
    try { sessionStorage.setItem(key, JSON.stringify(draft)) }
    catch { throw new Error('Browser draft storage is unavailable. No issue was created; keep the brief and retry when storage is available.') }
    setReceipt(null)
    await createAssignment(client, record, repository, draft, save, (issue, request) => {
      const next = { number: issue.number, url: issue.url, requestId: request.request_id }
      setReceipt(next)
      try { sessionStorage.setItem(`${key}:receipt`, JSON.stringify(next)) } catch { /* The issue marker and remote request journal still allow recovery. */ }
    }, pending?.phase === 'prepared' ? pending : undefined)
    try { sessionStorage.removeItem(key) } catch { setStorageError(true) }
    setDraft(assignmentBrief(record, records, repository, branch))
  })
  const feedback = <>
    {error && <Notice destructive className="mb-0">{error}</Notice>}
    {receipt && <p className="text-xs">Issue created: <a href={receipt.url} target="_blank" rel="noreferrer">#{receipt.number}<ExternalLink className="ml-1 inline size-3"/></a>. Creating an issue does not start an agent.</p>}
  </>
  return <section className="grid gap-4 rounded-xl border bg-card p-5" aria-label="Agent assignments">
    <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-sm font-semibold">Agent assignments</h2><Button type="button" variant="ghost" size="sm" disabled={refreshing || working} onClick={() => void refresh()}><RefreshCw className={refreshing ? 'animate-spin' : ''}/>Refresh results</Button></div>
    <p className="text-xs text-muted-foreground">Bounded work in GitHub. Dispatch explicitly through Copilot or an Orca issue workspace. Personal status and dates stay independent.</p>
    {disabled && !working && <p className="text-xs text-muted-foreground">Save and reconcile the personal task before creating or linking an assignment.</p>}
    {!dialog && feedback}
    {assignments.map(assignment => {
      const read = reads[assignmentKey(assignment)]
      const issue = read?.issue
      return <article key={assignment.request_id} className="grid min-w-0 gap-2 rounded-lg border p-3">
        {assignment.phase !== 'linked' ? <>
          <Badge variant="outline">{assignment.phase === 'prepared' ? 'Prepared · not submitted' : 'Creation needs recovery'}</Badge>
          <p className="text-xs break-words">Request {assignment.request_id}</p>
          <p className="text-xs text-muted-foreground">{assignment.phase === 'submitted' ? 'The issue may already exist. Recovery only reads GitHub and saves its link; it never repeats creation.' : 'Continue with the brief to submit this request.'}</p>
          <Button type="button" size="sm" variant="outline" disabled={disabled || working} onClick={() => assignment.phase === 'submitted' ? void run(() => recoverAssignment(client, record, assignment, save)) : showDialog('create')}>{assignment.phase === 'submitted' ? 'Recover issue link' : 'Continue creation'}</Button>
        </> : <>
          <a className="text-sm font-medium break-words" href={issueUrl(assignment.repository, assignment.issue_number!)} target="_blank" rel="noreferrer">{issue?.title ?? `${assignment.repository} #${assignment.issue_number}`}<ExternalLink className="ml-1 inline size-3"/></a>
          <div className="flex flex-wrap gap-2"><Badge variant="outline">{issue ? assignmentStatus(issue) : 'State unknown'}</Badge>{read?.error && <Badge variant="destructive">Refresh failed · may be stale</Badge>}</div>
          {issue && <p className="text-[11px] text-muted-foreground">Read {new Date(issue.fetchedAt).toLocaleString()}. {issue.state === 'open' ? 'Review and accept in GitHub; merging a closing PR can also close the assignment.' : 'The personal task has not been completed automatically.'}</p>}
          {issue?.report && <details><summary className="text-xs">Latest report · {issue.report.author} · {new Date(issue.report.createdAt).toLocaleString()}</summary><div className="mt-3"><MarkdownBody body={issue.report.body}/><a className="text-xs" href={issue.report.url} target="_blank" rel="noreferrer">Open result comment</a></div></details>}
          {read?.error && <p role="alert" className="text-xs text-destructive">{read.error}</p>}
        </>}
      </article>
    })}
    {!assignments.length && <p className="text-sm text-muted-foreground">No assignments yet.</p>}
    <div className="flex flex-wrap gap-2"><Button type="button" variant="outline" size="sm" disabled={disabled || working || !!pending} onClick={() => { setError(''); setReceipt(null); showDialog('create') }}><Plus/>Create assignment</Button><Button type="button" variant="outline" size="sm" disabled={disabled || working} onClick={() => { setError(''); showDialog('link') }}><Link2/>Link existing issue</Button></div>
    <details><summary className="text-xs">Result reporting convention</summary><p className="mt-2 text-xs text-muted-foreground">Append issue comments with this leading marker, followed by the result, deliverables, verification and open questions. Replace the attempt ID for each run. Report running when starting, then ready_for_review, blocked or failed. Ordinary comments do not imply execution status.</p><pre className="mt-2 overflow-x-auto text-xs">{reportMarker()}</pre></details>
    <Dialog open={dialog !== null} onOpenChange={value => { if (!value && !working) setDialog(null) }}><DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-2xl" onEscapeKeyDown={event => event.stopPropagation()}><DialogHeader><DialogTitle>{dialogMode === 'create' ? 'Create agent assignment' : 'Link an existing assignment'}</DialogTitle><DialogDescription>{dialogMode === 'create' ? 'Define one reviewable outcome. The issue is created in the private data repository; choose the executor and target when dispatching.' : 'Link an issue without editing its content or starting execution. To recover a pending request, the issue must contain its request marker.'}</DialogDescription></DialogHeader>
      {feedback}
      {dialogMode === 'create' ? <>
        <Field label="Assignment title"><Input aria-label="Assignment title" maxLength={256} value={draft.title} disabled={working} onChange={event => editDraft({ ...draft, title: event.target.value })}/></Field>
        <Field label="Assignment brief"><Textarea aria-label="Assignment brief" className="h-72 min-h-48 field-sizing-fixed font-mono text-xs" rows={14} value={draft.body} disabled={working} onChange={event => editDraft({ ...draft, body: event.target.value })}/></Field>
        {storageError && <Notice>Draft storage is unavailable. Creation requires saving the brief in this tab first.</Notice>}
        <Button type="button" disabled={disabled || working || !draft.title.trim() || !draft.body.trim() || pending?.phase === 'submitted'} onClick={() => void create()}>{working ? 'Creating and linking…' : 'Create issue and link'}</Button>
      </> : <><Field label="GitHub issue URL"><Input aria-label="GitHub issue URL" value={url} disabled={working} placeholder="https://github.com/owner/repository/issues/123" onChange={event => setUrl(event.target.value)}/></Field><Button type="button" disabled={disabled || working || !url.trim()} onClick={() => void run(() => linkAssignment(client, record, url, save, pending))}>{working ? 'Linking…' : 'Save issue link'}</Button></>}
    </DialogContent></Dialog>
  </section>
}
