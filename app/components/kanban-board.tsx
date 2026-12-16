import { useMemo, useRef, useState, type DragEvent } from 'react'
import { Clock3, Columns3, Flag, Layers3, Plus, Search, Star, Table2 } from 'lucide-react'
import { addDays, roleOptions, roleTitles, statuses, type Meta, type RecordFile, type Status, type TaskSort } from '../model'
import { boardGroupOptions, boardTasks, groupTasks, type BoardGrouping, type BoardLayout } from '../kanban'
import { Button } from './ui/button'
import { Badge } from './ui/badge'
import { Card } from './ui/card'
import { Input } from './ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from './ui/tabs'
import { Choice, StatusBadge } from './workspace-ui'
import { TaskStatusIcon } from './task-status-icon'
import { TaskAssessment } from './task-assessment'

type Props = {
  records: RecordFile[]
  today: string
  layout: BoardLayout
  grouping: BoardGrouping
  focusOnly: boolean
  query: string
  role: string
  team: string
  sort: TaskSort
  setSort: (value: TaskSort) => void
  setQuery: (value: string) => void
  setRole: (value: string) => void
  setTeam: (value: string) => void
  setBoard: (patch: { boardLayout?: BoardLayout; boardGrouping?: BoardGrouping; boardFocus?: boolean }) => void
  open: (record: RecordFile) => void
  add: () => void
  update: (record: RecordFile, patch: Partial<Meta>) => void
  busy: boolean
}

function Dates({ record, today }: { record: RecordFile; today: string }) {
  const label = (date: string) => date === today ? 'Today' : date === addDays(today, 1) ? 'Tomorrow' : new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric' }).format(new Date(`${date}T12:00:00`))
  const active = record.meta.status !== 'Done'
  return <div className="kb-dates">
    {record.meta.follow_up && <span className={active && record.meta.follow_up <= today ? 'text-amber-800' : 'text-muted-foreground'}><Clock3 size={12}/>Follow up · {label(record.meta.follow_up)}{active && record.meta.follow_up < today && ' · overdue'}</span>}
    {record.meta.due && <span className={active && record.meta.due <= today ? 'text-destructive' : 'text-muted-foreground'}><Flag size={12}/>Due · {label(record.meta.due)}{active && record.meta.due < today && ' · overdue'}</span>}
  </div>
}

function FocusButton({ record, update, busy }: Pick<Props, 'update' | 'busy'> & { record: RecordFile }) {
  return <Button variant="ghost" size="icon-xs" disabled={busy} aria-label={`${record.meta.focus ? 'Remove from' : 'Add to'} Focus: ${record.meta.title}`} aria-pressed={record.meta.focus} onClick={() => update(record, { focus: !record.meta.focus })} className={record.meta.focus ? 'text-amber-600' : 'text-muted-foreground'}><Star size={13} fill={record.meta.focus ? 'currentColor' : 'none'}/></Button>
}

