import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { ArrowDownToLine, ArrowRight, BookOpen, Check, ChevronRight, Circle, CircleCheck, Clock3, Folder, Github, Inbox, LayoutList, LoaderCircle, LogOut, MessageSquare, Plus, RefreshCw, Search, Star, Sun, Users, X } from 'lucide-react'
import { GitHubStore, forgetConnection, persistConnection, readConnection, type Connection, type Store } from './github'
import { addDays, isInbox, isOpen, isTask, localDate, newRecord, roles, statuses, todaySections, type Kind, type RecordFile, type Snapshot, type Status } from './model'

const Editor = lazy(() => import('./Editor'))

type View = 'Today' | 'Tasks' | 'Inbox' | 'Notes' | 'People' | 'Teams' | 'Topics' | 'Imports'
const navigation = [
  { name: 'Today', icon: Sun }, { name: 'Tasks', icon: LayoutList }, { name: 'Inbox', icon: Inbox },
  { name: 'Notes', icon: MessageSquare }, { name: 'People', icon: Users }, { name: 'Teams', icon: Folder },
  { name: 'Topics', icon: BookOpen }, { name: 'Imports', icon: ArrowDownToLine },
] as const
const kindFor = { People: 'person', Teams: 'team', Topics: 'topic' } as const
const descriptions: Record<View, string> = {
  Today: 'A clear view of what deserves your attention.', Tasks: 'Your work, your follow-ups, your next steps.',
  Inbox: 'Capture first. Make sense of it when you have a moment.', Notes: 'Conversations, decisions, and things worth remembering.',
  People: 'The context you want to bring to your next conversation.', Teams: 'Keep your teams and their work in perspective.',
  Topics: 'The bigger picture, connected to the next small step.', Imports: 'Decide what belongs in your working context.',
}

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
  </section><section className="login-card"><Github size={28}/><h2>Connect your workspace</h2><p className="muted">Only the application is public. Your content is loaded directly from GitHub after you connect.</p>
    <form onSubmit={submit}><label>Data repository<input value={repository} onChange={e => setRepository(e.target.value)} required placeholder="owner/repository" autoCapitalize="none" autoCorrect="off" spellCheck={false}/></label>
      <label>Branch<input value={branch} onChange={e => setBranch(e.target.value)} required autoCapitalize="none" spellCheck={false}/></label>
      <label>Fine-grained access token<input type="password" value={token} onChange={e => setToken(e.target.value)} required autoComplete="off" placeholder="github_pat_…" spellCheck={false}/></label>
      <p className="field-hint">Select only your data repository and grant Contents: read and write. <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noreferrer">Create token <ArrowRight size={12}/></a></p>
      <label className="checkbox-label"><input type="checkbox" checked={remember} onChange={e => setRemember(e.target.checked)}/>Remember on this device</label>
      <p className="field-hint">{remember ? 'The token stays in this browser’s local storage until you disconnect.' : 'The token lasts for this browser tab’s session.'}</p>
      {error && <div role="alert" className="error">{error}</div>}
      <button className="primary connect" disabled={busy}>{busy ? <LoaderCircle className="spin" size={17}/> : <ArrowRight size={17}/>} {busy ? 'Connecting…' : 'Open workspace'}</button>
    </form><p className="small muted">No account to create. No separate task database.</p>
  </section></main>
}

function dateLabel(value: string, today: string) {
  if (value === today) return 'Today'
  if (value === addDays(today, 1)) return 'Tomorrow'
  return new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric' }).format(new Date(`${value}T12:00:00`))
}

