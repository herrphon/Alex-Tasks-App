import { useEffect, useRef, type Dispatch, type SetStateAction } from 'react'
import { ArrowLeft, ArrowRight, BookOpen, Clock3, FileText, ListTodo, Pencil, Plus, Search, Star, X } from 'lucide-react'
import { MarkdownBody } from './markdown-body'
import { newRecord, roleOptions, roleTitles, type Meta, type RecordFile } from '../model'
import { filterTopics, newTopicRecord, topicEntries, type TopicEntry, type TopicLibraryState } from '../topics'
import { cn } from '../lib/utils'
import { Button } from './ui/button'
import { Card } from './ui/card'
import { Checkbox } from './ui/checkbox'
import { Input } from './ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from './ui/tabs'
import { Choice, StatusBadge } from './workspace-ui'

type Props = {
  records: RecordFile[]
  state: TopicLibraryState
  setState: Dispatch<SetStateAction<TopicLibraryState>>
  query: string; setQuery: (value: string) => void
  role: string; setRole: (value: string) => void
  team: string; setTeam: (value: string) => void
  open: (record: RecordFile) => void
  update: (record: RecordFile, patch: Partial<Meta>) => void
  busy: boolean
  today: string
}

function TopicIcon({ topic }: { topic: RecordFile }) {
  return <span className="topic-icon" aria-hidden="true">{topic.meta.title.split(/\s+/).map(word => word[0]).slice(0, 2).join('')}</span>
}

function Counts({ entry }: { entry: TopicEntry }) {
  return <span className="topic-counts"><span><ListTodo size={13}/>{entry.openTasks.length} open</span><span><FileText size={13}/>{entry.notes.length} notes</span></span>
}

function Pin({ topic, update, busy }: Pick<Props, 'update' | 'busy'> & { topic: RecordFile }) {
  const pinned = topic.meta.pinned === true
  return <Button variant="ghost" size="icon-sm" className={cn('text-muted-foreground', pinned && 'text-primary')} disabled={busy} aria-label={`${pinned ? 'Unpin' : 'Pin'} ${topic.meta.title}`} aria-pressed={pinned} onClick={() => update(topic, { pinned: !pinned })}><Star fill={pinned ? 'currentColor' : 'none'}/></Button>
}

function TaskList({ tasks, open, update, busy, today, add }: Pick<Props, 'open' | 'update' | 'busy' | 'today'> & { tasks: RecordFile[]; add: () => void }) {
  return <div>{tasks.map(task => <article key={task.meta.id} className="topic-task">
    <Checkbox checked={task.meta.status === 'Done'} disabled={busy} aria-label={`${task.meta.status === 'Done' ? 'Reopen' : 'Complete'} ${task.meta.title}`} onCheckedChange={checked => update(task, { status: checked === true ? 'Done' : 'Open' })}/>
    <div className="min-w-0 flex-1"><Button variant="link" className={cn('h-auto max-w-full justify-start p-0 text-left text-sm whitespace-normal', task.meta.status === 'Done' && 'text-muted-foreground line-through')} onClick={() => open(task)}>{task.meta.title}</Button>
      {task.meta.next_action && <p className="mt-1 text-xs text-muted-foreground">{task.meta.next_action}</p>}
      <div className="mt-2 flex flex-wrap items-center gap-2"><StatusBadge status={task.meta.status}/>{task.meta.follow_up && <span className={cn('date-tag', task.meta.status !== 'Done' && task.meta.follow_up <= today && 'overdue')}><Clock3 size={12}/>Follow-up · {task.meta.follow_up}</span>}{task.meta.due && <span className="date-tag">Due · {task.meta.due}</span>}</div>
    </div>
  </article>)}{!tasks.length && <p className="topic-empty">No tasks here. Add a next step when one emerges.</p>}
    <Button variant="ghost" size="sm" className="mt-3 text-primary" onClick={add}><Plus/>Add task</Button>
  </div>
}

function Notes({ notes, open, add }: Pick<Props, 'open'> & { notes: RecordFile[]; add: () => void }) {
  return <div>{notes.map(note => <article key={note.meta.id} className="topic-note"><FileText size={16} className="mt-1 shrink-0 text-muted-foreground"/><div className="min-w-0 flex-1">
    <h4><Button variant="link" className="h-auto max-w-full justify-start p-0 text-left whitespace-normal" onClick={() => open(note)}>{note.meta.title}</Button></h4>
    {note.body && <MarkdownBody body={note.body}/>}
  </div></article>)}{!notes.length && <p className="topic-empty">No notes yet. Capture context without making it a task.</p>}
    <Button variant="ghost" size="sm" className="mt-3 text-primary" onClick={add}><Plus/>Add note</Button>
  </div>
}

