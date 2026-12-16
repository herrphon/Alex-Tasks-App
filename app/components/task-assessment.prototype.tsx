// THROWAWAY round 2: five refinements of B, switched with ?variant=B1..B5.
// Question: which placement works best for external labels and icon/letter-only chip buttons?
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Check, ChevronsUp, Equal, Minus } from 'lucide-react'
import { priorities, taskSizes, type Meta } from '../model'
import { Button } from './ui/button'
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover'
import { TaskAssessmentFields } from './task-assessment'
import './task-assessment.prototype.css'

const variants = [
  { key: 'B1', name: 'Inline pair', note: 'Your example: Prio: (↑) – Size: (L).' },
  { key: 'B2', name: 'Balanced squares · selected', note: 'Selected: balanced columns with the square buttons from B5.' },
  { key: 'B3', name: 'Titles above', note: 'Labels above the two tiny value buttons.' },
  { key: 'B4', name: 'Property rows', note: 'Two slim rows, with right-aligned value buttons.' },
  { key: 'B5', name: 'Shared strip', note: 'One compact strip; priority opens an icon-only quick picker.' },
] as const
type Variant = typeof variants[number]['key']
type Panel = 'priority' | 'size' | null
type State = { priority: Meta['priority']; size: Meta['size'] }
type Props = { state: State; set: (patch: Partial<State>) => void; panel: Panel; setPanel: (panel: Panel) => void }
const priorityOptions = ['Not set', ...priorities] as const
const sizeOptions = ['Not set', ...taskSizes] as const
const fromUrl = (): Variant => variants.find(v => v.key === new URLSearchParams(location.search).get('variant'))?.key ?? 'B1'

function Priority({ value }: { value: Meta['priority'] }) {
  const Icon = value === 'Low' ? ArrowDown : value === 'Medium' ? Equal : value === 'High' ? ArrowUp : value === 'Critical' ? ChevronsUp : Minus
  return <Icon aria-hidden="true" className="size-3.5" style={{ color: value === 'Critical' ? '#dc2626' : value === 'High' ? '#ea580c' : value === 'Medium' ? '#2563eb' : '#64748b' }}/>
}

function PriorityMenu({ state, set, close }: Pick<Props, 'state' | 'set'> & { close: () => void }) {
  return <div className="grid gap-1">{priorityOptions.map(label => {
    const value = label === 'Not set' ? undefined : label
    return <Button key={label} type="button" variant="ghost" className="h-8 justify-start px-2 text-xs" aria-pressed={state.priority === value} onClick={() => { set({ priority: value }); close() }}>
      <Priority value={value}/><span className="flex-1 text-left">{label}</span>{state.priority === value && <Check className="size-3"/>}
    </Button>
  })}</div>
}

function SizeStrip({ state, set, close = () => {} }: Pick<Props, 'state' | 'set'> & { close?: () => void }) {
  return <div className="prototype-strip" role="group" aria-label="Size choices">{sizeOptions.map(label => {
    const value = label === 'Not set' ? undefined : label
    return <Button key={label} type="button" variant={state.size === value ? 'secondary' : 'ghost'} aria-label={`Size: ${label}`} aria-pressed={state.size === value} title={`Size: ${label}`} className="h-7 min-w-0 flex-1 px-1 text-[11px]" onClick={() => { set({ size: value }); close() }}>{value ?? '—'}</Button>
  })}</div>
}

function PriorityStrip({ state, set, close = () => {} }: Pick<Props, 'state' | 'set'> & { close?: () => void }) {
  return <div className="prototype-strip" role="group" aria-label="Priority choices">{priorityOptions.map(label => {
    const value = label === 'Not set' ? undefined : label
    return <Button key={label} type="button" variant={state.priority === value ? 'secondary' : 'ghost'} aria-label={`Priority: ${label}`} aria-pressed={state.priority === value} title={`Priority: ${label}`} className="h-7 min-w-0 flex-1 px-1" onClick={() => { set({ priority: value }); close() }}><Priority value={value}/></Button>
  })}</div>
}

function ValueButton({ field, shape = 'round', quick = false, state, set, panel, setPanel }: Props & { field: 'priority' | 'size'; shape?: 'round' | 'square' | 'flat'; quick?: boolean }) {
  const label = field === 'priority' ? 'Priority' : 'Size'
  const value = state[field] ?? 'Not set'
  return <Popover open={panel === field} onOpenChange={open => setPanel(open ? field : null)}>
    <PopoverTrigger asChild><Button type="button" variant={shape === 'flat' ? 'ghost' : 'outline'} className={`prototype-value-button prototype-value-${shape} size-8 shrink-0 p-0 text-xs shadow-none`} aria-label={`Edit ${field}: ${value}`} title={`${label}: ${value}`}>
      {field === 'priority' ? <Priority value={state.priority}/> : state.size ?? '—'}
    </Button></PopoverTrigger>
    <PopoverContent className={field === 'priority' && !quick ? 'w-44 p-2' : 'w-56 p-3'} align="start">
      <span className="reading-label mb-2">{label}</span>
      {field === 'size' ? <SizeStrip state={state} set={set} close={() => setPanel(null)}/> : quick ? <PriorityStrip state={state} set={set} close={() => setPanel(null)}/> : <PriorityMenu state={state} set={set} close={() => setPanel(null)}/>}
    </PopoverContent>
  </Popover>
}

export function VariantB1(props: Props) {
  return <div className="prototype-labeled-inline">
    <div className="prototype-labeled-field"><span>Prio:</span><ValueButton {...props} field="priority"/></div>
    <span className="prototype-separator" aria-hidden="true">–</span>
    <div className="prototype-labeled-field"><span>Size:</span><ValueButton {...props} field="size"/></div>
  </div>
}

