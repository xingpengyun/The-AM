import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import Ico from '@/components/Ico'
import {
  BACKDROP_TRANSITION,
  BACKDROP_VARIANTS,
  MODAL_VARIANTS,
  SPRING_PANEL
} from '@/lib/motion'
import {
  PEIXUN_GANTT_LABELS,
  peixunScheduleStore,
  type GanttBoardLabels,
  type GanttScheduleStore,
  type PeixunGanttItem,
  type PeixunGanttTone,
  type PeixunTrainingStore
} from '@/data/peixun-gantt'
import { toast } from '@/lib/toast'

export interface PeixunTrainingStoreModalProps {
  open: boolean
  onClose: () => void
  trainingStores: PeixunTrainingStore[]
  items: PeixunGanttItem[]
  scheduleStore?: GanttScheduleStore
  labels?: GanttBoardLabels
  lockedManagerName?: string
  managerOptions?: string[]
}

const TONE_CYCLE: PeixunGanttTone[] = ['violet', 'sky', 'emerald', 'amber', 'coral']

export function PeixunTrainingStoreModal({
  open,
  onClose,
  trainingStores,
  items,
  scheduleStore = peixunScheduleStore,
  labels = PEIXUN_GANTT_LABELS,
  lockedManagerName,
  managerOptions = []
}: PeixunTrainingStoreModalProps) {
  const [newName, setNewName] = useState('')
  const [newCapacity, setNewCapacity] = useState<number>(labels.defaultCapacity)
  const [newTone, setNewTone] = useState<PeixunGanttTone>('coral')
  const [newManagerName, setNewManagerName] = useState<string>(
    () => lockedManagerName ?? managerOptions[0] ?? ''
  )
  const [draftNames, setDraftNames] = useState<Record<string, string>>({})

  useEffect(() => {
    if (open) {
      setNewCapacity(labels.defaultCapacity)
      setNewManagerName(lockedManagerName ?? managerOptions[0] ?? '')
    }
  }, [open, labels.defaultCapacity, lockedManagerName, managerOptions])

  const cycleTone = (current: PeixunGanttTone): PeixunGanttTone => {
    const idx = TONE_CYCLE.indexOf(current)
    return TONE_CYCLE[(idx + 1) % TONE_CYCLE.length]
  }

  const handleAdd = () => {
    const name = newName.trim()
    if (!name) {
      toast(`请输入${labels.laneNoun}名称`, 'warning')
      return
    }
    const cap = Math.max(
      1,
      Math.min(99, Math.round(newCapacity || labels.defaultCapacity))
    )
    scheduleStore.addLane({
      name,
      capacity: cap,
      tone: newTone,
      managerName: lockedManagerName || newManagerName || undefined
    })
    setNewName('')
    setNewCapacity(labels.defaultCapacity)
    setNewTone(cycleTone(newTone))
    toast(
      `已新增${labels.laneNoun}「${name}」（${labels.laneLimitPrefix} ${cap} ${labels.capacityPerDayUnit}）`,
      'success'
    )
  }

  const handleDelete = (ts: PeixunTrainingStore) => {
    if (trainingStores.length <= 1) {
      toast(`至少保留 1 个${labels.laneNoun}`, 'warning')
      return
    }
    const affectedCount = items.filter((it) => it.trainingStoreId === ts.id).length
    const ok = scheduleStore.deleteLane(ts.id)
    if (ok) {
      setDraftNames((prev) => {
        if (!(ts.id in prev)) return prev
        const next = { ...prev }
        delete next[ts.id]
        return next
      })
      toast(
        affectedCount > 0
          ? `已删除「${ts.name}」，其名下 ${affectedCount} 条排期已自动迁移至首个${labels.laneNoun}`
          : `已删除${labels.laneNoun}「${ts.name}」`,
        'info'
      )
    }
  }

  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          key="pxg-ts-backdrop"
          {...BACKDROP_VARIANTS}
          transition={BACKDROP_TRANSITION}
          className="pxg-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`${labels.laneNoun}与容量上限设置`}
          onClick={onClose}
        >
          <motion.div
            key="pxg-ts-card"
            {...MODAL_VARIANTS}
            transition={SPRING_PANEL}
            className="pxg-modal pxg-ts-modal"
            onClick={(e) => e.stopPropagation()}
          >
        <div className="pxg-modal-head">
          <div className="pxg-ts-head-title">
            <span>
              {labels.manageLanesTitle}（共 {trainingStores.length} 个）
            </span>
            <span className="pxg-ts-head-sub">{labels.manageLanesSubtitle}</span>
          </div>
          <button
            type="button"
            className="pxg-bar-more"
            onClick={onClose}
            aria-label="关闭"
          >
            ×
          </button>
        </div>

        <div className="pxg-modal-body">
          <div className="pxg-ts-list">
            {trainingStores.map((ts) => {
              const count = items.filter((it) => it.trainingStoreId === ts.id).length
              return (
                <div key={ts.id} className="pxg-ts-row">
                  <button
                    type="button"
                    className={`pxg-ts-tone-btn is-${ts.tone}`}
                    title="点击切换颜色标识"
                    onClick={() =>
                      scheduleStore.updateLane(ts.id, { tone: cycleTone(ts.tone) })
                    }
                  />

                  <input
                    type="text"
                    className="pxg-ts-name-input"
                    value={draftNames[ts.id] ?? ts.name}
                    placeholder={`输入${labels.laneNoun}名称（直接作为标题）`}
                    onChange={(e) => {
                      const val = e.target.value
                      setDraftNames((prev) => ({ ...prev, [ts.id]: val }))
                      if (val.trim()) {
                        scheduleStore.updateLane(ts.id, { name: val })
                      }
                    }}
                    onBlur={(e) => {
                      const trimmed = e.target.value.trim()
                      if (trimmed && trimmed !== ts.name) {
                        scheduleStore.updateLane(ts.id, { name: trimmed })
                      }
                      setDraftNames((prev) => {
                        if (!(ts.id in prev)) return prev
                        const next = { ...prev }
                        delete next[ts.id]
                        return next
                      })
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.currentTarget.blur()
                      }
                    }}
                  />

                  {!lockedManagerName && managerOptions.length > 0 ? (
                    <select
                      aria-label={`${ts.name}归属区域管理员`}
                      className="pxg-ts-manager-select"
                      value={ts.managerName ?? ''}
                      onChange={(e) =>
                        scheduleStore.updateLane(ts.id, { managerName: e.target.value })
                      }
                    >
                      <option value="">未分区域管理员</option>
                      {managerOptions.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  ) : lockedManagerName ? (
                    <span className="pxg-ts-manager-pill">{lockedManagerName}</span>
                  ) : null}

                  <div className="pxg-ts-cap" title={`每日同时承接筹备门店${labels.laneLimitPrefix}`}>
                    <span className="pxg-ts-cap-label">{labels.laneLimitPrefix}</span>
                    <button
                      type="button"
                      className="pxg-ts-step-btn"
                      onClick={() =>
                        scheduleStore.updateLane(ts.id, {
                          capacity: Math.max(1, ts.capacity - 1)
                        })
                      }
                      disabled={ts.capacity <= 1}
                      aria-label="减少上限"
                    >
                      -
                    </button>
                    <input
                      type="number"
                      min={1}
                      max={99}
                      value={ts.capacity}
                      onChange={(e) => {
                        const parsed = Number.parseInt(e.target.value, 10)
                        if (!Number.isNaN(parsed)) {
                          scheduleStore.updateLane(ts.id, { capacity: parsed })
                        }
                      }}
                    />
                    <button
                      type="button"
                      className="pxg-ts-step-btn"
                      onClick={() =>
                        scheduleStore.updateLane(ts.id, {
                          capacity: Math.min(99, ts.capacity + 1)
                        })
                      }
                      aria-label="增加上限"
                    >
                      +
                    </button>
                    <span className="pxg-ts-cap-unit">
                      {labels.capacityPerDayUnit}
                    </span>
                  </div>

                  <span className="pxg-ts-count">{count} 条</span>

                  <button
                    type="button"
                    className="pxg-ts-del-btn"
                    onClick={() => handleDelete(ts)}
                    disabled={trainingStores.length <= 1}
                    title={
                      trainingStores.length <= 1
                        ? `至少保留 1 个${labels.laneNoun}`
                        : `删除此${labels.laneNoun}`
                    }
                    aria-label={`删除 ${ts.name}`}
                  >
                    <Ico name="trash" size={14} />
                  </button>
                </div>
              )
            })}
          </div>

          <div className="pxg-ts-add-box">
            <div className="pxg-ts-add-title">{labels.addLaneHeading}</div>
            <div className="pxg-ts-add-row">
              <button
                type="button"
                className={`pxg-ts-tone-btn is-${newTone}`}
                title="点击切换颜色标识"
                onClick={() => setNewTone(cycleTone(newTone))}
              />
              <input
                type="text"
                className="pxg-ts-name-input"
                placeholder={labels.addLanePlaceholder}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    handleAdd()
                  }
                }}
              />
              {!lockedManagerName && managerOptions.length > 0 ? (
                <select
                  aria-label="新督导归属区域管理员"
                  className="pxg-ts-manager-select"
                  value={newManagerName}
                  onChange={(e) => setNewManagerName(e.target.value)}
                >
                  <option value="">未分区域管理员</option>
                  {managerOptions.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              ) : null}
              <div className="pxg-ts-cap">
                <span className="pxg-ts-cap-label">{labels.laneLimitPrefix}</span>
                <input
                  type="number"
                  min={1}
                  max={99}
                  value={newCapacity}
                  onChange={(e) =>
                    setNewCapacity(
                      Math.max(
                        1,
                        Math.min(
                          99,
                          Number.parseInt(e.target.value, 10) ||
                            labels.defaultCapacity
                        )
                      )
                    )
                  }
                />
                <span className="pxg-ts-cap-unit">
                  {labels.capacityPerDayUnit}
                </span>
              </div>
              <button
                type="button"
                className="pxg-tool-btn is-primary"
                onClick={handleAdd}
              >
                <Ico name="plus" size={13} />
                <span>{labels.addLaneBtn}</span>
              </button>
            </div>
          </div>
        </div>

        <div className="pxg-modal-foot">
          <span className="pxg-ts-foot-hint">
            提示：某{labels.laneNoun}当日排期数超过所设{labels.laneLimitPrefix}
            时，时间轴与门店卡片将自动标红预警。
          </span>
          <div className="pxg-modal-actions">
            <button
              type="button"
              className="pxg-tool-btn is-primary"
              onClick={onClose}
            >
              完成
            </button>
          </div>
        </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  )
}
