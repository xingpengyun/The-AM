import { useEffect, useMemo, useRef, useState } from 'react'
import Ico from '@/components/Ico'
import type { StoreRecord } from '@/data/stores'
import {
  PEIXUN_TONE_META,
  addDaysISO,
  addPeixunGanttItem,
  deletePeixunGanttItem,
  diffDaysISO,
  formatDateISO,
  parseDateISO,
  updatePeixunGanttItem,
  type PeixunGanttItem,
  type PeixunGanttTone
} from '@/data/peixun-gantt'
import './PeixunGanttBoard.css'

export interface PeixunGanttBoardProps {
  preparingStores: StoreRecord[]
  selectedStoreId: string | null
  items: PeixunGanttItem[]
}

type ViewMode = 'board' | 'timeline' | 'list'
type SortMode = 'date' | 'tone'

const DAY_WIDTH = 92
const ROW_HEIGHT = 76
const TOP_PAD = 18
const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
const TONE_ORDER: PeixunGanttTone[] = ['coral', 'amber', 'emerald', 'violet', 'sky']

interface DragState {
  id: string
  mode: 'move' | 'resize'
  startX: number
  origStart: string
  origEnd: string
  deltaDays: number
  moved: boolean
}

interface ModalDraft {
  id: string | null
  storeId: string
  title: string
  description: string
  startDate: string
  endDate: string
  tone: PeixunGanttTone
  assigneesText: string
  completed: boolean
}

function formatShortRange(startIso: string, endIso: string): string {
  const s = startIso.slice(5).replace('-', '/')
  const e = endIso.slice(5).replace('-', '/')
  return s === e ? s : `${s} – ${e}`
}

