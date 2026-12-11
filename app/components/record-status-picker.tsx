import { useId, type Ref } from 'react'
import { ArrowDown } from 'lucide-react'
import { type RecordStatus } from '../model'
import { Button } from './ui/button'
import { TaskStatusIcon } from './task-status-icon'

export function RecordStatusPicker<T extends RecordStatus>({ id, ref, status, options, onChange, disabled, label }: {
  id: string
  ref?: Ref<HTMLElement>
  status: T
  options: readonly T[]
  onChange: (status: T) => void
  disabled: boolean
  label: string
}) {
  const labelId = useId()
  return <section id={id} ref={ref} className="task-status-picker" aria-labelledby={labelId}>
    <h2 id={labelId} className="task-status-heading">{label}</h2>
    <div className="task-status-track" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }} role="group" aria-labelledby={labelId}>
      {options.map(value => <Button key={value} type="button" variant="ghost"
        className="task-status-option relative z-10 flex h-auto min-w-0 flex-col justify-start gap-2.5 rounded-2xl p-0 whitespace-normal hover:bg-transparent"
        data-task-status={value} aria-label={value} aria-pressed={status === value} disabled={disabled} onClick={() => onChange(value)}>
        <span className="task-status-icon"><TaskStatusIcon status={value}/></span>
        <span className="task-status-label">{value === 'In Progress' ? <>In<br/>Progress</> : value}</span>
      </Button>)}
    </div>
  </section>
}

export function MobileRecordStatus({ status, disabled, targetId, onChangeRequested, label }: {
  status: RecordStatus
  disabled: boolean
  targetId: string
  onChangeRequested: () => void
  label: string
}) {
  return <Button type="button" variant="ghost"
    className="task-status-summary hidden h-11 shrink-0 justify-start gap-2.5 rounded-none border-b px-[18px] py-2.5 hover:bg-[var(--status-fill)] hover:text-[var(--status-color)] max-[760px]:flex"
    data-task-status={status} aria-label={`${label}: ${status}. Change status`} aria-controls={targetId}
    disabled={disabled} onClick={onChangeRequested}>
    <TaskStatusIcon status={status}/><span>Status</span><strong aria-live="polite">{status}</strong><small>Change</small><ArrowDown className="size-3.5" aria-hidden="true"/>
  </Button>
}
