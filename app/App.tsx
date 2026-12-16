import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { ArrowRight, BookOpen, BriefcaseBusiness, Check, ChevronRight, CircleCheck, Clock3, Columns3, Folder, Github, Inbox, LayoutList, LoaderCircle, LogOut, MessageSquare, Plus, RefreshCw, Search, Star, Sun, Users, X } from 'lucide-react'
import { GitHubStore, forgetConnection, persistConnection, readConnection, type Connection, type Store } from './github'
import { addDays, closedTasks, isInbox, isOpen, isTask, localDate, newRecord, noteStatus, noteStatuses, recordStatus, roleOptions, roleTitles, sortTaskList, statuses, todaySections, type Kind, type RecordFile, type Snapshot, type Status, type TaskSort } from './model'
import { Button } from './components/ui/button'
import { Input } from './components/ui/input'
import { Checkbox } from './components/ui/checkbox'
import { Label } from './components/ui/label'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from './components/ui/card'
import { Badge } from './components/ui/badge'
import { Choice, Field, Notice, Section, StatusBadge } from './components/workspace-ui'
import { cn } from './lib/utils'
import { hasJiraUpdate, jiraBrowseLinks, jiraLinkKeys, type JiraConfig, type JiraSnapshot } from './jira'
import { JiraSyncStatus } from './components/jira-panel'
import { TaskStatusIcon } from './components/task-status-icon'
import { useWorkspaceNavigation } from './use-workspace-navigation'
import type { View } from './navigation'
import { initialTopicLibraryState } from './topics'
import { useAssignments } from './use-assignments'
import { AssignmentReviewQueue } from './components/assignment-review-queue'
import { assessmentLabel, TaskAssessment } from './components/task-assessment'

const Editor = lazy(() => import('./Editor'))
const PeopleDirectory = lazy(() => import('./components/people-directory'))
const TopicsLibrary = lazy(() => import('./components/topics-library'))
const KanbanBoard = lazy(() => import('./components/kanban-board'))
const demoMode = import.meta.env.DEV && new URLSearchParams(location.search).has('demo')

const navigation = [
  { name: 'Today', icon: Sun }, { name: 'Inbox', icon: Inbox }, { name: 'Kanban', icon: Columns3 }, { name: 'Tasks', icon: LayoutList },
  { name: 'Notes', icon: MessageSquare }, { name: 'People', icon: Users }, { name: 'Teams', icon: Folder },
  { name: 'Topics', icon: BookOpen }, { name: 'Roles', icon: BriefcaseBusiness },
] as const
const kindFor = { People: 'person', Teams: 'team', Topics: 'topic', Roles: 'role' } as const

