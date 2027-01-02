import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLocation, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import Ico from '@/components/Ico'
import {
  GLOBAL_SHORTCUTS,
  GUIDE_GROUP_LABELS,
  PAGE_GUIDES,
  resolveGuideIdFromPath,
  type GuideGroupKey,
  type PageGuideItem
} from '@/data/page-guides'
import {
  BACKDROP_TRANSITION,
  BACKDROP_VARIANTS,
  MODAL_VARIANTS,
  SPRING_PANEL
} from '@/lib/motion'
import {
  allowedDepartmentsOf,
  canAccessModule,
  canAccessOverview,
  canAccessStores,
  canViewOperationLogs,
  getSession,
  isAnyAdmin
} from '@/utils/auth'

export interface HelpCenterModalProps {
  open: boolean
  onClose: () => void
}

const GROUP_ORDER: GuideGroupKey[] = ['core', 'dept', 'apps', 'system']

function canUserViewGuide(guide: PageGuideItem): boolean {
  const session = getSession()
  if (!session) return true
  if (session.role === 'admin') return true
  if (guide.id === 'overview') return canAccessOverview(session)
  if (guide.id === 'stores') return canAccessStores(session)
  if (guide.id === 'training') return canAccessModule('training', session)
  if (guide.id === 'course-manage') return canAccessModule('course_manage', session)
  if (guide.id === 'patrol') return canAccessModule('patrol', session)
  if (guide.id === 'settings-permissions') return isAnyAdmin(session)
  if (guide.id === 'settings-logs') return canViewOperationLogs(session)
  if (guide.id.startsWith('dept-') && guide.id !== 'dept-todo') {
    const deptKey = guide.id.slice(5)
    const allowed = allowedDepartmentsOf(session)
    if (allowed && allowed.length > 0) {
      return allowed.some((k) => k === deptKey)
    }
  }
  return true
}

