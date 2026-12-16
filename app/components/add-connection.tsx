import { useId, useRef, useState, type ReactNode } from 'react'
import { Check, Plus, Search, X } from 'lucide-react'
import { connected, recordStatus, type Kind, type RecordFile } from '../model'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from './ui/popover'

const labels = { task: 'tasks', note: 'notes', person: 'people', team: 'teams', topic: 'topics', role: 'roles' }

function AddPopover({ label, busy, children }: {
  label: string; busy: boolean;
  children: (close: () => void) => ReactNode
}) {
  const [open, setOpen] = useState(false)
  const heading = useId()
  const content = useRef<HTMLDivElement>(null)
  return <Popover open={open && !busy} onOpenChange={setOpen}>
    <PopoverTrigger asChild><Button type="button" variant="outline" size="icon-sm" className="rounded-full" disabled={busy} aria-label={`Add ${label}`} title={`Add ${label}`}><Plus/></Button></PopoverTrigger>
    <PopoverContent ref={content} aria-labelledby={heading} onOpenAutoFocus={event => { event.preventDefault(); content.current?.querySelector('input')?.focus() }} onKeyDown={event => event.stopPropagation()}>
      <div className="mb-3 flex items-center justify-between gap-2"><h3 id={heading} className="text-sm font-semibold">Add {label}</h3><PopoverClose asChild><Button type="button" variant="ghost" size="icon-sm" aria-label="Close picker"><X/></Button></PopoverClose></div>
      {children(() => setOpen(false))}
    </PopoverContent>
  </Popover>
}

export function AddConnection({ kind, record, records, busy, add, create }: {
  kind: Kind; record: RecordFile; records: RecordFile[]; busy: boolean;
  add: (record: RecordFile) => void; create: (kind: Kind, title: string) => void
}) {
  return <AddPopover label={kind} busy={busy}>{close => <RecordPicker key={kind} kind={kind} record={record} records={records} add={other => { add(other); close() }} create={title => { create(kind, title); close() }}/>}</AddPopover>
}

function RecordPicker({ kind, record, records, add, create }: {
  kind: Kind; record: RecordFile; records: RecordFile[]; add: (record: RecordFile) => void; create: (title: string) => void
}) {
  const [query, setQuery] = useState('')
  const search = useRef<HTMLInputElement>(null)
  const title = query.trim()
  const options = records.filter(other => other.meta.kind === kind && other.meta.id !== record.meta.id && other.meta.title.toLocaleLowerCase().includes(title.toLocaleLowerCase()))
    .sort((a, b) => a.meta.title.localeCompare(b.meta.title))
  const linked = (other: RecordFile) => connected(record, other)
  const createDisabled = !title || title.length > 300 || options.some(other => other.meta.title.toLocaleLowerCase() === title.toLocaleLowerCase())
  return <div>
    <div className="relative"><Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground"/><Input ref={search} className="pl-8 text-xs" aria-label={`Search ${labels[kind]}`} placeholder={`Find ${labels[kind]}…`} value={query} maxLength={300} onChange={event => setQuery(event.target.value)} onKeyDown={event => {
      if (event.key === 'Enter') { event.preventDefault(); const first = options.find(other => !linked(other)); if (first) add(first) }
    }}/></div>
    <p className="mt-3 mb-2 text-[10px] text-muted-foreground">Connect an existing record</p>
    <div className="max-h-64 overflow-y-auto" aria-label={`Matching ${labels[kind]}`}>
      {options.map(other => <Button key={other.meta.id} type="button" variant="ghost" className="h-auto min-h-12 w-full justify-between gap-2 whitespace-normal px-2 py-2 text-left text-xs" disabled={linked(other)} aria-label={`${linked(other) ? 'Already connected' : 'Connect'}: ${other.meta.title}`} onClick={() => add(other)}>
        <span className="min-w-0 break-words">{other.meta.title}<small className="mt-1 block text-[10px] font-normal text-muted-foreground">{linked(other) ? 'Already connected' : ['task', 'note'].includes(kind) ? recordStatus(other.meta) : kind}</small></span>{linked(other) ? <Check/> : <Plus/>}
      </Button>)}
      {!options.length && <p className="py-3 text-xs text-muted-foreground" role="status">No matching {labels[kind]}. Type a name to create one.</p>}
    </div>
    <Button type="button" variant="outline" size="sm" className="mt-3 h-auto min-h-8 w-full whitespace-normal text-xs" disabled={createDisabled} onClick={() => create(title)}><Plus/>Create {title ? `“${title}”` : `new ${kind}`} & connect</Button>
    <p className="mt-2 text-[10px] text-muted-foreground">New records and connections are saved with Save changes.</p>
  </div>
}

function httpUrl(value: string) {
  try { const url = new URL(value); return ['http:', 'https:'].includes(url.protocol) && !!url.hostname ? url.href : null }
  catch { return null }
}

export function AddLink({ links, busy, add }: { links: string[]; busy: boolean; add: (url: string) => void }) {
  return <AddPopover label="link" busy={busy}>{close => <LinkPicker links={links} add={url => { add(url); close() }}/>}</AddPopover>
}

function LinkPicker({ links, add }: { links: string[]; add: (url: string) => void }) {
  const [value, setValue] = useState('')
  const help = useId()
  const url = value.trim()
  const normalized = httpUrl(url)
  const duplicate = !!normalized && links.some(link => httpUrl(link.trim()) === normalized)
  const valid = !!normalized && !duplicate
  return <div className="grid gap-3">
    <Input aria-label="Link URL" aria-describedby={help} aria-invalid={!!url && !normalized} type="url" placeholder="Paste an https:// link…" value={value} onChange={event => setValue(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); if (valid) add(url) } }}/>
    <p id={help} className="text-xs text-muted-foreground" role="status">{duplicate ? 'This link is already connected.' : url && !normalized ? 'Enter a complete HTTP(S) URL.' : 'Add a Jira ticket, document, or other source.'}</p>
    <Button type="button" size="sm" className="justify-self-start" disabled={!valid} onClick={() => add(url)}><Plus/>Add link</Button>
  </div>
}
