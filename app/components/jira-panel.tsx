import { Check, ChevronDown, ExternalLink, RefreshCw, TriangleAlert } from 'lucide-react'
import { Badge } from './ui/badge'
import { Button } from './ui/button'
import { Card, CardContent, CardHeader } from './ui/card'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from './ui/dialog'
import { Notice } from './workspace-ui'
import { jiraEntries, jiraKeys, jiraReviewVersions, type JiraConfig, type JiraSnapshot } from '../jira'
import { type RecordFile } from '../model'

function time(value: string | null) {
  return value ? new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value)) : 'Not yet'
}

export function JiraSyncStatus({ config, snapshot, repository, compact = false }: { config?: JiraConfig; snapshot?: JiraSnapshot; repository: string; compact?: boolean }) {
  if (!config) return null
  const compatible = snapshot?.base_url === config.base_url ? snapshot : undefined
  const state = !config.enabled ? 'Disabled' : !compatible ? 'Not synced yet' : {
    ready: 'Last run successful', partial: 'Some tickets failed', error: 'Sync failed', disabled: 'Disabled', not_configured: 'Token required',
  }[compatible.state]
  const workflowUrl = `https://github.com/${repository}/actions/workflows/jira-sync.yml`
  const lastSuccess = compatible?.last_success_at ?? null
  if (compact) {
    const healthy = config.enabled && compatible?.state === 'ready'
    const attention = config.enabled && !!compatible && ['partial', 'error', 'not_configured'].includes(compatible.state)
    const label = healthy ? 'Synced' : config.enabled && compatible?.state === 'partial' ? 'Partial sync' : state
    const shortTime = lastSuccess ? new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(lastSuccess)) : 'Not yet'
    const icon = attention ? <TriangleAlert className="size-3.5 shrink-0 text-amber-700"/> : healthy ? <Check className="size-3.5 shrink-0 text-primary"/> : <span className="size-1.5 shrink-0 rounded-full bg-muted-foreground"/>
    return <section className="jira-overview-status" aria-label="Jira sync status"><Dialog>
      <DialogTrigger asChild><Button variant="ghost" className="h-auto min-h-7 max-w-full flex-wrap justify-end gap-1.5 px-1 py-1 text-[11px] font-normal" title={`Last complete sync: ${time(lastSuccess)}. Inspect Jira sync.`} aria-label={`Jira: ${label}. Last complete sync: ${time(lastSuccess)}. Inspect sync details`}>
        {icon}<span className="font-medium">Jira</span><span className={attention ? 'text-amber-800' : 'text-muted-foreground'}>{label}</span><span className="text-muted-foreground">· {shortTime}</span><ChevronDown className="size-3"/>
      </Button></DialogTrigger>
      <DialogContent className="sm:max-w-sm"><DialogHeader><DialogTitle>Jira sync</DialogTitle><DialogDescription>Read-only source context for your workspace.</DialogDescription></DialogHeader>
        <div className="flex items-center gap-2 text-sm">{icon}{state}</div>
        <dl className="grid gap-1 text-xs"><dt className="text-muted-foreground">Last complete sync</dt><dd>{time(lastSuccess)}</dd></dl>
        {compatible?.error && <p className="break-words text-xs text-destructive">{compatible.error.message}</p>}
        {config.enabled && compatible?.state === 'partial' && <p className="text-xs text-muted-foreground">Some tickets could not be fetched. The timestamp shows the last complete sync.</p>}
        {config.enabled && compatible?.state === 'not_configured' && <p className="text-xs text-muted-foreground">Configure the Jira token for the sync workflow.</p>}
        {config.enabled && !compatible && <p className="text-xs text-muted-foreground">No sync snapshot is available yet.</p>}
        {(!config.enabled || compatible?.state === 'disabled') && <p className="text-xs text-muted-foreground">Jira synchronization is disabled.</p>}
        {healthy && Object.keys(compatible.issues).length === 0 && <p className="text-xs text-muted-foreground">Add a Jira browse link to an open task to start tracking it.</p>}
        <p className="text-xs leading-relaxed text-muted-foreground">Scheduled sync runs about every 30 minutes; Refresh loads the latest saved snapshot.</p>
        <Button variant="outline" size="sm" asChild><a href={workflowUrl} target="_blank" rel="noreferrer">Run / inspect sync <ExternalLink/></a></Button>
      </DialogContent>
    </Dialog></section>
  }
  return <div className="mb-5 rounded-lg border bg-card px-4 py-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-2 text-xs"><RefreshCw className="size-3.5 text-primary"/><span className="font-medium">Jira</span><Badge variant="outline">{state}</Badge><span className="text-muted-foreground">Last complete sync: {time(compatible?.last_success_at ?? null)}</span></div>
      <Button variant="ghost" size="sm" asChild><a href={workflowUrl} target="_blank" rel="noreferrer">Run / inspect sync <ExternalLink/></a></Button>
    </div>
    {compatible?.error && <p className="mt-2 text-xs text-destructive">{compatible.error.message}</p>}
    {compatible?.state === 'ready' && Object.keys(compatible.issues).length === 0 && <p className="mt-2 text-xs text-muted-foreground">Add a Jira browse link to an open task to start tracking it. Scheduled sync runs about every 30 minutes; Refresh loads the latest saved snapshot.</p>}
  </div>
}