function Login({ connect }: { connect: (connection: Connection) => Promise<void> }) {
  const [repository, setRepository] = useState('')
  const [branch, setBranch] = useState('main')
  const [token, setToken] = useState('')
  const [remember, setRemember] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const submit = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setError('')
    try { await connect({ repository: repository.trim(), branch: branch.trim(), token: token.trim(), remember }) }
    catch (error) { setError(error instanceof Error ? error.message : 'Could not connect') }
    finally { setBusy(false) }
  }
  return <main className="login-shell"><section className="login-intro"><div className="brand"><span className="brand-mark"><Check size={23}/></span>Alex Tasks</div>
    <span className="eyebrow">Your working context</span><h1>Less to hold.<br/>More room to think.</h1><p>Tasks, conversations, and the follow-ups that matter.<br/>One quiet place to bring it all together.</p>
    <div className="login-feature"><CircleCheck size={19}/> Decide what deserves your attention.</div><div className="login-feature"><Clock3 size={19}/> Keep promises and follow-ups in view.</div><div className="login-feature"><BookOpen size={19}/> Give every task the context it needs.</div>
    <span className="login-footnote">Your data stays in your private GitHub repository.</span>
  </section><Card className="login-card shadow-sm"><CardHeader><Github className="mb-3 size-7 text-primary"/><CardTitle className="text-xl">Connect your workspace</CardTitle><CardDescription>Only the application is public. Your content is loaded directly from GitHub after you connect.</CardDescription></CardHeader>
    <CardContent><form onSubmit={submit} className="grid gap-5">
      <Field label="Data repository"><Input value={repository} onChange={e => setRepository(e.target.value)} required placeholder="owner/repository" autoCapitalize="none" autoCorrect="off" spellCheck={false}/></Field>
      <Field label="Branch"><Input value={branch} onChange={e => setBranch(e.target.value)} required autoCapitalize="none" spellCheck={false}/></Field>
      <div className="grid gap-2"><Field label="Fine-grained access token"><Input type="password" value={token} onChange={e => setToken(e.target.value)} required autoComplete="off" placeholder="github_pat_…" spellCheck={false}/></Field>
        <p className="text-xs leading-relaxed text-muted-foreground">Select your private data repository and grant Contents: read and write. For agent assignments, also grant Issues: read and write. Reading linked issues in other repositories requires access to those repositories. <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noreferrer">Create token <ArrowRight size={12}/></a></p>
      </div>
      <div className="grid gap-2"><div className="flex items-center gap-2.5"><Checkbox id="remember-device" checked={remember} onCheckedChange={checked => setRemember(checked === true)}/><Label htmlFor="remember-device">Remember on this device</Label></div>
        <p className="text-xs text-muted-foreground">{remember ? 'The token stays in this browser’s local storage until you disconnect.' : 'The token lasts for this browser tab’s session.'}</p>
      </div>
      {error && <Notice destructive className="mb-0">{error}</Notice>}
      <Button type="submit" className="connect w-full" disabled={busy}>{busy ? <LoaderCircle className="animate-spin"/> : <ArrowRight/>}{busy ? 'Connecting…' : 'Open workspace'}</Button>
    </form><p className="mt-5 text-center text-xs text-muted-foreground">No account to create. No separate task database.</p></CardContent>
  </Card></main>
}

function dateLabel(value: string, today: string) {
  if (value === today) return 'Today'
  if (value === addDays(today, 1)) return 'Tomorrow'
  return new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric' }).format(new Date(`${value}T12:00:00`))
}

function TaskDates({ meta, today }: { meta: RecordFile['meta']; today: string }) {
  return <>{meta.follow_up && <span className={`date-tag ${meta.follow_up < today && meta.status !== 'Done' ? 'overdue' : ''}`} title="Follow-up"><Clock3 size={12}/> {dateLabel(meta.follow_up, today)}</span>}
    {meta.due && <span className={`date-tag ${meta.due < today && meta.status !== 'Done' ? 'overdue' : ''}`}>Due {dateLabel(meta.due, today)}</span>}</>
}

