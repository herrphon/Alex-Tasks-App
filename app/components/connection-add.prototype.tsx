// THROWAWAY: Which add-connection interaction fits task details? Five variants on the
// existing workspace route, ?prototype=connections&variant=A..E. Synthetic, in-memory only.
import { useRef, useState, type ReactNode } from 'react'
import { BookOpen, Check, ChevronRight, FileText, Folder, GripVertical, LayoutList, Link2, Plus, RotateCcw, Search, Users, X } from 'lucide-react'
import { Popover } from 'radix-ui'
import { connected, newRecord, type Kind, type Meta, type RecordFile } from '../model'
import type { JiraConfig, JiraSnapshot } from '../jira'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { Badge } from './ui/badge'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog'
import { TaskNoteDetail } from './task-note-detail'
import { PrototypeSwitcher, prototypeVariants, type Variant } from './prototype-switcher'

type Category = Kind | 'link'
const categories = [
  { key: 'link', label: 'Sources & links', singular: 'link', icon: Link2 },
  { key: 'task', label: 'Tasks', singular: 'task', icon: LayoutList },
  { key: 'note', label: 'Notes', singular: 'note', icon: FileText },
  { key: 'person', label: 'People', singular: 'person', icon: Users },
  { key: 'team', label: 'Teams', singular: 'team', icon: Folder },
  { key: 'topic', label: 'Topics', singular: 'topic', icon: BookOpen },
] as const
const info = (key: Category) => categories.find(category => category.key === key)!
const field = (key: Kind) => key === 'person' ? 'people' : key === 'team' ? 'teams' : key === 'topic' ? 'topics' : 'related'
type Model = {
  record: RecordFile; records: RecordFile[]; add: (key: Category, value: string) => void;
  remove: (key: Category, value: string) => void; create: (key: Kind, title: string) => void
}
type Frame = (sources: ReactNode, connections: ReactNode) => ReactNode
type VariantProps = { model: Model; frame: Frame }

