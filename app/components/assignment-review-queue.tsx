import { Bot, ExternalLink, RefreshCw } from 'lucide-react'
import type { RecordFile } from '../model'
import type { AssignmentReads } from '../use-assignments'
import { assignmentKey, assignmentStatus, issueUrl, needsAssignmentReview } from '../assignments'
import { Button } from './ui/button'
import { Badge } from './ui/badge'
import { Section } from './workspace-ui'

export function AssignmentReviewQueue({ records, reads, loading, refresh, open }: {
  records: RecordFile[]; reads: AssignmentReads; loading: boolean; refresh: () => Promise<void>; open: (record: RecordFile) => void
}) {
  const all = records.filter(record => record.meta.kind === 'task').flatMap(record => (record.meta.assignments ?? []).map(assignment => ({ record, assignment, read: reads[assignmentKey(assignment)] })))
  if (!all.length) return null
  const attention = all.filter(({ assignment, read }) => assignment.phase !== 'linked' || read?.error || read?.issue && needsAssignmentReview(read.issue))
  return <Section title="Assignment review" icon={<Bot size={18}/>} count={attention.length} hint="Results and recovery">
    <div className="grid gap-3 p-4">
      {attention.map(({ record, assignment, read }) => <article key={`${record.meta.id}:${assignment.request_id}`} className="flex flex-wrap items-center gap-2 rounded-lg border p-3">
        <div className="min-w-0 flex-1"><Button variant="link" className="h-auto justify-start whitespace-normal p-0 text-left" onClick={() => open(record)}>{record.meta.title}</Button><p className="mt-1 text-xs text-muted-foreground">{read?.issue?.title ?? (assignment.phase !== 'linked' ? 'Finish or recover assignment creation' : `${assignment.repository} #${assignment.issue_number}`)}</p>
          {read?.error && <p className="mt-1 text-xs text-destructive">Refresh failed. {read.issue ? `Last read ${new Date(read.issue.fetchedAt).toLocaleString()}; may be stale.` : 'Result state unknown.'}</p>}
        </div><Badge variant="outline">{assignment.phase !== 'linked' ? 'Needs linking' : read?.issue ? assignmentStatus(read.issue) : 'Unknown'}</Badge>
        {assignment.issue_number && <a href={issueUrl(assignment.repository, assignment.issue_number)} target="_blank" rel="noreferrer" aria-label={`Open assignment ${assignment.issue_number}`}><ExternalLink size={15}/></a>}
      </article>)}
      {!attention.length && <p className="text-xs text-muted-foreground">{loading ? 'Reading assignment results…' : 'No reported results need review. Open a task to see its assignments.'}</p>}
      <Button variant="ghost" size="sm" className="justify-self-start" disabled={loading} onClick={() => void refresh()}><RefreshCw className={loading ? 'animate-spin' : ''}/>Refresh assignments</Button>
    </div>
  </Section>
}
