import { useId, useState } from 'react'
import { ArrowDown, ArrowUp, Check, ChevronsUp, Equal, Minus } from 'lucide-react'
import { priorities, taskSizes, type Meta } from '../model'
import { Button } from './ui/button'
import { Badge } from './ui/badge'
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover'

const priorityPresentation = {
  Low: { icon: ArrowDown, color: 'text-muted-foreground' },
  Medium: { icon: Equal, color: 'text-blue-600' },
  High: { icon: ArrowUp, color: 'text-orange-600' },
  Critical: { icon: ChevronsUp, color: 'text-red-600' },
}

function PriorityIcon({ priority }: { priority: NonNullable<Meta['priority']> }) {
  const { icon: Icon, color } = priorityPresentation[priority]
  return <Icon className={`size-4 shrink-0 ${color}`} aria-hidden="true"/>
}

export function assessmentLabel(meta: Meta) {
  if (meta.kind !== 'task') return undefined
  return [meta.priority && `Priority: ${meta.priority}`, meta.size && `Size: ${meta.size} · personal effort, excluding waiting`].filter(Boolean).join(' · ') || undefined
}

/** Read-only overview signals. Task metadata retained on notes stays hidden. */
export function TaskAssessment({ meta }: { meta: Meta }) {
  if (meta.kind !== 'task' || !meta.priority && !meta.size) return null
  return <span className="task-assessment inline-flex shrink-0 items-center gap-1.5">
    {meta.priority && <span role="img" aria-label={`Priority: ${meta.priority}`} title={`Priority: ${meta.priority}`}><PriorityIcon priority={meta.priority}/></span>}
    {meta.size && <Badge variant="secondary" className="px-1.5 py-0 text-[10px]" role="img" title={`Size: ${meta.size} · personal effort, excluding waiting`} aria-label={`Size: ${meta.size}`}>{meta.size}</Badge>}
  </span>
}

export function TaskAssessmentFields({ meta, update, disabled }: {
  meta: Meta; update: (patch: Partial<Meta>) => void; disabled: boolean
}) {
  const [picker, setPicker] = useState<'priority' | 'size' | null>(null)
  const priorityHeading = useId()
  const sizeHeading = useId()
  return <div className="task-assessment-fields col-span-full grid grid-cols-2 gap-8">
    <div className="flex min-w-0 items-center justify-between gap-2">
      <span className="text-[11px] text-muted-foreground">Prio:</span>
      <Popover open={picker === 'priority' && !disabled} onOpenChange={open => setPicker(current => open ? 'priority' : current === 'priority' ? null : current)}>
        <PopoverTrigger asChild><Button type="button" variant="outline" size="icon-sm" disabled={disabled}
          className="size-7 rounded-md border-input bg-card p-0 shadow-none" aria-label={`Edit priority: ${meta.priority ?? 'Not set'}`} title={`Priority: ${meta.priority ?? 'Not set'}`}>
          {meta.priority ? <PriorityIcon priority={meta.priority}/> : <Minus className="size-3.5 text-muted-foreground" aria-hidden="true"/>}
        </Button></PopoverTrigger>
        <PopoverContent className="w-44 p-2" aria-labelledby={priorityHeading} onKeyDown={event => event.stopPropagation()}>
          <h3 id={priorityHeading} className="px-2 py-1 text-xs font-semibold">Priority</h3>
          <div className="grid gap-1">{(['Not set', ...priorities] as const).map(label => {
            const value = label === 'Not set' ? undefined : label
            return <Button key={label} type="button" variant="ghost" className="h-8 justify-start px-2 text-xs" aria-label={`Priority: ${label}`} aria-pressed={meta.priority === value}
              onClick={() => { update({ priority: value }); setPicker(null) }}>
              {value ? <PriorityIcon priority={value}/> : <Minus className="size-4 text-muted-foreground" aria-hidden="true"/>}<span className="flex-1 text-left">{label}</span>{meta.priority === value && <Check className="size-3" aria-hidden="true"/>}
            </Button>
          })}</div>
        </PopoverContent>
      </Popover>
    </div>
    <div className="flex min-w-0 items-center justify-between gap-2">
      <span className="text-[11px] text-muted-foreground">Size:</span>
      <Popover open={picker === 'size' && !disabled} onOpenChange={open => setPicker(current => open ? 'size' : current === 'size' ? null : current)}>
        <PopoverTrigger asChild><Button type="button" variant="outline" size="icon-sm" disabled={disabled}
          className="size-7 rounded-md border-input bg-card p-0 text-xs shadow-none" aria-label={`Edit size: ${meta.size ?? 'Not set'}`} title={`Size: ${meta.size ?? 'Not set'}`}>
          {meta.size ?? '—'}
        </Button></PopoverTrigger>
        <PopoverContent className="w-64 p-3" aria-labelledby={sizeHeading} onKeyDown={event => event.stopPropagation()}>
          <h3 id={sizeHeading} className="mb-2 text-xs font-semibold">Size</h3>
          <div className="grid grid-cols-5 gap-1">{(['Not set', ...taskSizes] as const).map(label => {
            const value = label === 'Not set' ? undefined : label
            return <Button key={label} type="button" variant={meta.size === value ? 'secondary' : 'ghost'} className="h-8 min-w-0 px-0 text-[11px]" aria-label={`Size: ${label}`} aria-pressed={meta.size === value}
              onClick={() => { update({ size: value }); setPicker(null) }}>{label}</Button>
          })}</div>
        </PopoverContent>
      </Popover>
    </div>
  </div>
}
