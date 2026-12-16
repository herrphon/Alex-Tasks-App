import { useId, useRef, useState } from 'react'
import { ArrowUpRight, BookOpen, ChevronDown, ChevronRight, Folder, MessageSquare, Pencil, Plus, Search, X } from 'lucide-react'
import { connected, newRecord, roleOptions, type RecordFile } from '../model'
import { peopleDirectory } from '../people'
import { MarkdownBody } from './markdown-body'
import { cn } from '../lib/utils'
import { Button } from './ui/button'
import { Card } from './ui/card'
import { Input } from './ui/input'
import { Choice, StatusBadge } from './workspace-ui'
import { PersonAvatar } from './person-avatar'
import { Badge } from './ui/badge'

type Props = {
  records: RecordFile[]
  selected: string
  select: (id: string) => void
  query: string
  setQuery: (value: string) => void
  role: string
  setRole: (value: string) => void
  team: string
  setTeam: (value: string) => void
  open: (record: RecordFile) => void
}

const dateLabel = (iso: string) => new Date(iso).toLocaleDateString('en', { month: 'short', day: 'numeric', year: 'numeric' })

function NoteEntry({ note, topics, open }: { note: RecordFile; topics: RecordFile[]; open: Props['open'] }) {
  return <article className="people-note-entry">
    <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground"><MessageSquare size={13} aria-hidden="true"/><time dateTime={note.meta.created_at}>{dateLabel(note.meta.created_at)}</time>{topics.filter(topic => connected(note, topic)).map(topic => <span key={topic.meta.id}>· {topic.meta.title}</span>)}</div>
    <h3><Button variant="link" className="my-1 h-auto max-w-full justify-start p-0 text-left whitespace-normal font-semibold" onClick={() => open(note)}>{note.meta.title}<ArrowUpRight className="shrink-0"/></Button></h3>
    {note.body && <MarkdownBody body={note.body}/>}
  </article>
}