function TaskRow({ record, all, today, open, update, busy }: {
  record: RecordFile; all: RecordFile[]; today: string; open: (r: RecordFile) => void;
  update: (r: RecordFile, patch: Partial<RecordFile['meta']>) => void; busy: boolean
}) {
  const meta = record.meta
  const team = all.find(r => r.meta.id === meta.teams[0])
  const task = isTask(record)
  return <article className={`task-row ${meta.status === 'Done' ? 'completed' : ''}`}>
    {task ? <button className="complete-button" disabled={busy} aria-label={meta.status === 'Done' ? `Reopen ${meta.title}` : `Complete ${meta.title}`} onClick={() => update(record, { status: meta.status === 'Done' ? 'Open' : 'Done' })}>{meta.status === 'Done' ? <CircleCheck size={20}/> : <Circle size={20}/>}</button> : <span className="row-kind"><MessageSquare size={18}/></span>}
    <button className="task-content" onClick={() => open(record)}><span className="task-title">{meta.title}</span><span className="task-subtitle">{meta.next_action || team?.meta.title || (meta.kind === 'note' ? 'Note' : meta.roles.join(' · ') || 'No context assigned')}</span></button>
    <div className="row-labels">{meta.follow_up && <span className={`date-tag ${meta.follow_up < today && meta.status !== 'Done' ? 'overdue' : ''}`} title="Follow-up"><Clock3 size={12}/> {dateLabel(meta.follow_up, today)}</span>}
      {meta.due && <span className={`date-tag ${meta.due < today && meta.status !== 'Done' ? 'overdue' : ''}`}>Due {dateLabel(meta.due, today)}</span>}
      <span className={`status status-${meta.status.toLowerCase().replaceAll(' ', '-')}`}>{meta.status}</span>
    </div>
    {task && <button className={`icon-button focus-button ${meta.focus ? 'is-focused' : ''}`} aria-label={`${meta.focus ? 'Remove from' : 'Add to'} Focus: ${meta.title}`} disabled={busy} onClick={() => update(record, { focus: !meta.focus })}><Star size={17} fill={meta.focus ? 'currentColor' : 'none'}/></button>}
    <button className="icon-button row-open" aria-label={`Open ${meta.title}`} onClick={() => open(record)}><ChevronRight size={17}/></button>
  </article>
}