export function JiraPanel({ record, config, snapshot, markReviewed, discussionExpanded = false, hideReviewHint = false }: {
  record: RecordFile; config: JiraConfig; snapshot?: JiraSnapshot; markReviewed: (versions: Record<string, string>) => void
  discussionExpanded?: boolean; hideReviewHint?: boolean
}) {
  const keys = jiraKeys(record, config)
  if (!keys.length) return null
  const entries = jiraEntries(record, config, snapshot)
  const reviews = jiraReviewVersions(entries.filter(entry => entry.version !== record.meta.jira_seen[entry.key]))
  const pending = keys.filter(key => !entries.some(entry => entry.key === key))
  const Discussion = discussionExpanded ? 'section' : 'details'
  const DiscussionHeading = discussionExpanded ? 'h5' : 'summary'
  return <section className="grid gap-3" aria-label="Linked Jira tickets">
    <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-semibold">Linked Jira tickets</h3>{Object.keys(reviews).length > 0 && <Button type="button" variant="outline" size="sm" onClick={() => markReviewed(reviews)}><Check/>Mark updates reviewed</Button>}</div>
    {!hideReviewHint && <p className="text-xs text-muted-foreground">Read-only source context. Marking an update reviewed takes effect when you save this task.</p>}
    {pending.length > 0 && <Notice className="mb-0">{pending.join(', ')}: waiting for the next sync after this task is saved.</Notice>}
    {entries.map(entry => <Card key={entry.key} className="gap-3 py-4 shadow-none">
      <CardHeader className="gap-2 px-4">
        <div className="flex flex-wrap items-center justify-between gap-2"><a className="inline-flex items-center gap-1 text-sm font-medium" href={entry.url} target="_blank" rel="noreferrer">{entry.ticket?.key || entry.key}<ExternalLink className="size-3"/></a>{entry.ticket && <Badge variant="secondary">{entry.ticket.status}</Badge>}</div>
        {entry.ticket && <h4 className="text-sm font-medium">{entry.ticket.summary}</h4>}
        <p className="text-[11px] text-muted-foreground">Last successful sync: {time(entry.last_success_at)}</p>
      </CardHeader>
      <CardContent className="grid gap-3 px-4">
        {entry.error && <Notice destructive className="mb-0">{entry.error.message}{entry.ticket && ' Showing the previous successful snapshot.'}</Notice>}
        {entry.ticket && <>
          <dl className="grid grid-cols-2 gap-3 text-xs"><div><dt className="text-muted-foreground">Assignee</dt><dd className="mt-1">{entry.ticket.assignee?.name || 'Unassigned'}</dd></div><div><dt className="text-muted-foreground">Reporter</dt><dd className="mt-1">{entry.ticket.reporter?.name || 'Unknown'}</dd></div></dl>
          {entry.version !== record.meta.jira_seen[entry.key] && <div className="rounded-md bg-accent p-3 text-xs"><span className="font-medium">Review source update</span><ul className="mt-1 list-disc pl-4">{entry.changes.map(change => <li key={change}>{change}</li>)}</ul>
            {record.meta.status === 'Waiting' && <p className="mt-2">Check whether your next follow-up is still needed.</p>}
          </div>}
          <Discussion><DiscussionHeading className={`${discussionExpanded ? '' : 'cursor-pointer '}text-xs font-medium`}>Recent discussion ({entry.ticket.comments.length} of {entry.ticket.comment_total} comments)</DiscussionHeading>
            <div className="mt-3 grid gap-4">{entry.ticket.comments.slice().reverse().map(comment => <article key={comment.id} className="border-l-2 pl-3"><div className="mb-1 text-xs font-medium">{comment.author}<span className="ml-2 text-[10px] font-normal text-muted-foreground">{time(comment.created_at)}</span></div><p className="whitespace-pre-wrap break-words text-xs leading-relaxed text-muted-foreground">{comment.body}</p>{comment.truncated && <p className="mt-1 text-xs">Comment shortened. Open Jira for the full text.</p>}</article>)}{!entry.ticket.comments.length && <p className="text-xs text-muted-foreground">No comments.</p>}</div>
          </Discussion>
        </>}
      </CardContent>
    </Card>)}
  </section>
}