function TaskRow({ record, all, today, open, update, busy, jiraConfig, jira, statusFirst = false }: {
  record: RecordFile; all: RecordFile[]; today: string; open: (r: RecordFile) => void;
  update: (r: RecordFile, patch: Partial<RecordFile['meta']>) => void; busy: boolean
  jiraConfig?: JiraConfig; jira?: JiraSnapshot; statusFirst?: boolean
}) {
  const meta = record.meta
  const team = all.find(r => r.meta.id === meta.teams[0])
  const task = isTask(record)
  const leadingStatus = statusFirst && task
  const jiraUpdate = hasJiraUpdate(record, jiraConfig, jira)
  const jiraLinks = jiraBrowseLinks(record, jiraConfig)
  const noteWithJira = meta.kind === 'note' && jiraLinkKeys(record).length > 0
  return <article className={`task-row ${task && meta.status === 'Done' ? 'completed' : ''}`}>
    <span className={cn('row-kind', leadingStatus && 'shrink-0 text-[var(--status-color)]')} data-task-status={leadingStatus ? meta.status : undefined} aria-hidden="true">{leadingStatus ? <TaskStatusIcon status={meta.status} className="size-5"/> : task ? meta.status === 'Done' ? <CircleCheck size={18}/> : <LayoutList size={18}/> : <MessageSquare size={18}/>}</span>
    <div className="task-content"><div className="task-heading">
      <Button variant="ghost" className="task-open h-auto min-w-0 flex-1 justify-start whitespace-normal p-0 text-left hover:bg-transparent focus-visible:ring-0" title={assessmentLabel(meta)} onClick={() => open(record)}><span className="task-title">{meta.title}</span></Button>
      <div className="row-labels"><TaskAssessment meta={meta}/><StatusBadge status={recordStatus(meta)}/>
        {task && <TaskDates meta={meta} today={today}/>}
        {jiraUpdate && <Badge variant="outline" className="border-blue-200 bg-blue-50 text-[10px] text-blue-800">Jira update</Badge>}
        {noteWithJira && <Badge variant="outline" className="border-amber-300 bg-amber-50 text-[10px] text-amber-900">Jira not synced</Badge>}
      </div>
    </div><div className="task-secondary">
      <span className="task-subtitle">{(task && meta.next_action) || team?.meta.title || (meta.kind === 'note' ? 'Note' : roleTitles(meta, all).join(' · ') || 'No context assigned')}</span>
      {jiraLinks.length > 0 && <div className="task-jira-links" aria-label="Linked Jira issues">{jiraLinks.map(link => <a key={link.key} href={link.url} target="_blank" rel="noreferrer" aria-label={`Open ${link.key} in Jira (new tab)`}>{link.key}</a>)}</div>}
    </div></div>
    {task && meta.status !== 'Done' && <Button variant="ghost" size="icon-sm" className={cn('focus-button text-muted-foreground', meta.focus && 'text-amber-600')} aria-label={`${meta.focus ? 'Remove from' : 'Add to'} Focus: ${meta.title}`} disabled={busy} onClick={() => update(record, { focus: !meta.focus })}><Star fill={meta.focus ? 'currentColor' : 'none'}/></Button>}
    {!task && <span aria-hidden="true" className="size-8 shrink-0 max-[760px]:hidden"/>}
  </article>
}

