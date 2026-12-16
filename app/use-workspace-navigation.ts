import { useCallback, useEffect, useRef, useState } from 'react'
import type { RecordFile, TaskSort } from './model'
import { editorLocation, locationHash, resolveLocation, workspaceLocation, type EditorLocation, type View, type WorkspaceLocation } from './navigation'

export function useWorkspaceNavigation(records: RecordFile[] | null) {
  const [state, setState] = useState(workspaceLocation)
  const [restoring, setRestoring] = useState(true)
  const current = useRef(state)
  const loadedRecords = useRef(records)
  loadedRecords.current = records
  const revision = useRef(0)
  const pendingPush = useRef(false)
  const wasLoaded = useRef(false)

  const apply = useCallback((next: WorkspaceLocation) => {
    current.current = next
    setState(next)
  }, [])

  const restore = useCallback(async () => {
    const version = ++revision.current
    pendingPush.current = false
    if (!loadedRecords.current) return
    setRestoring(true)
    try {
      const next = await resolveLocation(window.location.hash, loadedRecords.current)
      // Restore the active view's URL sort while retaining the other view's choice in this session.
      if (next.view !== 'Tasks') next.tasksSort = current.current.tasksSort
      if (next.view !== 'Kanban') next.boardSort = current.current.boardSort
      if (revision.current === version) apply(next)
    } catch {
      if (revision.current === version) apply({ ...workspaceLocation(), message: 'Could not restore this location. Try reopening the link.' })
    } finally {
      if (revision.current === version) setRestoring(false)
    }
  }, [apply])

  useEffect(() => {
    const onLocation = () => { void restore() }
    // Both are needed: History API traversal and manually edited fragment links.
    window.addEventListener('popstate', onLocation)
    window.addEventListener('hashchange', onLocation)
    return () => {
      window.removeEventListener('popstate', onLocation)
      window.removeEventListener('hashchange', onLocation)
      revision.current++
      wasLoaded.current = false
    }
  }, [restore])

  useEffect(() => {
    if (!records) {
      wasLoaded.current = false
      revision.current++
      pendingPush.current = false
      apply(workspaceLocation())
      setRestoring(true)
    } else if (!wasLoaded.current) {
      wasLoaded.current = true
      void restore()
    }
    // Refresh/save must not reset search or replace an editor's original blob SHA.
  }, [records, restore, apply])

  const change = (next: WorkspaceLocation, mode: 'push' | 'replace' = 'push') => {
    const version = ++revision.current
    pendingPush.current ||= mode === 'push'
    apply(next)
    setRestoring(false)
    void locationHash(next).then(hash => {
      if (revision.current !== version) return
      const method = pendingPush.current ? 'pushState' : 'replaceState'
      pendingPush.current = false
      if (window.location.hash !== hash) window.history[method](null, '', `${window.location.pathname}${window.location.search}${hash}`)
    }).catch(() => {
      if (revision.current === version) {
        pendingPush.current = false
        apply({ ...current.current, message: 'Could not update the location link. Try navigating again.' })
      }
    })
  }

  const navigate = (view: View, status = 'Active') => change({ ...workspaceLocation(view), status, tasksSort: current.current.tasksSort, boardSort: current.current.boardSort })
  const open = (record: RecordFile, pending = false) => change({ ...current.current, editor: editorLocation(record, pending), message: '' })
  const close = (expected: EditorLocation) => {
    // A save finishing after the user navigated away must not close their new page.
    if (current.current.editor === expected) change({ ...current.current, editor: null })
  }
  const openFromEditor = (expected: EditorLocation, record: RecordFile) => {
    if (current.current.editor === expected) open(record)
  }
  const filter = (key: 'status' | 'role' | 'team', value: string) => change({ ...current.current, [key]: value }, 'replace')
  const selectPerson = (id: string) => change({ ...current.current, selectedPerson: id, message: '' })
  const setQuery = (query: string) => apply({ ...current.current, query })
  const setBoard = (patch: Partial<Pick<WorkspaceLocation, 'boardLayout' | 'boardGrouping' | 'boardFocus'>>) => change({ ...current.current, ...patch }, 'replace')
  const setSort = (sort: TaskSort) => {
    const view = current.current.view
    if (view === 'Tasks' || view === 'Kanban') change({ ...current.current, [view === 'Tasks' ? 'tasksSort' : 'boardSort']: sort }, 'replace')
  }

  return { ...state, restoring, navigate, open, close, openFromEditor, filter, selectPerson, setQuery, setBoard, setSort }
}
