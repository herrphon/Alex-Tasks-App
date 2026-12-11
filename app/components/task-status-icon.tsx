import { Archive, Circle, CircleCheck, CircleDashed, Clock3, FileCheck2, FilePenLine, Inbox, type LucideIcon } from 'lucide-react'
import { type RecordStatus } from '../model'

const icons: Record<RecordStatus, LucideIcon> = { Inbox, Open: Circle, 'In Progress': CircleDashed, Waiting: Clock3, Done: CircleCheck, Draft: FilePenLine, Filed: FileCheck2, Archived: Archive }

export function TaskStatusIcon({ status, className = 'size-4' }: { status: RecordStatus; className?: string }) {
  const Icon = icons[status]
  return <Icon className={className} aria-hidden="true"/>
}
