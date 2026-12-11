// Throwaway development-only comparison controls.
import { useEffect } from 'react'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { Button } from './ui/button'

export const prototypeVariants = [
  ['A', 'Inline composer', 'Add exactly where you are. Search expands inside each section.'],
  ['B', 'Quick popover', 'A quiet plus button. A small picker floats beside it.'],
  ['C', 'Connection drawer', 'More room to browse. Stage several connections, then add together.'],
  ['D', 'Connection hub', 'One overview for everything. Switch categories in a central dialog.'],
  ['E', 'Browse & drop', 'Browse the library beside your task. Drag records in, or click Connect.'],
] as const
export type Variant = typeof prototypeVariants[number][0]

export function PrototypeSwitcher({ current, onChange }: { current: Variant; onChange: (variant: Variant) => void }) {
  const index = prototypeVariants.findIndex(([key]) => key === current)
  const cycle = (direction: number) => onChange(prototypeVariants[(index + direction + 5) % 5][0])
  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || (event.target as HTMLElement).closest('input, textarea, select, [contenteditable], [role="dialog"], [role="tablist"]')) return
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); cycle(event.key === 'ArrowLeft' ? -1 : 1) }
    }
    window.addEventListener('keydown', keydown)
    return () => window.removeEventListener('keydown', keydown)
  })
  if (!import.meta.env.DEV) return null
  return <nav className="prototype-switcher" aria-label="Prototype variants">
    <span className="prototype-wordmark">PROTOTYPE</span>
    <Button variant="ghost" size="icon-sm" aria-label="Previous variant" onClick={() => cycle(-1)}><ArrowLeft/></Button>
    <div><strong>{current} · {prototypeVariants[index][1]}</strong><small>{index + 1} of 5 · Use ← → to compare</small></div>
    <Button variant="ghost" size="icon-sm" aria-label="Next variant" onClick={() => cycle(1)}><ArrowRight/></Button>
  </nav>
}
