import { useEffect, useMemo, useState } from 'react'
import Ico from '@/components/Ico'
import { GlassDeleteConfirmModal } from '@/components/patrol/GlassDeleteConfirmModal'
import {
  ItemPhotoScoreControls,
  PhotoRequirementBadge,
  RectifyDeadlineBadge,
  ScoreButtonBadges,
  type PhotoScoreFields
} from '@/components/patrol/ItemPhotoScoreControls'
import type {
  SpecialDishDispatchConfig,
  SpecialFocusDishDef
} from '@/data/patrol-config'
import { backendRequest } from '@/services/backendClient'
import { toast } from '@/lib/toast'

interface RemoteStoreItem {
  id: string
  name: string
  status?: string
  province?: string
  city?: string
}

interface RemoteStorePage {
  items: RemoteStoreItem[]
  total: number
}

export interface SpecialDishDispatchEditorProps {
  dishes: SpecialFocusDishDef[]
  dispatch: SpecialDishDispatchConfig
  onChangeDishes: (next: SpecialFocusDishDef[]) => void
  onChangeDispatch: (next: SpecialDishDispatchConfig) => void
  onExecuteDispatch: (next: SpecialDishDispatchConfig) => void
  onRevokeDispatch: () => void
  onCommitSave?: () => void
}

