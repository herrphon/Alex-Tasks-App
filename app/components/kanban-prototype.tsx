// THROWAWAY: Which board best supports personal work across roles?
// One Kanban page with Swimlanes / Compact matrix tabs and shared grouping.
import { Fragment, useEffect, useState, type DragEvent } from 'react'
import { ArrowDown, ArrowRight, Check, Clock3, Code2, Columns3, Flag, Layers3, Plus, RotateCcw, Search, Star, Table2, Target, Users } from 'lucide-react'
import { addDays, isTask, newRecord, roles, statuses, type Meta, type RecordFile, type Status } from '../model'
import { Button } from './ui/button'
import { Badge } from './ui/badge'
import { Card } from './ui/card'
import { Input } from './ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from './ui/tabs'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog'
import { Choice, Field, StatusBadge } from './workspace-ui'
import { TaskStatusIcon } from './task-status-icon'
const hints: Record<Status, string> = { Inbox: 'Make sense of it', Open: 'Ready for a next step', 'In Progress': 'Actively moving', Waiting: 'An answer from elsewhere', Done: 'Closed by you' }
const groupOptions = [
  { value: 'roles', label: 'Role' }, { value: 'teams', label: 'Team' },
  { value: 'people', label: 'Person' }, { value: 'topics', label: 'Topic' },
  { value: 'responsibility', label: 'Responsibility' }, { value: 'none', label: 'No grouping' },
] as const
type Grouping = typeof groupOptions[number]['value']
const readGrouping = (): Grouping => groupOptions.find(option => option.value === new URLSearchParams(location.search).get('group'))?.value ?? 'roles'
const readVariant = () => {
  const params = new URLSearchParams(location.search)
  if (params.has('layout')) return params.get('layout') === 'matrix' ? 'D' : 'B'
  return params.get('variant') === 'D' ? 'D' : 'B'
}
type TaskGroup = { id: string; label: string; tasks: RecordFile[] }
type BoardProps = {
  tasks: RecordFile[]; all: RecordFile[]; today: string
  grouping: Grouping; groups: TaskGroup[]
  open: (record: RecordFile) => void
  change: (id: string, patch: Partial<Meta>) => void
  add: (status: Status) => void
}
const dateLabel = (value: string, today: string) => value === today ? 'Today' : value === addDays(today, 1) ? 'Tomorrow' : new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric' }).format(new Date(`${value}T12:00:00`))
const contextNames = (record: RecordFile, all: RecordFile[]) => record.meta.teams.map(id => all.find(r => r.meta.id === id)?.meta.title).filter(Boolean).join(' · ') || 'No team'

function taskGroups(tasks: RecordFile[], all: RecordFile[], grouping: Grouping): TaskGroup[] {
  if (grouping === 'none') return [{ id: 'all', label: 'All tasks', tasks }]
  const keys = (record: RecordFile) => grouping === 'responsibility' ? [record.meta.responsibility] : record.meta[grouping]
  const ids = grouping === 'roles' ? [...roles] : grouping === 'responsibility' ? ['Do', 'Follow up', 'Observe'] : [...new Set(tasks.flatMap(keys))]
  const groups = ids.map(id => ({ id: `${grouping}:${id}`, label: all.find(record => record.meta.id === id)?.meta.title ?? id, tasks: tasks.filter(record => keys(record).includes(id)) }))
  if (grouping !== 'roles' && grouping !== 'responsibility') groups.sort((a, b) => a.label.localeCompare(b.label))
  const unassigned = tasks.filter(record => !keys(record).length)
  if (unassigned.length) groups.push({ id: `${grouping}:unassigned`, label: `No ${groupOptions.find(option => option.value === grouping)!.label.toLowerCase()}`, tasks: unassigned })
  return groups.filter(group => group.tasks.length)
}

function groupingHint(grouping: Grouping) {
  return grouping === 'none' || grouping === 'responsibility' ? 'Each task appears once.' : 'Tasks with multiple values appear in every matching group; totals count unique tasks.'
}