export default function App() {
  const [connection, setConnection] = useState<Connection | null>(() => demoMode ? null : readConnection())
  const [store, setStore] = useState<Store | null>(() => { const value = demoMode ? null : readConnection(); return value ? new GitHubStore(value) : null })
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null)
  const [loading, setLoading] = useState(!!connection)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState<{ message: string; sequence: number } | null>(null)
  const saveSequence = useRef(0)
  const { view, query, status, role, team, selectedPerson, editor, restoring, message: locationMessage,
    navigate: navigateLocation, open, close, openFromEditor, filter, selectPerson, setQuery, boardLayout, boardGrouping, boardFocus, setBoard, tasksSort, boardSort, setSort } = useWorkspaceNavigation(snapshot?.records ?? null)
  const setStatus = (value: string) => filter('status', value)
  const setRole = (value: string) => filter('role', value)
  const setTeam = (value: string) => filter('team', value)
  const [topicState, setTopicState] = useState(initialTopicLibraryState)
  const [today, setToday] = useState(localDate())
  const activeStore = useRef(store)
  activeStore.current = store
  const skipInitialRefreshFor = useRef<Store | null>(null)
  const revision = useRef(0)
  const writeInFlight = useRef(false)
  const records = snapshot?.records ?? []
  const assignments = useAssignments(store?.assignments, records, snapshot?.loadedAt)
  const sections = useMemo(() => todaySections(records, today, record => hasJiraUpdate(record, snapshot?.jiraConfig, snapshot?.jira)), [records, today, snapshot?.jiraConfig, snapshot?.jira])
  const closed = useMemo(() => closedTasks(records), [records])

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(null), 3500)
    return () => window.clearTimeout(timer)
  }, [notice])

  const refresh = useCallback(async () => {
    if (!store) return
    const version = ++revision.current
    setLoading(true); setError(''); setNotice(null)
    try {
      const next = await store.load()
      if (activeStore.current === store && revision.current === version) setSnapshot(next)
    }
    catch (error) { if (activeStore.current === store) setError(error instanceof Error ? error.message : 'Could not refresh'); throw error }
    finally { if (activeStore.current === store) setLoading(false) }
  }, [store])

  useEffect(() => {
    if (!store) return
    if (skipInitialRefreshFor.current === store) {
      skipInitialRefreshFor.current = null
      return
    }
    void refresh().catch(() => {})
  }, [store, refresh])
  useEffect(() => {
    const timer = window.setInterval(() => setToday(localDate()), 60_000)
    const onFocus = () => setToday(localDate())
    window.addEventListener('focus', onFocus)
    return () => { clearInterval(timer); window.removeEventListener('focus', onFocus) }
  }, [])
  useEffect(() => {
    // The demo module contains only synthetic data and is excluded from production builds.
    if (import.meta.env.DEV && demoMode) {
      void import('./demo').then(({ demoStore }) => {
        setConnection({ repository: 'demo/workspace', branch: 'main', token: '', remember: false })
        setStore(demoStore())
      })
    }
  }, [])

  const connect = async (next: Connection) => {
    const nextStore = new GitHubStore(next)
    const result = await nextStore.load()
    persistConnection(next)
    skipInitialRefreshFor.current = nextStore
    setSnapshot(result); setStore(nextStore); setConnection(next); setError('')
  }
  const disconnect = () => {
    activeStore.current = null
    revision.current++
    setNotice(null)
    forgetConnection(); setConnection(null); setStore(null); setSnapshot(null); setError(''); setTopicState(initialTopicLibraryState)
  }
  const capture = (kind: Kind = 'task') => open(newRecord(kind))
  const persist = async (write: () => Promise<RecordFile | RecordFile[]>) => {
    if (!store) throw new Error('Connect to GitHub first')
    if (writeInFlight.current) throw new Error('Another save is in progress. Your draft is preserved; try again in a moment.')
    writeInFlight.current = true
    revision.current++
    setSaving(true); setNotice(null)
    try {
      const result = await write()
      const saved = Array.isArray(result) ? result : [result]
      if (activeStore.current !== store) return saved[0]
      setSnapshot(previous => previous ? {
        ...previous,
        records: [...previous.records.filter(r => !saved.some(item => item.meta.id === r.meta.id)), ...saved],
      } : previous)
      setNotice({ message: demoMode ? 'Saved in preview' : 'Saved to GitHub', sequence: ++saveSequence.current })
      return saved[0]
    } finally { writeInFlight.current = false; setSaving(false) }
  }
  const save = (record: RecordFile, creations?: RecordFile[]) => persist(() => creations?.length ? store!.saveConnected(record, creations) : store!.save(record))
  const convert = (record: RecordFile, kind: 'task' | 'note') => persist(() => store!.convert(record, kind))
  const update = async (record: RecordFile, patch: Partial<RecordFile['meta']>) => {
    setError('')
    try { await save({ ...record, meta: { ...record.meta, ...patch } }) }
    catch (error) {
      setError(error instanceof Error ? error.message : 'Could not save')
      open({ ...record, meta: { ...record.meta, ...patch } }, true)
    }
  }
  const matches = (record: RecordFile) => {
    const meta = record.meta
    const needle = query.trim().toLocaleLowerCase()
    return (!needle || `${meta.title} ${record.body} ${meta.next_action} ${meta.id} ${meta.links.join(' ')}`.toLocaleLowerCase().includes(needle))
      && (view === 'Roles' || role === 'All roles' || meta.roles.includes(role))
      && (view === 'Roles' || team === 'All teams' || meta.teams.includes(team))
  }
  const rows = (items: RecordFile[], empty: string) => items.length ? items.map(record => <TaskRow key={record.meta.id} record={record} all={records} today={today} open={open} update={(record, patch) => void update(record, patch)} busy={saving} jiraConfig={snapshot?.jiraConfig} jira={snapshot?.jira} statusFirst={view === 'Tasks'}/>) : <div className="empty"><span className="empty-line"/><p>{empty}</p></div>
  const navigate = (next: View, status = 'Active') => { navigateLocation(next, status); setTopicState(initialTopicLibraryState) }
  const recentlyClosed = (items: RecordFile[], compact = false) => <Section title="Recently closed" icon={<CircleCheck size={18}/>} count={items.length} hint={compact ? undefined : 'Latest 10 · by last update'}>
    {compact ? <>
      <p className="px-5 pt-3 pb-1 text-[11px] text-muted-foreground">Latest 10 · by last update</p>
      {items.slice(0, 10).map(record => <Button key={record.meta.id} variant="ghost" className="closed-task-preview h-auto min-h-11 w-full justify-start gap-2 rounded-none px-5 py-3 text-left whitespace-normal" onClick={() => open(record)}>
        <span className="min-w-0 flex-1 text-xs text-muted-foreground line-through">{record.meta.title}</span><TaskAssessment meta={record.meta}/><ChevronRight className="text-muted-foreground"/>
      </Button>)}
      {!items.length && <p className="px-5 py-3 text-xs text-muted-foreground">Tasks you mark Done appear here.</p>}
    </> : rows(items.slice(0, 10), 'Tasks you mark Done appear here. Open one to change its status.')}
    {items.length > 0 && <div className="mt-auto border-t p-2"><Button variant="ghost" className="w-full justify-between text-black hover:text-black" onClick={() => navigate('Tasks', 'Done')}>View all closed tasks <ArrowRight/></Button></div>}
  </Section>
  const date = new Intl.DateTimeFormat('en', { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date(`${today}T12:00:00`))

  if (!connection) return <Login connect={connect}/>
  return <div className={cn('app-shell', editor && 'has-editor')}>
    <aside className="sidebar"><a className="brand" href="#today" onClick={e => { e.preventDefault(); navigate('Today') }}><span className="brand-mark"><Check size={22}/></span><span>Alex Tasks<span className="brand-subtitle">Your working context</span></span></a>
      <nav aria-label="Main navigation">{navigation.map(({ name, icon: Icon }) => <Button key={name} variant="ghost" className={cn('nav-link justify-start', view === name && 'bg-accent text-accent-foreground', name === 'People' && 'nav-divider')} aria-current={view === name ? 'page' : undefined} onClick={() => navigate(name)}><Icon/><span>{name}</span>{name === 'Inbox' && sections.totals.inbox > 0 && <Badge variant="secondary" className="ml-auto px-1.5 text-[10px]">{sections.totals.inbox}</Badge>}</Button>)}</nav>
      <div className="sidebar-bottom"><div className="repo-label"><Github size={15}/><span title={connection.repository}>{connection.repository}</span></div><span className="private-label"><span/> Private data · GitHub-backed</span><Button variant="ghost" size="sm" className="disconnect mt-4 text-muted-foreground" onClick={disconnect}><LogOut/>Disconnect</Button></div>
    </aside>
    <div className="workspace"><header className="topbar"><div className="breadcrumb">Workspace <ChevronRight size={13}/><span>{view}</span></div><div className="topbar-actions"><JiraSyncStatus compact config={snapshot?.jiraConfig} snapshot={snapshot?.jira} repository={connection.repository}/><span role="status" aria-live="polite" aria-atomic="true">
      {notice ? <span key={notice.sequence} className="inline-flex items-center gap-1.5 whitespace-nowrap text-[11px] text-primary motion-safe:animate-[save-feedback_3.5s_both] max-[760px]:text-[10px]"><CircleCheck size={15} aria-hidden="true"/>{notice.message}</span> : <span className="sync-text">{saving ? 'Saving…' : loading ? 'Refreshing…' : snapshot ? `Read at ${new Date(snapshot.loadedAt).toLocaleTimeString('en', { hour: '2-digit', minute: '2-digit' })}` : 'Not loaded'}</span>}
    </span><Button variant="ghost" size="icon-sm" aria-label="Refresh from GitHub" disabled={loading || saving} onClick={() => void refresh().catch(() => {})}><RefreshCw className={loading ? 'spin' : ''}/></Button></div></header>
      {locationMessage && <Notice className="m-5">{locationMessage}</Notice>}
      {snapshot && restoring ? <main className="loading-state" role="status">Restoring your location…</main> : editor ? <Suspense fallback={<main className="loading-state" role="status">Opening editor…</main>}><Editor key={editor.key} initial={editor.record} records={records} repository={connection.repository} branch={connection.branch} save={save} convert={convert} refresh={refresh}
        close={() => close(editor)}
        open={next => openFromEditor(editor, next)}
        isNew={editor.isNew} initialUnsaved={editor.pending} jiraConfig={snapshot?.jiraConfig} jira={snapshot?.jira} assignmentClient={store?.assignments} assignmentReads={assignments.entries} assignmentsLoading={assignments.loading} refreshAssignments={assignments.refresh}/></Suspense> : <>
      <main className={cn('main-content', view === 'Kanban' && 'kanban-host')}>{view !== 'Kanban' && <div className="page-heading"><div>{view === 'Today' && <span className="eyebrow">{date}</span>}<h1>{view}</h1></div><Button variant="outline" className="heading-add" onClick={() => capture(view in kindFor ? kindFor[view as keyof typeof kindFor] : view === 'Notes' ? 'note' : 'task')}><Plus/>{view in kindFor ? `New ${kindFor[view as keyof typeof kindFor]}` : view === 'Notes' ? 'New Note' : view === 'Tasks' ? 'New Task' : 'Quick Capture'}</Button></div>}
        {connection.repository === 'demo/workspace' && <Notice>Development preview · synthetic data · changes stay in memory</Notice>}
        {error && <Notice destructive><div className="flex w-full items-center justify-between gap-3">{error}<Button variant="ghost" size="icon-sm" onClick={() => setError('')} aria-label="Dismiss error"><X/></Button></div></Notice>}
        {snapshot?.warnings.length ? <Notice><details><summary>{snapshot.warnings.length} data file(s) need attention</summary>{snapshot.warnings.map(warning => <p className="mt-2 break-words" key={warning}>{warning}</p>)}</details></Notice> : null}
        {!snapshot && loading && <div className="loading-state"><LoaderCircle size={24} className="spin"/><p>Reading your private workspace…</p></div>}
        {snapshot && <>
          {view === 'Kanban' ? <Suspense fallback={<p role="status">Loading Kanban…</p>}><KanbanBoard records={records} today={today} layout={boardLayout} grouping={boardGrouping} focusOnly={boardFocus} query={query} role={role} team={team} setQuery={setQuery} setRole={setRole} setTeam={setTeam} setBoard={setBoard} sort={boardSort} setSort={setSort} open={open} add={() => capture()} update={(record, patch) => void update(record, patch)} busy={saving || loading}/></Suspense> : view === 'Today' ? <>
            <div className="daily-overview"><div><span className="overview-number">{sections.totals.focus}</span><span>in focus</span></div><div><span className="overview-number">{sections.totals.followUps}</span><span>follow-ups ready</span></div><div><span className="overview-number">{records.filter(r => isOpen(r) && r.meta.status === 'Waiting').length}</span><Button variant="link" className="h-auto p-0 text-xs text-muted-foreground" onClick={() => navigate('Tasks', 'Waiting')}>waiting on others <ArrowRight/></Button></div>{!snapshot.jiraConfig && <p>One next step at a time.</p>}</div>
            <div className="today-layout"><div className="today-primary">
              <Section title="Focus" icon={<Star size={18}/>} count={sections.focus.length} hint="Choose what matters next">{rows(sections.focus, 'A little space to choose. Star a task to bring it into Focus.')}</Section>
              {sections.followUps.length > 0 && <Section title="Follow-ups" icon={<Clock3 size={18}/>} count={sections.followUps.length} hint="Today & overdue">{rows(sections.followUps, '')}</Section>}
              {sections.dueSoon.length > 0 && <Section title="Due Soon" icon={<CircleCheck size={18}/>} count={sections.dueSoon.length} hint="Next 7 days & overdue">{rows(sections.dueSoon, '')}</Section>}
              {sections.jiraUpdates.length > 0 && <Section title="Jira Updates" icon={<RefreshCw size={18}/>} count={sections.jiraUpdates.length} hint="Review your next step">{rows(sections.jiraUpdates, '')}</Section>}
              {store?.assignments && <AssignmentReviewQueue records={records} reads={assignments.entries} loading={assignments.loading} refresh={assignments.refresh} open={open}/>}
            </div><div className="today-secondary"><Section title="Inbox" icon={<Inbox size={18}/>} count={sections.inbox.length}>
              <p className="px-5 pt-4 pb-2 text-xs text-muted-foreground">A landing place, not another to-do list.</p>
              {sections.inbox.slice(0, 5).map(record => <Button variant="ghost" className="inbox-item h-auto w-full justify-start gap-3 rounded-none px-5 py-3 text-left whitespace-normal" key={record.meta.id} onClick={() => open(record)}><span className="inbox-dot"/><span className="min-w-0 flex-1"><strong className="block text-xs font-medium">{record.meta.title}</strong><small className="mt-1 block text-[11px] text-muted-foreground">{record.meta.kind === 'note' ? 'Note' : 'Task'} · {dateLabel(record.meta.created_at.slice(0, 10), today)}</small>{isTask(record) && (record.meta.follow_up || record.meta.due || record.meta.priority || record.meta.size) && <span className="mt-1 flex flex-wrap gap-1.5"><TaskAssessment meta={record.meta}/><TaskDates meta={record.meta} today={today}/></span>}</span><ChevronRight/></Button>)}
              {!sections.inbox.length && <div className="empty"><p>{sections.totals.inbox ? 'Your Inbox tasks are shown above. Review Inbox to see them all.' : 'All caught up. Capture something whenever it comes to mind.'}</p></div>}
              <div className="mt-auto border-t p-2"><Button variant="ghost" className="w-full justify-between text-black hover:text-black" onClick={() => navigate('Inbox')}>Review Inbox <ArrowRight/></Button></div>
            </Section>{recentlyClosed(closed, true)}
            </div></div>
          </> : view === 'People' ? <Suspense fallback={<p role="status">Loading team directory…</p>}><PeopleDirectory records={records} selected={selectedPerson} select={selectPerson} query={query} setQuery={setQuery} role={role} setRole={setRole} team={team} setTeam={setTeam} open={open}/></Suspense> : view === 'Topics' ? <Suspense fallback={<p role="status">Loading topic library…</p>}><TopicsLibrary records={records} state={topicState} setState={setTopicState} query={query} setQuery={setQuery} role={role} setRole={setRole} team={team} setTeam={setTeam} open={open} update={(record, patch) => void update(record, patch)} busy={saving} today={today}/></Suspense> : <>
            <div className="filters"><div className="search-field relative min-w-48 flex-1"><Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground"/><Input className="bg-card pr-9 pl-9" aria-label="Search workspace" placeholder={`Search ${view.toLowerCase()}…`} value={query} onChange={e => setQuery(e.target.value)}/>{query && <Button variant="ghost" size="icon-xs" className="absolute top-1.5 right-2" aria-label="Clear search" onClick={() => setQuery('')}><X/></Button>}</div>
              {view === 'Tasks' && <Choice label="Filter by status" className="filter-choice" value={status} onValueChange={setStatus} options={['Active', 'All statuses', ...statuses]}/>}
              {view === 'Tasks' && <Choice label="Sort tasks" className="filter-choice min-w-48" value={tasksSort} onValueChange={value => setSort(value as TaskSort)} options={[{ value: 'default', label: 'Recently updated' }, { value: 'priority', label: 'Priority: highest first' }]}/>}
              {view === 'Notes' && <Choice label="Filter by note status" className="filter-choice" value={status} onValueChange={setStatus} options={[{ value: 'Active', label: query.trim() ? 'Current & archived' : 'Current notes' }, 'All statuses', ...noteStatuses]}/>}
              {view !== 'Roles' && <Choice label="Filter by role" className="filter-choice" value={role} onValueChange={setRole} options={roleOptions(records)}/>}
              {!['Teams', 'Roles'].includes(view) && <Choice label="Filter by team" className="filter-choice" value={team} onValueChange={setTeam} options={['All teams', ...records.filter(r => r.meta.kind === 'team').map(r => ({ value: r.meta.id, label: r.meta.title }))]}/>}
            </div>
            {view in kindFor ? <div className="entity-grid">{records.filter(r => r.meta.kind === kindFor[view as keyof typeof kindFor] && matches(r)).map(record => {
              const related = records.filter(r => [...r.meta.people, ...r.meta.teams, ...r.meta.topics, ...r.meta.roles].includes(record.meta.id))
              return <Card key={record.meta.id} className="gap-0 overflow-hidden p-0 transition-colors hover:border-primary/40"><Button variant="ghost" className="entity-card h-full flex-col items-start justify-start gap-0 rounded-xl p-6 text-left whitespace-normal" onClick={() => open(record)}><span className={`entity-avatar kind-${record.meta.kind}`}>{record.meta.title.split(' ').map(s => s[0]).slice(0, 2).join('')}</span><h2>{record.meta.title}</h2><p>{record.body.replace(/[#*`]/g, '').slice(0, 140) || 'Add notes and connect the work that belongs here.'}</p><span className="entity-footer">{related.filter(isOpen).length} open tasks · {related.filter(r => r.meta.kind === 'note').length} notes <ArrowRight size={15}/></span></Button></Card>
            })}<Button variant="outline" className="add-entity h-auto min-h-48 flex-col gap-3 border-dashed bg-transparent text-muted-foreground" onClick={() => capture(kindFor[view as keyof typeof kindFor])}><Plus className="size-6"/><span>New {kindFor[view as keyof typeof kindFor]}</span></Button></div> : <Card className="gap-0 overflow-hidden py-0">{rows(sortTaskList(records.filter(record => {
              if (!matches(record)) return false
              if (view === 'Inbox') return isInbox(record)
              if (view === 'Notes') return record.meta.kind === 'note' && (status === 'All statuses' || status === 'Active' && (!!query.trim() || noteStatus(record.meta) !== 'Archived') || noteStatus(record.meta) === status)
              return isTask(record) && (status === 'All statuses' || status === 'Active' && record.meta.status !== 'Done' || record.meta.status === status as Status)
            }), view === 'Tasks' ? tasksSort : 'default'), 'Nothing here yet. Capture a new item or adjust your filters.')}</Card>}
            {view === 'Tasks' && status === 'Active' && <div className="mt-6">{recentlyClosed(closed.filter(matches))}</div>}
          </>}
        </>}
      </main><footer className="workspace-footer"><span>Stored in GitHub · Yours to keep.</span></footer></>}
    </div>
    <Button variant="ghost" size="icon" className="mobile-disconnect hidden max-[760px]:inline-flex" aria-label="Disconnect workspace" onClick={disconnect}><LogOut/></Button>
    {!editor && view !== 'Kanban' && <Button size="icon" className="mobile-capture hidden size-13 rounded-2xl shadow-lg max-[760px]:flex" aria-label="Quick Capture" onClick={() => capture()}><Plus className="size-6"/></Button>}
  </div>
}