export default function HelpCenterModal({ open, onClose }: HelpCenterModalProps) {
  const location = useLocation()
  const navigate = useNavigate()

  const currentGuideId = useMemo(
    () => resolveGuideIdFromPath(location.pathname),
    [location.pathname]
  )

  const visibleGuides = useMemo(
    () => PAGE_GUIDES.filter((g) => canUserViewGuide(g)),
    [open]
  )

  const [selectedId, setSelectedId] = useState<string>(currentGuideId)
  const [keyword, setKeyword] = useState('')
  const [showShortcuts, setShowShortcuts] = useState(false)

  useEffect(() => {
    if (!open) return
    setKeyword('')
    setShowShortcuts(false)
    const hasCurrent = visibleGuides.some((g) => g.id === currentGuideId)
    setSelectedId(hasCurrent ? currentGuideId : (visibleGuides[0]?.id ?? 'home'))
  }, [open, currentGuideId, visibleGuides])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  const filteredGuides = useMemo(() => {
    const q = keyword.trim().toLowerCase()
    if (!q) return visibleGuides
    return visibleGuides.filter((g) => {
      const hay = [
        g.title,
        g.subtitle,
        g.audience,
        ...g.features.flatMap((f) => [f.title, f.detail]),
        ...g.workflow,
        ...g.tips.flatMap((t) => [t.q, t.a])
      ]
        .join(' ')
        .toLowerCase()
      return hay.includes(q)
    })
  }, [visibleGuides, keyword])

  const groupedGuides = useMemo(() => {
    return GROUP_ORDER.map((groupKey) => ({
      groupKey,
      label: GUIDE_GROUP_LABELS[groupKey],
      items: filteredGuides.filter((g) => g.group === groupKey)
    })).filter((g) => g.items.length > 0)
  }, [filteredGuides])

  const activeGuide = useMemo(() => {
    return (
      filteredGuides.find((g) => g.id === selectedId) ??
      visibleGuides.find((g) => g.id === selectedId) ??
      filteredGuides[0] ??
      visibleGuides[0] ??
      PAGE_GUIDES[0]
    )
  }, [filteredGuides, visibleGuides, selectedId])

  const isViewingCurrentPage = activeGuide.id === currentGuideId

  if (typeof document === 'undefined') return null

  return createPortal(
    <AnimatePresence>
      {open ? (
        <motion.div
          key="help-center-backdrop"
          variants={BACKDROP_VARIANTS}
          initial="hidden"
          animate="visible"
          exit="exit"
          transition={BACKDROP_TRANSITION}
          onClick={onClose}
          className="fixed inset-0 z-[140] flex items-center justify-center bg-black/45 p-3 backdrop-blur-[3px] sm:p-6"
        >
          <motion.div
            key="help-center-panel"
            variants={MODAL_VARIANTS}
            initial="hidden"
            animate="visible"
            exit="exit"
            transition={SPRING_PANEL}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="云阿蛮页面功能引导"
            className="flex h-[min(86vh,720px)] w-full max-w-[920px] flex-col overflow-hidden rounded-[22px] bg-[var(--neutral-2)] shadow-[0_28px_72px_-18px_rgba(0,0,0,0.45)]"
          >
            {/* 顶栏 */}
            <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[var(--line-soft)] px-5 py-3.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-[var(--primary)]/12 text-[var(--primary)]">
                  <Ico name="help" size={16} />
                </div>
                <div className="min-w-0">
                  <h2 className="truncate text-[15px] font-bold text-[var(--ink)]">
                    帮助中心 · 页面功能引导
                  </h2>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowShortcuts((v) => !v)}
                  className={`cursor-pointer rounded-lg px-2.5 py-1.5 text-[11.5px] font-medium transition active:scale-[0.985] ${
                    showShortcuts
                      ? 'bg-[var(--primary)]/12 text-[var(--primary)]'
                      : 'bg-[var(--neutral-3)] text-[var(--ink-2)] hover:text-[var(--ink)]'
                  }`}
                >
                  通用快捷操作
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="关闭帮助中心"
                  className="grid h-8 w-8 cursor-pointer place-items-center rounded-full bg-[var(--neutral-3)] text-[14px] text-[var(--ink-2)] transition hover:text-[var(--ink)] active:scale-95"
                >
                  ×
                </button>
              </div>
            </header>

            {/* 可折叠全局快捷操作条 */}
            {showShortcuts ? (
              <div className="grid shrink-0 grid-cols-1 gap-2 border-b border-[var(--line-soft)] bg-[var(--neutral-1)] px-5 py-3 sm:grid-cols-2">
                {GLOBAL_SHORTCUTS.map((sc) => (
                  <div
                    key={sc.key}
                    className="flex items-start gap-2.5 rounded-xl bg-[var(--neutral-2)] px-3 py-2"
                  >
                    <span className="shrink-0 rounded-md bg-[var(--neutral-3)] px-2 py-0.5 font-mono text-[10.5px] font-semibold text-[var(--ink)]">
                      {sc.key}
                    </span>
                    <span className="text-[11.5px] leading-[1.45] text-[var(--ink-2)]">
                      {sc.desc}
                    </span>
                  </div>
                ))}
              </div>
            ) : null}

            {/* 主体：左目录 + 右详情 */}
            <div className="flex min-h-0 flex-1 flex-col sm:flex-row">
              {/* 左侧页面目录 */}
              <aside className="flex shrink-0 flex-col border-b border-[var(--line-soft)] bg-[var(--neutral-1)] sm:w-[248px] sm:border-r sm:border-b-0">
                <div className="p-3">
                  <div className="relative">
                    <Ico
                      name="search"
                      size={13}
                      className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-[var(--ink-3)]"
                    />
                    <input
                      type="search"
                      value={keyword}
                      onChange={(e) => setKeyword(e.target.value)}
                      placeholder="搜索页面或功能关键词…"
                      className="h-8.5 w-full rounded-[10px] bg-[var(--neutral-2)] pr-3 pl-8 text-[12px] text-[var(--ink)] placeholder:text-[var(--ink-3)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/25"
                    />
                  </div>
                </div>

                <nav
                  aria-label="页面引导目录"
                  className="flex max-h-[140px] gap-1 overflow-x-auto px-3 pb-3 sm:max-h-none sm:flex-1 sm:flex-col sm:gap-3 sm:overflow-y-auto sm:overflow-x-hidden"
                >
                  {groupedGuides.length === 0 ? (
                    <div className="py-6 text-center text-[12px] text-[var(--ink-3)]">
                      未找到相关页面
                    </div>
                  ) : (
                    groupedGuides.map((group) => (
                      <div key={group.groupKey} className="flex shrink-0 items-center gap-1 sm:block sm:space-y-1">
                        <div className="hidden px-2 text-[10.5px] font-semibold tracking-wider text-[var(--ink-3)] sm:block">
                          {group.label}
                        </div>
                        {group.items.map((item) => {
                          const active = item.id === activeGuide.id
                          const isCurrent = item.id === currentGuideId
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => setSelectedId(item.id)}
                              className={`flex shrink-0 cursor-pointer items-center justify-between gap-2 rounded-[10px] px-2.5 py-2 text-left text-[12px] transition active:scale-[0.985] sm:w-full ${
                                active
                                  ? 'bg-[var(--primary)] font-semibold text-[var(--primary-foreground)]'
                                  : 'text-[var(--ink-2)] hover:bg-[var(--neutral-3)]/75 hover:text-[var(--ink)]'
                              }`}
                            >
                              <span className="flex min-w-0 items-center gap-2">
                                <Ico name={item.icon} size={13} className="shrink-0" />
                                <span className="truncate">{item.title.split(' · ')[0]}</span>
                              </span>
                              {isCurrent ? (
                                <span
                                  className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9.5px] font-semibold ${
                                    active
                                      ? 'bg-white/20 text-white'
                                      : 'bg-[var(--primary)]/12 text-[var(--primary)]'
                                  }`}
                                >
                                  当前
                                </span>
                              ) : null}
                            </button>
                          )
                        })}
                      </div>
                    ))
                  )}
                </nav>
              </aside>

              {/* 右侧具体页面功能引导内容 */}
              <main className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">
                <div className="space-y-5">
                  {/* 页面头部 */}
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-[18px] font-bold tracking-tight text-[var(--ink)]">
                          {activeGuide.title}
                        </h3>
                        {isViewingCurrentPage ? (
                          <span className="rounded-full bg-[var(--primary)]/12 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--primary)]">
                            当前所在页
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-1.5 text-[13px] leading-[1.6] text-[var(--ink-2)]">
                        {activeGuide.subtitle}
                      </p>
                      <div className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-[var(--neutral-3)]/80 px-2.5 py-1 text-[11px] font-medium text-[var(--ink-2)]">
                        <Ico name="users" size={11} className="text-[var(--ink-3)]" />
                        <span>适用角色：{activeGuide.audience}</span>
                      </div>
                    </div>

                    {!isViewingCurrentPage ? (
                      <button
                        type="button"
                        onClick={() => {
                          onClose()
                          navigate(activeGuide.route)
                        }}
                        className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-xl bg-[var(--neutral-3)] px-3 py-1.5 text-[12px] font-semibold text-[var(--ink)] transition hover:bg-[var(--primary)]/12 hover:text-[var(--primary)] active:scale-[0.985]"
                      >
                        <span>前往该页面</span>
                        <Ico name="chevron-right" size={13} />
                      </button>
                    ) : null}
                  </div>

                  {/* 核心功能拆解 */}
                  <section className="space-y-2.5">
                    <h4 className="text-[12.5px] font-bold tracking-wide text-[var(--ink)]">
                      核心功能
                    </h4>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {activeGuide.features.map((feat, idx) => (
                        <div
                          key={feat.title}
                          className="rounded-[16px] bg-[var(--neutral-1)] p-3.5"
                        >
                          <div className="flex items-center gap-2">
                            <span className="grid h-5 w-5 shrink-0 place-items-center rounded-md bg-[var(--primary)]/12 font-mono text-[10.5px] font-bold tabular-nums text-[var(--primary)]">
                              {idx + 1}
                            </span>
                            <span className="text-[13px] font-bold text-[var(--ink)]">
                              {feat.title}
                            </span>
                          </div>
                          <p className="mt-1.5 text-[12px] leading-[1.6] text-[var(--ink-2)]">
                            {feat.detail}
                          </p>
                        </div>
                      ))}
                    </div>
                  </section>

                  {/* 标准操作流程 */}
                  <section className="space-y-2.5">
                    <h4 className="text-[12.5px] font-bold tracking-wide text-[var(--ink)]">
                      操作流程
                    </h4>
                    <div className="space-y-2 rounded-[16px] bg-[var(--neutral-1)] p-3.5">
                      {activeGuide.workflow.map((step, idx) => (
                        <div key={step} className="flex items-start gap-2.5">
                          <span className="mt-0.5 shrink-0 rounded-full bg-[var(--neutral-3)] px-2 py-0.5 font-mono text-[10.5px] font-bold tabular-nums text-[var(--ink-2)]">
                            Step {idx + 1}
                          </span>
                          <p className="text-[12.5px] leading-[1.55] text-[var(--ink)]">{step}</p>
                        </div>
                      ))}
                    </div>
                  </section>

                  {/* 关键规则与常见问题 */}
                  {activeGuide.tips.length > 0 ? (
                    <section className="space-y-2.5">
                      <h4 className="text-[12.5px] font-bold tracking-wide text-[var(--ink)]">
                        规则与常见问题
                      </h4>
                      <div className="space-y-2">
                        {activeGuide.tips.map((tip) => (
                          <div
                            key={tip.q}
                            className="rounded-[14px] bg-[var(--neutral-1)] px-3.5 py-3"
                          >
                            <div className="text-[12.5px] font-semibold text-[var(--ink)]">
                              {tip.q}
                            </div>
                            <p className="mt-1 text-[12px] leading-[1.55] text-[var(--ink-2)]">
                              {tip.a}
                            </p>
                          </div>
                        ))}
                      </div>
                    </section>
                  ) : null}
                </div>
              </main>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body
  )
}