function Dates({ record, today }: { record: RecordFile; today: string }) {
  const { follow_up, due, status } = record.meta
  return <div className="kb-dates">{follow_up && <span className={follow_up <= today && status !== 'Done' ? 'text-amber-800' : 'text-muted-foreground'}><Clock3 size={12}/>Follow up · {dateLabel(follow_up, today)}{follow_up < today && status !== 'Done' && ' · overdue'}</span>}{due && <span className={due <= today && status !== 'Done' ? 'text-destructive' : 'text-muted-foreground'}><Flag size={12}/>Due · {dateLabel(due, today)}</span>}</div>
}

function TaskCard({ record, board, compact = false }: { record: RecordFile; board: BoardProps; compact?: boolean }) {
  const meta = record.meta
  return <Card className={`kb-task gap-0 p-0 shadow-none ${compact ? 'kb-task-compact' : ''} ${meta.status === 'Done' ? 'kb-task-done' : ''}`} draggable onDragStart={event => { event.dataTransfer.setData('text/plain', meta.id); event.dataTransfer.effectAllowed = 'move' }} data-task-id={meta.id}>
    <div className="kb-card-top"><span className="text-muted-foreground">{compact ? meta.responsibility : meta.roles.join(' / ') || 'Unassigned role'}</span><Button variant="ghost" size="icon-xs" aria-label={`${meta.focus ? 'Unstar' : 'Star'} ${meta.title}`} aria-pressed={meta.focus} onClick={() => board.change(meta.id, { focus: !meta.focus })} className={meta.focus ? 'text-amber-600' : 'text-muted-foreground'}><Star size={13} fill={meta.focus ? 'currentColor' : 'none'}/></Button></div>
    <Button variant="ghost" className="kb-card-title h-auto justify-start whitespace-normal rounded-none px-3.5 py-1 text-left" onClick={() => board.open(record)}>{meta.title}</Button>
    {!compact && meta.next_action && <p className="kb-next text-muted-foreground">{meta.next_action}</p>}
    <div className="kb-card-bottom"><Dates record={record} today={board.today}/><span className="kb-team text-muted-foreground">{contextNames(record, board.all)}</span>{!compact && <Badge variant="secondary" className="w-fit text-[9px] font-normal">{meta.responsibility}</Badge>}</div>
  </Card>
}

function drop(event: DragEvent, status: Status, board: BoardProps) {
  event.preventDefault()
  const id = event.dataTransfer.getData('text/plain')
  if (board.tasks.some(record => record.meta.id === id)) board.change(id, { status })
}

function Column({ status, board, compact = false }: { status: Status; board: BoardProps; compact?: boolean }) {
  const tasks = board.tasks.filter(record => record.meta.status === status)
  return <section className="kb-column bg-muted/60" aria-label={`${status} column`} onDragOver={event => event.preventDefault()} onDrop={event => drop(event, status, board)}>
    <div className="kb-column-head"><StatusBadge status={status}/><Badge variant="secondary" className="text-[10px]">{tasks.length}</Badge><Button variant="ghost" size="icon-xs" className="ml-auto" aria-label={`Add task to ${status}`} onClick={() => board.add(status)}><Plus/></Button></div>
    {!compact && <p className="kb-column-hint text-muted-foreground">{hints[status]}</p>}
    <div className="kb-column-cards">{tasks.map(record => <TaskCard key={record.meta.id} record={record} board={board} compact={compact}/>)}{!tasks.length && <div className="kb-drop-hint text-muted-foreground">Drop a task here</div>}</div>
  </section>
}

export function VariantA(board: BoardProps) {
  return <div><div className="kb-section-caption"><span><Columns3 size={15}/> Every task, one clear flow</span><span>Drag between columns · open a card to edit</span></div><div className="kb-scroll" tabIndex={0} role="region" aria-label="Classic board, scroll horizontally"><div className="kb-columns">{statuses.map(status => <Column key={status} status={status} board={board}/>)}</div></div></div>
}

