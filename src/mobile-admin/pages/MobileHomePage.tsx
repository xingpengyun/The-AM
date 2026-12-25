import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Ico from '@/components/Ico'
import type { IconName } from '@/data/icons'
import { fmtNum, provinceStoreTotal } from '@/data/business'
import { departmentByKey, stageByKey } from '@/data/org'
import { useWorkspaceTheme } from '@/lib/theme'
import { cn } from '@/lib/utils'
import type { Store } from '@/services/taskRecordApi'
import { useStores } from '@/services/taskRecordStore'
import { allowedDepartmentsOf, canAccessModule, canAccessStores, getSession } from '@/utils/auth'
import MobileBottomSheet from '../components/MobileBottomSheet'
import ProgressRing from '../components/ProgressRing'

/**
 * Tab 1：100% 统一 Task Management & To-do List App 视觉风格（与阿蛮学院首页完全同源）
 * 1. 顶部渐变头像问候行（你好！+ 姓名）+ 淡紫「阿蛮学院」切换胶囊
 * 2. 主紫总览大卡片（#5F33E1）+ 76px 粗白进度圆环 + 淡紫白快捷按钮
 * 3. 「快捷业务」横向淡彩卡片流（冰蓝 #E7F3FF / 暖桃橙 #FFE9E1 / 淡紫 #EFEAFF）
 * 4. 「近期推进门店」Task Groups 独立纯白大圆角卡片 + 粉/紫/橙/蓝彩色进度圆环
 */
