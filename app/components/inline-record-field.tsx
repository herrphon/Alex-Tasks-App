import { useId, useRef, useState, type ReactNode, type Ref } from 'react'
import { Pencil } from 'lucide-react'
import { Input } from './ui/input'
import { Textarea } from './ui/textarea'

/** Editing updates the editor's recoverable draft; only the editor's Save persists it. */
export function InlineRecordField({ label, value, onChange, children, multiline = false, markdown = false, initiallyEditing = false, type = 'text', maxLength, inputRef, inputClassName = '' }: {
  label: string; value: string; onChange: (value: string) => void; children: ReactNode;
  multiline?: boolean; markdown?: boolean; initiallyEditing?: boolean; type?: string; maxLength?: number; inputRef?: Ref<HTMLTextAreaElement>; inputClassName?: string
}) {
  const [editing, setEditing] = useState(initiallyEditing)
  const before = useRef(value)
  const preview = useRef<HTMLDivElement>(null)
  const hintId = useId()
  const begin = () => { before.current = value; setEditing(true) }
  const finish = (restoreFocus = false) => {
    setEditing(false)
    if (restoreFocus) requestAnimationFrame(() => preview.current?.focus())
  }
  return <div className={`record-inline ${markdown ? 'record-inline-markdown' : ''}`} onBlur={event => {
    if (editing && !event.currentTarget.contains(event.relatedTarget)) finish()
  }} onKeyDown={event => {
    if (!editing) return
    if (event.key === 'Escape') {
      event.preventDefault(); event.stopPropagation(); onChange(before.current); finish(true)
    } else if (event.key === 'Enter' && !event.nativeEvent.isComposing && (!multiline || event.ctrlKey || event.metaKey)) {
      event.preventDefault(); event.stopPropagation(); finish(true)
    }
  }}>
    {editing ? <>
      {multiline ? <Textarea ref={inputRef} autoFocus aria-label={label} aria-describedby={hintId} value={value} maxLength={maxLength} rows={markdown ? 14 : 2}
        className={`${markdown ? 'font-mono text-sm' : ''} ${inputClassName}`} onChange={event => onChange(event.target.value)}/>
        : <Input autoFocus aria-label={label} aria-describedby={hintId} type={type} value={value} maxLength={maxLength} onChange={event => onChange(event.target.value)}/>}
      <span id={hintId} className="sr-only">Click outside to preview. Escape cancels this edit. {multiline ? 'Control or Command and Enter finishes editing.' : 'Enter finishes editing.'}</span>
    </> : <div ref={preview} className="record-field-preview" role="button" tabIndex={0} aria-label={`Edit ${label}`} onClick={event => {
      if (!(event.target as HTMLElement).closest('a')) begin()
    }} onKeyDown={event => {
      if (event.target === event.currentTarget && ['Enter', ' '].includes(event.key)) { event.preventDefault(); begin() }
    }}>{children}<Pencil className="record-edit-icon" size={13} aria-hidden="true"/></div>}
  </div>
}