export function VariantB(board: BoardProps) {
  const [collapsed, setCollapsed] = useState<string[]>([])
  return <div><div className="kb-section-caption"><span><Layers3 size={15}/> Work, from your chosen perspective</span><span>Drag to change status · grouping stays the same</span></div><div className="kb-scroll" tabIndex={0} role="region" aria-label="Task swimlanes, scroll horizontally"><div className="kb-swimlanes">
    <div className="kb-swimlane-head"><span>{board.grouping === 'none' ? 'TASKS' : groupOptions.find(option => option.value === board.grouping)!.label.toUpperCase()} / STATUS</span>{statuses.map(status => <StatusBadge key={status} status={status}/>)}</div>
    {board.groups.map(({ id, label, tasks }) => {
      const Icon = board.grouping === 'people' || board.grouping === 'teams' ? Users : Layers3
      return <section className="kb-swimlane" key={id} aria-label={`${label} lane`}>
        <div className="kb-lane-label"><Icon size={20} className="text-primary"/><h3>{label}</h3><span>{tasks.length} tasks</span><Button size="sm" variant="ghost" onClick={() => setCollapsed(previous => previous.includes(id) ? previous.filter(value => value !== id) : [...previous, id])} aria-label={`${collapsed.includes(id) ? 'Expand' : 'Collapse'} ${label}`} aria-expanded={!collapsed.includes(id)}>{collapsed.includes(id) ? 'Expand' : 'Collapse'}</Button></div>
        {collapsed.includes(id) ? <p className="kb-collapsed text-muted-foreground">Lane collapsed</p> : statuses.map(status => <div key={status} className="kb-lane-cell" onDragOver={event => event.preventDefault()} onDrop={event => drop(event, status, board)}>{tasks.filter(r => r.meta.status === status).map(record => <TaskCard key={record.meta.id} record={record} board={board} compact/>)}{!tasks.some(r => r.meta.status === status) && <span className="kb-lane-empty text-muted-foreground">—</span>}</div>)}
      </section>
    })}
  </div></div></div>
}

export function VariantC(board: BoardProps) {
  const focus = board.tasks.filter(r => r.meta.focus && r.meta.status !== 'Done')
  const [chosen, setChosen] = useState('')
  const current = focus.find(r => r.meta.id === chosen) ?? focus[0]
  const remaining = board.tasks.filter(r => !focus.includes(r))
  return <div className="kb-focus-desk">
    <div className="kb-focus-top"><section className="kb-focus-queue"><span className="eyebrow">A deliberately small list</span><h2><Star size={18}/> Your focus <span>{focus.length}</span></h2><p className="text-muted-foreground">Choose the work worth your attention.</p>{focus.map((record, index) => <Button key={record.meta.id} variant="ghost" aria-pressed={current === record} className={`kb-focus-pick h-auto justify-start gap-3 px-2.5 py-3.5 whitespace-normal ${current === record ? 'bg-accent text-accent-foreground' : ''}`} onClick={() => setChosen(record.meta.id)}><span className="kb-sequence">0{index + 1}</span><span>{record.meta.title}<small>{record.meta.status}</small></span><ArrowRight size={14}/></Button>)}{!focus.length && <p className="kb-drop-hint">Star a task below to bring it into focus.</p>}</section>
      <Card className="kb-focus-hero gap-0 bg-card shadow-none">{current ? <><div className="kb-between"><Badge variant="secondary"><Target size={12}/> In the foreground</Badge><StatusBadge status={current.meta.status}/></div><h2>{current.meta.title}</h2><div className="kb-focus-action bg-accent/60"><span className="eyebrow">Your next action</span><p>{current.meta.next_action || 'Define a small, concrete next step.'}</p></div><Dates record={current} today={board.today}/><div className="kb-focus-footer"><span className="text-muted-foreground">{contextNames(current, board.all)}</span><Button onClick={() => board.open(current)}>Open task <ArrowRight/></Button></div></> : <div className="kb-focus-empty"><Target size={32}/><h2>Make room for what matters.</h2><p className="text-muted-foreground">Your starred work will appear here.</p></div>}</Card>
    </div>
    <div className="kb-section-caption"><span><Columns3 size={15}/> The rest of the picture <Badge variant="secondary">{remaining.length}</Badge></span><span>Focus is independent of task status</span></div>
    <div className="kb-scroll" tabIndex={0} role="region" aria-label="Remaining tasks board"><div className="kb-columns kb-columns-small">{statuses.map(status => <Column key={status} status={status} board={{ ...board, tasks: remaining }} compact/>)}</div></div>
  </div>
}

