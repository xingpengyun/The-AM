import { useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import type { PatrolChecklistItem } from '@/data/patrol-reports'

export interface GroupedChecklistViewerProps {
  checklist: PatrolChecklistItem[]
}

function splitGroup(raw: string): { main: string; sub: string } {
  const parts = raw.split(/\s*·\s*/)
  if (parts.length >= 2) {
    return { main: parts[0]!.trim(), sub: parts.slice(1).join(' · ').trim() }
  }
  return { main: raw.trim() || '检查项', sub: '' }
}

function badgeMeta(item: PatrolChecklistItem): { label: string; cls: string } {
  if (item.notApplicable) {
    return {
      label: '不适用',
      cls: 'bg-[var(--neutral-4)] text-[var(--ink-3)] dark:bg-[#2a2a30]'
    }
  }
  if (!item.passed) {
    const scoreText =
      item.selectedScore !== undefined ? `${item.selectedScore}分 · 异常` : '异常'
    return {
      label: scoreText,
      cls: 'bg-[var(--min-coral-soft)] text-[var(--min-coral-ink)]'
    }
  }
  if (item.selectedScore !== undefined && item.selectedScore > 0) {
    const cls =
      item.selectedScore >= 3
        ? 'bg-[var(--min-lavender-soft)] text-[var(--min-lavender-ink)]'
        : item.selectedScore >= 2
          ? 'bg-[var(--min-amber-soft)] text-[var(--min-amber-ink)]'
          : 'bg-[var(--min-mint-soft)] text-[var(--min-mint-ink)]'
    return { label: `+${item.selectedScore}分`, cls }
  }
  if (item.selectedScore === undefined && item.scoreOptions?.some((v) => v > 0)) {
    return {
      label: '未打分',
      cls: 'bg-[var(--neutral-4)] text-[var(--ink-3)] dark:bg-[#2a2a30]'
    }
  }
  return {
    label: '合格',
    cls: 'bg-[var(--min-mint-soft)] text-[var(--min-mint-ink)]'
  }
}

export function GroupedChecklistViewer({ checklist }: GroupedChecklistViewerProps) {
  const [lightboxPhoto, setLightboxPhoto] = useState<string | null>(null)

  const { mainGroups, issueItems } = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string
        items: Array<PatrolChecklistItem & { _main: string; _sub: string }>
        subKeys: string[]
        hasDirectItems: boolean
        issueCount: number
      }
    >()
    const issues: Array<PatrolChecklistItem & { _main: string; _sub: string }> = []

    for (const item of checklist) {
      const { main, sub } = splitGroup(item.group)
      const enriched = { ...item, _main: main, _sub: sub }
      if (!item.passed && !item.notApplicable) {
        issues.push(enriched)
      }
      let bucket = map.get(main)
      if (!bucket) {
        bucket = { key: main, items: [], subKeys: [], hasDirectItems: false, issueCount: 0 }
        map.set(main, bucket)
      }
      bucket.items.push(enriched)
      if (sub) {
        if (!bucket.subKeys.includes(sub)) {
          bucket.subKeys.push(sub)
        }
      } else {
        bucket.hasDirectItems = true
      }
      if (!item.passed && !item.notApplicable) {
        bucket.issueCount += 1
      }
    }

    for (const bucket of map.values()) {
      if (bucket.subKeys.length > 0 && bucket.hasDirectItems && !bucket.subKeys.includes('通用')) {
        bucket.subKeys.push('通用')
      }
    }

    return {
      mainGroups: Array.from(map.values()),
      issueItems: issues
    }
  }, [checklist])

  /* 有异常时默认优先定位到「仅看异常」，否则定位到第一个大类 */
  const [activeTab, setActiveTab] = useState<string>(() =>
    issueItems.length > 0 ? '__issues__' : (mainGroups[0]?.key ?? '__all__')
  )
  const [activeSub, setActiveSub] = useState<string>('__all_sub__')

  const activeGroup = mainGroups.find((g) => g.key === activeTab) ?? null
  const showSubTabs = Boolean(activeGroup && activeGroup.subKeys.length > 1)

  const visibleItems = useMemo(() => {
    if (activeTab === '__issues__') return issueItems
    if (!activeGroup) return []
    if (!showSubTabs || activeSub === '__all_sub__') return activeGroup.items
    return activeGroup.items.filter((i) => (i._sub || '通用') === activeSub)
  }, [activeTab, activeGroup, showSubTabs, activeSub, issueItems])

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-[12px] font-bold text-[var(--ink)]">检查明细</h4>

        {/* 一级分类切换胶囊 */}
        <div className="flex flex-wrap items-center gap-1.5">
          {issueItems.length > 0 ? (
            <button
              type="button"
              onClick={() => {
                setActiveTab('__issues__')
                setActiveSub('__all_sub__')
              }}
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] font-semibold transition active:scale-95 ${
                activeTab === '__issues__'
                  ? 'bg-rose-500 text-white'
                  : 'bg-[var(--min-coral-soft)] text-[var(--min-coral-ink)] hover:opacity-90'
              }`}
            >
              <span>异常项</span>
              <span className="font-mono text-[11px] tabular-nums">{issueItems.length}</span>
            </button>
          ) : null}

          {mainGroups.map((grp) => {
            const active = activeTab === grp.key
            return (
              <button
                key={grp.key}
                type="button"
                onClick={() => {
                  setActiveTab(grp.key)
                  setActiveSub(grp.subKeys.length > 1 ? grp.subKeys[0]! : '__all_sub__')
                }}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] font-semibold transition active:scale-95 ${
                  active
                    ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                    : 'bg-[var(--neutral-3)] text-[var(--ink-2)] hover:text-[var(--ink)] dark:bg-[#242428]'
                }`}
              >
                <span>{grp.key}</span>
                <span className="font-mono text-[10.5px] tabular-nums opacity-75">
                  {grp.items.length}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {/* 二级子分类切换（例如 QSC管控下的 品牌形象 / 菜品制作标准 / 服务规范 / 卫生） */}
      {showSubTabs && activeGroup ? (
        <div className="flex flex-wrap items-center gap-1.5">
          {activeGroup.subKeys.map((sub) => {
            const active = activeSub === sub
            return (
              <button
                key={sub}
                type="button"
                onClick={() => setActiveSub(sub)}
                className={`rounded-lg px-2.5 py-1 text-[11.5px] font-semibold transition active:scale-95 ${
                  active
                    ? 'bg-[var(--primary)]/14 text-[var(--primary)]'
                    : 'text-[var(--ink-3)] hover:bg-[var(--neutral-3)]/70 hover:text-[var(--ink)]'
                }`}
              >
                {sub}
              </button>
            )
          })}
        </div>
      ) : null}

      {/* 当前分类明细网格 */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {visibleItems.map((item) => {
          const badge = badgeMeta(item)
          return (
            <div
              key={item.id}
              className="rounded-xl bg-[var(--neutral-3)] px-3 py-2.5 text-[12px] dark:bg-[#242428]"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  {activeTab === '__issues__' ? (
                    <span className="mr-1.5 text-[11px] font-semibold text-[var(--ink-3)]">
                      {item._sub ? `${item._main} · ${item._sub}` : item._main}
                    </span>
                  ) : null}
                  <span className="whitespace-pre-line font-medium text-[var(--ink)]">{item.title}</span>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 font-mono text-[10.5px] font-semibold tabular-nums ${badge.cls}`}
                >
                  {badge.label}
                </span>
              </div>
              {item.note ? (
                <p className="mt-1 whitespace-pre-line text-[11.5px] leading-relaxed text-[var(--ink-2)]">
                  {item.note}
                </p>
              ) : null}
              {item.photos && item.photos.length > 0 ? (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {item.photos.map((src, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setLightboxPhoto(src)}
                      className="h-12 w-12 overflow-hidden rounded-lg bg-black/10 transition hover:opacity-90"
                    >
                      <img
                        src={src}
                        alt={`${item.title} 现场照 ${idx + 1}`}
                        className="h-full w-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          )
        })}
      </div>

      {typeof document !== 'undefined' && lightboxPhoto
        ? createPortal(
            <div
              onClick={() => setLightboxPhoto(null)}
              className="fixed inset-0 z-[150] flex items-center justify-center bg-black/80 p-4 backdrop-blur-xs"
            >
              <img
                src={lightboxPhoto}
                alt="现场照片大图"
                onClick={(e) => e.stopPropagation()}
                className="max-h-[88vh] max-w-[92vw] rounded-2xl object-contain shadow-2xl"
              />
            </div>,
            document.body
          )
        : null}
    </div>
  )
}
