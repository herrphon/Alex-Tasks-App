import { ArrowDown, ArrowUp, ChevronsUp, Equal } from 'lucide-react'
import { priorities, taskSizes, type Meta } from '../model'
import { Button } from './ui/button'
import { Badge } from './ui/badge'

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
  return <div className="col-span-full grid gap-4">
    <fieldset disabled={disabled}>
      <legend className="reading-label mb-2">Priority</legend>
      <div className="grid grid-cols-5 gap-1">
        {(['Not set', ...priorities] as const).map(value => <Button key={value} type="button" variant={meta.priority === (value === 'Not set' ? undefined : value) ? 'secondary' : 'ghost'}
          className="h-auto min-h-14 min-w-0 flex-col gap-1 px-0.5 py-2 text-[10px]" aria-label={`Priority: ${value}`} aria-pressed={meta.priority === (value === 'Not set' ? undefined : value)}
          onClick={() => update({ priority: value === 'Not set' ? undefined : value })}>
          {value === 'Not set' ? <span className="flex size-4 items-center justify-center text-muted-foreground" aria-hidden="true">—</span> : <PriorityIcon priority={value}/>}{value}
        </Button>)}
      </div>
    </fieldset>
    <fieldset disabled={disabled}>
      <legend className="reading-label mb-2">Size</legend>
      <div className="grid grid-cols-5 gap-1">
        {(['Not set', ...taskSizes] as const).map(value => <Button key={value} type="button" variant={meta.size === (value === 'Not set' ? undefined : value) ? 'secondary' : 'ghost'}
          className="min-w-0 px-0.5 text-[11px]" aria-label={`Size: ${value}`} aria-pressed={meta.size === (value === 'Not set' ? undefined : value)}
          onClick={() => update({ size: value === 'Not set' ? undefined : value })}>{value}</Button>)}
      </div>
      <p className="mt-1.5 text-[10px] text-muted-foreground">Your effort · excluding waiting time</p>
    </fieldset>
  </div>
}