function nowStamp(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function SpecialDishDispatchEditor({
  dishes,
  dispatch,
  onChangeDishes,
  onChangeDispatch,
  onExecuteDispatch,
  onRevokeDispatch,
  onCommitSave
}: SpecialDishDispatchEditorProps) {
  const [storeSearch, setStoreSearch] = useState('')
  const [searchResults, setSearchResults] = useState<RemoteStoreItem[]>([])
  const [searching, setSearching] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [newDishName, setNewDishName] = useState('')
  const [newPhotoScore, setNewPhotoScore] = useState<PhotoScoreFields>({
    requirePhoto: true,
    photoCount: 1,
    scoreOptions: [0, 0],
    scoreMode: 'pass_fail',
    allowNotApplicable: false,
    rectifyHours: 48
  })
  const [pendingDelete, setPendingDelete] = useState<{
    idx: number
    name: string
  } | null>(null)

  const selectedIdSet = useMemo(
    () => new Set(dispatch.targetStoreIds),
    [dispatch.targetStoreIds]
  )

  const selectedStores = useMemo(
    () =>
      dispatch.targetStoreIds.map((id, idx) => ({
        id,
        name: dispatch.targetStoreNames?.[idx] || id
      })),
    [dispatch.targetStoreIds, dispatch.targetStoreNames]
  )

  /* 仅在用户输入关键字时从后端防抖检索门店，不展示全量列表 */
  useEffect(() => {
    const kw = storeSearch.trim()
    if (!kw) {
      setSearchResults([])
      setSearching(false)
      return
    }
    let cancelled = false
    setSearching(true)
    const timer = window.setTimeout(async () => {
      try {
        const res = await backendRequest<RemoteStorePage>(
          `/api/stores?keyword=${encodeURIComponent(kw)}&page=1&pageSize=20`
        )
        if (cancelled) return
        if (res?.ok && Array.isArray(res.data?.items)) {
          setSearchResults(res.data.items.filter((s) => s.status !== '闭店'))
        } else {
          setSearchResults([])
        }
      } catch {
        if (!cancelled) setSearchResults([])
      } finally {
        if (!cancelled) setSearching(false)
      }
    }, 240)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [storeSearch])

  const toggleStore = (store: RemoteStoreItem) => {
    if (selectedIdSet.has(store.id)) {
      const nextPairs = selectedStores.filter((s) => s.id !== store.id)
      onChangeDispatch({
        ...dispatch,
        targetStoreIds: nextPairs.map((s) => s.id),
        targetStoreNames: nextPairs.map((s) => s.name)
      })
    } else {
      onChangeDispatch({
        ...dispatch,
        targetStoreIds: [...dispatch.targetStoreIds, store.id],
        targetStoreNames: [...selectedStores.map((s) => s.name), store.name]
      })
    }
  }

  const removeSelectedStore = (storeId: string) => {
    const nextPairs = selectedStores.filter((s) => s.id !== storeId)
    onChangeDispatch({
      ...dispatch,
      targetStoreIds: nextPairs.map((s) => s.id),
      targetStoreNames: nextPairs.map((s) => s.name)
    })
  }

  const handleSelectAllResults = () => {
    const map = new Map(selectedStores.map((s) => [s.id, s.name]))
    searchResults.forEach((s) => map.set(s.id, s.name))
    const ids = Array.from(map.keys())
    const names = ids.map((id) => map.get(id) ?? id)
    onChangeDispatch({
      ...dispatch,
      targetStoreIds: ids,
      targetStoreNames: names
    })
  }

  const handleClearStores = () => {
    onChangeDispatch({
      ...dispatch,
      targetStoreIds: [],
      targetStoreNames: []
    })
  }

  const handleDispatchClick = () => {
    if (dispatch.targetStoreIds.length === 0) {
      toast('请先搜索并选择至少一家指定下发门店', 'warning')
      return
    }
    const next: SpecialDishDispatchConfig = {
      dispatched: true,
      targetStoreIds: [...dispatch.targetStoreIds],
      targetStoreNames: selectedStores.map((s) => s.name),
      dispatchedAt: nowStamp()
    }
    onExecuteDispatch(next)
  }

  const handleAddDish = () => {
    const name = newDishName.trim()
    if (!name) {
      toast('请输入重点专项菜品名称', 'warning')
      return
    }
    onChangeDishes([
      ...dishes,
      {
        id: `sf-${Date.now()}`,
        name,
        requirePhoto: newPhotoScore.requirePhoto,
        photoCount: newPhotoScore.requirePhoto ? (newPhotoScore.photoCount ?? 1) : 1,
        scoreOptions:
          newPhotoScore.scoreOptions && newPhotoScore.scoreOptions.length > 0
            ? [...newPhotoScore.scoreOptions]
            : undefined,
        scoreMode: newPhotoScore.scoreMode ?? 'pass_fail',
        allowNotApplicable: newPhotoScore.allowNotApplicable,
        rectifyHours: newPhotoScore.rectifyHours ?? 48
      }
    ])
    setNewDishName('')
  }

  const handleMoveDish = (index: number, delta: -1 | 1) => {
    const target = index + delta
    if (target < 0 || target >= dishes.length) return
    const next = [...dishes]
    const [moved] = next.splice(index, 1)
    next.splice(target, 0, moved)
    onChangeDishes(next)
  }

  return (
    <div className="space-y-5">
      {/* 区块一：指定下发门店与执行下发 */}
      <div className="space-y-3 rounded-[16px] bg-[var(--neutral-1)] p-4 dark:bg-[#141416]">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[13.5px] font-bold text-[var(--min-ink)]">指定下发门店</span>
            {dispatch.dispatched ? (
              <span className="rounded-full bg-[var(--min-mint-soft)] px-2.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-[var(--min-mint-ink)]">
                已下发 · {dispatch.targetStoreIds.length} 家{dispatch.dispatchedAt ? ` · ${dispatch.dispatchedAt}` : ''}
              </span>
            ) : (
              <span className="rounded-full bg-[var(--neutral-3)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--min-ink-3)] dark:bg-[#242428]">
                未下发
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {dispatch.dispatched ? (
              <button
                type="button"
                onClick={onRevokeDispatch}
                className="inline-flex h-8.5 items-center rounded-full bg-[var(--neutral-3)] px-3.5 text-[12px] font-semibold text-[var(--min-ink-2)] transition hover:text-rose-500 active:scale-[0.98] dark:bg-[#242428]"
              >
                撤回下发
              </button>
            ) : null}
            <button
              type="button"
              onClick={handleDispatchClick}
              className="inline-flex h-8.5 items-center gap-1.5 rounded-full bg-[var(--primary)] px-4 text-[12px] font-semibold text-[var(--primary-foreground)] transition hover:opacity-95 active:scale-[0.985]"
            >
              <Ico name="send" size={12} />
              <span>{dispatch.dispatched ? '更新并重新下发' : '执行下发'}</span>
            </button>
          </div>
        </div>

        {/* 搜索与批量操作 */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="relative min-w-[200px] flex-1 sm:max-w-[300px]">
            <Ico
              name="search"
              size={13}
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[var(--min-ink-3)]"
            />
            <input
              type="text"
              value={storeSearch}
              onChange={(e) => setStoreSearch(e.target.value)}
              placeholder="搜索门店名称或省市…"
              className="h-8.5 w-full rounded-[9px] border border-[var(--neutral-8)] bg-[var(--surface)] pr-7 pl-8 text-[12px] text-[var(--min-ink)] focus:border-[var(--primary)] focus:outline-none dark:bg-[#1f1f23]"
            />
            {storeSearch ? (
              <button
                type="button"
                onClick={() => setStoreSearch('')}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 text-[12px] text-[var(--min-ink-3)]"
              >
                ×
              </button>
            ) : null}
          </div>

          <div className="flex items-center gap-2 text-[11.5px] font-semibold">
            <span className="font-mono tabular-nums text-[var(--min-ink-3)]">
              已选 {dispatch.targetStoreIds.length} 家
            </span>
            {searchResults.length > 0 ? (
              <button
                type="button"
                onClick={handleSelectAllResults}
                className="rounded-[7px] px-2 py-1 text-[var(--primary)] transition hover:bg-[var(--primary)]/10"
              >
                全选搜索结果
              </button>
            ) : null}
            {dispatch.targetStoreIds.length > 0 ? (
              <button
                type="button"
                onClick={handleClearStores}
                className="rounded-[7px] px-2 py-1 text-[var(--min-ink-3)] transition hover:bg-rose-500/10 hover:text-rose-500"
              >
                清空
              </button>
            ) : null}
          </div>
        </div>

        {/* 后端检索结果（仅输入关键字时展示） */}
        {storeSearch.trim() ? (
          <div className="max-h-[168px] overflow-y-auto rounded-[12px] bg-[var(--surface)] p-2.5 dark:bg-[#1a1a1d]">
            {searching ? (
              <div className="py-4 text-center text-[12px] text-[var(--min-ink-3)]">
                正在检索门店…
              </div>
            ) : searchResults.length === 0 ? (
              <div className="py-4 text-center text-[12px] text-[var(--min-ink-3)]">
                未找到匹配门店
              </div>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {searchResults.map((st) => {
                  const selected = selectedIdSet.has(st.id)
                  const area = [st.province, st.city].filter(Boolean).join('·')
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => toggleStore(st)}
                      className={`inline-flex items-center gap-1.5 rounded-[10px] px-2.5 py-1.5 text-[12px] font-medium transition active:scale-[0.97] ${
                        selected
                          ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                          : 'bg-[var(--neutral-1)] text-[var(--min-ink)] hover:bg-[var(--neutral-3)]/70 dark:bg-[#242428] dark:hover:bg-[#2e2e34]'
                      }`}
                    >
                      <span>{st.name}</span>
                      {area ? (
                        <span
                          className={`text-[10.5px] ${
                            selected ? 'text-white/75' : 'text-[var(--min-ink-3)]'
                          }`}
                        >
                          {area}
                        </span>
                      ) : null}
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        ) : null}

        {/* 已选门店胶囊展示 */}
        {selectedStores.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            {selectedStores.map((st) => (
              <span
                key={st.id}
                className="inline-flex items-center gap-1.5 rounded-full bg-[var(--primary)]/12 px-2.5 py-1 text-[12px] font-semibold text-[var(--primary)]"
              >
                <span>{st.name}</span>
                <button
                  type="button"
                  aria-label={`移除 ${st.name}`}
                  onClick={() => removeSelectedStore(st.id)}
                  className="opacity-70 hover:opacity-100"
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        ) : null}
      </div>

      {/* 区块二：专项重点菜品核查表（统一表头 + 浮动编辑卡） */}
      <div className="space-y-2.5">
        <div className="hidden items-center gap-3 rounded-[10px] bg-[var(--neutral-1)]/90 px-3 py-2 text-[11px] font-semibold tracking-[0.02em] text-[var(--min-ink-3)] dark:bg-white/[0.04] lg:grid lg:grid-cols-[26px_minmax(0,1fr)_86px_156px_78px_148px]">
          <span>#</span>
          <span>重点菜品名称</span>
          <span>拍照要求</span>
          <span>判定 / 分值</span>
          <span>整改时效</span>
          <span className="text-right">操作</span>
        </div>

        <div className="divide-y divide-[var(--line-soft)]">
          {dishes.map((dish, idx) => {
            const isEditing = editingId === dish.id
            if (isEditing) {
              return (
                <div
                  key={dish.id}
                  className="my-3 rounded-[14px] bg-[var(--surface)] p-4 shadow-[0_10px_28px_-6px_rgba(15,23,42,0.11),0_2px_8px_-2px_rgba(15,23,42,0.06)] dark:bg-[#1f1f27] dark:shadow-[0_12px_32px_rgba(0,0,0,0.5)]"
                >
                  <div className="grid items-center gap-2.5 sm:grid-cols-[28px_minmax(0,1fr)_auto]">
                    <span className="inline-flex h-6 w-7 items-center justify-center rounded-[7px] bg-[var(--primary)]/10 font-mono text-[11px] font-bold tabular-nums text-[var(--primary)]">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <input
                      type="text"
                      autoFocus
                      value={dish.name}
                      aria-label="重点菜品名称"
                      placeholder="重点菜品名称"
                      onChange={(e) => {
                        const val = e.target.value
                        onChangeDishes(
                          dishes.map((row, i) => (i === idx ? { ...row, name: val } : row))
                        )
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          setEditingId(null)
                          onCommitSave?.()
                        }
                      }}
                      className="h-9 min-w-0 rounded-[9px] border border-[var(--primary)]/50 bg-[var(--surface)] px-3 text-[12.5px] font-medium text-[var(--min-ink)] focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/15 dark:bg-[#1f1f23]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(null)
                        onCommitSave?.()
                      }}
                      className="inline-flex h-9 items-center justify-center gap-1 rounded-[9px] bg-[var(--primary)] px-3.5 text-[12px] font-semibold text-[var(--primary-foreground)] transition active:scale-[0.985]"
                    >
                      <Ico name="check" size={12} />
                      <span>完成</span>
                    </button>
                  </div>

                  <div className="mt-3 rounded-[10px] bg-[var(--neutral-1)] px-3.5 py-2.5 sm:ml-[38px] dark:bg-white/[0.04]">
                    <ItemPhotoScoreControls
                      value={{
                        ...dish,
                        rectifyHours: dish.rectifyHours ?? 48
                      }}
                      onChange={(patch) =>
                        onChangeDishes(
                          dishes.map((row, i) => (i === idx ? { ...row, ...patch } : row))
                        )
                      }
                      onCopyPrevious={
                        idx > 0
                          ? () => {
                              const prev = dishes[idx - 1]
                              if (!prev) return
                              onChangeDishes(
                                dishes.map((row, i) =>
                                  i === idx
                                    ? {
                                        ...row,
                                        scoreOptions: prev.scoreOptions
                                          ? [...prev.scoreOptions]
                                          : undefined,
                                        scoreMode: prev.scoreMode,
                                        allowNotApplicable: Boolean(prev.allowNotApplicable)
                                      }
                                    : row
                                )
                              )
                              toast('已套用上一项打分设置', 'success')
                            }
                          : undefined
                      }
                    />
                  </div>
                </div>
              )
            }

            return (
              <div
                key={dish.id}
                className="group grid items-center gap-3 rounded-[10px] px-3 py-3 transition-colors hover:bg-[var(--neutral-1)]/75 dark:hover:bg-white/[0.03] lg:grid-cols-[26px_minmax(0,1fr)_86px_156px_78px_148px]"
              >
                <span className="font-mono text-[11.5px] font-medium tabular-nums text-[var(--min-ink-3)]">
                  {String(idx + 1).padStart(2, '0')}
                </span>
                <span className="min-w-0 text-left text-[12.5px] font-semibold text-[var(--min-ink)]">
                  {dish.name}
                </span>
                <div>
                  <PhotoRequirementBadge
                    requirePhoto={dish.requirePhoto}
                    photoCount={dish.photoCount}
                  />
                </div>
                <ScoreButtonBadges
                  scoreOptions={dish.scoreOptions}
                  scoreMode={dish.scoreMode}
                  allowNotApplicable={dish.allowNotApplicable}
                />
                <div>
                  <RectifyDeadlineBadge hours={dish.rectifyHours} />
                </div>
                <div className="flex shrink-0 items-center justify-end gap-0.5 whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => setEditingId(dish.id)}
                    className="inline-flex h-7 w-[64px] shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-[7px] text-[11.5px] font-semibold text-[var(--primary)] transition hover:bg-[var(--primary)]/10"
                  >
                    <Ico name="blueprint-pen" size={12} />
                    <span>编辑</span>
                  </button>
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => handleMoveDish(idx, -1)}
                    aria-label="上移"
                    className="grid h-7 w-7 place-items-center rounded-[7px] text-[var(--min-ink-3)] transition hover:bg-[var(--neutral-3)]/70 hover:text-[var(--min-ink)] active:scale-[0.96] disabled:pointer-events-none disabled:opacity-25 dark:hover:bg-[#242428]"
                  >
                    <Ico name="chevron-down" size={13} className="rotate-180" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === dishes.length - 1}
                    onClick={() => handleMoveDish(idx, 1)}
                    aria-label="下移"
                    className="grid h-7 w-7 place-items-center rounded-[7px] text-[var(--min-ink-3)] transition hover:bg-[var(--neutral-3)]/70 hover:text-[var(--min-ink)] active:scale-[0.96] disabled:pointer-events-none disabled:opacity-25 dark:hover:bg-[#242428]"
                  >
                    <Ico name="chevron-down" size={13} />
                  </button>
                  <button
                    type="button"
                    disabled={dishes.length <= 1}
                    onClick={() => setPendingDelete({ idx, name: dish.name })}
                    aria-label="删除"
                    className="grid h-7 w-7 place-items-center rounded-[7px] text-[var(--min-ink-3)] transition hover:bg-rose-500/10 hover:text-rose-500 active:scale-[0.96] disabled:pointer-events-none disabled:opacity-25"
                  >
                    <Ico name="trash" size={13} />
                  </button>
                </div>
              </div>
            )
          })}
        </div>

        {/* 底部新增菜品 */}
        <div className="space-y-2.5 rounded-[14px] bg-[var(--neutral-1)] p-3.5 dark:bg-[#141416]">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={newDishName}
              onChange={(e) => setNewDishName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  handleAddDish()
                }
              }}
              placeholder="输入重点专项菜品名称"
              className="h-9 min-w-0 flex-1 rounded-[9px] border border-[var(--neutral-8)] bg-[var(--surface)] px-3 text-[12.5px] text-[var(--min-ink)] placeholder:text-[var(--min-ink-3)] transition focus:border-[var(--primary)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/15 dark:bg-[#1f1f23]"
            />
            <button
              type="button"
              onClick={handleAddDish}
              className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-[9px] bg-[var(--primary)] px-4 text-[12.5px] font-semibold text-[var(--primary-foreground)] transition hover:opacity-95 active:scale-[0.985]"
            >
              <Ico name="plus" size={13} />
              <span>添加菜品</span>
            </button>
          </div>
          <ItemPhotoScoreControls
            value={newPhotoScore}
            onChange={setNewPhotoScore}
            onCopyPrevious={
              dishes.length > 0
                ? () => {
                    const last = dishes[dishes.length - 1]
                    if (!last) return
                    setNewPhotoScore((prev) => ({
                      ...prev,
                      scoreOptions: last.scoreOptions ? [...last.scoreOptions] : [],
                      scoreMode: last.scoreMode,
                      allowNotApplicable: Boolean(last.allowNotApplicable)
                    }))
                    toast('已套用上一项打分设置', 'success')
                  }
                : undefined
            }
          />
        </div>
      </div>

      <GlassDeleteConfirmModal
        open={Boolean(pendingDelete)}
        title="确认删除该专项菜品？"
        itemLabel={pendingDelete?.name ?? ''}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (!pendingDelete) return
          const targetIdx = pendingDelete.idx
          onChangeDishes(dishes.filter((_, i) => i !== targetIdx))
          setPendingDelete(null)
        }}
      />
    </div>
  )
}