export default function MobileHomePage() {
  const navigate = useNavigate()
  const isDark = useWorkspaceTheme() === 'dark'
  const session = getSession()
  const allStores = useStores()
  const scope = allowedDepartmentsOf(session)
  const canAccessAcademy = canAccessModule('course_manage', session)
  const canInspection = canAccessModule('inspection', session)
  const canTraining = canAccessModule('training', session)
  const canStores = canAccessStores(session)

  const [selectedStore, setSelectedStore] = useState<Store | null>(null)

  const visibleStores = useMemo(() => {
    if (!scope || scope.length === 0) return allStores
    return allStores.filter((s) => scope.includes(s.dept))
  }, [allStores, scope])

  const sprintCount = useMemo(
    () => visibleStores.filter((s) => Number(s.currentStage.replace('s', '')) >= 8).length,
    [visibleStores]
  )

  const avgStagePct = useMemo(() => {
    if (visibleStores.length === 0) return 0
    const total = visibleStores.reduce((sum, s) => {
      const n = Number(s.currentStage.replace('s', '')) || 1
      return sum + Math.round((n / 11) * 100)
    }, 0)
    return Math.round(total / visibleStores.length)
  }, [visibleStores])

  const displayName = session?.displayName ?? '伙伴'

  const quickEntries: Array<{
    key: string
    tag: string
    title: string
    sub: string
    icon: IconName
    to: string
    progress: number
  }> = [
    {
      key: 'stores',
      tag: 'S1–S11 全链路',
      title: '全门店台账',
      sub: `${visibleStores.length} 家推进中`,
      icon: 'store',
      to: canStores ? '/m-admin/list' : '/m-admin/workbench',
      progress: visibleStores.length > 0 ? Math.max(18, avgStagePct) : 35
    },
    {
      key: 'inspection',
      tag: '日常运维',
      title: canInspection ? '督导巡店' : '业务工作台',
      sub: canInspection ? '现场评分与定位打卡' : '全部授权部门入口',
      icon: canInspection ? 'clipboard' : 'grid',
      to: canInspection ? '/inspection' : '/m-admin/workbench',
      progress: 68
    },
    {
      key: 'training',
      tag: '开店赋能',
      title: canTraining ? '加盟商排期与赋能' : '全链路部门看板',
      sub: canTraining ? '开店计划 · 培训跟踪' : '跨部门阶段进度',
      icon: canTraining ? 'users' : 'layers',
      to: canTraining ? '/training' : '/m-admin/workbench',
      progress: 52
    }
  ]

  const IN_PROGRESS_THEMES = [
    {
      cardBg: isDark ? 'bg-[#0087FF]/14' : 'bg-[#E7F3FF]',
      iconBg: isDark ? 'bg-[#F478B8]/22 text-[#F478B8]' : 'bg-[#FFE4F2] text-[#F478B8]',
      barTrack: isDark ? 'bg-white/12' : 'bg-white',
      barFill: 'bg-[#0087FF]'
    },
    {
      cardBg: isDark ? 'bg-[#FF7D53]/14' : 'bg-[#FFE9E1]',
      iconBg: isDark ? 'bg-[#FF7D53]/24 text-[#ffb499]' : 'bg-[#FFE0D1] text-[#FF7D53]',
      barTrack: isDark ? 'bg-white/12' : 'bg-white',
      barFill: 'bg-[#FF7D53]'
    },
    {
      cardBg: isDark ? 'bg-[#9260F4]/14' : 'bg-[#EFEAFF]',
      iconBg: isDark ? 'bg-[#9260F4]/24 text-[#c4b5fd]' : 'bg-[#E4D9FF] text-[#5F33E1]',
      barTrack: isDark ? 'bg-white/12' : 'bg-white',
      barFill: 'bg-[#5F33E1]'
    }
  ] as const

  const GROUP_THEMES = [
    {
      iconBg: isDark ? 'bg-[#F478B8]/18 text-[#F478B8]' : 'bg-[#FFE4F2] text-[#F478B8]',
      ringColor: '#F478B8',
      ringTrack: 'rgba(244, 120, 184, 0.18)'
    },
    {
      iconBg: isDark ? 'bg-[#9260F4]/18 text-[#c4b5fd]' : 'bg-[#EDE4FF] text-[#9260F4]',
      ringColor: '#9260F4',
      ringTrack: 'rgba(146, 96, 244, 0.18)'
    },
    {
      iconBg: isDark ? 'bg-[#FF9142]/18 text-[#ffb884]' : 'bg-[#FFE6D4] text-[#FF9142]',
      ringColor: '#FF9142',
      ringTrack: 'rgba(255, 145, 66, 0.18)'
    },
    {
      iconBg: isDark ? 'bg-[#0087FF]/18 text-[#7cc4ff]' : 'bg-[#E3F2FF] text-[#0087FF]',
      ringColor: '#0087FF',
      ringTrack: 'rgba(0, 135, 255, 0.18)'
    }
  ] as const

  return (
    <div className="space-y-5">
      {/* 顶部头像问候行 + 阿蛮学院轻切换（与阿蛮学院首页 100% 对称） */}
      <header className="flex items-center justify-between gap-3 px-0.5">
        <div className="flex min-w-0 items-center gap-3">
          <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#5F33E1] to-[#9260F4] text-[15px] font-bold text-white shadow-[0_8px_18px_-6px_rgba(95,51,225,0.55)]">
            {displayName.slice(0, 1)}
          </div>
          <div className="min-w-0">
            <p className={cn('text-[12px] font-medium', isDark ? 'text-white/55' : 'text-[#6E6A7C]')}>
              你好！
            </p>
            <h1 className="truncate text-[19px] leading-tight font-bold tracking-[-0.02em]">
              {displayName}
            </h1>
          </div>
        </div>

        {canAccessAcademy ? (
          <button
            type="button"
            onClick={() => navigate('/course-manage')}
            className={cn(
              'flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[12px] font-semibold transition-transform active:scale-95',
              isDark
                ? 'bg-[#5F33E1]/22 text-[#c4b5fd]'
                : 'bg-[#EDE8FF] text-[#5F33E1]'
            )}
          >
            <Ico name="graduation" size={14} />
            <span>阿蛮学院</span>
          </button>
        ) : null}
      </header>

      {/* 主紫总览大卡（100% 还原 Figma Home #5F33E1 Hero Card + 粗白进度圆环） */}
      <section className="relative flex items-center justify-between gap-4 overflow-hidden rounded-[24px] bg-[#5F33E1] p-5 text-white shadow-[0_16px_34px_-12px_rgba(95,51,225,0.55)]">
        <div className="relative z-10 flex min-w-0 flex-1 flex-col items-start gap-4">
          <div className="space-y-1">
            <p className="text-[14.5px] leading-snug font-medium text-white/95">
              全国在网 <span className="font-bold tabular-nums">{fmtNum(provinceStoreTotal)}</span> 家
            </p>
            <p className="text-[11.5px] text-white/75 tabular-nums">
              推进中 {visibleStores.length} 家 · 冲刺开业 {sprintCount} 家
            </p>
          </div>

          <button
            type="button"
            onClick={() => navigate(canStores ? '/m-admin/list' : '/m-admin/workbench')}
            className="rounded-[12px] bg-[#EEE9FF] px-4 py-2 text-[13px] font-bold text-[#5F33E1] shadow-sm transition-transform active:scale-95"
          >
            查看门店台账
          </button>
        </div>

        <div className="relative z-10 shrink-0">
          <ProgressRing
            value={avgStagePct}
            size={76}
            strokeWidth={7}
            trackColor="rgba(255,255,255,0.24)"
            progressColor="#FFFFFF"
            labelClassName="text-[14px] font-bold text-white"
          />
        </div>
      </section>

      {/* 快捷业务：横向淡彩进度卡（In Progress 风格） */}
      <section className="space-y-3">
        <div className="flex items-center gap-2 px-0.5">
          <h2 className="text-[18px] font-bold tracking-[-0.02em]">核心业务</h2>
          <span
            className={cn(
              'grid h-5 min-w-[20px] place-items-center rounded-full px-1.5 text-[11px] font-bold tabular-nums',
              isDark ? 'bg-[#5F33E1]/22 text-[#c4b5fd]' : 'bg-[#EDE8FF] text-[#5F33E1]'
            )}
          >
            {quickEntries.length}
          </span>
        </div>

        <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {quickEntries.map((entry, idx) => {
            const theme = IN_PROGRESS_THEMES[idx % IN_PROGRESS_THEMES.length]
            return (
              <button
                key={entry.key}
                type="button"
                onClick={() => navigate(entry.to)}
                className={cn(
                  'flex min-h-[126px] w-[204px] shrink-0 snap-start flex-col justify-between rounded-[20px] p-4 text-left transition-transform duration-150 active:scale-[0.98]',
                  theme.cardBg
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={cn(
                      'truncate text-[11.5px] font-medium',
                      isDark ? 'text-white/60' : 'text-[#6E6A7C]'
                    )}
                  >
                    {entry.tag}
                  </span>
                  <span
                    className={cn(
                      'grid h-7 w-7 shrink-0 place-items-center rounded-[9px]',
                      theme.iconBg
                    )}
                  >
                    <Ico name={entry.icon} size={14} />
                  </span>
                </div>

                <div className="mt-2">
                  <div className="truncate text-[15px] font-semibold tracking-[-0.01em]">
                    {entry.title}
                  </div>
                  <div
                    className={cn(
                      'mt-0.5 truncate text-[11.5px]',
                      isDark ? 'text-white/55' : 'text-[#6E6A7C]'
                    )}
                  >
                    {entry.sub}
                  </div>
                </div>

                <div className={cn('mt-3 h-[6px] w-full overflow-hidden rounded-full', theme.barTrack)}>
                  <div
                    style={{ width: `${entry.progress}%` }}
                    className={cn('h-full rounded-full', theme.barFill)}
                  />
                </div>
              </button>
            )
          })}
        </div>
      </section>

      {/* 近期推进门店：Task Groups 独立纯白大圆角卡片 + 彩色进度圆环 */}
      <section className="space-y-3">
        <div className="flex items-center justify-between px-0.5">
          <div className="flex items-center gap-2">
            <h2 className="text-[18px] font-bold tracking-[-0.02em]">近期推进门店</h2>
            <span
              className={cn(
                'grid h-5 min-w-[20px] place-items-center rounded-full px-1.5 text-[11px] font-bold tabular-nums',
                isDark ? 'bg-[#5F33E1]/22 text-[#c4b5fd]' : 'bg-[#EDE8FF] text-[#5F33E1]'
              )}
            >
              {visibleStores.length}
            </span>
          </div>
          <button
            type="button"
            onClick={() => navigate('/m-admin/list')}
            className={cn(
              'text-[12px] font-semibold active:opacity-70',
              isDark ? 'text-[#b9a5ff]' : 'text-[#5F33E1]'
            )}
          >
            查看全部
          </button>
        </div>

        {visibleStores.length === 0 ? (
          <div
            className={cn(
              'rounded-[18px] p-8 text-center text-[13px]',
              isDark
                ? 'bg-[#1A1A1D] text-white/50 shadow-[0_12px_28px_-16px_rgba(0,0,0,0.72)]'
                : 'bg-white text-[#6E6A7C] shadow-[0_8px_24px_-12px_rgba(36,37,44,0.08)]'
            )}
          >
            暂无推进中的门店
          </div>
        ) : (
          <div className="space-y-3">
            {visibleStores.slice(0, 6).map((store, index) => {
              const stage = stageByKey[store.currentStage]
              const dept = departmentByKey[store.dept]
              const stageNo = Number(store.currentStage.replace('s', '')) || 1
              const pct = Math.round((stageNo / 11) * 100)
              const theme = GROUP_THEMES[index % GROUP_THEMES.length]
              return (
                <button
                  key={store.id}
                  type="button"
                  onClick={() => setSelectedStore(store)}
                  className={cn(
                    'flex min-h-[70px] w-full items-center justify-between gap-3 rounded-[18px] px-4 py-3.5 text-left transition-transform duration-150 active:scale-[0.985]',
                    isDark
                      ? 'bg-[#1A1A1D] shadow-[0_12px_28px_-16px_rgba(0,0,0,0.72)]'
                      : 'bg-white shadow-[0_8px_24px_-12px_rgba(36,37,44,0.08)]'
                  )}
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <span
                      className={cn(
                        'grid h-10 w-10 shrink-0 place-items-center rounded-[12px] font-mono text-[12px] font-bold tabular-nums',
                        theme.iconBg
                      )}
                    >
                      {stage?.no ?? store.currentStage.toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-[14.5px] font-semibold tracking-[-0.01em]">
                        {store.name}
                      </div>
                      <div
                        className={cn(
                          'mt-0.5 truncate text-[11.5px]',
                          isDark ? 'text-white/55' : 'text-[#6E6A7C]'
                        )}
                      >
                        {stage?.name ?? store.currentStage} · {dept?.short ?? store.dept} · {store.city}
                      </div>
                    </div>
                  </div>

                  <ProgressRing
                    value={pct}
                    size={44}
                    strokeWidth={4}
                    trackColor={theme.ringTrack}
                    progressColor={theme.ringColor}
                    labelClassName={cn(
                      'text-[10px] font-bold',
                      isDark ? 'text-white' : 'text-[#24252C]'
                    )}
                  />
                </button>
              )
            })}
          </div>
        )}
      </section>

      {/* 门店详情底部抽屉 */}
      <MobileBottomSheet
        open={Boolean(selectedStore)}
        onOpenChange={(open) => {
          if (!open) setSelectedStore(null)
        }}
        title={selectedStore?.name ?? '门店详情'}
        description={
          selectedStore ? `${selectedStore.code} · ${selectedStore.city} ${selectedStore.region}` : undefined
        }
        footer={
          selectedStore ? (
            <button
              type="button"
              onClick={() => {
                const { dept, currentStage } = selectedStore
                setSelectedStore(null)
                navigate(`/dept/${dept}/stage/${currentStage}`)
              }}
              className="flex h-12 w-full items-center justify-center rounded-[16px] bg-[#5F33E1] text-[14.5px] font-bold text-white shadow-[0_10px_22px_-8px_rgba(95,51,225,0.6)] active:scale-[0.98]"
            >
              进入阶段看板
            </button>
          ) : null
        }
      >
        {selectedStore ? (
          <div className="grid grid-cols-2 gap-3 py-1">
            <div className="rounded-[16px] bg-[var(--bg-surface-subtle)] p-3.5">
              <div className="text-[11.5px] text-[#6E6A7C] dark:text-white/55">当前阶段</div>
              <div className="mt-1 text-[14.5px] font-bold">
                {stageByKey[selectedStore.currentStage]?.no}{' '}
                {stageByKey[selectedStore.currentStage]?.name}
              </div>
            </div>
            <div className="rounded-[16px] bg-[var(--bg-surface-subtle)] p-3.5">
              <div className="text-[11.5px] text-[#6E6A7C] dark:text-white/55">主责部门</div>
              <div className="mt-1 text-[14.5px] font-bold">
                {departmentByKey[selectedStore.dept]?.name ?? selectedStore.dept}
              </div>
            </div>
          </div>
        ) : null}
      </MobileBottomSheet>
    </div>
  )
}
