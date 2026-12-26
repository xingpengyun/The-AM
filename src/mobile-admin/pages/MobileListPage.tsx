import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Ico from '@/components/Ico'
import { departmentByKey, departments, stageByKey, stages } from '@/data/org'
import { useWorkspaceTheme } from '@/lib/theme'
import { cn } from '@/lib/utils'
import type { Store } from '@/services/taskRecordApi'
import { useStores } from '@/services/taskRecordStore'
import type { DepartmentKey, StageKey } from '@/types/domain'
import { allowedDepartmentsOf, canAccessStores, getSession } from '@/utils/auth'
import MobileBottomSheet from '../components/MobileBottomSheet'

const PAGE_SIZE = 12

/**
 * Tab 3：100% 还原 Task Management「Today's Tasks」门店/待办列表页
 * - 纯白大圆角搜索卡 + 主紫/淡紫筛选按钮
 * - 独立纯白大圆角卡片（左上部门编号、右上淡彩阶段标、左下淡紫时间、右下粉彩阶段状态胶囊）
 */
export default function MobileListPage() {
  const navigate = useNavigate()
  const isDark = useWorkspaceTheme() === 'dark'
  const session = getSession()
  const allStores = useStores()
  const scope = allowedDepartmentsOf(session)
  const showStoresTitle = canAccessStores(session)

  const [keyword, setKeyword] = useState('')
  const [selectedDept, setSelectedDept] = useState<DepartmentKey | 'all'>('all')
  const [selectedStage, setSelectedStage] = useState<StageKey | 'all'>('all')
  const [filterOpen, setFilterOpen] = useState(false)
  const [activeStore, setActiveStore] = useState<Store | null>(null)
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)

  const sentinelRef = useRef<HTMLDivElement | null>(null)

  const allowedDepts = useMemo(() => {
    if (!scope || scope.length === 0) return departments
    return departments.filter((d) => scope.includes(d.key))
  }, [scope])

  const filteredStores = useMemo(() => {
    const q = keyword.trim().toLowerCase()
    return allStores.filter((s) => {
      if (scope && scope.length > 0 && !scope.includes(s.dept)) return false
      if (selectedDept !== 'all' && s.dept !== selectedDept) return false
      if (selectedStage !== 'all' && s.currentStage !== selectedStage) return false
      if (q) {
        const hay = `${s.name} ${s.code} ${s.city} ${s.region}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [allStores, scope, selectedDept, selectedStage, keyword])

  useEffect(() => {
    setVisibleCount(PAGE_SIZE)
  }, [keyword, selectedDept, selectedStage])

  const hasMore = visibleCount < filteredStores.length

  useEffect(() => {
    if (!hasMore || !sentinelRef.current) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisibleCount((prev) => Math.min(prev + PAGE_SIZE, filteredStores.length))
        }
      },
      { rootMargin: '120px' }
    )
    observer.observe(sentinelRef.current)
    return () => observer.disconnect()
  }, [hasMore, filteredStores.length])

  const displayList = useMemo(
    () => filteredStores.slice(0, visibleCount),
    [filteredStores, visibleCount]
  )

  const activeFilterCount = (selectedDept !== 'all' ? 1 : 0) + (selectedStage !== 'all' ? 1 : 0)

  const cardSurface = isDark
    ? 'border border-white/[0.08] bg-white/[0.045] shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_18px_38px_-18px_rgba(0,0,0,0.85)] backdrop-blur-2xl'
    : 'border border-white/95 bg-white/76 shadow-[inset_0_1px_0_rgba(255,255,255,1),0_18px_38px_-20px_rgba(15,23,42,0.14)] backdrop-blur-2xl'

  const BADGE_THEMES = [
    isDark ? 'bg-white/[0.07] text-[#60A5FA]' : 'bg-[#EEF2F9] text-[#2563EB]',
    isDark ? 'bg-white/[0.07] text-[#34D399]' : 'bg-[#EEF2F9] text-[#059669]',
    isDark ? 'bg-white/[0.07] text-[#FB7185]' : 'bg-[#EEF2F9] text-[#E11D48]',
    isDark ? 'bg-white/[0.07] text-[#C4B5FD]' : 'bg-[#EEF2F9] text-[#4F46E5]'
  ] as const

  return (
    <div className="space-y-4">
      <header className="flex items-center justify-between gap-3 px-0.5">
        <div className="flex items-center gap-2">
          <h1 className="text-[22px] font-bold tracking-[-0.02em]">
            {showStoresTitle ? '门店台账' : '部门待办'}
          </h1>
          <span
            className={cn(
              'grid h-5 min-w-[22px] place-items-center rounded-full px-1.5 text-[11px] font-bold tabular-nums',
              isDark ? 'bg-[#2E7CF6]/20 text-[#60A5FA]' : 'bg-[#2563EB]/10 text-[#2563EB]'
            )}
          >
            {filteredStores.length}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setFilterOpen(true)}
          className={cn(
            'flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-semibold transition-transform active:scale-95',
            activeFilterCount > 0
              ? 'bg-[#2563EB] text-white shadow-[0_6px_16px_-4px_rgba(37,99,235,0.52)]'
              : isDark
                ? 'border border-white/[0.08] bg-white/[0.06] text-[#CBD5E1] backdrop-blur-xl'
                : 'border border-white/95 bg-white/76 text-[#334155] shadow-[0_6px_16px_-8px_rgba(15,23,42,0.14)] backdrop-blur-xl'
          )}
        >
          <Ico name="filter" size={14} />
          <span>{activeFilterCount > 0 ? `筛选 · ${activeFilterCount}` : '筛选'}</span>
        </button>
      </header>

      {/* 大圆角毛玻璃搜索卡 */}
      <div className={cn('flex items-center gap-2.5 rounded-[18px] px-4 py-2.5', cardSurface)}>
        <Ico
          name="search"
          size={15}
          className={cn('shrink-0', isDark ? 'text-[#60A5FA]' : 'text-[#2563EB]')}
        />
        <input
          type="search"
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          placeholder="搜索门店名称、编号或城市…"
          className={cn(
            'w-full bg-transparent text-[14px] outline-none placeholder:text-[13px]',
            isDark
              ? 'text-white placeholder:text-white/40'
              : 'text-[#24252C] placeholder:text-[#6E6A7C]'
          )}
        />
      </div>

      {/* 独立纯白任务卡列表（Today's Tasks 风格） */}
      {displayList.length === 0 ? (
        <div
          className={cn(
            'rounded-[18px] p-10 text-center text-[13px]',
            isDark ? 'text-white/50' : 'text-[#6E6A7C]',
            cardSurface
          )}
        >
          暂无符合条件的记录
        </div>
      ) : (
        <div className="space-y-3">
          {displayList.map((store, idx) => {
            const stage = stageByKey[store.currentStage]
            const dept = departmentByKey[store.dept]
            const stageNo = Number(store.currentStage.replace('s', '')) || 1
            const statusPill =
              stageNo >= 10
                ? isDark
                  ? 'bg-[#5F33E1]/22 text-[#c4b5fd]'
                  : 'bg-[#EDE8FF] text-[#5F33E1]'
                : stageNo >= 6
                  ? isDark
                    ? 'bg-[#FF7D53]/20 text-[#ffb499]'
                    : 'bg-[#FFE9E1] text-[#FF7D53]'
                  : isDark
                    ? 'bg-[#0087FF]/20 text-[#7cc4ff]'
                    : 'bg-[#E3F2FF] text-[#0087FF]'

            return (
              <button
                key={store.id}
                type="button"
                onClick={() => setActiveStore(store)}
                className={cn(
                  'w-full rounded-[18px] p-4 text-left transition-transform duration-150 active:scale-[0.985]',
                  cardSurface
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <span
                    className={cn(
                      'truncate text-[11px] font-medium',
                      isDark ? 'text-white/50' : 'text-[#6E6A7C]'
                    )}
                  >
                    {dept?.short ?? store.dept} · {store.city} · {store.code}
                  </span>
                  <span
                    className={cn(
                      'grid h-7 shrink-0 place-items-center rounded-[8px] px-2 text-[10.5px] font-bold',
                      BADGE_THEMES[idx % BADGE_THEMES.length]
                    )}
                  >
                    {stage?.name ?? '推进中'}
                  </span>
                </div>

                <div className="mt-1 truncate text-[15px] font-semibold tracking-[-0.01em]">
                  {store.name}
                </div>

                <div className="mt-2.5 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11.5px] font-medium tabular-nums text-[#AB94FF]">
                    <svg width="13" height="13" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
                      <path d="M8 1.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13Zm.6 3.25a.6.6 0 0 0-1.2 0v3.5c0 .22.12.42.31.53l2.4 1.35a.6.6 0 1 0 .58-1.05L8.6 7.9V4.75Z" />
                    </svg>
                    <span>{store.updatedAt || '近期更新'}</span>
                  </span>
                  <span className={cn('shrink-0 rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold', statusPill)}>
                    {stage?.name ?? store.currentStage}
                  </span>
                </div>
              </button>
            )
          })}

          {hasMore ? (
            <div ref={sentinelRef} className="py-2 text-center text-[12px] text-[#6E6A7C] dark:text-white/45">
              加载更多…
            </div>
          ) : (
            <div className="py-2 text-center text-[11.5px] text-[#6E6A7C] dark:text-white/45">
              已显示全部 {filteredStores.length} 项
            </div>
          )}
        </div>
      )}

      {/* 底部筛选抽屉 */}
      <MobileBottomSheet
        open={filterOpen}
        onOpenChange={setFilterOpen}
        title="筛选条件"
        footer={
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => {
                setSelectedDept('all')
                setSelectedStage('all')
              }}
              className="h-12 rounded-[14px] bg-[#EDE8FF] text-[14px] font-semibold text-[#5F33E1] active:scale-[0.98] dark:bg-[#5F33E1]/20 dark:text-[#c4b5fd]"
            >
              重置
            </button>
            <button
              type="button"
              onClick={() => setFilterOpen(false)}
              className="h-12 rounded-[14px] bg-[#5F33E1] text-[14px] font-bold text-white shadow-[0_8px_20px_-6px_rgba(95,51,225,0.6)] active:scale-[0.98]"
            >
              确定
            </button>
          </div>
        }
      >
        <div className="space-y-5 py-1">
          {allowedDepts.length > 1 ? (
            <div className="space-y-2.5">
              <div className="text-[12px] font-medium text-[#6E6A7C] dark:text-white/55">归属部门</div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedDept('all')}
                  className={cn(
                    'min-h-[36px] rounded-[10px] px-3.5 text-[13px] font-semibold transition-transform active:scale-95',
                    selectedDept === 'all'
                      ? 'bg-[#5F33E1] text-white'
                      : 'bg-[#EDE8FF] text-[#5F33E1] dark:bg-[#5F33E1]/18 dark:text-[#c4b5fd]'
                  )}
                >
                  全部
                </button>
                {allowedDepts.map((d) => (
                  <button
                    key={d.key}
                    type="button"
                    onClick={() => setSelectedDept(d.key)}
                    className={cn(
                      'min-h-[36px] rounded-[10px] px-3.5 text-[13px] font-semibold transition-transform active:scale-95',
                      selectedDept === d.key
                        ? 'bg-[#5F33E1] text-white'
                        : 'bg-[#EDE8FF] text-[#5F33E1] dark:bg-[#5F33E1]/18 dark:text-[#c4b5fd]'
                    )}
                  >
                    {d.short}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <div className="space-y-2.5">
            <div className="text-[12px] font-medium text-[#6E6A7C] dark:text-white/55">推进阶段</div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setSelectedStage('all')}
                className={cn(
                  'min-h-[36px] rounded-[10px] px-3.5 text-[13px] font-semibold transition-transform active:scale-95',
                  selectedStage === 'all'
                    ? 'bg-[#5F33E1] text-white'
                    : 'bg-[#EDE8FF] text-[#5F33E1] dark:bg-[#5F33E1]/18 dark:text-[#c4b5fd]'
                )}
              >
                全部阶段
              </button>
              {stages.map((st) => (
                <button
                  key={st.key}
                  type="button"
                  onClick={() => setSelectedStage(st.key)}
                  className={cn(
                    'min-h-[36px] rounded-[10px] px-3.5 text-[13px] font-semibold tabular-nums transition-transform active:scale-95',
                    selectedStage === st.key
                      ? 'bg-[#5F33E1] text-white'
                      : 'bg-[#EDE8FF] text-[#5F33E1] dark:bg-[#5F33E1]/18 dark:text-[#c4b5fd]'
                  )}
                >
                  {st.name}
                </button>
              ))}
            </div>
          </div>
        </div>
      </MobileBottomSheet>

      {/* 门店详情抽屉 */}
      <MobileBottomSheet
        open={Boolean(activeStore)}
        onOpenChange={(open) => {
          if (!open) setActiveStore(null)
        }}
        title={activeStore?.name ?? '门店详情'}
        description={
          activeStore ? `${activeStore.code} · ${activeStore.city} ${activeStore.region}` : undefined
        }
        footer={
          activeStore ? (
            <button
              type="button"
              onClick={() => {
                const { dept, currentStage } = activeStore
                setActiveStore(null)
                navigate(`/dept/${dept}/stage/${currentStage}`)
              }}
              className="flex h-12 w-full items-center justify-center rounded-[16px] bg-[#5F33E1] text-[14.5px] font-bold text-white shadow-[0_10px_22px_-8px_rgba(95,51,225,0.6)] active:scale-[0.98]"
            >
              前往处理任务
            </button>
          ) : null
        }
      >
        {activeStore ? (
          <div className="grid grid-cols-2 gap-2.5 py-1">
            <div className="rounded-[14px] bg-[var(--bg-surface-subtle)] p-3.5">
              <div className="text-[11.5px] text-[#6E6A7C] dark:text-white/55">当前阶段</div>
              <div className="mt-1 text-[14px] font-semibold">
                {stageByKey[activeStore.currentStage]?.name ?? '推进中'}
              </div>
            </div>
            <div className="rounded-[14px] bg-[var(--bg-surface-subtle)] p-3.5">
              <div className="text-[11.5px] text-[#6E6A7C] dark:text-white/55">主责部门</div>
              <div className="mt-1 text-[14px] font-semibold">
                {departmentByKey[activeStore.dept]?.name ?? activeStore.dept}
              </div>
            </div>
          </div>
        ) : null}
      </MobileBottomSheet>
    </div>
  )
}
