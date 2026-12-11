// THROWAWAY: five task/note detail variants on the existing workspace route, ?demo&variant=A–E.
// Question: how should preview-first editing and grouped relationships change the detail view?
// All edits stay in component memory. No real save, conversion, or source acknowledgement calls.
import { useCallback, useEffect, useId, useState, type ReactNode } from 'react'
import { ArrowLeft, ArrowUpRight, BookOpen, Check, ChevronRight, FileText, Folder, LayoutList, Link2, Pencil, Star, Users } from 'lucide-react'
import type { Props } from './Editor'
import Editor, { MarkdownBody } from './Editor'
import { connected, statuses, type Kind, type Meta, type RecordFile } from './model'
import { Button } from './components/ui/button'
import { Badge } from './components/ui/badge'
import { Input } from './components/ui/input'
import { Textarea } from './components/ui/textarea'
import { Card } from './components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './components/ui/dialog'
import { Tabs, TabsList, TabsTrigger } from './components/ui/tabs'
import { StatusBadge } from './components/workspace-ui'
import { RecordStatusPicker } from './components/record-status-picker'
import { ResponsibilityPicker } from './components/responsibility-picker'
import { JiraPanel } from './components/jira-panel'
import { PrototypeSwitcher, detailVariants, type VariantKey } from './components/PrototypeSwitcher'

const icons = { task: LayoutList, note: FileText, person: Users, team: Folder, topic: BookOpen }
const kindLabels = { task: 'Tasks', note: 'Notes', person: 'People', team: 'Teams', topic: 'Topics' }
const getVariant = (): VariantKey => detailVariants.find(v => v.key === new URLSearchParams(location.search).get('variant'))?.key ?? 'A'

function InlineField({ label, value, onChange, multiline, markdown, title, type = 'text', options, onActive }: {
  label: string; value: string; onChange: (value: string) => void; multiline?: boolean; markdown?: boolean; title?: boolean;
  type?: string; options?: readonly string[]; onActive: (field: string | null) => void
}) {
  const [active, setActive] = useState(false)
  const [before, setBefore] = useState(value)
  const finish = () => { setActive(false); onActive(null) }
  const begin = () => { setBefore(value); setActive(true); onActive(label) }
  const preview = markdown ? <MarkdownBody body={value}/> : title ? <h1>{value || 'Untitled'}</h1> : <span>{value || (type === 'date' ? 'Not set' : 'Add details…')}</span>
  return <div className={`dp-inline ${title ? 'dp-title' : ''} ${markdown ? 'dp-markdown' : ''} ${active ? 'is-editing' : ''}`} onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget)) finish()
  }} onKeyDown={event => {
    if (!active) return
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); onChange(before); finish() }
    else if (event.key === 'Enter' && (!multiline || event.metaKey || event.ctrlKey)) { event.preventDefault(); finish() }
  }}>
    {active ? <>
      {options ? <select autoFocus aria-label={label} value={value} onChange={event => onChange(event.target.value)}>{options.map(option => <option key={option}>{option}</option>)}</select>
        : multiline ? <Textarea autoFocus aria-label={label} value={value} rows={markdown ? 17 : 2} onChange={event => onChange(event.target.value)} className={markdown ? 'font-mono text-sm' : ''}/>
        : <Input autoFocus type={type} aria-label={label} value={value} onChange={event => onChange(event.target.value)}/>}
      {markdown && <div className="dp-edit-hint">Editing Markdown · click outside to preview · Esc to cancel</div>}
    </> : <div className="dp-preview" role="button" tabIndex={0} aria-label={`Edit ${label}`} onClick={event => {
      if ((event.target as HTMLElement).closest('a')) return
      begin()
    }} onKeyDown={event => { if (event.target === event.currentTarget && ['Enter', ' '].includes(event.key)) { event.preventDefault(); begin() } }}>
      {preview}<Pencil className="dp-edit-icon" size={13} aria-hidden="true"/>
    </div>}
  </div>
}

type Parts = { heading: ReactNode; action: ReactNode; body: ReactNode; properties: ReactNode; sources: ReactNode; relations: (kinds?: Kind[], splitTasks?: boolean, folded?: boolean) => ReactNode; total: number; workTotal: number; task: boolean }