export function PeixunGanttBoard({
  preparingStores: stores,
  selectedStoreId,
  items
}: PeixunGanttBoardProps) {
  const [viewMode, setViewMode] = useState<ViewMode>('timeline')
  const [sortMode, setSortMode] = useState<SortMode>('date')
  const [drag, setDrag] = useState<DragState | null>(null)
  const [modal, setModal] = useState<ModalDraft | null>(null)

  const scrollRef = useRef<HTMLDivElement | null>(null)
  const hasAutoScrolled = useRef(false)
  const todayIso = useMemo(() => formatDateISO(new Date()), [])

  const selectedStore = useMemo(
    () => (selectedStoreId ? stores.find((s) => s.id === selectedStoreId) ?? null : null),
    [stores, selectedStoreId]
  )

  const visibleItems = useMemo(() => {
    const filtered = selectedStoreId
      ? items.filter((it) => it.storeId === selectedStoreId)
      : items
    const sorted = [...filtered]
    if (sortMode === 'tone') {
      sorted.sort((a, b) => {
        const ta = TONE_ORDER.indexOf(a.tone)
        const tb = TONE_ORDER.indexOf(b.tone)
        if (ta !== tb) return ta - tb
        return a.startDate.localeCompare(b.startDate)
      })
    } else {
      sorted.sort((a, b) => a.startDate.localeCompare(b.startDate))
    }
    return sorted
  }, [items, selectedStoreId, sortMode])

  const timelineRange = useMemo(() => {
    let minIso = addDaysISO(todayIso, -6)
    let maxIso = addDaysISO(todayIso, 17)
    for (const it of visibleItems) {
      const sPad = addDaysISO(it.startDate, -2)
      const ePad = addDaysISO(it.endDate, 4)
      if (sPad < minIso) minIso = sPad
      if (ePad > maxIso) maxIso = ePad
    }
    const totalDays = Math.max(24, diffDaysISO(minIso, maxIso) + 1)
    const days = Array.from({ length: totalDays }, (_, i) => {
      const iso = addDaysISO(minIso, i)
      const d = parseDateISO(iso)
      const dow = d.getDay()
      const dayNum = String(d.getDate()).padStart(2, '0')
      const monthPrefix = d.getDate() === 1 ? `${d.getMonth() + 1}月` : ''
      return {
        iso,
        weekday: WEEKDAYS[dow] ?? '',
        dayLabel: monthPrefix ? `${monthPrefix}${d.getDate()}` : dayNum,
        isWeekend: dow === 0 || dow === 6,
        isToday: iso === todayIso
      }
    })
    const todayIndex = diffDaysISO(minIso, todayIso)
    return { startIso: minIso, totalDays, days, todayIndex }
  }, [visibleItems, todayIso])

  const scrollToToday = (smooth: boolean) => {
    const el = scrollRef.current
    if (!el) return
    const targetX = Math.max(0, (timelineRange.todayIndex + 0.5) * DAY_WIDTH - el.clientWidth * 0.36)
    el.scrollTo({ left: targetX, behavior: smooth ? 'smooth' : 'auto' })
  }

  useEffect(() => {
    if (viewMode !== 'timeline') return
    if (!hasAutoScrolled.current) {
      hasAutoScrolled.current = true
      requestAnimationFrame(() => scrollToToday(false))
    }
  }, [viewMode, timelineRange.todayIndex])

  useEffect(() => {
    if (!drag) return
    const handleMove = (e: PointerEvent) => {
      const dx = e.clientX - drag.startX
      const deltaDays = Math.round(dx / DAY_WIDTH)
      const moved = drag.moved || Math.abs(dx) > 4
      setDrag((prev) => (prev ? { ...prev, deltaDays, moved } : null))
    }
    const handleUp = () => {
      setDrag((current) => {
        if (!current) return null
        if (current.moved && current.deltaDays !== 0) {
          if (current.mode === 'move') {
            updatePeixunGanttItem(current.id, {
              startDate: addDaysISO(current.origStart, current.deltaDays),
              endDate: addDaysISO(current.origEnd, current.deltaDays)
            })
          } else {
            const origSpan = Math.max(0, diffDaysISO(current.origStart, current.origEnd))
            const nextSpan = Math.max(0, origSpan + current.deltaDays)
            updatePeixunGanttItem(current.id, {
              endDate: addDaysISO(current.origStart, nextSpan)
            })
          }
        }
        return null
      })
    }
    window.addEventListener('pointermove', handleMove)
    window.addEventListener('pointerup', handleUp)
    return () => {
      window.removeEventListener('pointermove', handleMove)
      window.removeEventListener('pointerup', handleUp)
    }
  }, [drag !== null])

  const openCreateModal = () => {
    const defaultStoreId = selectedStoreId ?? stores[0]?.id ?? ''
    setModal({
      id: null,
      storeId: defaultStoreId,
      title: '',
      description: '',
      startDate: todayIso,
      endDate: addDaysISO(todayIso, 3),
      tone: 'amber',
      assigneesText: '林教, 陈导',
      completed: false
    })
  }

  const openEditModal = (item: PeixunGanttItem) => {
    setModal({
      id: item.id,
      storeId: item.storeId,
      title: item.title,
      description: item.description,
      startDate: item.startDate,
      endDate: item.endDate,
      tone: item.tone,
      assigneesText: item.assignees.join(', '),
      completed: Boolean(item.completed)
    })
  }

  const handleSaveModal = () => {
    if (!modal) return
    const title = modal.title.trim()
    if (!title) return
    const startDate = modal.startDate || todayIso
    const endDate = modal.endDate && modal.endDate >= startDate ? modal.endDate : startDate
    const store = stores.find((s) => s.id === modal.storeId)
    const storeName = store?.name ?? '通用模板'
    const assignees = modal.assigneesText
      .split(/[,，、\s]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 4)

    if (modal.id) {
      updatePeixunGanttItem(modal.id, {
        storeId: modal.storeId,
        storeName,
        title,
        description: modal.description.trim(),
        startDate,
        endDate,
        tone: modal.tone,
        assignees: assignees.length > 0 ? assignees : ['林教'],
        completed: modal.completed
      })
    } else {
      addPeixunGanttItem({
        storeId: modal.storeId,
        storeName,
        title,
        description: modal.description.trim(),
        startDate,
        endDate,
        tone: modal.tone,
        assignees: assignees.length > 0 ? assignees : ['林教'],
        completed: modal.completed
      })
    }
    setModal(null)
  }

  const handleDeleteModal = () => {
    if (!modal?.id) return
    deletePeixunGanttItem(modal.id)
    setModal(null)
  }

  const totalWidth = timelineRange.totalDays * DAY_WIDTH
  const canvasHeight = Math.max(360, TOP_PAD * 2 + visibleItems.length * ROW_HEIGHT + 24)

  return (
    <div className="pxg-root">
      {/* 顶部工具栏 */}
      <div className="pxg-topbar">
        <div className="pxg-tabs" role="tablist" aria-label="培训排期视图">
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'board'}
            className={`pxg-tab ${viewMode === 'board' ? 'is-active' : ''}`}
            onClick={() => setViewMode('board')}
          >
            <Ico name="grid" size={14} />
            <span>看板</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'timeline'}
            className={`pxg-tab ${viewMode === 'timeline' ? 'is-active' : ''}`}
            onClick={() => setViewMode('timeline')}
          >
            <Ico name="calendar" size={14} />
            <span>时间轴</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'list'}
            className={`pxg-tab ${viewMode === 'list' ? 'is-active' : ''}`}
            onClick={() => setViewMode('list')}
          >
            <Ico name="clipboard" size={14} />
            <span>列表</span>
          </button>
        </div>

        <div className="pxg-topbar-right">
          <span className="pxg-scope-badge" title={selectedStore ? selectedStore.name : '全部筹备门店'}>
            {selectedStore ? selectedStore.name : '全部筹备门店'} · {visibleItems.length}
          </span>

          {viewMode === 'timeline' && (
            <button
              type="button"
              className="pxg-tool-btn"
              onClick={() => scrollToToday(true)}
              title="定位到今日"
            >
              <Ico name="target" size={13} />
              <span>今日</span>
            </button>
          )}

          <button
            type="button"
            className="pxg-tool-btn"
            onClick={() => setSortMode((m) => (m === 'date' ? 'tone' : 'date'))}
            title="切换排序方式"
          >
            <Ico name="sliders" size={13} />
            <span>{sortMode === 'date' ? '按时间' : '按阶段'}</span>
          </button>

          <button
            type="button"
            className="pxg-tool-btn is-primary"
            onClick={openCreateModal}
          >
            <Ico name="plus" size={13} />
            <span>新增排期</span>
          </button>
        </div>
      </div>

      {/* 时间轴视图 */}
      {viewMode === 'timeline' && (
        <div className="pxg-timeline-scroll" ref={scrollRef}>
          <div className="pxg-timeline-inner" style={{ width: `${totalWidth}px` }}>
            {/* 日期刻度头 */}
            <div className="pxg-days-header">
              {timelineRange.days.map((day) => (
                <div
                  key={day.iso}
                  className={`pxg-day-cell ${day.isToday ? 'is-today' : ''}`}
                  style={{ width: `${DAY_WIDTH}px` }}
                >
                  <span className="pxg-day-pill">
                    <span className="pxg-day-weekday">{day.weekday}</span>
                    <span className="pxg-day-num">{day.dayLabel}</span>
                  </span>
                </div>
              ))}
            </div>

            {/* 甘特轨道画布 */}
            <div className="pxg-canvas" style={{ height: `${canvasHeight}px` }}>
              <div className="pxg-grid-cols" aria-hidden="true">
                {timelineRange.days.map((day) => (
                  <div
                    key={day.iso}
                    className={`pxg-grid-col ${day.isWeekend ? 'is-weekend' : ''}`}
                    style={{ width: `${DAY_WIDTH}px` }}
                  />
                ))}
              </div>

              {timelineRange.todayIndex >= 0 && timelineRange.todayIndex < timelineRange.totalDays && (
                <div
                  className="pxg-today-line"
                  style={{ left: `${(timelineRange.todayIndex + 0.5) * DAY_WIDTH}px` }}
                  aria-hidden="true"
                />
              )}

              {visibleItems.length === 0 ? (
                <div className="pxg-empty" style={{ width: '100%' }}>
                  <Ico name="calendar" size={26} />
                  <span>当前门店暂无培训排期，点击右上角「新增排期」添加</span>
                </div>
              ) : (
                visibleItems.map((item, rowIdx) => {
                  const isDragging = drag?.id === item.id
                  const effStart =
                    isDragging && drag.mode === 'move'
                      ? addDaysISO(drag.origStart, drag.deltaDays)
                      : item.startDate
                  const effEnd =
                    isDragging && drag.mode === 'move'
                      ? addDaysISO(drag.origEnd, drag.deltaDays)
                      : isDragging && drag.mode === 'resize'
                        ? addDaysISO(
                            drag.origStart,
                            Math.max(0, diffDaysISO(drag.origStart, drag.origEnd) + drag.deltaDays)
                          )
                        : item.endDate

                  const startIdx = diffDaysISO(timelineRange.startIso, effStart)
                  const spanDays = Math.max(1, diffDaysISO(effStart, effEnd) + 1)
                  const leftPx = startIdx * DAY_WIDTH + 6
                  const widthPx = Math.max(DAY_WIDTH * 1.6, spanDays * DAY_WIDTH - 12)
                  const topPx = TOP_PAD + rowIdx * ROW_HEIGHT

                  return (
                    <div
                      key={item.id}
                      className={`pxg-bar is-tone-${item.tone} ${isDragging ? 'is-dragging' : ''} ${item.completed ? 'is-completed' : ''}`}
                      style={{
                        left: `${leftPx}px`,
                        top: `${topPx}px`,
                        width: `${widthPx}px`
                      }}
                      onPointerDown={(e) => {
                        if ((e.target as HTMLElement).closest('button, .pxg-bar-resize')) return
                        e.currentTarget.setPointerCapture(e.pointerId)
                        setDrag({
                          id: item.id,
                          mode: 'move',
                          startX: e.clientX,
                          origStart: item.startDate,
                          origEnd: item.endDate,
                          deltaDays: 0,
                          moved: false
                        })
                      }}
                      onClick={() => {
                        if (drag?.moved) return
                        openEditModal(item)
                      }}
                      title={`${item.title}（${formatShortRange(item.startDate, item.endDate)}）`}
                    >
                      <span className="pxg-bar-accent" aria-hidden="true" />

                      <div className="pxg-avatars" aria-hidden="true">
                        {item.assignees.slice(0, 3).map((person, i) => (
                          <span key={`${person}-${i}`} className={`pxg-avatar is-c${i % 5}`}>
                            {person.slice(0, 2)}
                          </span>
                        ))}
                      </div>

                      <div className="pxg-bar-body">
                        <div className="pxg-bar-title">{item.title}</div>
                        <div className="pxg-bar-desc">
                          {item.description || formatShortRange(effStart, effEnd)}
                        </div>
                      </div>

                      <button
                        type="button"
                        className="pxg-bar-more"
                        aria-label="编辑排期"
                        onClick={(e) => {
                          e.stopPropagation()
                          openEditModal(item)
                        }}
                      >
                        <Ico name="more" size={14} />
                      </button>

                      <div
                        className="pxg-bar-resize"
                        title="拖拽调整结束日期"
                        onPointerDown={(e) => {
                          e.stopPropagation()
                          e.currentTarget.setPointerCapture(e.pointerId)
                          setDrag({
                            id: item.id,
                            mode: 'resize',
                            startX: e.clientX,
                            origStart: item.startDate,
                            origEnd: item.endDate,
                            deltaDays: 0,
                            moved: false
                          })
                        }}
                      />
                    </div>
                  )
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* 看板视图 */}
      {viewMode === 'board' && (
        <div className="pxg-board-wrap">
          {TONE_ORDER.map((tone) => {
            const group = visibleItems.filter((it) => it.tone === tone)
            const meta = PEIXUN_TONE_META[tone]
            return (
              <div key={tone} className="pxg-board-col">
                <div className="pxg-board-col-head">
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <span className={`pxg-tone-swatch is-${tone}`} />
                    {meta.label}
                  </span>
                  <span style={{ fontSize: 11, color: 'var(--pxg-ink-3)' }}>{group.length}</span>
                </div>
                {group.length === 0 ? (
                  <div style={{ fontSize: 11.5, color: 'var(--pxg-ink-3)', padding: '12px 4px' }}>
                    暂无排期
                  </div>
                ) : (
                  group.map((item) => (
                    <div
                      key={item.id}
                      className="pxg-board-card"
                      onClick={() => openEditModal(item)}
                    >
                      <span
                        className="pxg-bar-accent"
                        style={{ background: `var(--pxg-tone-${item.tone})` }}
                        aria-hidden="true"
                      />
                      <div className="pxg-bar-title" style={{ fontSize: 12.5 }}>
                        {item.title}
                      </div>
                      {item.description && (
                        <div className="pxg-bar-desc">{item.description}</div>
                      )}
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 2 }}>
                        <div className="pxg-avatars">
                          {item.assignees.slice(0, 3).map((person, i) => (
                            <span key={`${person}-${i}`} className={`pxg-avatar is-c${i % 5}`}>
                              {person.slice(0, 2)}
                            </span>
                          ))}
                        </div>
                        <span className="pxg-list-date">
                          {formatShortRange(item.startDate, item.endDate)}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )
          })}
        </div>
      )}

      {/* 列表视图 */}
      {viewMode === 'list' && (
        <div className="pxg-list-wrap">
          {visibleItems.length === 0 ? (
            <div className="pxg-empty">
              <Ico name="clipboard" size={26} />
              <span>当前暂无培训排期</span>
            </div>
          ) : (
            visibleItems.map((item) => (
              <div
                key={item.id}
                className={`pxg-list-row is-tone-${item.tone}`}
                onClick={() => openEditModal(item)}
              >
                <span className="pxg-list-dot" aria-hidden="true" />
                <div className="pxg-avatars">
                  {item.assignees.slice(0, 3).map((person, i) => (
                    <span key={`${person}-${i}`} className={`pxg-avatar is-c${i % 5}`}>
                      {person.slice(0, 2)}
                    </span>
                  ))}
                </div>
                <div className="pxg-bar-body">
                  <div className="pxg-bar-title">
                    {item.title}
                  </div>
                  {item.description && (
                    <div className="pxg-bar-desc">{item.description}</div>
                  )}
                </div>
                <span className="pxg-list-date">
                  {formatShortRange(item.startDate, item.endDate)}
                </span>
              </div>
            ))
          )}
        </div>
      )}

      {/* 新增 / 编辑弹窗 */}
      {modal && (
        <div
          className="pxg-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={modal.id ? '编辑培训排期' : '新增培训排期'}
          onClick={() => setModal(null)}
        >
          <div className="pxg-modal" onClick={(e) => e.stopPropagation()}>
            <div className="pxg-modal-head">
              <span>{modal.id ? '编辑培训排期' : '新增培训排期'}</span>
              <button
                type="button"
                className="pxg-bar-more"
                onClick={() => setModal(null)}
                aria-label="关闭"
              >
                ×
              </button>
            </div>

            <div className="pxg-modal-body">
              <div className="pxg-field">
                <label htmlFor="pxg-store">关联筹备门店</label>
                <select
                  id="pxg-store"
                  value={modal.storeId}
                  onChange={(e) => setModal({ ...modal, storeId: e.target.value })}
                >
                  <option value="">通用模板（不绑定单店）</option>
                  {stores.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="pxg-field">
                <label htmlFor="pxg-title">任务标题</label>
                <input
                  id="pxg-title"
                  type="text"
                  placeholder="例如：门店带训与实操演练"
                  value={modal.title}
                  onChange={(e) => setModal({ ...modal, title: e.target.value })}
                />
              </div>

              <div className="pxg-field">
                <label htmlFor="pxg-desc">任务说明</label>
                <textarea
                  id="pxg-desc"
                  rows={2}
                  placeholder="补充培训内容、考核标准或协同要求"
                  value={modal.description}
                  onChange={(e) => setModal({ ...modal, description: e.target.value })}
                />
              </div>

              <div className="pxg-field-row">
                <div className="pxg-field">
                  <label htmlFor="pxg-start">开始日期</label>
                  <input
                    id="pxg-start"
                    type="date"
                    value={modal.startDate}
                    onChange={(e) => setModal({ ...modal, startDate: e.target.value })}
                  />
                </div>
                <div className="pxg-field">
                  <label htmlFor="pxg-end">结束日期</label>
                  <input
                    id="pxg-end"
                    type="date"
                    value={modal.endDate}
                    min={modal.startDate}
                    onChange={(e) => setModal({ ...modal, endDate: e.target.value })}
                  />
                </div>
              </div>

              <div className="pxg-field">
                <label>阶段标签</label>
                <div className="pxg-tone-picker">
                  {TONE_ORDER.map((tone) => (
                    <button
                      key={tone}
                      type="button"
                      className={`pxg-tone-chip ${modal.tone === tone ? 'is-active' : ''}`}
                      onClick={() => setModal({ ...modal, tone })}
                    >
                      <span className={`pxg-tone-swatch is-${tone}`} />
                      <span>{PEIXUN_TONE_META[tone].label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="pxg-field">
                <label htmlFor="pxg-assignees">参与人员（逗号分隔）</label>
                <input
                  id="pxg-assignees"
                  type="text"
                  placeholder="林教, 陈导, 王督"
                  value={modal.assigneesText}
                  onChange={(e) => setModal({ ...modal, assigneesText: e.target.value })}
                />
              </div>
            </div>

            <div className="pxg-modal-foot">
              <div>
                {modal.id && (
                  <button
                    type="button"
                    className="pxg-danger-btn"
                    onClick={handleDeleteModal}
                  >
                    删除排期
                  </button>
                )}
              </div>
              <div className="pxg-modal-actions">
                <button
                  type="button"
                  className="pxg-tool-btn"
                  onClick={() => setModal(null)}
                >
                  取消
                </button>
                <button
                  type="button"
                  className="pxg-tool-btn is-primary"
                  onClick={handleSaveModal}
                  disabled={!modal.title.trim()}
                >
                  保存
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
