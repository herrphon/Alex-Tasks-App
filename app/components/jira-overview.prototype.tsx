// THROWAWAY: Which Jira-key placement is easiest to scan before opening a task?
// Round two: five subject-first variants, switchable via ?demo&variant=A|B|C|D|E.
import { useEffect, useSyncExternalStore, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight, Clock3, ExternalLink, LayoutList, MessageSquare, Star } from 'lucide-react'
import { type RecordFile } from '../model'
import { hasJiraUpdate, jiraLinkKeys, type JiraConfig, type JiraSnapshot } from '../jira'
import { Button } from './ui/button'
import { Badge } from './ui/badge'
import { StatusBadge } from './workspace-ui'
import { TaskStatusIcon } from './task-status-icon'

const variants = ['A', 'B', 'C', 'D', 'E'] as const
type Variant = typeof variants[number]
const names = { A: 'Trailing badges', B: 'Second column', C: 'Quiet subtitle', D: 'Grey keys · status first', E: 'Linked issue tree' }
const descriptions = {
  A: 'Subject first, then compact key badges. Click to open task details.',
  B: 'Subject on the left, Jira links in the next column.',
  C: 'Quiet Jira links below the subject, alongside the next action.',
  D: 'Subject and status on top. Next action and quiet grey Jira keys below.',
  E: 'Linked issues branch from the subject as a small, indented list.',
}
function current(): Variant {
  const value = new URLSearchParams(location.search).get('variant')
  return variants.find(variant => variant === value) ?? 'A'
}
function subscribe(callback: () => void) {
  window.addEventListener('prototype-variant', callback)
  window.addEventListener('popstate', callback)
  return () => { window.removeEventListener('prototype-variant', callback); window.removeEventListener('popstate', callback) }
}
function cycle(direction: number) {
  const next = variants[(variants.indexOf(current()) + direction + variants.length) % variants.length]
  const url = new URL(location.href)
  url.searchParams.set('variant', next)
  history.replaceState(history.state, '', url)
  window.dispatchEvent(new Event('prototype-variant'))
}

type Props = {
  record: RecordFile; all: RecordFile[]; today: string; open: (record: RecordFile) => void
  update: (record: RecordFile, patch: Partial<RecordFile['meta']>) => void; busy: boolean
  jiraConfig?: JiraConfig; jira?: JiraSnapshot; statusFirst?: boolean
}
type LayoutProps = { keys: string[]; title: string; content: ReactNode; labels: ReactNode; icon: ReactNode; focus: ReactNode; links: ReactNode; open: () => void }

export function VariantA({ keys, title, content, labels, icon, focus, open }: LayoutProps) {
  return <>{icon}<Button variant="ghost" className="prototype-task-content h-auto min-w-0 flex-1 flex-col items-start justify-start gap-1 whitespace-normal p-0 text-left hover:bg-transparent max-[760px]:basis-[calc(100%-85px)]" onClick={open}>
    <span className="prototype-inline-title"><span className="task-title">{title}</span>{keys.map(key => <Badge variant="secondary" className="font-mono text-[11px]" key={key}>{key}</Badge>)}</span>{content}
  </Button>{labels}{focus}</>
}
export function VariantB({ keys, title, content, labels, icon, focus, links, open }: LayoutProps) {
  return <>{icon}<Button variant="ghost" className="prototype-task-content h-auto min-w-0 flex-1 flex-col items-start justify-start gap-1 whitespace-normal p-0 text-left hover:bg-transparent max-[760px]:basis-[calc(100%-85px)]" onClick={open}><span className="task-title">{title}</span>{content}</Button><div className="prototype-key-column" data-empty={!keys.length || undefined}>{keys.length ? links : <span className="text-[11px] text-muted-foreground" aria-label="No linked Jira issues">—</span>}</div>{labels}{focus}</>
}
export function VariantC({ keys, title, content, labels, icon, focus, links, open }: LayoutProps) {
  return <>{icon}<div className="prototype-subject-block"><Button variant="ghost" className="h-auto max-w-full justify-start whitespace-normal p-0 text-left hover:bg-transparent" onClick={open}><span className="task-title">{title}</span></Button>
    <div className="prototype-subtitle-links">{keys.length > 0 && <span className="prototype-key-group">{links}</span>}{keys.length > 0 && <span aria-hidden="true" className="text-muted-foreground">·</span>}{content}</div>
  </div>{labels}{focus}</>
}
export function VariantD({ keys, title, content, labels, icon, focus, links, open }: LayoutProps) {
  return <>{icon}<div className="prototype-split-content"><div className="prototype-split-heading"><Button variant="ghost" className="h-auto min-w-0 flex-1 justify-start whitespace-normal p-0 text-left hover:bg-transparent" onClick={open}><span className="task-title">{title}</span></Button>{labels}</div><div className="prototype-split-meta">{content}{keys.length > 0 && <div className="prototype-key-group">{links}</div>}</div></div>{focus}</>
}
export function VariantE({ keys, title, content, labels, icon, focus, links, open }: LayoutProps) {
  return <>{icon}<div className="prototype-subject-block"><Button variant="ghost" className="h-auto max-w-full flex-col items-start gap-1 whitespace-normal p-0 text-left hover:bg-transparent" onClick={open}><span className="task-title">{title}</span>{content}</Button>
    {keys.length > 0 && <div className="prototype-issue-tree" aria-label="Linked Jira issues">{links}</div>}
  </div>{labels}{focus}</>
}