export function VariantA(p: Parts) {
  return <div className="dp-reading"><div className="dp-reading-main"><article className="dp-sheet">{p.heading}{p.action}{p.body}</article>{p.sources}</div><aside className="dp-rail"><section>{p.properties}</section><section aria-label="Context and references">{p.relations()}</section></aside></div>
}
export function VariantB(p: Parts) {
  return <div className="dp-brief">{p.heading}<section className="dp-mission"><span className="eyebrow">{p.task ? 'Move this forward' : 'Keep the thinking close'}</span>{p.task ? p.action : <h2>Capture the conversation. Let tasks hold the commitments.</h2>}{p.properties}</section><div className="dp-brief-grid"><article>{p.body}</article><aside><h2>Supporting work <small>{p.workTotal}</small></h2><p className="dp-caption">Actions and evidence behind this {p.task ? 'task' : 'note'}.</p>{p.relations(['task', 'note'], true)}{p.sources}</aside></div><section className="dp-scope-strip"><h2>People & scope</h2>{p.relations(['person', 'team', 'topic'])}</section></div>
}
export function VariantC(p: Parts) {
  return <article className="dp-notebook"><span className="eyebrow">The working notebook</span>{p.heading}<details className="dp-notebook-properties"><summary>At a glance <span>status, role{p.task ? ' & dates' : ''}</span></summary>{p.properties}</details>{p.action}{p.body}<section className="dp-around"><span className="eyebrow">Keep exploring</span><h2>Around this {p.task ? 'task' : 'note'} <small>{p.total}</small></h2><p className="dp-caption">Open only the context you need.</p>{p.relations(undefined, false, true)}<details className="dp-source-fold"><summary>Sources & links</summary>{p.sources}</details></section></article>
}
export function VariantD(p: Parts) {
  return <div className="dp-explorer"><aside className="dp-index"><span className="eyebrow">Relationship index</span><h2>Workspace links <small>{p.total}</small></h2><p className="dp-caption">Select an item for a quick look.</p>{p.relations()}{p.sources}</aside><article className="dp-explorer-document">{p.heading}{p.action}{p.body}<details className="dp-notebook-properties"><summary>Record details</summary>{p.properties}</details></article></div>
}
export function VariantE(p: Parts) {
  const [tab, setTab] = useState('work')
  return <div className="dp-split">{p.heading}<div className="dp-split-properties">{p.properties}</div><div className="dp-split-grid"><article>{p.action}{p.body}</article><aside><span className="eyebrow">Alongside your document</span><h2>Related work</h2><Tabs value={tab} onValueChange={setTab}><TabsList aria-label="Reference pane"><TabsTrigger value="work">Work & notes</TabsTrigger><TabsTrigger value="context">People & scope</TabsTrigger><TabsTrigger value="sources">Sources</TabsTrigger></TabsList></Tabs><section className="dp-tab-content" aria-label={tab === 'work' ? 'Work and notes' : tab === 'context' ? 'People and scope' : 'Sources'}>{tab === 'work' ? p.relations(['task', 'note'], true) : tab === 'context' ? p.relations(['person', 'team', 'topic']) : p.sources}</section></aside></div></div>
}

export default function DetailPrototype(props: Props) {
  return ['task', 'note'].includes(props.initial.meta.kind) ? <DetailStudy {...props}/> : <Editor {...props}/>
}

