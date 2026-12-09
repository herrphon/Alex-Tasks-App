import { useId, type Ref } from 'react'
import { ArrowDown, Check, Circle, CircleDot, Inbox, Pause, type LucideIcon } from 'lucide-react'
import { statuses, type Status } from '../model'
import { Button } from './ui/button'

const icons: Record<Status, LucideIcon> = { Inbox, Open: Circle, 'In Progress': CircleDot, Waiting: Pause, Done: Check }

function StatusIcon({ status }: { status: Status }) {
  const Icon = icons[status]
  return <Icon className="size-4" aria-hidden="true"/>
}

export function RecordStatusPicker({ id, ref, status, onChange, disabled, label }: {
  id: string
  ref?: Ref<HTMLElement>
  status: Status
  onChange: (status: Status) => void
  disabled: boolean
  label: string
}) {
  const labelId = useId()
  return <section id={id} ref={ref} className="task-status-picker" aria-labelledby={labelId}>
    <h2 id={labelId} className="task-status-heading">{label}</h2>
    <div className="task-status-track" role="group" aria-labelledby={labelId}>
      {statuses.map(value => <Button key={value} type="button" variant="ghost"
        className="task-status-option relative z-10 flex h-auto min-w-0 flex-col justify-start gap-2.5 rounded-2xl p-0 whitespace-normal hover:bg-transparent"
        data-task-status={value} aria-label={value} aria-pressed={status === value} disabled={disabled} onClick={() => onChange(value)}>
        <span className="task-status-icon"><StatusIcon status={value}/></span>
        <span className="task-status-label">{value === 'In Progress' ? <>In<br/>Progress</> : value}</span>
      </Button>)}
    </div>
  </section>
}

export function MobileRecordStatus({ status, disabled, targetId, onChangeRequested, label }: {
  status: Status
  disabled: boolean
  targetId: string
  onChangeRequested: () => void
  label: string
}) {
  return <Button type="button" variant="ghost"
    className="task-status-summary hidden h-11 shrink-0 justify-start gap-2.5 rounded-none border-b px-[18px] py-2.5 hover:bg-[var(--status-fill)] hover:text-[var(--status-color)] max-[760px]:flex"
    data-task-status={status} aria-label={`${label}: ${status}. Change status`} aria-controls={targetId}
    disabled={disabled} onClick={onChangeRequested}>
    <StatusIcon status={status}/><span>Status</span><strong aria-live="polite">{status}</strong><small>Change</small><ArrowDown className="size-3.5" aria-hidden="true"/>
  </Button>
}
