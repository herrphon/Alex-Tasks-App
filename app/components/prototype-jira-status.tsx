// THROWAWAY: three compact Jira status treatments on Today, switchable via ?variant=A|B|C.
// Question: how little space can sync health occupy in the daily overview without hiding useful context?
import { useEffect, useState } from 'react'
import { ArrowLeft, ArrowRight, Check, ChevronDown, ExternalLink, TriangleAlert } from 'lucide-react'
import type { JiraConfig, JiraSnapshot } from '../jira'
import { Button } from './ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from './ui/dialog'
import { Choice } from './workspace-ui'

const variants = ['A', 'B', 'C'] as const
type Variant = typeof variants[number]
const names = { A: 'Inline status', B: 'Two-line readout', C: 'Status chip' }
const scenarios = ['Snapshot', 'Partial', 'Failed', 'Not synced', 'Disabled', 'Token required']
type Status = { label: string; healthy: boolean; attention: boolean; lastSuccess: string | null; error?: string }
type VariantProps = { status: Status; shortTime: string; fullTime: string }

function StatusIcon({ status }: { status: Status }) {
  return status.attention ? <TriangleAlert className="size-3.5 shrink-0 text-amber-700"/> : status.healthy ? <Check className="size-3.5 shrink-0 text-primary"/> : <span className="size-1.5 shrink-0 rounded-full bg-muted-foreground"/>
}

export function VariantA({ status, shortTime, fullTime }: VariantProps) {
  return <DialogTrigger asChild><Button variant="ghost" className="h-7 gap-1.5 px-1 text-[11px] font-normal" title={`Last complete sync: ${fullTime}. Inspect Jira sync.`}>
    <StatusIcon status={status}/><span className="font-medium">Jira</span><span className={status.attention ? 'text-amber-800' : 'text-muted-foreground'}>{status.label}</span><span className="text-muted-foreground">· {shortTime}</span><ChevronDown className="size-3"/>
  </Button></DialogTrigger>
}

export function VariantB({ status, shortTime, fullTime }: VariantProps) {
  return <div className="flex items-center gap-2.5"><div className="text-right text-[11px] leading-4">
    <div className="flex items-center justify-end gap-1.5"><StatusIcon status={status}/><strong className="font-medium">Jira · {status.label}</strong></div>
    <div className="text-[10px] text-muted-foreground" title={fullTime}>Last complete sync {shortTime}</div>
  </div><DialogTrigger asChild><Button variant="outline" size="icon-xs" aria-label="Inspect Jira sync"><ChevronDown className="size-3"/></Button></DialogTrigger></div>
}

export function VariantC({ status }: VariantProps) {
  return <DialogTrigger asChild><Button variant="outline" className="h-7 gap-1.5 rounded-full bg-card px-2.5 text-[11px] shadow-none" aria-label={`Jira ${status.label}. Inspect sync details`}>
    <StatusIcon status={status}/><span>Jira · {status.label}</span><ChevronDown className="size-3 text-muted-foreground"/>
  </Button></DialogTrigger>
}

function PrototypeSwitcher({ variant, change, scenario, setScenario, status }: { variant: Variant; change: (step: number) => void; scenario: string; setScenario: (value: string) => void; status: Status }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey || event.metaKey || event.ctrlKey || event.defaultPrevented || (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable], [role="dialog"], [role="combobox"], [role="listbox"]'))) return
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); change(event.key === 'ArrowLeft' ? -1 : 1) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [change])
  if (!import.meta.env.DEV) return null
  return <aside className="prototype-switcher" aria-label="Prototype controls">
    <div className="flex items-center justify-center gap-1">
      <Button variant="ghost" size="icon-sm" aria-label="Previous variant" onClick={() => change(-1)}><ArrowLeft/></Button>
      <div className="min-w-40 text-center"><span className="block text-[9px] uppercase tracking-widest opacity-60">Throwaway prototype</span><span className="text-xs" aria-live="polite">{variant} · {names[variant]}</span></div>
      <Button variant="ghost" size="icon-sm" aria-label="Next variant" onClick={() => change(1)}><ArrowRight/></Button>
    </div>
    <div className="flex items-center justify-center gap-2 border-t border-white/20 pt-2">
      <Choice label="Preview sync state" className="h-7 w-36 bg-background text-foreground" value={scenario} onValueChange={setScenario} options={scenarios}/>
      <details className="text-[10px]"><summary className="cursor-pointer">State</summary><pre className="prototype-state">{JSON.stringify({ variant, scenario, ...status }, null, 2)}</pre></details>
    </div>
  </aside>
}

