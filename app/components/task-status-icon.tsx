import { Circle, CircleCheck, CircleDashed, Clock3, Inbox, type LucideIcon } from 'lucide-react'
import { type Status } from '../model'

const icons: Record<Status, LucideIcon> = { Inbox, Open: Circle, 'In Progress': CircleDashed, Waiting: Clock3, Done: CircleCheck }

export function TaskStatusIcon({ status, className = 'size-4' }: { status: Status; className?: string }) {
  const Icon = icons[status]
  return <Icon className={className} aria-hidden="true"/>
}
