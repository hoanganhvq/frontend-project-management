import { useRef, useState } from 'react'
import type { AiScheduleTaskPreview } from '../../api/models'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import './PrerequisitePicker.css'

type Props = { id: string; tasks: AiScheduleTaskPreview[]; taskIndex: number; value: string[]; disabled?: boolean; onChange: (value: string[]) => void }

export function PrerequisitePicker({ id, tasks, taskIndex, value, disabled, onChange }: Props) {
  const [query, setQuery] = useState('')
  const [adding, setAdding] = useState(false)
  const root = useRef<HTMLFieldSetElement>(null)
  const parents = new Set(tasks.map(task => task.parentTitle).filter(Boolean))
  const selected = Array.from(new Set(value))
  const candidates = Array.from(new Set(tasks.filter((task, index) => index !== taskIndex && task.title !== tasks[taskIndex]?.title && !parents.has(task.title) && !!task.title.trim()).map(task => task.title)))
  const matches = candidates.filter(title => title.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))
  function remove(title?: string) {
    onChange(title === undefined ? [] : value.filter(item => item !== title))
    requestAnimationFrame(() => root.current?.focus())
  }
  function note(title: string) {
    if (!tasks.some(task => task.title === title)) return 'Missing task'
    if (title === tasks[taskIndex]?.title) return 'Cannot depend on itself'
    if (parents.has(title)) return 'Summary — select executable work'
    if (value.filter(item => item === title).length > 1) return 'Duplicate reference'
    return ''
  }
  return <fieldset id={id} ref={root} tabIndex={-1} className="prerequisite-picker" disabled={disabled} aria-describedby={`${id}-hint`}>
    <legend>Prerequisites</legend>
    <p id={`${id}-hint`} className="prerequisite-picker-hint">Choose the work that must finish first. Click × to remove one, or Remove all to clear the selection.</p>
    {selected.length ? <ul className="prerequisite-picker-selected" aria-label="Selected prerequisites">{selected.map(title => <li key={title} className={note(title) ? 'prerequisite-picker-item prerequisite-picker-item--invalid' : 'prerequisite-picker-item'}><span>{title || 'Empty reference'}{note(title) && <small>{note(title)}</small>}</span><button type="button" disabled={disabled} aria-label={`Remove prerequisite ${title || 'empty reference'}`} onClick={() => remove(title)}>×</button></li>)}</ul> : <p className="prerequisite-picker-empty" role="status">No prerequisites</p>}
    <div className="prerequisite-picker-actions"><div className="prerequisite-picker-add"><Button size="sm" disabled={disabled} aria-expanded={adding} aria-controls={`${id}-options`} onClick={() => setAdding(!adding)}>Add prerequisite</Button><div id={`${id}-options`} className="prerequisite-picker-options" hidden={!adding}><Input id={`${id}-search`} label="Search prerequisites" type="search" value={query} disabled={disabled} onChange={event => setQuery(event.target.value)} /><div className="prerequisite-picker-choices">{matches.map(title => <label key={title}><input type="checkbox" checked={value.includes(title)} disabled={disabled} onChange={event => onChange(event.target.checked ? [...value, title] : value.filter(item => item !== title))} /><span>{title}</span></label>)}{!matches.length && <p>{candidates.length ? 'No matching tasks.' : 'No other executable tasks are available.'}</p>}</div></div></div><Button size="sm" disabled={disabled || value.length === 0} onClick={() => remove()}>Remove all</Button></div>
  </fieldset>
}