export function VariantB2(props: Props) {
  return <div className="prototype-balanced">
    <div className="prototype-labeled-field"><span>Prio:</span><ValueButton {...props} field="priority"/></div>
    <div className="prototype-labeled-field"><span>Size:</span><ValueButton {...props} field="size"/></div>
  </div>
}

export function VariantB3(props: Props) {
  return <div className="prototype-captioned">
    <div><span className="reading-label">Prio:</span><ValueButton {...props} field="priority" shape="square"/></div>
    <div><span className="reading-label">Size:</span><ValueButton {...props} field="size" shape="square"/></div>
  </div>
}

export function VariantB4(props: Props) {
  return <div className="prototype-property-list">
    <div className="prototype-labeled-field"><span>Prio:</span><ValueButton {...props} field="priority" shape="square"/></div>
    <div className="prototype-labeled-field"><span>Size:</span><ValueButton {...props} field="size" shape="square"/></div>
  </div>
}

export function VariantB5(props: Props) {
  return <div className="prototype-shared-strip">
    <div className="prototype-labeled-field"><span>Prio:</span><ValueButton {...props} field="priority" shape="flat" quick/></div>
    <div className="prototype-labeled-field"><span>Size:</span><ValueButton {...props} field="size" shape="flat"/></div>
  </div>
}

export default function TaskAssessmentPrototype({ meta }: { meta: Meta }) {
  const [variant, setVariant] = useState<Variant>(fromUrl)
  const [state, setState] = useState<State>({ priority: meta.priority, size: meta.size })
  const [panel, setPanel] = useState<Panel>(null)
  const [dimensions, setDimensions] = useState({ current: 0, original: 0 })
  const visible = useRef<HTMLDivElement>(null)
  const baseline = useRef<HTMLDivElement>(null)
  const choose = (key: Variant) => {
    const url = new URL(location.href); url.searchParams.set('variant', key)
    history.replaceState(null, '', url)
    setVariant(key); setPanel(null)
  }
  const cycle = (step: number) => choose(variants[(variants.findIndex(v => v.key === variant) + step + variants.length) % variants.length].key)
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey || panel || document.querySelector('[role="listbox"]')) return
      const target = event.target as HTMLElement
      if (target.closest('input,textarea,select,[contenteditable="true"],[role="combobox"]') || target.closest('[data-assessment-prototype]') && !target.closest('.prototype-switcher')) return
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); cycle(event.key === 'ArrowLeft' ? -1 : 1) }
    }
    const onPop = () => { setVariant(fromUrl()); setPanel(null) }
    window.addEventListener('keydown', onKey); window.addEventListener('popstate', onPop)
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('popstate', onPop) }
  }, [variant, panel])
  useLayoutEffect(() => {
    const measure = () => setDimensions({ current: Math.round(visible.current!.getBoundingClientRect().height), original: Math.round(baseline.current!.getBoundingClientRect().height) })
    const observer = new ResizeObserver(measure)
    observer.observe(visible.current!); observer.observe(baseline.current!); measure()
    return () => observer.disconnect()
  }, [variant])
  const Component = { B1: VariantB1, B2: VariantB2, B3: VariantB3, B4: VariantB4, B5: VariantB5 }[variant] ?? VariantB1
  const active = variants.find(v => v.key === variant) ?? variants[0]
  const relevantState = { variant, priority: state.priority ?? null, size: state.size ?? null, open: panel, heightPx: dimensions.current, originalHeightPx: dimensions.original }
  useEffect(() => { console.info('[THROWAWAY assessment prototype]', relevantState) }, [variant, state, panel, dimensions])
  return <div className="assessment-prototype col-span-full" data-assessment-prototype>
    <div ref={baseline} className="prototype-baseline" aria-hidden="true" inert><TaskAssessmentFields meta={meta} update={() => {}} disabled/></div>
    <div ref={visible} className="prototype-visible" key={variant}><Component state={state} set={patch => setState(current => ({ ...current, ...patch }))} panel={panel} setPanel={setPanel}/></div>
    <div className="prototype-switcher" role="region" aria-label="Throwaway prototype switcher">
      <div className="prototype-switcher-top"><span>PROTOTYPE · {dimensions.current}px vs {dimensions.original}px</span><span>{dimensions.original ? Math.round(100 * (1 - dimensions.current / dimensions.original)) : 0}% shorter</span><details><summary>State</summary><pre>{JSON.stringify(relevantState, null, 2)}</pre></details></div>
      <div className="prototype-switcher-main"><Button type="button" size="icon-sm" variant="ghost" aria-label="Previous variant" onClick={() => cycle(-1)}><ArrowLeft/></Button>
        <div className="prototype-current"><strong>{variant} · {active.name}</strong><span>{active.note}</span></div>
        <Button type="button" size="icon-sm" variant="ghost" aria-label="Next variant" onClick={() => cycle(1)}><ArrowRight/></Button>
        <div className="prototype-variant-keys">{variants.map(item => <Button key={item.key} type="button" size="icon-xs" variant="ghost" title={item.name} aria-label={`Variant ${item.key}: ${item.name}`} aria-pressed={variant === item.key} onClick={() => choose(item.key)}>{item.key}</Button>)}</div>
        <Button type="button" variant="ghost" className="h-7 px-2 text-[10px]" onClick={() => { setState({ priority: 'High', size: 'L' }); setPanel(null) }}>Reset</Button>
      </div>
    </div>
  </div>
}
