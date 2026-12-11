// Throwaway, development-only UI comparison controls.
import { useEffect } from 'react'
import { ArrowLeft, ArrowRight, RotateCcw } from 'lucide-react'
import { Button } from './ui/button'

export const detailVariants = [
  { key: 'A', name: 'Reading desk', question: 'Does a document with a context rail give the best everyday balance?' },
  { key: 'B', name: 'Action brief', question: 'Should the next action and supporting work lead the page?' },
  { key: 'C', name: 'Notebook', question: 'Can progressive disclosure make the detail view feel like a quiet notebook?' },
  { key: 'D', name: 'Context explorer', question: 'Is a navigable relationship index more useful than a section below the notes?' },
  { key: 'E', name: 'Split workspace', question: 'Does a dedicated, tabbed reference pane make comparison easier?' },
] as const
export type VariantKey = typeof detailVariants[number]['key']

export function PrototypeSwitcher({ current, onChange, kind, onKind, reset }: {
  current: VariantKey; onChange: (key: VariantKey) => void; kind: string; onKind: (kind: 'task' | 'note') => void; reset: () => void
}) {
  const index = detailVariants.findIndex(v => v.key === current)
  useEffect(() => {
    const handle = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey
        || (event.target as HTMLElement).closest('input, textarea, select, [contenteditable], [role="tablist"], [role="dialog"]')) return
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault()
        onChange(detailVariants[(index + (event.key === 'ArrowRight' ? 1 : 4)) % 5].key)
      }
    }
    window.addEventListener('keydown', handle)
    return () => window.removeEventListener('keydown', handle)
  }, [index, onChange])
  if (!import.meta.env.DEV) return null
  return <nav className="detail-prototype-switcher" aria-label="Prototype variants">
    <span className="dp-switcher-tag">PROTOTYPE</span>
    <Button variant="ghost" size="icon-sm" aria-label="Previous variant" onClick={() => onChange(detailVariants[(index + 4) % 5].key)}><ArrowLeft/></Button>
    <div className="dp-switcher-name"><strong>{current} · {detailVariants[index].name}</strong><span>{index + 1} of 5 · use ← →</span></div>
    <Button variant="ghost" size="icon-sm" aria-label="Next variant" onClick={() => onChange(detailVariants[(index + 1) % 5].key)}><ArrowRight/></Button>
    <div className="dp-kind-switch">{(['task', 'note'] as const).map(value => <Button key={value} size="sm" variant="ghost" aria-pressed={kind === value} onClick={() => onKind(value)}>{value === 'task' ? 'Task' : 'Note'}</Button>)}</div>
    <Button variant="ghost" size="icon-sm" aria-label="Reset prototype edits" title="Reset prototype edits" onClick={reset}><RotateCcw/></Button>
  </nav>
}