function DetailStudy({ initial, records, open, close, jiraConfig, jira }: Props) {
  const [record, setRecord] = useState(() => structuredClone(initial))
  const [variant, setVariant] = useState<VariantKey>(getVariant)
  const [active, setActive] = useState<string | null>(null)
  const [peek, setPeek] = useState<RecordFile | null>(null)
  const [epoch, setEpoch] = useState(0)
  const statusPickerId = useId()
  const meta = record.meta
  const task = meta.kind === 'task'
  const related = records.filter(other => other.meta.id !== meta.id && connected(record, other))
  const update = (patch: Partial<Meta>) => setRecord(current => ({ ...current, meta: { ...current.meta, ...patch } }))
  const changeVariant = useCallback((key: VariantKey) => {
    const url = new URL(location.href); url.searchParams.set('variant', key)
    history.replaceState(history.state, '', url)
    setActive(null); setVariant(key)
  }, [])
  useEffect(() => {
    const listener = () => setVariant(getVariant())
    window.addEventListener('popstate', listener)
    return () => window.removeEventListener('popstate', listener)
  }, [])
  const field = (label: string, value: string, onChange: (value: string) => void, extra: Partial<Parameters<typeof InlineField>[0]> = {}) =>
    <InlineField label={label} value={value} onChange={onChange} onActive={setActive} {...extra}/>
  const properties = <div className="dp-properties">{variant === 'A'
    ? <RecordStatusPicker id={statusPickerId} label={task ? 'Personal status' : 'Note status'} status={meta.status} onChange={status => update({ status })} disabled={false}/>
    : <div><span className="dp-label">{task ? 'Personal status' : 'Note status'}</span>{field('Status', meta.status, value => update({ status: value as Meta['status'] }), { options: statuses })}</div>}
    {task && <>{variant === 'A'
      ? <ResponsibilityPicker value={meta.responsibility} onChange={responsibility => update({ responsibility })} disabled={false}/>
      : <div><span className="dp-label">Responsibility</span>{field('Responsibility', meta.responsibility, value => update({ responsibility: value as Meta['responsibility'] }), { options: ['Do', 'Follow up', 'Observe'] })}</div>}
      <div><span className="dp-label">Follow-up · revisit</span>{field('Follow-up', meta.follow_up ?? '', value => update({ follow_up: value || null }), { type: 'date' })}</div><div><span className="dp-label">Due · actual deadline</span>{field('Due date', meta.due ?? '', value => update({ due: value || null }), { type: 'date' })}</div></>}
    <div><span className="dp-label">My roles</span><div className="dp-role-list">{meta.roles.length ? meta.roles.map(role => <Badge variant="secondary" key={role}>{role}</Badge>) : <span className="dp-caption">No role assigned</span>}</div></div></div>
  const heading = <header className="dp-heading"><div className="dp-kind-line">{variant !== 'A' && <><span className="eyebrow">{task ? 'Task' : 'Note'} / Personal workspace</span><StatusBadge status={meta.status}/></>}{task && <Button variant="ghost" size="icon-sm" aria-label="Keep in Focus" aria-pressed={meta.focus} onClick={() => update({ focus: !meta.focus })}><Star size={16} fill={meta.focus ? 'currentColor' : 'none'}/></Button>}</div>{field('Title', meta.title, title => update({ title }), { title: true, multiline: true })}{variant !== 'A' && <p className="dp-caption">{task ? 'Your next step, with the context to take it.' : 'Original thinking, conversations, and useful context.'}</p>}</header>
  const action = task && <section className="dp-next-action"><span className="dp-label"><ArrowUpRight size={14}/> Next action</span>{field('Next action', meta.next_action, next_action => update({ next_action }))}</section>
  const body = <section className="dp-body" aria-label={task ? 'Notes and context' : 'Conversation notes'}><div className="dp-section-line">{variant !== 'A' && <h2>{task ? 'Notes & context' : 'Conversation notes'}</h2>}<span>Click to edit · leave to preview</span></div>{field('Notes and context', record.body, body => setRecord(current => ({ ...current, body })), { multiline: true, markdown: true })}</section>
  const relations = (kinds: Kind[] = ['task', 'note', 'person', 'team', 'topic'], splitTasks = false, folded = false) => <div className="dp-relations">{kinds.flatMap(kind => {
    const items = related.filter(other => other.meta.kind === kind)
    const groups = kind === 'task' && splitTasks ? [
      { label: 'Open tasks', items: items.filter(item => item.meta.status !== 'Done') },
      { label: 'Completed', items: items.filter(item => item.meta.status === 'Done') },
    ] : [{ label: kindLabels[kind], items }]
    return groups.map(group => {
      const Icon = icons[kind]
      const label = <><Icon size={14}/><span>{group.label}</span><small>{group.items.length}</small></>
      const list = group.items.length ? group.items.map(other => {
        const incoming = ![...meta.related, ...meta.people, ...meta.teams, ...meta.topics].includes(other.meta.id)
        return <Button key={other.meta.id} variant="ghost" className="dp-relation-row h-auto w-full justify-start whitespace-normal text-left" onClick={() => setPeek(other)}><span className={`dp-relation-icon dp-icon-${kind}`}><Icon size={14}/></span><span className="dp-relation-text">{other.meta.title}<small>{kind === 'task' ? other.meta.status : kind === 'note' ? 'Conversation & source material' : kind === 'person' ? 'Person' : kind === 'team' ? 'Team context' : 'Topic'}{incoming ? ' · links here' : ''}</small></span><ChevronRight size={13}/></Button>
      }) : <p className="dp-empty">No linked {group.label.toLowerCase()}.</p>
      return folded ? <details className="dp-relation-fold" key={group.label}><summary>{label}</summary>{list}</details> : <section className="dp-relation-group" key={group.label}><h3>{label}</h3>{list}</section>
    })
  })}</div>
  const JiraContainer = variant === 'A' ? 'div' : 'details'
  const JiraHeading = variant === 'A' ? 'div' : 'summary'
  const sources = <section className="dp-sources"><h2><Link2 size={15}/> Sources & links</h2><div className="dp-link-list">{meta.links.map(link => <a key={link} href={link} target="_blank" rel="noreferrer">{link.includes('/browse/') ? link.split('/').pop() : new URL(link).hostname}<ArrowUpRight size={13}/></a>)}</div>{!meta.links.length && <p className="dp-empty">No source links.</p>}{task && jiraConfig ? <JiraContainer className="dp-jira-details"><JiraHeading className="dp-jira-heading">Jira snapshot <Badge variant="outline">Read-only</Badge></JiraHeading><JiraPanel record={record} config={jiraConfig} snapshot={jira} discussionExpanded={variant === 'A'} hideReviewHint={variant === 'A'} markReviewed={versions => update({ jira_seen: { ...meta.jira_seen, ...versions } })}/></JiraContainer> : !task && meta.links.some(link => link.includes('/browse/')) && <p className="dp-caption">Jira links on notes are references; they are not synced.</p>}</section>
  const parts: Parts = { heading, action, body, properties, sources, relations, total: related.length, workTotal: related.filter(r => ['task', 'note'].includes(r.meta.kind)).length, task }
  const View = { A: VariantA, B: VariantB, C: VariantC, D: VariantD, E: VariantE }[variant]
  const concept = detailVariants.find(value => value.key === variant)!
  return <main className={`detail-prototype dp-variant-${variant}`}>
    <div className="dp-toolbar"><Button variant="ghost" size="sm" onClick={close}><ArrowLeft/>Workspace</Button><span><Check size={13}/> In-memory prototype · synthetic data</span></div>
    <div className="dp-concept"><span>{variant} / {concept.name}</span><p>{concept.question}</p></div>
    <View key={`${variant}:${epoch}`} {...parts}/>
    <details className="dp-state"><summary>Prototype state · {active ? `editing ${active}` : 'preview'} · {JSON.stringify(record) === JSON.stringify(initial) ? 'original specimen' : 'local changes'}</summary><pre>{JSON.stringify({ variant, activeField: active, persistence: 'memory only', record, related: related.map(r => ({ id: r.meta.id, kind: r.meta.kind, title: r.meta.title })) }, null, 2)}</pre></details>
    <PrototypeSwitcher current={variant} onChange={changeVariant} kind={meta.kind} onKind={kind => { const next = records.find(r => r.meta.id === `prototype-${kind}`); if (next && next.meta.id !== meta.id) open(next) }} reset={() => { setRecord(structuredClone(initial)); setActive(null); setEpoch(value => value + 1) }}/>
    <Dialog open={!!peek} onOpenChange={value => { if (!value) setPeek(null) }}><DialogContent className="max-h-[80dvh] overflow-y-auto sm:max-w-xl"><DialogHeader><DialogTitle>{peek?.meta.title}</DialogTitle><DialogDescription>Linked {peek?.meta.kind} · quick reference</DialogDescription></DialogHeader>{peek && <><div className="flex gap-2"><Badge variant="secondary">{peek.meta.kind}</Badge>{peek.meta.kind === 'task' && <StatusBadge status={peek.meta.status}/>}</div><MarkdownBody body={peek.body}/>{peek.meta.next_action && <Card className="p-4"><span className="dp-label">Next action</span>{peek.meta.next_action}</Card>}</>}</DialogContent></Dialog>
  </main>
}