export function VariantD(board: BoardProps) {
  const [collapsed, setCollapsed] = useState<string[]>([])
  return <div><div className="kb-section-caption"><span><Code2 size={15}/> Less scrolling. More context.</span><span>Select a cell to move a task</span></div><div className="kb-scroll kb-matrix-wrap bg-card" tabIndex={0} role="region" aria-label="Task status matrix"><table className="kb-matrix"><thead><tr><th>Task / next action</th><th>Team context</th>{statuses.map(status => <th key={status}><StatusBadge status={status}/><small>{board.tasks.filter(r => r.meta.status === status).length}</small></th>)}<th>Dates</th></tr></thead><tbody>{board.groups.map(group => <Fragment key={group.id}>
    {board.grouping !== 'none' && <tr className="kb-matrix-group"><th colSpan={8} scope="rowgroup"><Button variant="ghost" size="sm" aria-expanded={!collapsed.includes(group.id)} aria-label={`${collapsed.includes(group.id) ? 'Expand' : 'Collapse'} ${group.label}`} onClick={() => setCollapsed(previous => previous.includes(group.id) ? previous.filter(id => id !== group.id) : [...previous, group.id])}><Layers3 size={14}/>{group.label}<Badge variant="secondary">{group.tasks.length}</Badge><span className="text-muted-foreground">{collapsed.includes(group.id) ? 'Expand' : 'Collapse'}</span></Button></th></tr>}
    {(!collapsed.includes(group.id) || board.grouping === 'none') && group.tasks.map(record => <tr key={record.meta.id} data-task-id={record.meta.id}>
    <td><div className="kb-matrix-task"><Button variant="ghost" size="icon-xs" aria-label={`${record.meta.focus ? 'Unstar' : 'Star'} ${record.meta.title}`} onClick={() => board.change(record.meta.id, { focus: !record.meta.focus })} className={record.meta.focus ? 'text-amber-600' : 'text-muted-foreground'}><Star size={12} fill={record.meta.focus ? 'currentColor' : 'none'}/></Button><div><Button variant="ghost" className="h-auto justify-start whitespace-normal p-0 text-left text-xs" onClick={() => board.open(record)}>{record.meta.title}</Button><small>{record.meta.next_action || record.meta.roles.join(' · ') || 'Next action not defined'}</small></div></div></td>
    <td className="text-muted-foreground">{contextNames(record, board.all)}</td>{statuses.map(status => <td key={status} data-task-status={status} className={record.meta.status === status ? 'kb-matrix-active' : ''}><Button variant="ghost" size="icon-sm" aria-label={`Move ${record.meta.title} to ${status}`} aria-pressed={record.meta.status === status} onClick={() => board.change(record.meta.id, { status })} className={record.meta.status === status ? 'text-[var(--status-color)]' : 'text-border hover:text-primary'}>{record.meta.status === status ? <TaskStatusIcon status={status}/> : <span className="kb-matrix-dot"/>}</Button></td>)}<td><Dates record={record} today={board.today}/></td>
  </tr>)}</Fragment>)}</tbody></table></div><div className="kb-matrix-add"><Button variant="ghost" onClick={() => board.add('Inbox')}><Plus/>Add a task to Inbox</Button><span className="text-muted-foreground">{board.tasks.length} unique tasks · {board.grouping === 'none' ? 'one row per task' : `${board.groups.length} groups`}</span></div></div>
}

