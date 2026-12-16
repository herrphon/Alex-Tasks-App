import { useState, type ReactNode, type Ref } from 'react'
import { ArrowUpRight, BookOpen, ChevronRight, FileText, Folder, LayoutList, Link2, Star, Users, X } from 'lucide-react'
import { connected, noteStatus, noteStatuses, recordStatus, statuses, type Kind, type Meta, type RecordFile } from '../model'
import { jiraKeys, jiraLinkKeys, type JiraConfig, type JiraSnapshot } from '../jira'
import { Button } from './ui/button'
import { Badge } from './ui/badge'
import { Textarea } from './ui/textarea'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog'
import { Choice, Field, Notice, StatusBadge } from './workspace-ui'
import { workModes } from '../assignment-types'
import { MarkdownBody } from './markdown-body'
import { InlineRecordField } from './inline-record-field'
import { RecordStatusPicker } from './record-status-picker'
import { ResponsibilityPicker } from './responsibility-picker'
import { JiraPanel } from './jira-panel'
import { AddConnection, AddLink } from './add-connection'

const groups = [
  { kind: 'task', label: 'Tasks', icon: LayoutList },
  { kind: 'note', label: 'Notes', icon: FileText },
  { kind: 'person', label: 'People', icon: Users },
  { kind: 'team', label: 'Teams', icon: Folder },
  { kind: 'topic', label: 'Topics', icon: BookOpen },
] satisfies { kind: Kind; label: string; icon: typeof FileText }[]