export default function KanbanBoard(props: Props) {
  const { records, today, layout, grouping, query, role, team, focusOnly, sort, setSort, setQuery, setRole, setTeam, setBoard, open, add, update, busy } = props
  const tasks = useMemo(() => boardTasks(records, { query, role, team, focusOnly, sort }), [records, query, role, team, focusOnly, sort])
  const groups = useMemo(() => groupTasks(tasks, records, grouping), [tasks, records, grouping])
  const titles = useMemo(() => new Map(records.map(record => [record.meta.id, record.meta.title])), [records])
  const teamNames = (record: RecordFile) => record.meta.teams.map(id => titles.get(id) ?? id).join(' · ') || 'No team'
  const [collapsed, setCollapsed] = useState<string[]>([])
  const dragged = useRef<string | null>(null)
  const toggle = (id: string) => setCollapsed(previous => previous.includes(id) ? previous.filter(value => value !== id) : [...previous, id])
  const move = (record: RecordFile, status: Status) => { if (!busy && record.meta.status !== status) update(record, { status }) }
  const drop = (event: DragEvent, status: Status) => {
    event.preventDefault()
    const id = dragged.current
    dragged.current = null
    const record = tasks.find(record => record.meta.id === id)
    if (record && event.dataTransfer.getData('application/x-alex-task') === id) move(record, status)
  }
  const dragOver = (event: DragEvent) => { if (!busy && dragged.current) { event.preventDefault(); event.dataTransfer.dropEffect = 'move' } }
  const count = (status: Status) => tasks.filter(record => record.meta.status === status).length
  const groupLabel = boardGroupOptions.find(option => option.value === grouping)!.label
  const collapseButton = (id: string, label: string) => <Button size="sm" variant="ghost" onClick={() => toggle(id)} aria-label={`${collapsed.includes(id) ? 'Expand' : 'Collapse'} ${label}`} aria-expanded={!collapsed.includes(id)}>{collapsed.includes(id) ? 'Expand' : 'Collapse'}</Button>

  return <Tabs value={layout} onValueChange={value => setBoard({ boardLayout: value as BoardLayout })} className="kanban-board block">
    <div className="kb-heading"><div><span className="eyebrow">Your work, two perspectives</span><h1>Kanban<span className="text-muted-foreground">.</span></h1><p className="text-muted-foreground">Follow the flow in swimlanes or scan the details in a compact matrix.</p></div><Button onClick={add}><Plus/>New task</Button></div>
    <div className="kb-view-controls">
      <TabsList aria-label="Kanban view" className="h-10 border border-border max-[760px]:w-full"><TabsTrigger value="swimlanes" className="px-4 text-xs"><Columns3/>Swimlanes</TabsTrigger><TabsTrigger value="matrix" className="px-4 text-xs"><Table2/>Compact matrix</TabsTrigger></TabsList>
      <div className="kb-group-control"><span className="kb-group-label"><Layers3 size={15}/>Group by</span><Choice label="Group tasks by" value={grouping} onValueChange={value => setBoard({ boardGrouping: value as BoardGrouping })} options={boardGroupOptions} className="min-w-32"/></div>
      <Choice label="Sort board" className="min-w-48" value={sort} onValueChange={value => setSort(value as TaskSort)} options={[{ value: 'default', label: 'Alphabetical' }, { value: 'priority', label: 'Priority: highest first' }]}/>
    </div>
    <div className="kb-toolbar"><div className="relative min-w-40 flex-1 max-[760px]:basis-full"><Search size={15} className="absolute top-3 left-3 text-muted-foreground"/><Input className="bg-card pl-9" aria-label="Search board" placeholder="Find a task or next action…" value={query} onChange={event => setQuery(event.target.value)}/></div><Choice label="Board role" value={role} onValueChange={setRole} options={roleOptions(records)} className="kb-filter"/><Choice label="Board team" value={team} onValueChange={setTeam} options={['All teams', ...records.filter(record => record.meta.kind === 'team').map(record => ({ value: record.meta.id, label: record.meta.title }))]} className="kb-filter"/><Button variant={focusOnly ? 'secondary' : 'outline'} aria-pressed={focusOnly} onClick={() => setBoard({ boardFocus: !focusOnly })}><Star size={14}/>Focus</Button></div>
    <p className="kb-grouping-hint text-muted-foreground">{grouping === 'none' || grouping === 'responsibility' ? 'Each task appears once.' : 'Tasks with multiple values appear in every matching group; totals count unique tasks.'}</p>
    <div className="kb-overview text-muted-foreground"><span><strong className="text-foreground">{tasks.length}</strong> tasks in view</span><span><strong className="text-foreground">{count('In Progress')}</strong> in progress</span><span><strong className="text-foreground">{tasks.filter(record => record.meta.focus && record.meta.status !== 'Done').length}</strong> in focus</span><span className="kb-overview-note">Roles and teams stay separate.</span></div>
    {!tasks.length && <div className="kb-no-results bg-card"><Search size={22}/><h2>No tasks match this view.</h2>{query || role !== 'All roles' || team !== 'All teams' || focusOnly ? <Button variant="outline" onClick={() => { setQuery(''); setRole('All roles'); setTeam('All teams'); setBoard({ boardFocus: false }) }}>Clear filters</Button> : <Button variant="outline" onClick={add}><Plus/>Create your first task</Button>}</div>}
    <TabsContent value="swimlanes">
      {!!tasks.length && <><div className="kb-section-caption"><span><Layers3 size={15}/>Work, from your chosen perspective</span><span>Drag to change status · open a task to edit</span></div><div className="kb-scroll" tabIndex={0} role="region" aria-label="Task swimlanes, scroll horizontally"><div className="kb-swimlanes">
        <div className="kb-swimlane-head"><span>{grouping === 'none' ? 'TASKS' : groupLabel.toUpperCase()} / STATUS</span>{statuses.map(status => <StatusBadge key={status} status={status}/>)}</div>
        {groups.map(group => <section className="kb-swimlane" key={group.id} aria-label={`${group.label} lane`}>
          <div className="kb-lane-label"><Layers3 size={20} className="text-primary"/><h3>{group.label}</h3><span>{group.tasks.length} {group.tasks.length === 1 ? 'task' : 'tasks'}</span>{collapseButton(group.id, group.label)}</div>
          {collapsed.includes(group.id) ? <p className="kb-collapsed text-muted-foreground">Lane collapsed</p> : statuses.map(status => <div key={status} className="kb-lane-cell" aria-label={`${group.label}: ${status}`} onDragOver={dragOver} onDrop={event => drop(event, status)}>
            {group.tasks.filter(record => record.meta.status === status).map(record => <Card key={record.meta.id} className={`kb-task gap-0 p-0 shadow-none ${status === 'Done' ? 'kb-task-done' : ''}`} draggable={!busy} onDragStart={event => { if (busy) { event.preventDefault(); return }; dragged.current = record.meta.id; event.dataTransfer.setData('application/x-alex-task', record.meta.id); event.dataTransfer.effectAllowed = 'move' }} onDragEnd={() => { dragged.current = null }}>
              <div className="kb-card-top"><span className="text-muted-foreground">{record.meta.responsibility}</span><span className="inline-flex items-center gap-1"><TaskAssessment meta={record.meta}/><FocusButton record={record} update={update} busy={busy}/></span></div>
              <Button variant="ghost" className="kb-card-title h-auto justify-start whitespace-normal rounded-none px-3.5 py-1 text-left" onClick={() => open(record)}>{record.meta.title}</Button>
              <div className="kb-card-bottom"><Dates record={record} today={today}/><span className="kb-team text-muted-foreground">{teamNames(record)}</span></div>
            </Card>)}
            {!group.tasks.some(record => record.meta.status === status) && <span className="kb-lane-empty text-muted-foreground">—</span>}
          </div>)}
        </section>)}
      </div></div><p className="kb-footnote text-muted-foreground">Moving a task changes only its personal status. For keyboard or touch, open the task to change status.</p></>}
    </TabsContent>
    <TabsContent value="matrix">
      {!!tasks.length && <><div className="kb-section-caption"><span><Table2 size={15}/>Less scrolling. More context.</span><span>Select a cell to move a task</span></div><div className="kb-scroll kb-matrix-wrap bg-card" tabIndex={0} role="region" aria-label="Task status matrix"><table className="kb-matrix"><thead><tr><th scope="col">Task / next action</th><th scope="col">Team context</th>{statuses.map(status => <th scope="col" key={status}><StatusBadge status={status}/><small>{count(status)}</small></th>)}<th scope="col">Dates</th></tr></thead>
        {groups.map(group => <tbody key={group.id}>
          {grouping !== 'none' && <tr className="kb-matrix-group"><th colSpan={8} scope="rowgroup"><div><Layers3 size={14}/><span>{group.label}</span><Badge variant="secondary">{group.tasks.length}</Badge>{collapseButton(group.id, group.label)}</div></th></tr>}
          {(!collapsed.includes(group.id) || grouping === 'none') && group.tasks.map(record => <tr key={record.meta.id}>
            <td><div className="kb-matrix-task"><FocusButton record={record} update={update} busy={busy}/><div><div className="flex flex-wrap items-center gap-2"><Button variant="ghost" className="h-auto justify-start whitespace-normal p-0 text-left text-xs" onClick={() => open(record)}>{record.meta.title}</Button><TaskAssessment meta={record.meta}/></div><small>{record.meta.next_action || roleTitles(record.meta, records).join(' · ') || 'Next action not defined'}</small></div></div></td>
            <td className="text-muted-foreground">{teamNames(record)}</td>
            {statuses.map(status => <td key={status} data-task-status={status} className={record.meta.status === status ? 'kb-matrix-active' : ''}><Button variant="ghost" size="icon-sm" disabled={busy} aria-label={`Move ${record.meta.title} to ${status}`} aria-pressed={record.meta.status === status} onClick={() => move(record, status)} className={record.meta.status === status ? 'text-[var(--status-color)]' : 'text-border hover:text-primary'}>{record.meta.status === status ? <TaskStatusIcon status={status}/> : <span className="kb-matrix-dot"/>}</Button></td>)}
            <td><Dates record={record} today={today}/></td>
          </tr>)}
        </tbody>)}
      </table></div></>}
    </TabsContent>
  </Tabs>
}
