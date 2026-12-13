import { useCallback, useEffect, useRef, useState } from 'react'
import type { RecordFile } from './model'
import type { AssignmentClient, AssignmentIssue } from './assignment-types'
import { assignmentKey } from './assignments'

export type AssignmentRead = { issue?: AssignmentIssue; error?: string }
export type AssignmentReads = Record<string, AssignmentRead>

export function useAssignments(client: AssignmentClient | undefined, records: RecordFile[], loadedAt?: string) {
  const [state, setState] = useState<{ client?: AssignmentClient; entries: AssignmentReads; loading: boolean }>({ entries: {}, loading: false })
  const generation = useRef(0)
  const requests = JSON.stringify([...new Map(records.filter(record => record.meta.kind === 'task').flatMap(record => record.meta.assignments ?? [])
    .filter(item => item.phase === 'linked').map(item => [assignmentKey(item), { key: assignmentKey(item), repository: item.repository, number: item.issue_number! }])).values()])
  const refresh = useCallback(async () => {
    const current = ++generation.current
    const entries: { key: string; repository: string; number: number }[] = JSON.parse(requests)
    setState(previous => ({ client, entries: previous.client === client ? Object.fromEntries(Object.entries(previous.entries).filter(([key]) => entries.some(item => item.key === key))) : {}, loading: !!client && entries.length > 0 }))
    if (client) for (const entry of entries) {
      let result: AssignmentRead
      try { result = { issue: await client.read(entry.repository, entry.number) } }
      catch (error) { result = { error: error instanceof Error ? error.message : 'Assignment could not be refreshed.' } }
      if (generation.current !== current) return
      setState(previous => ({ ...previous, entries: { ...previous.entries, [entry.key]: { ...(result.error ? previous.entries[entry.key] : {}), ...result } } }))
    }
    if (generation.current === current) setState(previous => ({ ...previous, loading: false }))
  }, [client, requests])
  useEffect(() => { void refresh(); return () => { generation.current++ } }, [refresh, loadedAt])
  return { entries: state.client === client ? state.entries : {}, loading: state.client === client && state.loading, refresh }
}
