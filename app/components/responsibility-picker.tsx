import { useId } from 'react'
import { Clock3, Eye, Play } from 'lucide-react'
import type { Meta } from '../model'
import { Button } from './ui/button'

const options = [
  { value: 'Do', icon: Play },
  { value: 'Follow up', icon: Clock3 },
  { value: 'Observe', icon: Eye },
] as const

export function ResponsibilityPicker({ value, onChange, disabled }: {
  value: Meta['responsibility']
  onChange: (value: Meta['responsibility']) => void
  disabled: boolean
}) {
  const labelId = useId()
  return <section className="task-status-picker" aria-labelledby={labelId}>
    <h2 id={labelId} className="task-status-heading">Responsibility</h2>
    <div className="task-status-track responsibility-track" role="group" aria-labelledby={labelId}>
      {options.map(({ value: option, icon: Icon }) => <Button key={option} type="button" variant="ghost"
        className="task-status-option relative z-10 flex h-auto min-w-0 flex-col justify-start gap-2.5 rounded-2xl p-0 whitespace-normal hover:bg-transparent"
        data-responsibility={option} aria-label={option} aria-pressed={value === option} disabled={disabled} onClick={() => onChange(option)}>
        <span className="task-status-icon"><Icon className="size-4" aria-hidden="true"/></span>
        <span className="task-status-label">{option}</span>
      </Button>)}
    </div>
  </section>
}
