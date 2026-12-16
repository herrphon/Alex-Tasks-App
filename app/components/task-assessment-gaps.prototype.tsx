// THROWAWAY: five label/button gaps in the existing task editor (?variant=G1..G5).
// Keep button shape, two-column layout and 32px column gap fixed. Only vary the inner gap.
import { useEffect, useState, type CSSProperties } from 'react'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import type { Meta } from '../model'
import { Button } from './ui/button'
import { TaskAssessmentFields } from './task-assessment'

const variants = [
  { key: 'G1', gap: 4, name: 'Tight' },
  { key: 'G2', gap: 8, name: 'Current' },
  { key: 'G3', gap: 16, name: 'Moderate' },
  { key: 'G4', gap: 24, name: 'Spacious' },
  { key: 'G5', gap: 40, name: 'Wide' },
] as const
type Variant = typeof variants[number]['key']
type Props = { meta: Meta; update: (patch: Partial<Meta>) => void }
const fromUrl = () => variants.find(v => v.key === new URLSearchParams(location.search).get('variant'))?.key ?? 'G2'

function GapPreview({ gap, ...props }: Props & { gap: number }) {
  return <div className="assessment-gap-preview" style={{ '--assessment-label-gap': `${gap}px` } as CSSProperties}>
    <TaskAssessmentFields {...props} disabled={false}/>
  </div>
}
export function VariantG1(props: Props) { return <GapPreview {...props} gap={4}/> }
export function VariantG2(props: Props) { return <GapPreview {...props} gap={8}/> }
export function VariantG3(props: Props) { return <GapPreview {...props} gap={16}/> }
export function VariantG4(props: Props) { return <GapPreview {...props} gap={24}/> }
export function VariantG5(props: Props) { return <GapPreview {...props} gap={40}/> }

export default function AssessmentGapsPrototype({ meta }: { meta: Meta }) {
  const [variant, setVariant] = useState<Variant>(fromUrl)
  const [draft, setDraft] = useState(meta)
  const active = variants.find(v => v.key === variant)!
  const choose = (key: Variant) => {
    const url = new URL(location.href); url.searchParams.set('variant', key)
    history.replaceState(null, '', url); setVariant(key)
  }
  const cycle = (step: number) => choose(variants[(variants.indexOf(active) + step + variants.length) % variants.length].key)
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || document.querySelector('[data-slot="popover-content"]')) return
      if (target.closest('input,textarea,select,[contenteditable="true"],.assessment-gap-preview')) return
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); cycle(event.key === 'ArrowLeft' ? -1 : 1) }
    }
    const onPop = () => setVariant(fromUrl())
    window.addEventListener('keydown', onKey); window.addEventListener('popstate', onPop)
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('popstate', onPop) }
  }, [variant])
  const state = { variant, labelButtonGapPx: active.gap, columnGapPx: 32, buttonSizePx: 28, priority: draft.priority ?? null, size: draft.size ?? null }
  useEffect(() => { console.info('[THROWAWAY spacing prototype]', state) }, [variant, draft])
  const Component = { G1: VariantG1, G2: VariantG2, G3: VariantG3, G4: VariantG4, G5: VariantG5 }[variant]
  return <div className="col-span-full min-w-0">
    <style>{`
      .assessment-gap-preview .task-assessment-fields > div { gap: var(--assessment-label-gap); }
      .assessment-gap-switcher { position: fixed; z-index: 40; left: 50%; bottom: 80px; transform: translateX(-50%); width: min(570px, calc(100vw - 24px)); border: 1px solid #64748b; border-radius: 12px; padding: 10px; background: #182339; color: #f8fafc; box-shadow: 0 8px 28px #18233930; }
      .assessment-gap-switcher button { color: #f8fafc; }
      .assessment-gap-switcher button:hover, .assessment-gap-switcher button[aria-pressed=true] { background: #354767; color: white; }
      .assessment-gap-switcher details pre { position: absolute; right: 0; bottom: calc(100% + 8px); padding: 14px; border: 1px solid #64748b; border-radius: 10px; background: #182339; color: #f8fafc; font: 11px/1.6 ui-monospace, monospace; }
      @media (max-width: 760px) { .assessment-gap-switcher { bottom: 115px; } }
    `}</style>
    <Component key={variant} meta={draft} update={patch => setDraft(current => ({ ...current, ...patch }))}/>
    <div className="assessment-gap-switcher" role="region" aria-label="Spacing prototype switcher">
      <div className="mb-1 flex items-center justify-between gap-2 px-2 text-[10px] text-slate-300"><span>PROTOTYPE · in-memory only · other spacing fixed</span><details><summary className="cursor-pointer">State</summary><pre>{JSON.stringify(state, null, 2)}</pre></details></div>
      <div className="flex flex-wrap items-center gap-1">
        <Button type="button" variant="ghost" size="icon-sm" aria-label="Previous gap" onClick={() => cycle(-1)}><ArrowLeft/></Button>
        <strong className="min-w-24 flex-1 text-xs">{active.name} · {active.gap}px</strong>
        <Button type="button" variant="ghost" size="icon-sm" aria-label="Next gap" onClick={() => cycle(1)}><ArrowRight/></Button>
        {variants.map(item => <Button key={item.key} type="button" variant="ghost" className="h-7 px-2 text-[11px]" aria-label={`Gap ${item.gap}px`} aria-pressed={variant === item.key} onClick={() => choose(item.key)}>{item.gap}px</Button>)}
      </div>
    </div>
  </div>
}