export default function App() {
  const [connection, setConnection] = useState<Connection | null>(() => readConnection())
  const [store, setStore] = useState<Store | null>(() => { const value = readConnection(); return value ? new GitHubStore(value) : null })
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null)
  const [loading, setLoading] = useState(!!connection)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [view, setView] = useState<View>('Today')
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('Active')
  const [role, setRole] = useState('All roles')
  const [team, setTeam] = useState('All teams')
  const [importFilter, setImportFilter] = useState('Pending')
  const [editor, setEditor] = useState<{ record: RecordFile; isNew: boolean; key: string; pending?: boolean } | null>(null)
  const [today, setToday] = useState(localDate())
  const activeStore = useRef(store)
  activeStore.current = store
  const revision = useRef(0)
  const writeInFlight = useRef(false)
  const records = snapshot?.records ?? []
  const sections = useMemo(() => todaySections(records, today), [records, today])

  const refresh = useCallback(async () => {
    if (!store) return
    const version = ++revision.current
    setLoading(true); setError('')
    try {
      const next = await store.load()
      if (activeStore.current === store && revision.current === version) setSnapshot(next)
    }
    catch (error) { if (activeStore.current === store) setError(error instanceof Error ? error.message : 'Could not refresh'); throw error }
    finally { if (activeStore.current === store) setLoading(false) }
  }, [store])

  useEffect(() => { if (store) void refresh().catch(() => {}) }, [store, refresh])
  useEffect(() => {
    const timer = window.setInterval(() => setToday(localDate()), 60_000)
    const onFocus = () => setToday(localDate())
    window.addEventListener('focus', onFocus)
    return () => { clearInterval(timer); window.removeEventListener('focus', onFocus) }
  }, [])
  useEffect(() => {
    // The demo module contains only synthetic data and is excluded from production builds.
    if (import.meta.env.DEV && new URLSearchParams(location.search).has('demo')) {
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
    setSnapshot(result); setStore(nextStore); setConnection(next); setError('')
  }
  const disconnect = () => {
    activeStore.current = null
    revision.current++
    forgetConnection(); setConnection(null); setStore(null); setSnapshot(null); setEditor(null); setError(''); setQuery('')
  }
  const open = (record: RecordFile) => setEditor({ record, isNew: !record.sha, key: record.meta.id })
  const capture = (kind: Kind = 'task') => open(newRecord(kind))
  const save = async (record: RecordFile) => {
    if (!store) throw new Error('Connect to GitHub first')
    if (writeInFlight.current) throw new Error('Another save is in progress. Your draft is preserved; try again in a moment.')
    writeInFlight.current = true
    revision.current++
    setSaving(true)
    try {
      const result = await store.save(record)
      if (activeStore.current !== store) return result
      setSnapshot(previous => previous ? {
        ...previous,
        records: [...previous.records.filter(r => r.meta.id !== result.meta.id), result],
      } : previous)
      setNotice(connection?.repository === 'demo/workspace' ? 'Saved in development preview' : 'Saved to GitHub')
      return result
    } finally { writeInFlight.current = false; setSaving(false) }
  }
  const update = async (record: RecordFile, patch: Partial<RecordFile['meta']>) => {
    setError('')
    try { await save({ ...record, meta: { ...record.meta, ...patch } }) }
    catch (error) {
      setError(error instanceof Error ? error.message : 'Could not save')
      setEditor({ record: { ...record, meta: { ...record.meta, ...patch } }, isNew: false, key: record.meta.id, pending: true })
    }
  }
  const matches = (record: RecordFile) => {
    const meta = record.meta
    const needle = query.trim().toLocaleLowerCase()
    return (!needle || `${meta.title} ${record.body} ${meta.next_action} ${meta.id} ${meta.links.join(' ')}`.toLocaleLowerCase().includes(needle))
      && (role === 'All roles' || meta.roles.includes(role as typeof roles[number]))
      && (team === 'All teams' || meta.teams.includes(team))
  }
  const rows = (items: RecordFile[], empty: string) => items.length ? items.map(record => <TaskRow key={record.meta.id} record={record} all={records} today={today} open={open} update={(record, patch) => void update(record, patch)} busy={saving}/>) : <div className="empty"><span className="empty-line"/><p>{empty}</p></div>
  const navigate = (next: View) => { setView(next); setQuery(''); setStatus('Active'); setRole('All roles'); setTeam('All teams') }
  const pendingImports = records.filter(r => r.meta.kind === 'candidate' && r.meta.disposition === 'Pending').length
  const date = new Intl.DateTimeFormat('en', { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date(`${today}T12:00:00`))

  if (!connection) return <Login connect={connect}/>
  return <div className="app-shell">
    <aside className="sidebar"><a className="brand" href="#today" onClick={e => { e.preventDefault(); navigate('Today') }}><span className="brand-mark"><Check size={22}/></span><span>Alex Tasks<span className="brand-subtitle">Your working context</span></span></a>
      <button className="primary capture-button" onClick={() => capture()}><Plus size={18}/> Quick Capture</button>
      <nav aria-label="Main navigation">{navigation.map(({ name, icon: Icon }, index) => <button key={name} className={`nav-link ${view === name ? 'active' : ''} ${index === 4 ? 'nav-divider' : ''}`} aria-current={view === name ? 'page' : undefined} onClick={() => navigate(name)}><Icon size={18}/><span>{name}</span>{name === 'Inbox' && sections.inbox.length > 0 && <span className="nav-count">{sections.inbox.length}</span>}{name === 'Imports' && pendingImports > 0 && <span className="nav-count">{pendingImports}</span>}</button>)}</nav>
      <div className="sidebar-bottom"><div className="repo-label"><Github size={15}/><span title={connection.repository}>{connection.repository}</span></div><span className="private-label"><span/> Private data · GitHub-backed</span><button className="text-button disconnect" onClick={disconnect}><LogOut size={15}/> Disconnect</button></div>
    </aside>
    <div className="workspace"><header className="topbar"><div className="breadcrumb">Workspace <ChevronRight size={13}/><span>{view}</span></div><div className="topbar-actions"><span className="sync-text">{loading ? 'Refreshing…' : snapshot ? `Read at ${new Date(snapshot.loadedAt).toLocaleTimeString('en', { hour: '2-digit', minute: '2-digit' })}` : 'Not loaded'}</span><button className="icon-button" aria-label="Refresh from GitHub" disabled={loading || saving} onClick={() => void refresh().catch(() => {})}><RefreshCw size={16} className={loading ? 'spin' : ''}/></button></div></header>
      <main className="main-content"><div className="page-heading"><div><span className="eyebrow">{view === 'Today' ? date : 'Your workspace'}</span><h1>{view}</h1><p>{descriptions[view]}</p></div><button className="secondary heading-add" onClick={() => capture(view in kindFor ? kindFor[view as keyof typeof kindFor] : view === 'Notes' ? 'note' : 'task')}><Plus size={17}/>{view in kindFor ? `New ${kindFor[view as keyof typeof kindFor]}` : view === 'Notes' ? 'New note' : 'Quick Capture'}</button></div>
        {connection.repository === 'demo/workspace' && <div className="notice">Development preview · synthetic data · changes stay in memory</div>}
        {error && <div className="error" role="alert">{error}<button className="text-button" onClick={() => setError('')} aria-label="Dismiss error"><X size={15}/></button></div>}
        {notice && <div className="save-notice" role="status"><Check size={14}/>{notice}<button className="icon-button" aria-label="Dismiss notification" onClick={() => setNotice('')}><X size={13}/></button></div>}
        {snapshot?.warnings.length ? <details className="notice"><summary>{snapshot.warnings.length} data file(s) need attention</summary>{snapshot.warnings.map(warning => <p key={warning}>{warning}</p>)}</details> : null}
        {!snapshot && loading && <div className="loading-state"><LoaderCircle size={24} className="spin"/><p>Reading your private workspace…</p></div>}
        {snapshot && <>
          {view === 'Today' ? <>
            <div className="daily-overview"><div><span className="overview-number">{sections.focus.length}</span><span>in focus</span></div><div><span className="overview-number">{sections.followUps.length}</span><span>follow-ups ready</span></div><div><span className="overview-number">{records.filter(r => isOpen(r) && r.meta.status === 'Waiting').length}</span><button onClick={() => { navigate('Tasks'); setStatus('Waiting') }}>waiting on others <ArrowRight size={13}/></button></div><p>One next step at a time.</p></div>
            <div className="today-layout"><div className="today-primary">
              <section className="panel focus-panel"><div className="section-heading"><div><Star size={18}/><h2>Focus</h2><span className="count">{sections.focus.length}</span></div><span className="section-hint">Choose what matters next</span></div>{rows(sections.focus, 'A little space to choose. Star a task to bring it into Focus.')}</section>
              <section className="panel"><div className="section-heading"><div><Clock3 size={18}/><h2>Follow-ups</h2><span className="count">{sections.followUps.length}</span></div><span className="section-hint">Today & overdue</span></div>{rows(sections.followUps, 'No follow-ups due. Your waiting items can rest here until it is time.')}</section>
              <section className="panel"><div className="section-heading"><div><CircleCheck size={18}/><h2>Due Soon</h2><span className="count">{sections.dueSoon.length}</span></div><span className="section-hint">Next 7 days & overdue</span></div>{rows(sections.dueSoon, 'No deadlines approaching in the next seven days.')}</section>
            </div><div className="today-secondary"><section className="panel inbox-panel"><div className="section-heading"><div><Inbox size={18}/><h2>Inbox</h2><span className="count">{sections.inbox.length}</span></div></div><p className="panel-description">A landing place, not another to-do list.</p>{sections.inbox.slice(0, 5).map(record => <button className="inbox-item" key={record.meta.id} onClick={() => open(record)}><span className="inbox-dot"/><span><strong>{record.meta.title}</strong><small>{record.meta.kind === 'note' ? 'Note' : 'Task'} · {dateLabel(record.meta.created_at.slice(0, 10), today)}</small></span><ChevronRight size={15}/></button>)}{!sections.inbox.length && <div className="empty"><p>All caught up. Capture something whenever it comes to mind.</p></div>}<button className="inbox-review" onClick={() => navigate('Inbox')}>Review Inbox <ArrowRight size={15}/></button></section>
              <section className="quiet-card"><span className="eyebrow">A useful rhythm</span><h3>Clear a little space.</h3><p>Review your Inbox. Pick a few things to focus on. Give waiting items a follow-up date.</p><span>Five minutes is a good start.</span></section>
              {pendingImports > 0 && <button className="import-prompt" onClick={() => navigate('Imports')}><ArrowDownToLine size={18}/><span><strong>{pendingImports} import candidates</strong><small>Bring forward only what still matters.</small></span><ArrowRight size={16}/></button>}
            </div></div>
          </> : <>
            <div className="filters"><div className="search-field"><Search size={17}/><input aria-label="Search workspace" placeholder={`Search ${view.toLowerCase()}…`} value={query} onChange={e => setQuery(e.target.value)}/>{query && <button className="icon-button" aria-label="Clear search" onClick={() => setQuery('')}><X size={14}/></button>}</div>
              {view === 'Tasks' && <select aria-label="Filter by status" value={status} onChange={e => setStatus(e.target.value)}><option>Active</option><option>All statuses</option>{statuses.map(s => <option key={s}>{s}</option>)}</select>}
              {view === 'Imports' && <select aria-label="Filter imports" value={importFilter} onChange={e => setImportFilter(e.target.value)}>{['Pending', 'Active', 'Reference', 'Ignored', 'All decisions'].map(value => <option key={value}>{value}</option>)}</select>}
              <select aria-label="Filter by role" value={role} onChange={e => setRole(e.target.value)}><option>All roles</option>{roles.map(r => <option key={r}>{r}</option>)}</select>
              {view !== 'Teams' && <select aria-label="Filter by team" value={team} onChange={e => setTeam(e.target.value)}><option>All teams</option>{records.filter(r => r.meta.kind === 'team').map(r => <option key={r.meta.id} value={r.meta.id}>{r.meta.title}</option>)}</select>}
            </div>
            {view in kindFor ? <div className="entity-grid">{records.filter(r => r.meta.kind === kindFor[view as keyof typeof kindFor] && matches(r)).map(record => {
              const related = records.filter(r => [...r.meta.people, ...r.meta.teams, ...r.meta.topics].includes(record.meta.id))
              return <button className="entity-card" key={record.meta.id} onClick={() => open(record)}><span className={`entity-avatar kind-${record.meta.kind}`}>{record.meta.title.split(' ').map(s => s[0]).slice(0, 2).join('')}</span><h2>{record.meta.title}</h2><p>{record.body.replace(/[#*`]/g, '').slice(0, 140) || 'Add notes and connect the work that belongs here.'}</p><span className="entity-footer">{related.filter(isOpen).length} open tasks · {related.filter(r => r.meta.kind === 'note').length} notes <ArrowRight size={15}/></span></button>
            })}<button className="entity-card add-entity" onClick={() => capture(kindFor[view as keyof typeof kindFor])}><Plus size={23}/><span>New {kindFor[view as keyof typeof kindFor]}</span></button></div> : view === 'Imports' ? <section className="panel import-list">{records.filter(r => r.meta.kind === 'candidate' && (importFilter === 'All decisions' || r.meta.disposition === importFilter) && matches(r)).map(record => <button key={record.meta.id} className="import-row" onClick={() => open(record)}><span className="issue-number">#{record.meta.source?.number}</span><span><strong>{record.meta.title}</strong><small>{record.meta.source?.parent ? `Parent #${record.meta.source.parent} · ` : ''}{record.meta.source?.labels.join(' · ') || 'GitHub issue'} · Source {record.meta.source?.state}</small></span><span className="status">{record.meta.disposition}</span><ChevronRight size={16}/></button>)}{!records.some(r => r.meta.kind === 'candidate' && (importFilter === 'All decisions' || r.meta.disposition === importFilter) && matches(r)) && <div className="empty"><p>No import candidates in this view.</p></div>}</section> : <section className="panel">{rows(records.filter(record => {
              if (!matches(record)) return false
              if (view === 'Inbox') return isInbox(record)
              if (view === 'Notes') return record.meta.kind === 'note'
              return isTask(record) && (status === 'All statuses' || status === 'Active' && record.meta.status !== 'Done' || record.meta.status === status as Status)
            }).sort((a, b) => b.meta.updated_at.localeCompare(a.meta.updated_at)), 'Nothing here yet. Capture a new item or adjust your filters.')}</section>}
          </>}
        </>}
      </main><footer className="workspace-footer"><span>Small steps. Clear context.</span><span>Stored in GitHub · Yours to keep.</span></footer>
    </div>
    <button className="mobile-disconnect icon-button" aria-label="Disconnect workspace" onClick={disconnect}><LogOut size={18}/></button>
    <button className="mobile-capture primary" aria-label="Quick Capture" onClick={() => capture()}><Plus size={24}/></button>
    {editor && <Suspense fallback={<div className="editor-loading" role="status">Opening editor…</div>}><Editor key={editor.key} initial={editor.record} records={records} repository={connection.repository} branch={connection.branch} save={save} refresh={refresh} close={() => setEditor(null)} open={open} isNew={editor.isNew} initialUnsaved={editor.pending}/></Suspense>}
  </div>
}