export default function PrototypeJiraStatus({ config, snapshot }: { config?: JiraConfig; snapshot?: JiraSnapshot }) {
  const readVariant = (): Variant => { const value = new URLSearchParams(location.search).get('variant'); return variants.includes(value as Variant) ? value as Variant : 'A' }
  const [variant, setVariant] = useState(readVariant)
  const [scenario, setScenario] = useState('Snapshot')
  const [workflowPreview, setWorkflowPreview] = useState(false)
  useEffect(() => { const onPop = () => setVariant(readVariant()); window.addEventListener('popstate', onPop); return () => window.removeEventListener('popstate', onPop) }, [])
  const change = (step: number) => {
    const next = variants[(variants.indexOf(variant) + step + variants.length) % variants.length]
    const url = new URL(location.href); url.searchParams.set('variant', next); history.replaceState(null, '', url); setVariant(next)
  }
  const compatible = config?.base_url === snapshot?.base_url ? snapshot : undefined
  const state = scenario !== 'Snapshot' ? scenario : !config?.enabled ? 'Disabled' : !compatible ? 'Not synced' : { ready: 'Ready', partial: 'Partial', error: 'Failed', disabled: 'Disabled', not_configured: 'Token required' }[compatible.state]
  const status: Status = {
    label: state === 'Ready' ? 'Synced' : state === 'Partial' ? 'Partial sync' : state === 'Failed' ? 'Sync failed' : state,
    healthy: state === 'Ready', attention: ['Partial', 'Failed', 'Token required'].includes(state),
    lastSuccess: state === 'Not synced' ? null : compatible?.last_success_at ?? null,
    error: scenario === 'Snapshot' ? compatible?.error?.message : state === 'Failed' ? 'The latest sync failed. The previous successful snapshot is still available.' : state === 'Partial' ? 'Some tickets could not be fetched. The last complete sync is shown below.' : undefined,
  }
  const fullTime = status.lastSuccess ? new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(status.lastSuccess)) : 'Not yet'
  const shortTime = status.lastSuccess ? new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(status.lastSuccess)) : 'Not yet'
  const props = { status, shortTime, fullTime }
  return <section className="prototype-jira-slot" aria-label="Jira sync status">
    <Dialog>
      {variant === 'A' ? <VariantA {...props}/> : variant === 'B' ? <VariantB {...props}/> : <VariantC {...props}/>}
      <DialogContent className="sm:max-w-sm"><DialogHeader><DialogTitle>Jira sync</DialogTitle><DialogDescription>Read-only source context for your workspace.</DialogDescription></DialogHeader>
        <div className="flex items-center gap-2 text-sm"><StatusIcon status={status}/>{status.label}</div>
        <dl className="grid gap-1 text-xs"><dt className="text-muted-foreground">Last complete sync</dt><dd>{fullTime}</dd></dl>
        {status.error && <p className="text-xs text-amber-800">{status.error}</p>}
        {state === 'Token required' && <p className="text-xs text-muted-foreground">Configure the Jira token for the sync workflow.</p>}
        {state === 'Not synced' && <p className="text-xs text-muted-foreground">No sync snapshot is available yet.</p>}
        {state === 'Disabled' && <p className="text-xs text-muted-foreground">Jira synchronization is disabled.</p>}
        <p className="text-xs leading-relaxed text-muted-foreground">Scheduled sync runs about every 30 minutes. Refresh loads the latest saved snapshot.</p>
        <Button variant="outline" size="sm" onClick={() => setWorkflowPreview(true)}><ExternalLink/>Run / inspect sync</Button>
        {workflowPreview && <p role="status" className="text-xs text-muted-foreground">Prototype only: this would open the Jira sync workflow on GitHub.</p>}
      </DialogContent>
    </Dialog>
    <PrototypeSwitcher variant={variant} change={change} scenario={scenario} setScenario={setScenario} status={status}/>
  </section>
}
