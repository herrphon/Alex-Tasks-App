// THROWAWAY: five compact assessment controls on the existing task route, switched with ?variant=A..E.
// Question: which interaction makes personal priority + effort feel small enough in the properties rail?
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Check, ChevronDown, ChevronsUp, Equal, Minus, Pencil, SlidersHorizontal, X } from 'lucide-react'
import { priorities, taskSizes, type Meta } from '../model'
import { Button } from './ui/button'
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select'
import { TaskAssessmentFields } from './task-assessment'
import './task-assessment.prototype.css'

const variants = [
  { key: 'A', name: 'Twin dropdowns', note: 'Labels above two compact, side-by-side selectors.' },
  { key: 'B', name: 'Editable chips', note: 'Just the current values. Each chip opens its own picker.' },
  { key: 'C', name: 'Inline edit', note: 'Quiet property rows; click a value to reveal choices in place.' },
  { key: 'D', name: 'Direct strips', note: 'Every choice stays visible. Icons replace the tall priority labels.' },
  { key: 'E', name: 'One summary', note: 'One slim summary opens a shared panel for both properties.' },
] as const
type Variant = typeof variants[number]['key']
type Panel = 'priority' | 'size' | 'both' | null
type State = { priority: Meta['priority']; size: Meta['size'] }
type Props = { state: State; set: (patch: Partial<State>) => void; panel: Panel; setPanel: (panel: Panel) => void }
const priorityOptions = ['Not set', ...priorities] as const
const sizeOptions = ['Not set', ...taskSizes] as const
const fromUrl = (): Variant => variants.find(v => v.key === new URLSearchParams(location.search).get('variant'))?.key ?? 'A'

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

export function VariantA({ state, set, panel, setPanel }: Props) {
  return <div className="prototype-twin">
    <div><span className="reading-label">Priority</span><Select open={panel === 'priority'} onOpenChange={open => setPanel(open ? 'priority' : null)} value={state.priority ?? 'Not set'} onValueChange={value => set({ priority: value === 'Not set' ? undefined : value as State['priority'] })}>
      <SelectTrigger aria-label="Priority" className="mt-1 h-8 w-full bg-card text-xs"><SelectValue/></SelectTrigger>
      <SelectContent>{priorityOptions.map(value => <SelectItem key={value} value={value}><Priority value={value === 'Not set' ? undefined : value}/>{value}</SelectItem>)}</SelectContent>
    </Select></div>
    <div><span className="reading-label">Size</span><Select open={panel === 'size'} onOpenChange={open => setPanel(open ? 'size' : null)} value={state.size ?? 'Not set'} onValueChange={value => set({ size: value === 'Not set' ? undefined : value as State['size'] })}>
      <SelectTrigger aria-label="Size" className="mt-1 h-8 w-full bg-card text-xs"><SelectValue/></SelectTrigger>
      <SelectContent>{sizeOptions.map(value => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent>
    </Select></div>
  </div>
}

export function VariantB({ state, set, panel, setPanel }: Props) {
  return <div className="prototype-chips">
    <Popover open={panel === 'priority'} onOpenChange={open => setPanel(open ? 'priority' : null)}>
      <PopoverTrigger asChild><Button type="button" variant="outline" className="h-8 gap-1.5 rounded-full px-3 text-xs shadow-none" aria-label="Edit priority"><Priority value={state.priority}/>{state.priority ?? 'Priority'}<ChevronDown className="size-3 text-muted-foreground"/></Button></PopoverTrigger>
      <PopoverContent className="w-44 p-2" align="start"><PriorityMenu state={state} set={set} close={() => setPanel(null)}/></PopoverContent>
    </Popover>
    <Popover open={panel === 'size'} onOpenChange={open => setPanel(open ? 'size' : null)}>
      <PopoverTrigger asChild><Button type="button" variant="outline" className="h-8 gap-1.5 rounded-full px-3 text-xs shadow-none" aria-label="Edit size"><span className="text-muted-foreground">Size</span>{state.size ?? '—'}<ChevronDown className="size-3 text-muted-foreground"/></Button></PopoverTrigger>
      <PopoverContent className="w-56 p-3" align="start"><span className="reading-label mb-2">Size</span><SizeStrip state={state} set={set} close={() => setPanel(null)}/></PopoverContent>
    </Popover>
  </div>
}

export function VariantC({ state, set, panel, setPanel }: Props) {
  return <div className="prototype-inline">
    <div className="prototype-property-row"><span className="reading-label">Priority</span>{panel === 'priority'
      ? <PriorityStrip state={state} set={set} close={() => setPanel(null)}/>
      : <Button type="button" variant="ghost" className="h-7 justify-start gap-2 px-2 text-xs" aria-label="Edit priority inline" onClick={() => setPanel('priority')}><Priority value={state.priority}/>{state.priority ?? 'Not set'}<Pencil className="size-3 text-muted-foreground"/></Button>}</div>
    <div className="prototype-property-row"><span className="reading-label">Size</span>{panel === 'size'
      ? <SizeStrip state={state} set={set} close={() => setPanel(null)}/>
      : <Button type="button" variant="ghost" className="h-7 justify-start gap-2 px-2 text-xs" aria-label="Edit size inline" onClick={() => setPanel('size')}>{state.size ?? 'Not set'}<Pencil className="size-3 text-muted-foreground"/></Button>}</div>
  </div>
}

export function VariantD({ state, set }: Props) {
  return <div className="prototype-direct">
    <div className="prototype-property-row"><span className="reading-label">Priority</span><PriorityStrip state={state} set={set}/></div>
    <div className="prototype-property-row"><span className="reading-label">Size</span><SizeStrip state={state} set={set}/></div>
  </div>
}

export function VariantE({ state, set, panel, setPanel }: Props) {
  return <Popover open={panel === 'both'} onOpenChange={open => setPanel(open ? 'both' : null)}>
    <PopoverTrigger asChild><Button type="button" variant="ghost" className="h-8 w-full justify-between gap-2 rounded-md bg-muted/70 px-2 text-xs" aria-label="Edit priority and size">
      <span className="inline-flex items-center gap-1.5"><Priority value={state.priority}/>{state.priority ?? 'No priority'}</span><span className="text-muted-foreground">·</span><span className="flex-1 text-left">Size {state.size ?? '—'}</span><SlidersHorizontal className="size-3.5 text-muted-foreground"/>
    </Button></PopoverTrigger>
    <PopoverContent className="w-64 p-3" align="end">
      <div className="mb-2 flex items-center justify-between"><span className="reading-label">Priority</span><Button type="button" variant="ghost" size="icon-xs" aria-label="Close assessment picker" onClick={() => setPanel(null)}><X/></Button></div>
      <PriorityMenu state={state} set={set} close={() => {}}/>
      <div className="mt-3 border-t pt-3"><span className="reading-label mb-2">Size</span><SizeStrip state={state} set={set}/></div>
    </PopoverContent>
  </Popover>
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
  const Component = { A: VariantA, B: VariantB, C: VariantC, D: VariantD, E: VariantE }[variant]
  const active = variants.find(v => v.key === variant)!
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