export function VariantE(board: BoardProps) {
  const followUps = board.tasks.filter(r => r.meta.status !== 'Done' && r.meta.follow_up && r.meta.follow_up <= board.today).sort((a, b) => a.meta.follow_up!.localeCompare(b.meta.follow_up!))
  const waiting = board.tasks.filter(r => r.meta.status === 'Waiting')
  return <div className="kb-radar"><aside className="kb-radar-rail"><div className="kb-radar-title"><Clock3 size={22}/><span className="eyebrow">Your attention, please</span><h2>Keep the loop<br/>from going quiet.</h2><p className="text-muted-foreground">Follow-ups are reminders to revisit, not deadlines.</p></div><div className="kb-radar-stats"><div><strong>{followUps.length}</strong><span>ready to revisit</span></div><div><strong>{waiting.length}</strong><span>waiting on others</span></div></div><h3 className="kb-radar-label">Today & overdue</h3>{followUps.map(record => <div className="kb-followup" key={record.meta.id}><Dates record={record} today={board.today}/><Button variant="ghost" className="h-auto justify-start whitespace-normal p-0 text-left text-sm" onClick={() => board.open(record)}>{record.meta.title}</Button><p className="text-muted-foreground">{record.meta.next_action || 'Decide what to ask next.'}</p><StatusBadge status={record.meta.status}/></div>)}{!followUps.length && <p className="text-muted-foreground">Nothing needs a follow-up today.</p>}<p className="kb-radar-foot text-muted-foreground">{waiting.filter(r => !r.meta.follow_up).length} waiting tasks have no follow-up date.</p></aside>
    <div className="kb-flow-strips"><div className="kb-section-caption"><span><ArrowDown size={15}/> Work in motion</span><span>Personal status</span></div>{statuses.map(status => <section key={status} className="kb-flow-strip" onDragOver={event => event.preventDefault()} onDrop={event => drop(event, status, board)}><div className="kb-strip-heading"><StatusBadge status={status}/><span className="text-muted-foreground">{board.tasks.filter(r => r.meta.status === status).length} tasks</span><Button variant="ghost" size="icon-xs" aria-label={`Add task to ${status}`} onClick={() => board.add(status)}><Plus/></Button></div><div className="kb-strip-tasks">{board.tasks.filter(r => r.meta.status === status).map(record => <Button key={record.meta.id} variant="ghost" className="kb-strip-task h-auto min-h-20 items-start justify-start gap-2 bg-card p-3 whitespace-normal" draggable onDragStart={event => event.dataTransfer.setData('text/plain', record.meta.id)} onClick={() => board.open(record)}><span>{record.meta.focus && <Star size={12} className="text-amber-600"/>}{record.meta.title}</span><small>{record.meta.responsibility} · {contextNames(record, board.all)}</small></Button>)}{!board.tasks.some(r => r.meta.status === status) && <span className="kb-drop-hint text-muted-foreground">Drop a task here</span>}</div></section>)}</div>
  </div>
}