export function TaskNoteDetail({ record, records, update, setBody, open, createConnection, pendingIds = [], isNew, busy, titleInput, statusPickerId, statusPicker, notices, captureType, contextEditor, recordActions, jiraConfig, jira }: {
  record: RecordFile; records: RecordFile[]; update: (patch: Partial<Meta>) => void; setBody: (body: string) => void; open: (record: RecordFile) => void;
  isNew?: boolean; busy: boolean; titleInput: Ref<HTMLTextAreaElement>; statusPickerId: string; statusPicker: Ref<HTMLElement>;
  notices: ReactNode; captureType: ReactNode; contextEditor: ReactNode; recordActions: ReactNode; jiraConfig?: JiraConfig; jira?: JiraSnapshot
  createConnection: (kind: Kind, title: string) => void; pendingIds?: string[]
}) {
  const [peek, setPeek] = useState<RecordFile | null>(null)
  const meta = record.meta
  const task = meta.kind === 'task'
  const related = records.filter(other => other.meta.id !== meta.id && connected(record, other))
  const noteJiraKeys = !task ? jiraLinkKeys(record) : []
  const links = meta.links.map(link => link.trim()).filter(link => /^https?:\/\//i.test(link))
  const connect = (other: RecordFile) => {
    const field = other.meta.kind === 'person' ? 'people' : other.meta.kind === 'team' ? 'teams' : other.meta.kind === 'topic' ? 'topics' : 'related'
    update({ [field]: [...new Set([...meta[field], other.meta.id])] })
  }
  const disconnect = (id: string) => update({ related: meta.related.filter(value => value !== id), people: meta.people.filter(value => value !== id), teams: meta.teams.filter(value => value !== id), topics: meta.topics.filter(value => value !== id) })
  const linkLabel = (link: string) => {
    try { const url = new URL(link); return url.pathname.includes('/browse/') ? url.pathname.split('/').filter(Boolean).pop() : url.hostname }
    catch { return link }
  }
  return <div className="reading-desk">
    <div className="reading-main">
      <article className="reading-sheet">
        {notices}{captureType}
        <header className="reading-heading">
          {task && <Button type="button" variant="ghost" size="icon-sm" className="reading-focus" aria-label="Keep in Focus" aria-pressed={meta.focus} disabled={busy} onClick={() => update({ focus: !meta.focus })}><Star size={16} fill={meta.focus ? 'currentColor' : 'none'}/></Button>}
          <InlineRecordField label="Title" value={meta.title} onChange={title => update({ title })} multiline maxLength={300} initiallyEditing={isNew} inputRef={titleInput} inputClassName="reading-title-input"><h1>{meta.title || 'Untitled'}</h1></InlineRecordField>
        </header>
        {task && <section className="reading-action"><span className="reading-label"><ArrowUpRight size={14}/>Next action</span><InlineRecordField label="Next action" value={meta.next_action} onChange={next_action => update({ next_action })}><span>{meta.next_action || 'Add the next step…'}</span></InlineRecordField></section>}
        <section className="reading-body" aria-label="Notes and context">
          <div className="reading-edit-hint">Click to edit · leave to preview</div>
          <InlineRecordField label="Notes and context" value={record.body} onChange={setBody} multiline markdown><MarkdownBody body={record.body}/></InlineRecordField>
        </section>
      </article>
      <section className="reading-sources" aria-label="Sources and links">
        <div className="reading-section-heading"><h2><Link2 size={15}/>Sources & links</h2><AddLink links={meta.links} busy={busy} add={url => update({ links: [...meta.links, url] })}/></div>
        <div className="reading-link-list">{links.map((link, index) => <div className="reading-source-link" key={`${index}:${link}`}><a href={link} target="_blank" rel="noreferrer">{linkLabel(link)}<ArrowUpRight size={13}/></a><Button type="button" variant="ghost" size="icon-xs" disabled={busy} aria-label={`Remove link: ${link}`} onClick={() => update({ links: meta.links.filter(value => value.trim() !== link) })}><X/></Button></div>)}</div>
        <details className="reading-manage"><summary>{links.length ? 'Edit links' : 'Add links'}</summary><Field label="Links"><Textarea rows={2} value={meta.links.join('\n')} onChange={event => update({ links: event.target.value.split('\n') })} onBlur={() => update({ links: meta.links.map(link => link.trim()).filter(Boolean) })} placeholder="https://…"/></Field><p className="text-xs text-muted-foreground">One HTTP(S) URL per line.</p></details>
        {noteJiraKeys.length > 0 && <Notice className="mb-0 border-amber-300 bg-amber-50 [&_[data-slot=alert-description]]:text-amber-900"><strong>Jira links on notes are not synced.</strong><span>Convert this note to a task to track {noteJiraKeys.join(', ')}.</span></Notice>}
        {task && jiraConfig && jiraKeys(record, jiraConfig).length > 0 && <div className="reading-jira"><JiraPanel record={record} config={jiraConfig} snapshot={jira} markReviewed={versions => update({ jira_seen: { ...meta.jira_seen, ...versions } })}/></div>}
      </section>
      <div className="reading-record-actions">{recordActions}</div>
    </div>
    <aside className="reading-rail" aria-label="Record properties and connections">
      <div className="reading-properties">
        {task ? <RecordStatusPicker id={statusPickerId} ref={statusPicker} label="Personal task status" options={statuses} status={meta.status} onChange={status => update({ status })} disabled={busy}/>
          : <div className="col-span-full"><RecordStatusPicker id={statusPickerId} ref={statusPicker} label="Note status" options={noteStatuses} status={noteStatus(meta)} onChange={note_status => update({ note_status })} disabled={busy}/><p className="reading-caption mt-3">{noteStatus(meta) === 'Draft' ? 'In Inbox until reviewed and filed.' : noteStatus(meta) === 'Filed' ? 'Kept as reference. Still editable.' : 'Kept in history, search and linked records.'}</p></div>}
        {task && <><ResponsibilityPicker value={meta.responsibility} onChange={responsibility => update({ responsibility })} disabled={busy}/>
          <div className="col-span-full"><span className="reading-label">Work mode</span><Choice label="Work mode" value={meta.work_mode ?? 'Unspecified'} options={['Unspecified', ...workModes]} onValueChange={value => update({ work_mode: value === 'Unspecified' ? undefined : value as typeof workModes[number] })}/><p className="reading-caption mt-2">Suitability only · execution starts when explicitly dispatched.</p></div>
          <div><span className="reading-label">Follow-up · revisit</span><InlineRecordField label="Follow-up" type="date" value={meta.follow_up ?? ''} onChange={follow_up => update({ follow_up: follow_up || null })}><span>{meta.follow_up || 'Not set'}</span></InlineRecordField></div>
          <div><span className="reading-label">Due · actual deadline</span><InlineRecordField label="Due date" type="date" value={meta.due ?? ''} onChange={due => update({ due: due || null })}><span>{meta.due || 'Not set'}</span></InlineRecordField></div></>}
        <div className="reading-roles"><span className="reading-label">My roles</span><div>{meta.roles.length ? meta.roles.map(role => <Badge variant="secondary" key={role}>{role}</Badge>) : <span className="reading-caption">No role assigned</span>}</div></div>
      </div>
      <details className="reading-manage reading-context-editor"><summary>Edit roles & connections</summary>{contextEditor}</details>
      <div className="reading-relations">{groups.map(({ kind, label, icon: Icon }) => {
        const items = related.filter(other => other.meta.kind === kind)
        return <section className="reading-relation-group" key={kind}><div className="reading-section-heading"><h2><Icon size={14}/><span>{label}</span><small>{items.length}</small></h2><AddConnection kind={kind} record={record} records={records} busy={busy} add={connect} create={createConnection}/></div>
          {items.length ? items.map(other => {
            const incoming = ![...meta.related, ...meta.people, ...meta.teams, ...meta.topics].includes(other.meta.id)
            return <div className="reading-connection-row" key={other.meta.id}><Button type="button" variant="ghost" className="reading-relation-row h-auto min-w-0 flex-1 justify-start gap-2 whitespace-normal px-1 py-2 text-left" onClick={() => setPeek(other)}>
              <span className={`reading-relation-icon reading-icon-${kind}`}><Icon size={14}/></span><span className="reading-relation-text">{other.meta.title}<small>{kind === 'task' || kind === 'note' ? recordStatus(other.meta) : kind === 'person' ? 'Person' : kind === 'team' ? 'Team context' : 'Topic'}{incoming ? ' · links here' : ''}</small></span><ChevronRight size={13}/>
            </Button>{!incoming && <Button type="button" variant="ghost" size="icon-xs" disabled={busy} aria-label={`Remove connection: ${other.meta.title}`} onClick={() => disconnect(other.meta.id)}><X/></Button>}</div>
          }) : <p className="reading-empty">No linked {label.toLowerCase()}.</p>}
        </section>
      })}</div>
    </aside>
    <Dialog open={!!peek} onOpenChange={value => { if (!value) setPeek(null) }}><DialogContent className="max-h-[80dvh] overflow-y-auto sm:max-w-xl"><DialogHeader><DialogTitle>{peek?.meta.title}</DialogTitle><DialogDescription>Linked {peek?.meta.kind} · quick reference</DialogDescription></DialogHeader>{peek && <><div className="flex gap-2"><Badge variant="secondary">{peek.meta.kind}</Badge>{['task', 'note'].includes(peek.meta.kind) && <StatusBadge status={recordStatus(peek.meta)}/>}</div><MarkdownBody body={peek.body}/>{peek.meta.kind === 'task' && peek.meta.next_action && <p className="text-sm">Next action: {peek.meta.next_action}</p>}{pendingIds.includes(peek.meta.id) && <p className="text-xs text-muted-foreground">Save changes to create this record and open it.</p>}<Button type="button" variant="outline" disabled={pendingIds.includes(peek.meta.id)} onClick={() => open(peek)}>Open record<ArrowUpRight/></Button></>}</DialogContent></Dialog>
  </div>
}