export default function TopicsLibrary({ records, state, setState, query, setQuery, role, setRole, team, setTeam, open, update, busy, today }: Props) {
  const entries = topicEntries(records)
  const visible = filterTopics(entries, query, role, team, state.scope, state.sort)
  const active = entries.find(entry => entry.topic.meta.id === state.selected)
  const heading = useRef<HTMLHeadingElement>(null)
  const libraryHeading = useRef<HTMLHeadingElement>(null)
  const container = useRef<HTMLDivElement>(null)
  const previousSelection = useRef(state.selected)
  useEffect(() => {
    if (previousSelection.current === state.selected) return
    previousSelection.current = state.selected
    const target = state.selected ? heading.current : libraryHeading.current
    target?.focus({ preventScroll: true })
    container.current?.scrollIntoView({ block: 'start' })
  }, [state.selected])
  const select = (id: string) => setState(current => ({ ...current, selected: id, tab: 'overview' }))
  const resetFilters = () => { setQuery(''); setRole('All roles'); setTeam('All teams'); setState(current => ({ ...current, scope: 'All topics', sort: 'Title' })) }

  if (active) {
    const { topic, context, tasks, openTasks, notes } = active
    const add = (kind: 'task' | 'note') => open(newTopicRecord(topic, kind))
    const taskList = (items: RecordFile[]) => <TaskList tasks={items} open={open} update={update} busy={busy} today={today} add={() => add('task')}/>
    const noteList = <Notes notes={notes} open={open} add={() => add('note')}/>
    const connections = <aside className="topic-connections"><h3>Connections</h3><dl><dt>Roles</dt><dd>{roleTitles(topic.meta, records).join(' · ') || 'No roles assigned'}</dd>
      {(['team', 'person', 'topic'] as const).map(kind => <div key={kind}><dt>{kind === 'person' ? 'People' : kind === 'team' ? 'Teams' : 'Topics'}</dt><dd>{context.filter(record => record.meta.kind === kind).map(record => <Button key={record.meta.id} variant="link" className="h-auto max-w-full justify-start p-0 text-left text-xs whitespace-normal font-normal" onClick={() => kind === 'topic' ? select(record.meta.id) : open(record)}>{record.meta.title}<ArrowRight className="shrink-0"/></Button>)}{!context.some(record => record.meta.kind === kind) && 'None connected'}</dd></div>)}
    </dl>{topic.meta.links.length > 0 && <div className="mt-6"><h3>Sources</h3>{topic.meta.links.map(url => <a className="mt-2 block break-all text-xs" key={url} href={url} target="_blank" rel="noreferrer">{url}</a>)}</div>}<p className="mt-6 text-xs leading-relaxed text-muted-foreground">A topic connects work and knowledge. Its tasks keep their own status.</p></aside>
    return <div ref={container} className="topic-library-detail"><Button variant="ghost" className="mb-4 pl-0 text-xs" onClick={() => select('')}><ArrowLeft/>All topics</Button>
      <Card className="gap-0 p-0 shadow-none"><header className="topic-detail-header"><div className="topic-between"><TopicIcon topic={topic}/><div className="flex items-center gap-2"><Pin topic={topic} update={update} busy={busy}/><Button variant="outline" size="sm" onClick={() => open(topic)}><Pencil/>Edit topic</Button></div></div>
        <span className="eyebrow mt-6">Topic / connected context</span><h2 ref={heading} tabIndex={-1}>{topic.meta.title}</h2>
        {topic.body.trim() ? <div className="my-5"><MarkdownBody body={topic.body}/></div> : <Button variant="ghost" className="my-3 px-0 text-xs text-primary" onClick={() => open(topic)}><Plus/>Add a description</Button>}
        <Counts entry={active}/>
      </header><Tabs value={state.tab} onValueChange={tab => setState(current => ({ ...current, tab }))} className="topic-detail-tabs">
        <TabsList variant="line" className="w-full justify-start border-b" aria-label="Topic sections"><TabsTrigger value="overview">Overview</TabsTrigger><TabsTrigger value="tasks">Tasks <span>{openTasks.length}</span></TabsTrigger><TabsTrigger value="notes">Notes <span>{notes.length}</span></TabsTrigger></TabsList>
        <TabsContent value="overview"><div className="topic-overview"><div className="min-w-0"><div className="topic-section-heading"><h3>Connected work</h3><span>{openTasks.length} open</span></div>{taskList(openTasks)}<div className="topic-section-heading"><h3>Notes & context</h3></div>{noteList}</div>{connections}</div></TabsContent>
        <TabsContent value="tasks"><div className="topic-section-heading"><h3>All connected tasks</h3><span>{tasks.length - openTasks.length} completed</span></div>{taskList(tasks)}</TabsContent>
        <TabsContent value="notes"><div className="topic-section-heading"><h3>Notes & context</h3></div>{noteList}</TabsContent>
      </Tabs></Card>
    </div>
  }

  const cards = (items: TopicEntry[]) => <div className="topic-card-grid">{items.map(entry => {
    const { topic, openTasks } = entry
    return <Card key={topic.meta.id} className="topic-card gap-0 rounded-xl px-5 pt-5 pb-0 shadow-none"><div className="topic-between"><TopicIcon topic={topic}/><Pin topic={topic} update={update} busy={busy}/></div>
      <Button variant="ghost" className="topic-card-open h-auto flex-col items-stretch justify-start gap-2 px-0 pt-4 pb-3 text-left whitespace-normal hover:bg-transparent" onClick={() => select(topic.meta.id)}><h3>{topic.meta.title}</h3>{topic.body.trim() && <p>{topic.body.replace(/[#*`]/g, '')}</p>}</Button>
      <div className="topic-card-context"><span>{roleTitles(topic.meta, records).join(' · ')}</span>{openTasks.some(task => task.meta.follow_up && task.meta.follow_up <= today) && <span className="date-tag overdue"><Clock3 size={12}/>Follow-up</span>}</div>
      <div className="topic-card-footer"><Counts entry={entry}/><Button variant="ghost" size="icon-xs" aria-label={`Open ${topic.meta.title}`} onClick={() => select(topic.meta.id)}><ArrowRight/></Button></div>
    </Card>
  })}</div>
  const pinned = visible.filter(entry => entry.topic.meta.pinned === true)
  const unpinned = visible.filter(entry => entry.topic.meta.pinned !== true)
  return <div ref={container} className="topic-library">
    <p className="mb-6 text-sm text-muted-foreground">A home for the ideas, work, and knowledge you return to.</p>
    <div className="filters"><div className="search-field relative min-w-48 flex-1 max-[760px]:basis-full"><Search aria-hidden="true" className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground"/><Input className="bg-card pr-9 pl-9" aria-label="Search topics" placeholder="Search titles and descriptions…" value={query} onChange={event => setQuery(event.target.value)}/>{query && <Button variant="ghost" size="icon-xs" className="absolute top-1.5 right-2" aria-label="Clear search" onClick={() => setQuery('')}><X/></Button>}</div>
      <Choice label="Filter by role" className="filter-choice" value={role} onValueChange={setRole} options={roleOptions(records)}/>
      <Choice label="Filter by team" className="filter-choice" value={team} onValueChange={setTeam} options={['All teams', ...records.filter(record => record.meta.kind === 'team').map(record => ({ value: record.meta.id, label: record.meta.title }))]}/>
    </div><div className="topic-between mb-6 flex-wrap"><p className="text-xs text-muted-foreground" role="status">{visible.length} of {entries.length} topics</p><div className="flex flex-wrap gap-2"><Choice label="Topic scope" className="w-auto" value={state.scope} onValueChange={scope => setState(current => ({ ...current, scope }))} options={['All topics', 'Pinned', 'With open tasks']}/><Choice label="Sort topics" className="w-auto" value={state.sort} onValueChange={sort => setState(current => ({ ...current, sort }))} options={['Title', 'Open tasks']}/></div></div>
    <h2 ref={libraryHeading} tabIndex={-1} className="sr-only">Topic library</h2>
    {pinned.length > 0 && <section aria-label="Pinned topics"><div className="topic-section-heading"><h2><Star size={15}/>Pinned topics</h2><span>Your familiar starting points</span></div>{cards(pinned)}</section>}
    {unpinned.length > 0 && <section aria-label="Topic library"><div className="topic-section-heading"><h2><BookOpen size={15}/>Topic library</h2><span>{unpinned.length} topics</span></div>{cards(unpinned)}</section>}
    {!visible.length && <Card className="gap-3 p-6 shadow-none"><h2>{entries.length ? 'No matching topics' : 'Your topic library starts here'}</h2><p className="text-sm text-muted-foreground">{entries.length ? 'Try another search or adjust your filters.' : 'Create a topic to bring its descriptions, tasks, and notes together.'}</p><Button variant="outline" className="self-start" onClick={entries.length ? resetFilters : () => open(newRecord('topic'))}>{entries.length ? 'Clear filters' : <><Plus/>New topic</>}</Button></Card>}
  </div>
}