export default function PeopleDirectory({ records, selected, select, query, setQuery, role, setRole, team, setTeam, open }: Props) {
  const { teams, people, visible, groups } = peopleDirectory(records, query, role, team)
  const entry = people.find(({ person }) => person.meta.id === selected)
  const outsideFilters = entry && !visible.includes(entry)
  const heading = useRef<HTMLHeadingElement>(null)
  const rosterId = useId()
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set())
  const toggleGroup = (id: string) => setCollapsed(current => {
    const next = new Set(current)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    return next
  })
  const choose = (id: string) => {
    select(id)
    if (window.matchMedia('(max-width: 900px)').matches) requestAnimationFrame(() => {
      heading.current?.scrollIntoView({ block: 'start' })
      heading.current?.focus({ preventScroll: true })
    })
  }
  const resetFilters = () => { setQuery(''); setRole('All roles'); setTeam('All teams') }
  const allTopics = records.filter(record => record.meta.kind === 'topic')

  return <div className="people-directory">
    <section className="people-roster" aria-label="Team directory">
      <div className="relative"><Search aria-hidden="true" className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground"/><Input className="bg-card pr-9 pl-9" aria-label="Find a person" placeholder="Find a person…" value={query} onChange={event => setQuery(event.target.value)}/>{query && <Button variant="ghost" size="icon-xs" className="absolute top-1.5 right-2" aria-label="Clear search" onClick={() => setQuery('')}><X/></Button>}</div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Choice label="Filter by role" className="w-full min-w-0" value={role} onValueChange={setRole} options={roleOptions(records)}/>
        <Choice label="Filter by team" className="w-full min-w-0" value={team} onValueChange={setTeam} options={['All teams', ...teams.map(record => ({ value: record.meta.id, label: record.meta.title }))]}/>
      </div>
      <p className="mt-3 text-xs text-muted-foreground" role="status">{visible.length} {visible.length === 1 ? 'person' : 'people'}</p>
      {groups.map(group => <section key={group.id} className="mt-6">
        <h2><Button variant="ghost" className="people-roster-heading" aria-expanded={!collapsed.has(group.id)} aria-controls={`${rosterId}-${group.id}`} onClick={() => toggleGroup(group.id)}>
          {collapsed.has(group.id) ? <ChevronRight aria-hidden="true"/> : <ChevronDown aria-hidden="true"/>}<Folder aria-hidden="true"/><span className="min-w-0 flex-1">{group.title}</span><span>{group.people.length}</span>
        </Button></h2>
        <div id={`${rosterId}-${group.id}`} hidden={collapsed.has(group.id)}>{group.people.map(({ person, topics }) => <Button key={person.meta.id} variant="ghost" aria-pressed={person.meta.id === entry?.person.meta.id} onClick={() => choose(person.meta.id)} className={cn('people-roster-row', person.meta.id === entry?.person.meta.id && 'bg-accent text-accent-foreground')}>
          <PersonAvatar person={person}/><span className="min-w-0 flex-1"><strong>{person.meta.title}</strong><small>{topics.map(topic => topic.meta.title).join(' · ') || 'No topics yet'}</small></span><ArrowUpRight className="shrink-0"/>
        </Button>)}</div>
      </section>)}
    </section>
    {entry ? <Card key={entry.person.meta.id} className="people-directory-detail gap-0 shadow-none">
      <header className="flex flex-wrap items-center gap-3">
        <PersonAvatar person={entry.person} large/>
        <div className="min-w-0 flex-1"><h2 ref={heading} tabIndex={-1} className="people-person-title">{entry.person.meta.title}</h2><div className="mt-1 flex flex-wrap gap-x-2 text-xs text-muted-foreground">{entry.teams.length ? entry.teams.map(record => <Button key={record.meta.id} variant="link" className="h-auto max-w-full p-0 text-left text-xs whitespace-normal font-normal" onClick={() => open(record)}>{record.meta.title}</Button>) : 'No team assigned'}</div></div>
        <Button variant="ghost" size="icon-sm" onClick={() => { select(entry.person.meta.id); open(entry.person) }} aria-label={`Edit person: ${entry.person.meta.title}`} title="Edit person, team and topics"><Pencil/></Button>
      </header>
      {outsideFilters && <Badge variant="outline" className="mt-3 self-start">Outside current filters</Badge>}
      <div className="my-5 flex flex-wrap gap-2" aria-label="Topics">{entry.topics.length ? entry.topics.map(topic => <Button key={topic.meta.id} variant="secondary" size="sm" className="h-auto max-w-full py-1 text-left text-xs whitespace-normal font-normal" onClick={() => open(topic)}><BookOpen/>{topic.meta.title}</Button>) : <span className="text-xs text-muted-foreground">No topics yet</span>}</div>
      <section className="border-y py-5" aria-label="About and working notes"><MarkdownBody body={entry.person.body}/></section>
      <section aria-label="Personal notes">
        <div className="people-section-heading"><h3>Personal notes <span className="text-muted-foreground">{entry.notes.length}</span></h3><Button variant="outline" size="sm" onClick={() => {
          const note = newRecord('note')
          note.meta.people = [entry.person.meta.id]
          select(entry.person.meta.id)
          open(note)
        }}><Plus/>Add note</Button></div>
        {entry.notes.slice(0, 2).map(note => <NoteEntry key={note.meta.id} note={note} topics={allTopics} open={open}/>)}
        {entry.notes.length > 2 && <details className="my-3 text-xs"><summary className="cursor-pointer text-primary">{entry.notes.length - 2} earlier {entry.notes.length === 3 ? 'note' : 'notes'}</summary>{entry.notes.slice(2).map(note => <NoteEntry key={note.meta.id} note={note} topics={allTopics} open={open}/>)}</details>}
        {!entry.notes.length && <p className="people-empty">No notes yet. Start with your next conversation.</p>}
      </section>
      <section className="mt-5" aria-label="Linked open tasks"><h3 className="mb-3 text-xs font-semibold">Linked open tasks <span className="ml-1 text-muted-foreground">{entry.tasks.length}</span></h3>
        {entry.tasks.map(task => <div key={task.meta.id} className="border-t py-3">
          <div className="flex flex-wrap items-center justify-between gap-2"><Button variant="link" className="h-auto min-w-0 flex-1 justify-start p-0 text-left text-xs whitespace-normal" onClick={() => open(task)}>{task.meta.title}<ArrowUpRight className="shrink-0"/></Button><StatusBadge status={task.meta.status}/></div>
          <p className="mt-2 text-xs text-muted-foreground">{task.meta.next_action || 'No next action recorded.'}</p>
          {(task.meta.follow_up || task.meta.due) && <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">{task.meta.follow_up && <span>Follow-up · {task.meta.follow_up}</span>}{task.meta.due && <span>Due · {task.meta.due}</span>}</div>}
        </div>)}
        {!entry.tasks.length && <p className="text-xs text-muted-foreground">No open tasks linked to this person.</p>}
      </section>
    </Card> : <Card className="gap-3 p-6 shadow-none"><h2>{visible.length ? 'Choose a person' : people.length ? 'No matching people' : 'Your team directory starts here'}</h2><p className="text-sm text-muted-foreground">{visible.length ? 'Select someone from the directory to see their context, notes and tasks.' : people.length ? 'Try another search or adjust your filters.' : 'Add a person to keep their team, topics and conversation notes together.'}</p>{!visible.length && <Button variant="outline" className="self-start" onClick={people.length ? resetFilters : () => open(newRecord('person'))}>{people.length ? 'Clear filters' : <><Plus/>New person</>}</Button>}</Card>}
  </div>
}
