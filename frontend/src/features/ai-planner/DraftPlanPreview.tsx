import { useId, useState } from 'react'
import type { AiScheduleMember, AiScheduleTaskPreview, ScheduleValidationReport } from '../../api/models'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { TASK_PHASES, taskPhaseLabel, type TaskPhase } from '../../types/domain'
import { DAY, dateLabel, issuesForTask, memberNames, previewSections, spanLabel, taskDuration, timelineBounds, validRange, type DraftData, type PreviewRow } from './draftPreviewModel'
import { downloadDraftChart, openDraftReport } from './draftPreviewExport'
import './DraftPlanPreview.css'
import { PrerequisitePicker } from './PrerequisitePicker'

type Props = { data: DraftData; members: AiScheduleMember[]; validation?: ScheduleValidationReport | null; unsaved: boolean; disabled: boolean; saveError?: string; onPatchTask: (index: number, patch: Partial<AiScheduleTaskPreview>) => void; onSave: () => Promise<void>; onRecalculate: () => void }
export function DraftPlanPreview({ data, members, validation, unsaved, disabled, saveError, onPatchTask, onSave, onRecalculate }: Props) {
  const id = useId(), [view, setView] = useState<'phases' | 'gantt'>('phases')
  const [openPhases, setOpenPhases] = useState<Set<string>>(new Set())
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null)
  const [scale, setScale] = useState('week'), [detail, setDetail] = useState<'all' | 'overview'>('all')
  const [exporting, setExporting] = useState(false), [exportError, setExportError] = useState('')
  const sections = previewSections(data), bounds = timelineBounds(sections)
  const tasks = data.tasks ?? [], selected = selectedIndex !== null ? tasks[selectedIndex] : undefined
  const isSummary = selected ? tasks.some(t => t.parentTitle === selected.title) : false
  const executable = sections.filter(s => s.key !== 'SUMMARY').reduce((n, s) => n + s.rows.length, 0)
  const summaries = tasks.length - executable
  const blockers = validation?.issues.filter(i => i.blocksApproval).length ?? 0
  const warnings = validation?.issues.filter(i => !i.blocksApproval && i.severity === 'WARNING').length ?? 0
  const selectedIssues = selectedIndex === null ? [] : issuesForTask(validation, selectedIndex)
  const selectTask = (index: number) => setSelectedIndex(index)
  const patch = (value: Partial<AiScheduleTaskPreview>) => { if (selectedIndex !== null) onPatchTask(selectedIndex, value) }
  const group = data.newGroups?.find(g => g.tempId === selected?.groupTempId)
  const groupMembers = members.filter(m => group?.memberIds?.includes(m.id) || selected?.assigneeIds?.includes(m.id))
  const unknownMemberIds = selected?.assigneeIds?.filter(memberId => !members.some(m => m.id === memberId)) ?? []
  function togglePhase(key: string) { setOpenPhases(current => { const next = new Set(current); if (next.has(key)) next.delete(key); else next.add(key); return next }) }
  function issueBadge(row: PreviewRow) {
    const issues = issuesForTask(validation, row.index), errors = issues.filter(i => i.blocksApproval).length
    return errors ? <span className="draft-preview-badge draft-preview-badge--error">{errors} blocker{errors > 1 ? 's' : ''}</span> : issues.length ? <span className="draft-preview-badge draft-preview-badge--warning">Review</span> : null
  }
  async function exportChart(format: 'svg' | 'png') {
    setExportError(''); setExporting(true)
    try { await downloadDraftChart(data, detail, format, unsaved) } catch (error) { setExportError(error instanceof Error ? error.message : 'Export failed. Please retry.') } finally { setExporting(false) }
  }
  const trackWidth = Math.max(760, Math.min(24000, bounds.days * (scale === 'day' ? 24 : scale === 'week' ? 10 : 4)))
  const tickCount = Math.min(12, Math.max(1, bounds.days), Math.max(2, Math.floor((trackWidth - 100) / 140)))
  const ticks = bounds.start === null ? [] : Array.from({ length: tickCount }, (_, i) => Math.round(i * (bounds.days - 1) / Math.max(1, tickCount - 1)))
  function bar(start: number | null, end: number | null, color: string, summary = false) {
    return start !== null && end !== null && bounds.start !== null ? <span className={`draft-gantt-bar${summary ? ' draft-gantt-bar--summary' : ''}`} style={{ left: `${(start - bounds.start) / DAY / bounds.days * 100}%`, width: `${Math.max(.15, (end - start + DAY) / DAY / bounds.days * 100)}%`, background: color }} /> : <span className="draft-gantt-missing">No valid dates</span>
  }
  return <section className="draft-plan-preview" aria-label="Draft plan preview">
    <div className="draft-preview-heading"><div><span className="draft-preview-eyebrow">Before approval</span><h3>Plan preview</h3><p>Review phase scope, task details and the proposed schedule.</p></div><span className="draft-preview-badge">Draft · not approved</span></div>
    <div className="draft-preview-metrics"><div><strong>{executable}</strong><span>executable tasks</span></div><div><strong>{summaries}</strong><span>summary groups</span></div><div><strong>{sections.filter(s => TASK_PHASES.includes(s.key as TaskPhase) && s.rows.length).length} / 5</strong><span>phases populated</span></div><div><strong>{blockers} / {warnings}</strong><span>blockers / warnings{unsaved ? ' · last saved' : ''}</span></div></div>
    <p className="draft-preview-note" role="status">{unsaved ? 'Showing unsaved edits. Save the draft to refresh validation; changing duration does not recalculate dates automatically.' : 'Click any task to review or edit it. Summary spans are not additional work effort.'}</p>
    <div className="draft-preview-toolbar"><div role="tablist" aria-label="Plan preview views">{(['phases', 'gantt'] as const).map(tab => <button type="button" role="tab" key={tab} id={`${id}-${tab}`} aria-controls={`${id}-panel`} aria-selected={view === tab} tabIndex={view === tab ? 0 : -1} onKeyDown={event => { if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) { event.preventDefault(); const next = event.key === 'Home' ? 'phases' : event.key === 'End' ? 'gantt' : view === 'phases' ? 'gantt' : 'phases'; setView(next); document.getElementById(`${id}-${next}`)?.focus() } }} onClick={() => setView(tab)}>{tab === 'phases' ? 'By phase' : 'Gantt'}</button>)}</div><div className="draft-preview-expand"><Button size="sm" onClick={() => setOpenPhases(new Set(sections.map(s => s.key)))}>Expand all</Button><Button size="sm" onClick={() => setOpenPhases(new Set())}>Collapse all</Button></div></div>
    <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${view}`}>
      {view === 'phases' ? <div className="draft-preview-phases" role="region" aria-label="Waterfall phases">{sections.map((section, i) => <div className="draft-preview-phase" key={section.key}>
        <button className="draft-preview-phase-toggle" type="button" aria-expanded={openPhases.has(section.key)} aria-controls={`${id}-phase-${section.key}`} onClick={() => togglePhase(section.key)}><span className="draft-preview-phase-number" style={{ color: section.color }}>{i < 5 ? String(i + 1).padStart(2, '0') : '·'}</span><span className="draft-preview-phase-name"><strong>{section.label}</strong><small>{spanLabel(section.start, section.end)}</small></span><span>{section.rows.length} {section.key === 'SUMMARY' ? 'summaries' : 'tasks'}</span><span aria-hidden="true">{openPhases.has(section.key) ? '−' : '+'}</span></button>
        <div id={`${id}-phase-${section.key}`} hidden={!openPhases.has(section.key)}>{section.key === 'SUMMARY' && <p className="draft-preview-note">Containers roll up their child tasks. Their spans include waiting and are not extra execution effort.</p>}{section.rows.length ? section.rows.map(row => <button type="button" className="draft-preview-task" key={row.index} onClick={() => selectTask(row.index)}><span className="draft-preview-task-name"><strong>{row.task.title || 'Untitled task'}</strong><small>{row.task.deliverable || (row.summary ? 'Summary container' : 'Deliverable not provided')}</small>{row.task.parentTitle && <small>Under {row.task.parentTitle}</small>}</span><span className="draft-preview-task-dates">{spanLabel(validRange(row.task)?.start ?? null, validRange(row.task)?.end ?? null)}<small>{row.summary ? 'Summary span' : `${taskDuration(row.task) ?? '—'} calendar days`}</small></span><span className="draft-preview-task-owner">{memberNames(row.task.assigneeIds, members)}</span>{issueBadge(row)}<span className="draft-preview-open-label">View / edit →</span></button>) : <p className="draft-preview-note">No executable tasks in this phase. Review the plan before approval.</p>}</div>
      </div>)}</div> : <>
        <div className="draft-gantt-controls"><Select id={`${id}-zoom`} label="Timeline scale" value={scale} options={[{ value: 'day', label: 'Days' }, { value: 'week', label: 'Weeks' }, { value: 'month', label: 'Months' }]} onChange={e => setScale(e.target.value)} /><p>Expand a phase to see its tasks. Click a task row or bar for details.</p></div>
        <div className="draft-gantt-scroll" tabIndex={0} role="region" aria-label="Draft Gantt timeline"><div className="draft-gantt-grid" style={{ width: trackWidth + 280 }}>
          <div className="draft-gantt-axis"><strong>Phase / task</strong><div>{ticks.map((day, i) => <span key={i} style={{ left: `${day / Math.max(1, bounds.days) * 100}%` }}>{dateLabel(bounds.start! + day * DAY)}</span>)}</div></div>
          {sections.map(section => <div key={section.key}><button type="button" className="draft-gantt-row draft-gantt-row--phase" aria-expanded={openPhases.has(section.key)} onClick={() => togglePhase(section.key)}><span>{openPhases.has(section.key) ? '−' : '+'} {section.label} · {section.rows.length}</span><span className="draft-gantt-track">{bar(section.start, section.end, section.color, true)}</span></button>{openPhases.has(section.key) && section.rows.map(row => { const range = validRange(row.task); return <button type="button" key={row.index} className="draft-gantt-row" onClick={() => selectTask(row.index)} aria-label={`Review ${row.task.title || 'untitled task'}`}><span><strong>{row.task.title || 'Untitled task'}</strong>{issueBadge(row)}<small>{spanLabel(range?.start ?? null, range?.end ?? null)}</small></span><span className="draft-gantt-track">{bar(range?.start ?? null, range?.end ?? null, section.color, row.summary)}</span></button> })}</div>)}
        </div></div><p className="draft-preview-note">Read only timeline. Edit a task's duration or prerequisites in its details, then use Recalculate dates in the editor. Tasks with invalid dates remain listed.</p>
      </>}
    </div>
    <div className="draft-preview-export"><div><strong>Take the draft into review</strong><p>The printable report includes every phase and task, regardless of collapsed sections.</p></div><Button disabled={exporting} onClick={() => { setExportError(''); try { openDraftReport(data, members, validation, unsaved) } catch (error) { setExportError(error instanceof Error ? error.message : 'Could not open report.') } }}>Print / Save PDF</Button><Select id={`${id}-export-detail`} label="Diagram detail" value={detail} onChange={e => setDetail(e.target.value as 'all' | 'overview')} options={[{ value: 'all', label: 'All phases and tasks' }, { value: 'overview', label: 'Phase overview' }]} /><Button size="sm" disabled={exporting} onClick={() => void exportChart('svg')}>Download SVG</Button><Button size="sm" disabled={exporting} onClick={() => void exportChart('png')}>{exporting ? 'Exporting…' : 'Download PNG'}</Button></div>
    {exportError && <p role="alert" className="draft-preview-export-error">{exportError}</p>}
    <Dialog open={!!selected} className="draft-task-dialog" title={selected?.title || 'Task details'} description="Edits update the current draft. Close this panel to keep reviewing; use Save draft to persist changes." onClose={() => setSelectedIndex(null)} actions={<><Button onClick={() => setSelectedIndex(null)}>Done</Button><Button disabled={disabled} onClick={onRecalculate}>Recalculate plan dates</Button><Button variant="primary" disabled={disabled} onClick={() => void onSave()}>Save draft</Button></>}>
      {selected && <div className="draft-task-fields">
        {saveError && <p role="alert" className="draft-preview-export-error">{saveError}</p>}
        <p role="status" className="draft-preview-note">{unsaved ? 'Unsaved edits — save the draft to validate and persist changes.' : 'Current values match the saved draft.'}</p>
        {!!selectedIssues.length && <div className="draft-task-issues"><strong>{unsaved ? 'Validation of the last saved task' : 'Task validation'}</strong><ul>{selectedIssues.map((issue, i) => <li key={i}><strong>{issue.blocksApproval ? 'Blocker' : 'Warning'}:</strong> {issue.message}</li>)}</ul></div>}
        <Input id={`${id}-task-title`} label="Task title" value={selected.title} disabled={disabled} onChange={e => patch({ title: e.target.value })} maxLength={255} />
        {isSummary ? <p className="draft-preview-note">Summary container. Its dates cover child tasks; its span is not execution effort.</p> : <Select id={`${id}-task-phase`} label="Phase" value={selected.phase ?? ''} disabled={disabled} onChange={e => patch({ phase: (e.target.value || null) as TaskPhase | null })} options={[{ value: '', label: 'Choose a phase' }, ...TASK_PHASES.map(phase => ({ value: phase, label: taskPhaseLabel(phase) })), ...(selected.phase && !TASK_PHASES.includes(selected.phase) ? [{ value: selected.phase, label: `${selected.phase} (invalid)` }] : [])]} />}
        <label htmlFor={`${id}-task-description`}>Description<textarea id={`${id}-task-description`} rows={4} value={selected.description ?? ''} disabled={disabled} onChange={e => patch({ description: e.target.value })} maxLength={2000} /></label>
        <label htmlFor={`${id}-task-deliverable`}>Deliverable<textarea id={`${id}-task-deliverable`} rows={3} value={selected.deliverable ?? ''} disabled={disabled} onChange={e => patch({ deliverable: e.target.value })} maxLength={1000} /></label>
        <div className="draft-task-dates"><Input id={`${id}-task-start`} label="Start date" type="date" value={selected.startDate ?? ''} disabled={disabled} onChange={e => patch({ startDate: e.target.value })} /><Input id={`${id}-task-end`} label="End date" type="date" value={selected.endDate ?? ''} disabled={disabled} onChange={e => patch({ endDate: e.target.value })} /></div>
        {!isSummary && <Input id={`${id}-task-duration`} label="Duration (calendar days)" type="number" min={1} step={1} value={selected.estimatedDurationDays ?? ''} disabled={disabled} onChange={e => patch({ estimatedDurationDays: e.target.value ? Number(e.target.value) : undefined })} hint="Changing duration keeps dates unchanged until Recalculate dates is used." />}
        <Select id={`${id}-task-group`} label="Group" value={selected.groupTempId ?? ''} disabled={disabled} onChange={e => patch({ groupTempId: e.target.value })} options={[{ value: '', label: 'Select group' }, ...(data.newGroups ?? []).map(g => ({ value: g.tempId, label: g.name })), ...(selected.groupTempId && !group ? [{ value: selected.groupTempId, label: `${selected.groupTempId} (missing)` }] : [])]} />
        <fieldset disabled={disabled}><legend>Assignees</legend>{groupMembers.map(member => <label className="draft-task-member" key={member.id}><input type="checkbox" checked={selected.assigneeIds?.includes(member.id) ?? false} onChange={e => patch({ assigneeIds: e.target.checked ? [...(selected.assigneeIds ?? []), member.id] : selected.assigneeIds?.filter(id => id !== member.id) })} />{member.name}{!group?.memberIds?.includes(member.id) && ' (outside group)'}</label>)}{unknownMemberIds.map(memberId => <label className="draft-task-member" key={memberId}><input type="checkbox" checked onChange={() => patch({ assigneeIds: selected.assigneeIds?.filter(id => id !== memberId) })} />Member #{memberId} (details unavailable)</label>)}{!groupMembers.length && !unknownMemberIds.length && <p>No selectable members. Add members to the group in the draft editor.</p>}</fieldset>
        <PrerequisitePicker key={selectedIndex} id={`${id}-task-deps`} tasks={tasks} taskIndex={selectedIndex!} value={selected.dependsOnTitles ?? []} disabled={disabled} onChange={value => patch({ dependsOnTitles: value })} />
        <p className="draft-preview-note">Parent: {selected.parentTitle || 'None'}. Advanced hierarchy and priority remain available in Tasks & assignments below.</p>
      </div>}
    </Dialog>
  </section>
}