export default function JiraOverviewPrototypeRow({ record, all, today, open, update, busy, jiraConfig, jira, statusFirst }: Props) {
  const variant = useSyncExternalStore(subscribe, current)
  const meta = record.meta
  const keys = jiraLinkKeys(record, jiraConfig)
  const task = meta.kind === 'task'
  const team = all.find(item => item.meta.id === meta.teams[0])
  const links = keys.map(key => <a className="prototype-jira-link" key={key} href={`${jiraConfig!.base_url}/browse/${key}`} target="_blank" rel="noreferrer" aria-label={`Open ${key} in Jira`}>{key}<ExternalLink size={11}/></a>)
  const layout: LayoutProps = {
    keys, links, title: meta.title, open: () => open(record),
    icon: <span className="row-kind" aria-hidden="true">{task && statusFirst ? <TaskStatusIcon status={meta.status}/> : task ? <LayoutList size={18}/> : <MessageSquare size={18}/>}</span>,
    content: <span className="task-subtitle">{meta.next_action || team?.meta.title || (task ? meta.roles.join(' · ') || 'No context assigned' : 'Note')}</span>,
    labels: <div className="row-labels"><StatusBadge status={meta.status}/>{meta.follow_up && <span className={`date-tag ${meta.follow_up < today && meta.status !== 'Done' ? 'overdue' : ''}`}><Clock3 size={12}/>{meta.follow_up === today ? 'Today' : meta.follow_up}</span>}{meta.due && <span className="date-tag">Due {meta.due === today ? 'Today' : meta.due}</span>}{hasJiraUpdate(record, jiraConfig, jira) && <Badge variant="outline" className="text-[10px] text-blue-800">Jira update</Badge>}{!task && keys.length > 0 && <Badge variant="outline" className="text-[10px] text-amber-900">Jira not synced</Badge>}</div>,
    focus: task && meta.status !== 'Done' && <Button variant="ghost" size="icon-sm" className={`focus-button ${meta.focus ? 'text-amber-600' : 'text-muted-foreground'}`} disabled={busy} aria-label={`${meta.focus ? 'Remove from' : 'Add to'} Focus: ${meta.title}`} onClick={() => update(record, { focus: !meta.focus })}><Star fill={meta.focus ? 'currentColor' : 'none'}/></Button>,
  }
  return <article className={`task-row prototype-jira-row prototype-variant-${variant} ${meta.status === 'Done' ? 'completed' : ''}`}>
    {variant === 'A' ? <VariantA {...layout}/> : variant === 'B' ? <VariantB {...layout}/> : variant === 'C' ? <VariantC {...layout}/> : variant === 'D' ? <VariantD {...layout}/> : <VariantE {...layout}/>}
  </article>
}

export function PrototypeSwitcher({ records }: { records: RecordFile[] }) {
  const variant = useSyncExternalStore(subscribe, current)
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable], [role="combobox"], [role="dialog"]'))) return
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); cycle(event.key === 'ArrowRight' ? 1 : -1) }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])
  if (!import.meta.env.DEV) return null
  return <aside className="prototype-switcher" aria-label="Jira overview prototype">
    <div className="flex items-center justify-between gap-3"><Button size="icon-sm" variant="secondary" aria-label="Previous variant" onClick={() => cycle(-1)}><ArrowLeft/></Button><div className="text-center" aria-live="polite"><div className="text-[9px] uppercase tracking-widest opacity-70">Round 2 · Throwaway prototype · {variants.indexOf(variant) + 1} / {variants.length}</div><strong>{variant} · {names[variant]}</strong></div><Button size="icon-sm" variant="secondary" aria-label="Next variant" onClick={() => cycle(1)}><ArrowRight/></Button></div>
    <p className="mt-2 text-center text-[11px] opacity-80">{descriptions[variant]}</p>
    <details className="mt-2 text-[10px]"><summary className="cursor-pointer">Preview state · synthetic data · in-memory edits</summary><pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap">{JSON.stringify({ variant, records: records.filter(record => ['task', 'note'].includes(record.meta.kind)).map(record => ({ title: record.meta.title, keys: jiraLinkKeys(record), status: record.meta.status, focus: record.meta.focus, jira_seen: record.meta.jira_seen })) }, null, 2)}</pre></details>
  </aside>
}