function values(model: Model, key: Category) {
  return key === 'link' ? model.record.meta.links.map(url => ({ id: url, title: url.replace(/^https?:\/\//, '') }))
    : model.records.filter(record => record.meta.kind === key && record.meta.id !== model.record.meta.id && connected(model.record, record)).map(record => ({ id: record.meta.id, title: record.meta.title }))
}
function AddButton({ category, onClick, iconOnly = false }: { category: Category; onClick?: () => void; iconOnly?: boolean }) {
  return <Button type="button" variant="ghost" size={iconOnly ? 'icon-sm' : 'sm'} className="prototype-add text-primary" aria-label={`Add ${info(category).singular}`} onClick={onClick}><Plus/>{!iconOnly && 'Add'}</Button>
}
function Group({ model, category, action, children, drop = false }: { model: Model; category: Category; action?: ReactNode; children?: ReactNode; drop?: boolean }) {
  const { label, icon: Icon } = info(category)
  const items = values(model, category)
  return <section className={`prototype-group ${drop ? 'prototype-drop-zone' : ''}`} aria-label={label}
    onDragOver={drop ? event => event.preventDefault() : undefined}
    onDrop={drop ? event => { event.preventDefault(); const id = event.dataTransfer.getData('text/plain'); if (model.records.some(record => record.meta.id === id && record.meta.kind === category)) model.add(category, id) } : undefined}>
    <header><Icon size={15}/><h2>{label}</h2><span className="prototype-count">{items.length}</span>{action}</header>
    <div className={category === 'link' ? 'prototype-link-items' : ''}>{items.map(item => <div key={item.id} className="prototype-connected"><Icon size={14}/><span>{item.title}</span><Button variant="ghost" size="icon-sm" aria-label={`Remove ${item.title}`} onClick={() => model.remove(category, item.id)}><X className="size-3"/></Button></div>)}</div>
    {!items.length && <p className="prototype-empty">{drop ? `Drop ${label.toLowerCase()} here` : `No linked ${category === 'link' ? 'sources' : label.toLowerCase()} yet.`}</p>}
    {children}
  </section>
}

function Picker({ model, category, done, staged, toggle }: { model: Model; category: Category; done?: () => void; staged?: string[]; toggle?: (id: string) => void }) {
  const [query, setQuery] = useState('')
  const linked = values(model, category).map(item => item.id)
  const candidates = model.records.filter(record => record.meta.id !== model.record.meta.id && record.meta.kind === category && record.meta.title.toLowerCase().includes(query.toLowerCase()))
  const validUrl = /^https?:\/\/[^\s.]+\.[^\s]+$/i.test(query.trim())
  return <div className="prototype-picker">
    <div className="prototype-search"><Search size={15}/><Input className="pl-8 text-xs" autoFocus aria-label={category === 'link' ? 'Link URL' : `Search ${info(category).label.toLowerCase()}`} placeholder={category === 'link' ? 'Paste an https:// link…' : `Find ${info(category).label.toLowerCase()}…`} value={query} onChange={event => setQuery(event.target.value)} onKeyDown={event => {
      if (event.key === 'Enter' && category === 'link' && validUrl) { model.add('link', query.trim()); setQuery(''); done?.() }
    }}/></div>
    {category === 'link' ? <div className="prototype-link-composer"><p>Add a Jira ticket, document, or other source.</p><Button size="sm" disabled={!validUrl || linked.includes(query.trim())} onClick={() => { model.add('link', query.trim()); setQuery(''); done?.() }}><Plus/>Add link</Button></div> : <>
      <p className="prototype-picker-caption">{staged ? 'Select records to connect' : 'Connect an existing record'}</p>
      <div className="prototype-results">{candidates.map(record => {
        const selected = linked.includes(record.meta.id)
        return <Button key={record.meta.id} variant="ghost" disabled={selected} aria-pressed={selected || staged?.includes(record.meta.id) || false} className="prototype-option h-auto min-h-[50px] w-full justify-between whitespace-normal px-2 py-2 text-left text-xs" onClick={() => { if (toggle) toggle(record.meta.id); else { model.add(category, record.meta.id); done?.() } }}><span>{record.meta.title}<small>{selected ? 'Already connected' : record.meta.kind}</small></span>{selected || staged?.includes(record.meta.id) ? <Check/> : <Plus/>}</Button>
      })}{!candidates.length && <p className="prototype-empty">No matches. Create a new {info(category).singular} below.</p>}</div>
      <Button variant="outline" size="sm" className="prototype-create h-auto min-h-8 w-full whitespace-normal text-[11px]" disabled={!query.trim()} onClick={() => { model.create(category, query.trim()); setQuery(''); done?.() }}><Plus/>Create {query.trim() ? `“${query.trim()}”` : `new ${info(category).singular}`} & connect</Button>
    </>}
  </div>
}

export function VariantA({ model, frame }: VariantProps) {
  const [active, setActive] = useState<Category | null>(null)
  const group = (key: Category) => <Group key={key} model={model} category={key} action={<AddButton category={key} onClick={() => setActive(active === key ? null : key)}/>}>{active === key && <div className="prototype-inline"><Picker key={key} model={model} category={key}/><Button variant="ghost" size="sm" onClick={() => setActive(null)}>Done</Button></div>}</Group>
  return frame(group('link'), <div className="prototype-inline-groups">{categories.slice(1).map(category => group(category.key))}</div>)
}

function QuickGroup({ model, category }: { model: Model; category: Category }) {
  const [open, setOpen] = useState(false)
  return <Group model={model} category={category} action={<Popover.Root open={open} onOpenChange={setOpen}><Popover.Trigger asChild><Button variant="outline" size="icon-sm" className="rounded-full" aria-label={`Add ${info(category).singular}`}><Plus/></Button></Popover.Trigger><Popover.Portal><Popover.Content className="prototype-popover" sideOffset={10} align="end"><header><strong>Add {info(category).singular}</strong><Popover.Close asChild><Button variant="ghost" size="icon-sm" aria-label="Close picker"><X/></Button></Popover.Close></header><Picker model={model} category={category} done={() => setOpen(false)}/><Popover.Arrow className="fill-card"/></Popover.Content></Popover.Portal></Popover.Root>}/>
}
export function VariantB({ model, frame }: VariantProps) {
  return frame(<QuickGroup model={model} category="link"/>, <>{categories.slice(1).map(category => <QuickGroup key={category.key} model={model} category={category.key}/>)}</>)
}

export function VariantC({ model, frame }: VariantProps) {
  const [active, setActive] = useState<Category | null>(null)
  const [staged, setStaged] = useState<string[]>([])
  const choose = (key: Category) => { setActive(key); setStaged([]) }
  const group = (key: Category) => <Group key={key} model={model} category={key} action={<AddButton category={key} onClick={() => choose(key)}/>}/>
  return <>{frame(group('link'), <>{categories.slice(1).map(category => group(category.key))}</>)}
    <Dialog open={active !== null} onOpenChange={open => { if (!open) setActive(null) }}><DialogContent className="prototype-drawer inset-y-0 right-0 left-auto flex h-dvh w-[440px] max-w-full translate-x-0 translate-y-0 flex-col rounded-none p-6 sm:max-w-[440px]"><DialogHeader><Badge variant="outline" className="w-fit">Connection library</Badge><DialogTitle>Add {active && info(active).label.toLowerCase()}</DialogTitle><DialogDescription>Keep the task in view while choosing its context.</DialogDescription></DialogHeader>
      <div className="prototype-category-tabs">{categories.map(category => <Button key={category.key} variant={active === category.key ? 'secondary' : 'ghost'} size="sm" onClick={() => choose(category.key)}>{category.label}</Button>)}</div>
      {active && <Picker key={active} model={model} category={active} staged={staged} toggle={id => setStaged(current => current.includes(id) ? current.filter(value => value !== id) : [...current, id])}/>}
      <footer><span>{staged.length} selected</span><Button disabled={!staged.length} onClick={() => { staged.forEach(id => model.add(active!, id)); setActive(null) }}>Connect selected<ChevronRight/></Button></footer>
    </DialogContent></Dialog>
  </>
}

export function VariantD({ model, frame }: VariantProps) {
  const [active, setActive] = useState<Category | null>(null)
  return <>{frame(<Group model={model} category="link" action={<AddButton category="link" onClick={() => setActive('link')}/>}/>, <div className="prototype-hub"><header><div><h2>Connections</h2><p>Bring the context together</p></div><Button size="icon-sm" aria-label="Add connection" onClick={() => setActive('task')}><Plus/></Button></header><div className="prototype-hub-grid">{categories.slice(1).map(({ key, label, icon: Icon }) => <Button variant="outline" className="prototype-hub-tile h-[94px] flex-col items-start gap-1 p-3" key={key} onClick={() => setActive(key)} aria-label={`Add ${info(key).singular}`}><Icon/><strong>{label}</strong><span>{values(model, key).length} connected</span><Plus className="prototype-tile-plus"/></Button>)}</div><div className="prototype-hub-summary">{categories.slice(1).flatMap(category => values(model, category.key).map(item => <div key={item.id}><category.icon size={14}/><span>{item.title}</span><Button variant="ghost" size="icon-sm" aria-label={`Remove ${item.title}`} onClick={() => model.remove(category.key, item.id)}><X/></Button></div>))}</div></div>)}
    <Dialog open={active !== null} onOpenChange={open => { if (!open) setActive(null) }}><DialogContent className="sm:max-w-2xl"><DialogHeader><DialogTitle>Add a connection</DialogTitle><DialogDescription>Find an existing record, create a new one, or paste a link.</DialogDescription></DialogHeader><div className="prototype-hub-dialog"><nav>{categories.map(({ key, label, icon: Icon }) => <Button key={key} variant={active === key ? 'secondary' : 'ghost'} onClick={() => setActive(key)}><Icon/>{label}<span>{values(model, key).length}</span></Button>)}</nav>{active && <Picker key={active} model={model} category={active}/>}</div><Button className="justify-self-end" onClick={() => setActive(null)}>Done</Button></DialogContent></Dialog>
  </>
}

export function VariantE({ model, frame }: VariantProps) {
  const [active, setActive] = useState<Category>('person')
  const [query, setQuery] = useState('')
  const library = useRef<HTMLDivElement>(null)
  const choose = (key: Category) => { setActive(key); setQuery(''); library.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }) }
  const group = (key: Category) => <Group key={key} model={model} category={key} drop={key !== 'link'} action={<AddButton category={key} onClick={() => choose(key)}/>}/>
  return frame(<>{group('link')}<div className="prototype-library" ref={library}><header><div><h2>Browse your workspace</h2><p>Drag a record to its section, or use Connect.</p></div><Badge variant="outline">Library</Badge></header><div className="prototype-category-tabs">{categories.map(category => <Button size="sm" variant={active === category.key ? 'secondary' : 'ghost'} key={category.key} onClick={() => { setActive(category.key); setQuery('') }}>{category.label}</Button>)}</div>{active === 'link' ? <Picker key="link" model={model} category="link"/> : <><Input aria-label="Search library" placeholder={`Search ${info(active).label.toLowerCase()}…`} value={query} onChange={event => setQuery(event.target.value)}/><div className="prototype-library-list">{model.records.filter(record => record.meta.id !== model.record.meta.id && record.meta.kind === active && record.meta.title.toLowerCase().includes(query.toLowerCase())).map(record => {
    const linked = values(model, active).some(item => item.id === record.meta.id)
    return <article key={record.meta.id} draggable={!linked} onDragStart={event => event.dataTransfer.setData('text/plain', record.meta.id)}><GripVertical size={15}/><span>{record.meta.title}<small>{record.meta.kind}</small></span><Button size="sm" variant={linked ? 'ghost' : 'outline'} disabled={linked} onClick={() => model.add(active, record.meta.id)}>{linked ? <Check/> : <Plus/>}{linked ? 'Connected' : 'Connect'}</Button></article>
  })}</div><Button variant="ghost" size="sm" disabled={!query.trim()} onClick={() => { model.create(active as Kind, query.trim()); setQuery('') }}><Plus/>Create {query.trim() ? `“${query.trim()}”` : `new ${info(active).singular}`} & connect</Button></>}</div></>, <div className="prototype-drop-groups"><p className="prototype-picker-caption">YOUR CONNECTIONS · DROP RECORDS BELOW</p>{categories.slice(1).map(category => group(category.key))}</div>)
}

export default function ConnectionPrototype({ initial, records, jiraConfig, jira }: { initial: RecordFile; records: RecordFile[]; jiraConfig?: JiraConfig; jira?: JiraSnapshot }) {
  const requested = new URLSearchParams(location.search).get('variant')
  const [variant, setVariant] = useState<Variant>(prototypeVariants.some(([key]) => key === requested) ? requested as Variant : 'A')
  const [states, setStates] = useState<Partial<Record<Variant, { record: RecordFile; records: RecordFile[] }>>>({})
  const [message, setMessage] = useState('Try any Add button. All changes live only in this preview.')
  const [inspect, setInspect] = useState(false)
  const titleRef = useRef<HTMLTextAreaElement>(null)
  const statusRef = useRef<HTMLElement>(null)
  const state = states[variant] ?? { record: initial, records }
  const updateState = (change: (state: { record: RecordFile; records: RecordFile[] }) => { record: RecordFile; records: RecordFile[] }) => setStates(previous => ({ ...previous, [variant]: change(previous[variant] ?? { record: initial, records }) }))
  const update = (patch: Partial<Meta>) => updateState(current => ({ ...current, record: { ...current.record, meta: { ...current.record.meta, ...patch } } }))
  const model: Model = { ...state,
    add: (key, value) => {
      const property = key === 'link' ? 'links' : field(key)
      updateState(current => ({ ...current, record: { ...current.record, meta: { ...current.record.meta, [property]: [...new Set([...current.record.meta[property], value])] } } }))
      setMessage(`${info(key).singular[0].toUpperCase() + info(key).singular.slice(1)} connected in this preview.`)
    },
    remove: (key, value) => {
      const property = key === 'link' ? 'links' : field(key)
      updateState(current => ({
        records: current.records.map(other => other.meta.id !== value ? other : { ...other, meta: { ...other.meta,
          related: other.meta.related.filter(id => id !== current.record.meta.id), people: other.meta.people.filter(id => id !== current.record.meta.id),
          teams: other.meta.teams.filter(id => id !== current.record.meta.id), topics: other.meta.topics.filter(id => id !== current.record.meta.id),
        } }),
        record: { ...current.record, meta: { ...current.record.meta, [property]: current.record.meta[property].filter(id => id !== value), ...(property !== 'related' && key !== 'link' ? { related: current.record.meta.related.filter(id => id !== value) } : {}) } },
      }))
      setMessage('Connection removed in this preview.')
    },
    create: (key, title) => {
      const created = newRecord(key, title)
      updateState(current => ({ records: [...current.records, created], record: { ...current.record, meta: { ...current.record.meta, [field(key)]: [...current.record.meta[field(key)], created.meta.id] } } }))
      setMessage(`Created and connected “${title}” in this preview.`)
    },
  }
  const frame: Frame = (sources, connections) => <TaskNoteDetail record={state.record} records={state.records} update={update} setBody={body => updateState(current => ({ ...current, record: { ...current.record, body } }))} open={record => setMessage(`Preview connection: ${record.meta.title}`)} busy={false} titleInput={titleRef} statusPickerId="prototype-status" statusPicker={statusRef} notices={null} captureType={null} contextEditor={null} recordActions={null} jiraConfig={jiraConfig} jira={jira} prototypeSources={sources} prototypeConnections={connections}/>
  const Component = { A: VariantA, B: VariantB, C: VariantC, D: VariantD, E: VariantE }[variant]
  const description = prototypeVariants.find(([key]) => key === variant)!
  return <main className={`document-editor prototype-connections prototype-variant-${variant}`}><div className="document-layout reading-desk-layout"><div className="prototype-intro"><div><span className="eyebrow">ADD CONNECTIONS / {variant}</span><h1>{description[1]}</h1><p>{description[2]}</p></div><Badge variant="outline">Synthetic data · In memory</Badge></div><Component key={variant} model={model} frame={frame}/><details className="prototype-state" open={inspect} onToggle={event => setInspect(event.currentTarget.open)}><summary>Inspect prototype state</summary><pre>{JSON.stringify({ variant, record: state.record, availableRecords: state.records }, null, 2)}</pre></details></div><footer className="document-footer prototype-footer"><span role="status">{message}</span><Button variant="ghost" size="sm" onClick={() => { setStates(previous => ({ ...previous, [variant]: { record: initial, records } })); setMessage('This variant has been reset.') }}><RotateCcw/>Reset variant</Button></footer><PrototypeSwitcher current={variant} onChange={next => { const url = new URL(location.href); url.searchParams.set('variant', next); history.replaceState(history.state, '', url); setVariant(next); setMessage('Try any Add button. Each variant keeps its own preview state.') }}/></main>
}
