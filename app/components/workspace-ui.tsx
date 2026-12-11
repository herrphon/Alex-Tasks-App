import { cloneElement, useId, type ReactElement, type ReactNode } from 'react'
import { Alert, AlertDescription } from './ui/alert'
import { Badge } from './ui/badge'
import { Card, CardHeader } from './ui/card'
import { Label } from './ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select'
import { cn } from '@/lib/utils'
import { noteStatuses, statuses, type RecordStatus } from '../model'
import { TaskStatusIcon } from './task-status-icon'

export function Field({ label, children }: { label: string; children: ReactElement<{ id?: string }> }) {
  const generated = useId()
  const id = children.props.id || generated
  return <div className="grid gap-2"><Label htmlFor={id}>{label}</Label>{cloneElement(children, { id })}</div>
}

export function Choice({ value, onValueChange, options, label, id, className }: {
  value: string; onValueChange: (value: string) => void; options: readonly (string | { value: string; label: string })[];
  label: string; id?: string; className?: string
}) {
  return <Select value={value} onValueChange={onValueChange}>
    <SelectTrigger id={id} aria-label={label} className={cn('bg-card', className ? 'w-auto' : 'w-full', className)}><SelectValue /></SelectTrigger>
    <SelectContent position="popper" align="start">{options.map(option => {
      const item = typeof option === 'string' ? { value: option, label: option } : option
      return <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>
    })}</SelectContent>
  </Select>
}

export function StatusBadge({ status }: { status: string }) {
  if ([...statuses, ...noteStatuses].includes(status as RecordStatus)) return <span data-task-status={status} className="inline-flex shrink-0 items-center gap-1.5 text-[11px] font-medium text-[var(--status-color)]"><TaskStatusIcon status={status as RecordStatus} className="size-3.5 shrink-0"/>{status}</span>
  return <Badge variant="outline" className={cn('shrink-0 text-[11px] font-medium', {
    'border-emerald-200 bg-emerald-50 text-emerald-800': status === 'Active',
  })}>{status}</Badge>
}

export function Notice({ children, destructive = false, className }: { children: ReactNode; destructive?: boolean; className?: string }) {
  return <Alert variant={destructive ? 'destructive' : 'default'} role={destructive ? 'alert' : 'status'} className={cn('mb-4', className)}><AlertDescription>{children}</AlertDescription></Alert>
}

export function Section({ title, icon, count, hint, children }: { title: string; icon: ReactNode; count: number; hint?: string; children: ReactNode }) {
  const id = useId()
  return <Card className="gap-0 overflow-hidden py-0" role="region" aria-labelledby={id}>
    <CardHeader className="flex flex-row items-center justify-between gap-3 border-b px-5 py-4">
      <div className="flex items-center gap-2.5"><span className="text-primary">{icon}</span><h2 id={id} className="text-sm font-semibold">{title}</h2><Badge variant="secondary" className="px-1.5 text-xs">{count}</Badge></div>
      {hint && <span className="text-right text-[11px] text-muted-foreground">{hint}</span>}
    </CardHeader>{children}
  </Card>
}
