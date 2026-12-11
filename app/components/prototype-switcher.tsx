import { useEffect } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from './ui/button'

export type PrototypeVariant = { key: string; name: string; question: string }

export function PrototypeSwitcher({ variants, current, onChange }: { variants: PrototypeVariant[]; current: string; onChange: (key: string) => void }) {
  const index = variants.findIndex(variant => variant.key === current)
  const cycle = (direction: number) => onChange(variants[(index + direction + variants.length) % variants.length].key)
  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement
      if (event.altKey || event.ctrlKey || event.metaKey || target.closest('input, textarea, select, [contenteditable], [role="combobox"], [role="dialog"], [role="listbox"]')) return
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault()
        cycle(event.key === 'ArrowLeft' ? -1 : 1)
      }
    }
    window.addEventListener('keydown', keydown)
    return () => window.removeEventListener('keydown', keydown)
  })
  if (!import.meta.env.DEV) return null
  return <nav className="prototype-switcher bg-foreground text-background shadow-xl" aria-label="Prototype variants">
    <Button variant="ghost" size="icon-sm" className="text-inherit hover:bg-background/15 hover:text-inherit" aria-label="Previous prototype" onClick={() => cycle(-1)}><ChevronLeft/></Button>
    <div><small>THROWAWAY PROTOTYPE · {index + 1} / {variants.length}</small><strong>{current} · {variants[index].name}</strong></div>
    <div className="prototype-switcher-dots">{variants.map(variant => <Button key={variant.key} size="icon-xs" variant="ghost" aria-label={`Variant ${variant.key}: ${variant.name}`} aria-pressed={variant.key === current} onClick={() => onChange(variant.key)} className={variant.key === current ? 'bg-background text-foreground hover:bg-background' : 'text-background/60 hover:bg-background/15 hover:text-background'}>{variant.key}</Button>)}</div>
    <Button variant="ghost" size="icon-sm" className="text-inherit hover:bg-background/15 hover:text-inherit" aria-label="Next prototype" onClick={() => cycle(1)}><ChevronRight/></Button>
  </nav>
}