export default function KanbanPrototype({ records, today, synthetic }: { records: RecordFile[]; today: string; synthetic: boolean }) {
  const [variant, setVariant] = useState(readVariant)
  const [grouping, setGrouping] = useState<Grouping>(readGrouping)
  const [tasks, setTasks] = useState(() => structuredClone(records.filter(isTask)))
  const [query, setQuery] = useState('')
  const [role, setRole] = useState('All roles')
  const [team, setTeam] = useState('All teams')
  const [focusOnly, setFocusOnly] = useState(false)
  const [selected, setSelected] = useState('')
  const [adding, setAdding] = useState<Status | null>(null)
  const [title, setTitle] = useState('')
  const [message, setMessage] = useState('Ready to explore. Changes stay in this preview.')
  const chooseVariant = (key: string) => {
    setVariant(key)
    const url = new URL(location.href)
    url.searchParams.set('layout', key === 'D' ? 'matrix' : 'swimlanes')
    url.searchParams.delete('variant')
    history.replaceState(history.state, '', url)
  }
  const chooseGrouping = (value: string) => {
    const next = value as Grouping
    setGrouping(next)
    const url = new URL(location.href)
    url.searchParams.set('group', next)
    history.replaceState(history.state, '', url)
  }
  useEffect(() => {
    const pop = () => { setVariant(readVariant()); setGrouping(readGrouping()) }
    window.addEventListener('popstate', pop)
    return () => window.removeEventListener('popstate', pop)
  }, [])
  const change = (id: string, patch: Partial<Meta>) => {
    setTasks(previous => previous.map(record => record.meta.id === id ? { ...record, meta: { ...record.meta, ...patch } } : record))
    setMessage(patch.status ? `Moved to ${patch.status} · preview only` : 'Updated in memory · preview only')
  }
  const filtered = tasks.filter(record => {
    const meta = record.meta
    return (!query.trim() || `${meta.title} ${meta.next_action} ${contextNames(record, records)}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))
      && (role === 'All roles' || meta.roles.includes(role as typeof roles[number]))
      && (team === 'All teams' || meta.teams.includes(team))
      && (!focusOnly || meta.focus && meta.status !== 'Done')
  })
  const selectedRecord = tasks.find(record => record.meta.id === selected)
  const board: BoardProps = { tasks: filtered, all: records, today, grouping, groups: taskGroups(filtered, records, grouping), open: record => setSelected(record.meta.id), change, add: status => { setTitle(''); setAdding(status) } }
  return <Tabs value={variant} onValueChange={chooseVariant} className="kanban-prototype block" data-variant={variant}>
    <div className="kb-heading"><div><span className="eyebrow">Your work, two perspectives</span><h1>Kanban<span className="text-muted-foreground">.</span></h1><p className="text-muted-foreground">Follow the flow in swimlanes or scan the details in a compact matrix.</p></div><Button onClick={() => board.add('Inbox')}><Plus/>New task</Button></div>
    <div className="kb-preview-line text-muted-foreground"><span className="kb-preview-dot bg-amber-500"/><span>Design study · {synthetic ? 'synthetic tasks' : 'in-memory copy of connected tasks'} · no saves</span><Button size="sm" variant="ghost" className="ml-auto h-7 text-xs text-muted-foreground" onClick={() => { setTasks(structuredClone(records.filter(isTask))); setMessage('Reset to the loaded tasks.'); setSelected('') }}><RotateCcw size={12}/>Reset</Button></div>
    <div className="kb-view-controls"><TabsList aria-label="Kanban view" className="kb-view-tabs"><TabsTrigger value="B"><Columns3/>Swimlanes</TabsTrigger><TabsTrigger value="D"><Table2/>Compact matrix</TabsTrigger></TabsList><div className="kb-group-control"><span className="kb-group-label"><Layers3 size={15}/>Group by</span><Choice label="Group tasks by" value={grouping} onValueChange={chooseGrouping} options={groupOptions} className="kb-group-choice"/></div></div>
    <div className="kb-toolbar"><div className="relative min-w-40 flex-1 max-[760px]:basis-full"><Search size={15} className="absolute top-3 left-3 text-muted-foreground"/><Input className="bg-card pl-9" aria-label="Search board" placeholder="Find a task or next action…" value={query} onChange={event => setQuery(event.target.value)}/></div><Choice label="Board role" value={role} onValueChange={setRole} options={['All roles', ...roles]} className="kb-filter"/><Choice label="Board team" value={team} onValueChange={setTeam} options={['All teams', ...records.filter(r => r.meta.kind === 'team').map(r => ({ value: r.meta.id, label: r.meta.title }))]} className="kb-filter"/><Button variant={focusOnly ? 'secondary' : 'outline'} aria-pressed={focusOnly} onClick={() => setFocusOnly(!focusOnly)}><Star size={14}/>Focus</Button></div>
    <p className="kb-grouping-hint text-muted-foreground">{groupingHint(grouping)}</p>
    <div className="kb-overview text-muted-foreground"><span><strong className="text-foreground">{filtered.length}</strong> tasks in view</span><span><strong className="text-foreground">{filtered.filter(r => r.meta.status === 'In Progress').length}</strong> in progress</span><span><strong className="text-foreground">{filtered.filter(r => r.meta.status !== 'Done' && r.meta.focus).length}</strong> in focus</span><span className="kb-overview-note">Roles and teams stay separate.</span></div>
    {!filtered.length && <div className="kb-no-results bg-card"><Search size={22}/><h2>No tasks match these filters.</h2><Button variant="outline" onClick={() => { setQuery(''); setRole('All roles'); setTeam('All teams'); setFocusOnly(false) }}>Clear filters</Button></div>}
    <TabsContent value="B">{!!filtered.length && <VariantB {...board}/>}</TabsContent>
    <TabsContent value="D">{!!filtered.length && <VariantD {...board}/>}</TabsContent>
    <div className="kb-state-line"><span role="status" className="text-muted-foreground">{message}</span><details className="kb-state"><summary>Inspect prototype state</summary><pre>{JSON.stringify({ variant, layout: variant === 'D' ? 'matrix' : 'swimlanes', grouping, groups: board.groups.map(group => ({ id: group.id, label: group.label, taskIds: group.tasks.map(record => record.meta.id) })), today, filters: { query, role, team, focusOnly }, visibleIds: filtered.map(r => r.meta.id), tasks }, null, 2)}</pre></details></div>
    <Dialog open={!!selectedRecord} onOpenChange={open => { if (!open) setSelected('') }}><DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-xl"><DialogHeader><DialogTitle className="pr-6 leading-snug">{selectedRecord?.meta.title}</DialogTitle><DialogDescription>Task details · every change stays in this preview.</DialogDescription></DialogHeader>{selectedRecord && <><div className="kb-detail-grid"><Field label="Personal status"><Choice label="Personal status" value={selectedRecord.meta.status} onValueChange={status => change(selected, { status: status as Status })} options={statuses}/></Field><Field label="Responsibility"><Choice label="Responsibility" value={selectedRecord.meta.responsibility} onValueChange={responsibility => change(selected, { responsibility: responsibility as Meta['responsibility'] })} options={['Do', 'Follow up', 'Observe']}/></Field><Field label="Follow-up reminder"><Input type="date" value={selectedRecord.meta.follow_up || ''} onChange={event => change(selected, { follow_up: event.target.value || null })}/></Field><Field label="Actual deadline"><Input type="date" value={selectedRecord.meta.due || ''} onChange={event => change(selected, { due: event.target.value || null })}/></Field></div><Field label="Next action"><Input value={selectedRecord.meta.next_action} onChange={event => change(selected, { next_action: event.target.value })}/></Field><Button variant="outline" aria-pressed={selectedRecord.meta.focus} onClick={() => change(selected, { focus: !selectedRecord.meta.focus })}><Star fill={selectedRecord.meta.focus ? 'currentColor' : 'none'}/>{selectedRecord.meta.focus ? 'Remove from focus' : 'Add to focus'}</Button><div className="text-xs leading-relaxed text-muted-foreground">Role: {selectedRecord.meta.roles.join(' · ') || 'Unassigned'}<br/>Team: {contextNames(selectedRecord, records)}</div><p className="whitespace-pre-wrap text-sm text-muted-foreground">{selectedRecord.body}</p><Button onClick={() => setSelected('')}><Check/>Done exploring</Button></>}</DialogContent></Dialog>
    <Dialog open={adding !== null} onOpenChange={open => { if (!open) setAdding(null) }}><DialogContent><DialogHeader><DialogTitle>Add a preview task</DialogTitle><DialogDescription>Starts in {adding}. This task only exists in memory.</DialogDescription></DialogHeader><form className="grid gap-4" onSubmit={event => { event.preventDefault(); if (!title.trim() || !adding) return; const record = newRecord('task', title.trim()); record.meta.status = adding; setTasks(previous => [...previous, record]); setAdding(null); setMessage('Added a preview task · in memory only') }}><Field label="Title"><Input required maxLength={300} value={title} onChange={event => setTitle(event.target.value)} placeholder="What is the next thing to do?"/></Field><Button type="submit"><Plus/>Add to {adding}</Button></form></DialogContent></Dialog>
  </Tabs>
}
