import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Ico from '@/components/Ico'
import type { IconName } from '@/data/icons'
import type { LocationReviewItem } from '@/data/location-reviews'
import {
  markNotificationRead,
  notificationTargetUrl,
  type AppNotification
} from '@/data/notifications'
import type { StoreRecord } from '@/data/stores'
import { useWorkspaceTheme } from '@/lib/theme'
import { cn } from '@/lib/utils'
import MobileBottomSheet from './MobileBottomSheet'

export interface MobileSearchQuickEntry {
  key: string
  label: string
  desc?: string
  icon: IconName
  to: string
  keywords?: string
}

export interface MobileSearchTodoStore {
  id: string
  storeName: string
  region?: string
  categoryLabel: string
  failedCount: number
  dateText: string
}

interface MobileGlobalSearchSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  stores: StoreRecord[]
  todoStores: MobileSearchTodoStore[]
  entries: MobileSearchQuickEntry[]
  notifications: AppNotification[]
  locationReviews: LocationReviewItem[]
  onOpenLocationReview: (item: LocationReviewItem) => void
}

export default function MobileGlobalSearchSheet({
  open,
  onOpenChange,
  stores,
  todoStores,
  entries,
  notifications,
  locationReviews,
  onOpenLocationReview
}: MobileGlobalSearchSheetProps) {
  const navigate = useNavigate()
  const isDark = useWorkspaceTheme() === 'dark'
  const [query, setQuery] = useState('')

  const q = query.trim().toLowerCase()

  const matchedReviews = useMemo(() => {
    const list = q
      ? locationReviews.filter(
          (r) =>
            r.mallName.toLowerCase().includes(q) ||
            r.address.toLowerCase().includes(q) ||
            r.province.toLowerCase().includes(q) ||
            r.city.toLowerCase().includes(q) ||
            r.submitter.toLowerCase().includes(q)
        )
      : locationReviews.filter((r) => r.status === 'pending')
    return list.slice(0, 6)
  }, [locationReviews, q])

  const matchedNotifications = useMemo(() => {
    if (!q) return []
    return notifications
      .filter(
        (n) =>
          n.customerTitle.toLowerCase().includes(q) ||
          (n.note ?? '').toLowerCase().includes(q) ||
          n.assignedBy.toLowerCase().includes(q)
      )
      .slice(0, 6)
  }, [notifications, q])

  const matchedTodoStores = useMemo(() => {
    if (!q) return todoStores.slice(0, 6)
    return todoStores
      .filter(
        (t) =>
          t.storeName.toLowerCase().includes(q) ||
          (t.region ?? '').toLowerCase().includes(q) ||
          t.categoryLabel.toLowerCase().includes(q)
      )
      .slice(0, 8)
  }, [todoStores, q])

  const matchedStores = useMemo(() => {
    if (!q) return []
    return stores
      .filter(
        (s) =>
          s.name.toLowerCase().includes(q) ||
          (s.city ?? '').toLowerCase().includes(q) ||
          (s.province ?? '').toLowerCase().includes(q) ||
          (s.address ?? '').toLowerCase().includes(q)
      )
      .slice(0, 6)
  }, [stores, q])

  const matchedEntries = useMemo(() => {
    if (!q) return entries
    return entries.filter(
      (e) =>
        e.label.toLowerCase().includes(q) ||
        (e.desc ?? '').toLowerCase().includes(q) ||
        (e.keywords ?? '').toLowerCase().includes(q)
    )
  }, [entries, q])

  const hasAnyResult =
    matchedEntries.length > 0 ||
    matchedTodoStores.length > 0 ||
    matchedReviews.length > 0 ||
    matchedNotifications.length > 0 ||
    matchedStores.length > 0

  const groupBg = isDark ? 'bg-[#1A1A1D]' : 'bg-[#FFFFFF] shadow-[0_4px_16px_-10px_rgba(24,24,27,0.08)]'
  const rowActive = isDark ? 'active:bg-white/[0.05]' : 'active:bg-black/[0.03]'
  const dividerCls = isDark ? 'divide-white/[0.07]' : 'divide-black/[0.06]'
  const subText = isDark ? 'text-white/55' : 'text-[#71717A]'

  return (
    <MobileBottomSheet
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next)
        if (!next) setQuery('')
      }}
      title="全局搜索"
    >
      <div className="space-y-4 pb-2">
        <div
          className={cn(
            'flex h-11 items-center gap-2.5 rounded-2xl px-3.5',
            isDark ? 'bg-[#242428]' : 'bg-[#EBECEF]'
          )}
        >
          <Ico name="search" size={16} className={subText} />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索我的功能、待办门店或推送消息"
            autoFocus
            className="w-full bg-transparent text-[15px] text-[var(--ink)] outline-none placeholder:text-[14px] placeholder:text-[var(--ink-3)]"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="shrink-0 px-1 text-[12px] font-medium text-[var(--primary)]"
            >
              清除
            </button>
          ) : null}
        </div>

        {!hasAnyResult ? (
          <div className={cn('py-10 text-center text-[13px]', subText)}>
            未找到匹配的结果
          </div>
        ) : null}

        {matchedEntries.length > 0 ? (
          <section className="space-y-1.5">
            <h3 className={cn('px-1 text-[12px] font-semibold', subText)}>我的功能</h3>
            <div className={cn('divide-y overflow-hidden rounded-[18px]', groupBg, dividerCls)}>
              {matchedEntries.map((entry) => (
                <button
                  key={entry.key}
                  type="button"
                  onClick={() => {
                    onOpenChange(false)
                    navigate(entry.to)
                  }}
                  className={cn(
                    'flex min-h-[52px] w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors',
                    rowActive
                  )}
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <span
                      className={cn(
                        'grid h-8 w-8 shrink-0 place-items-center rounded-xl',
                        isDark
                          ? 'bg-white/[0.08] text-white'
                          : 'bg-[#EBECEF] text-[#18181B]'
                      )}
                    >
                      <Ico name={entry.icon} size={16} />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-[14px] font-semibold">
                        {entry.label}
                      </span>
                      {entry.desc ? (
                        <span className={cn('block truncate text-[11.5px]', subText)}>
                          {entry.desc}
                        </span>
                      ) : null}
                    </span>
                  </span>
                  <Ico name="chevron-right" size={15} className={subText} />
                </button>
              ))}
            </div>
          </section>
        ) : null}

        {matchedTodoStores.length > 0 ? (
          <section className="space-y-1.5">
            <h3 className={cn('px-1 text-[12px] font-semibold', subText)}>待办门店</h3>
            <div className={cn('divide-y overflow-hidden rounded-[18px]', groupBg, dividerCls)}>
              {matchedTodoStores.map((todo) => (
                <button
                  key={todo.id}
                  type="button"
                  onClick={() => {
                    onOpenChange(false)
                    navigate(`/m-admin/list?q=${encodeURIComponent(todo.storeName)}`)
                  }}
                  className={cn(
                    'flex w-full flex-col gap-1 px-4 py-3 text-left transition-colors',
                    rowActive
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-md bg-[var(--min-amber-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--min-amber-ink)]">
                      {todo.categoryLabel}
                      {todo.failedCount > 0 ? ` · ${todo.failedCount} 项` : ''}
                    </span>
                    <span className={cn('text-[11px] tabular-nums', subText)}>
                      {todo.dateText}
                    </span>
                  </div>
                  <div className="text-[14.5px] font-semibold leading-snug">
                    {todo.storeName}
                  </div>
                  {todo.region ? (
                    <div className={cn('text-[12px]', subText)}>{todo.region}</div>
                  ) : null}
                </button>
              ))}
            </div>
          </section>
        ) : null}

        {matchedReviews.length > 0 ? (
          <section className="space-y-1.5">
            <h3 className={cn('px-1 text-[12px] font-semibold', subText)}>
              选址审核消息
            </h3>
            <div className={cn('divide-y overflow-hidden rounded-[18px]', groupBg, dividerCls)}>
              {matchedReviews.map((rev) => (
                <button
                  key={rev.id}
                  type="button"
                  onClick={() => {
                    onOpenChange(false)
                    onOpenLocationReview(rev)
                  }}
                  className={cn(
                    'flex w-full flex-col gap-1 px-4 py-3 text-left transition-colors',
                    rowActive
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-md bg-[var(--min-blue-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--min-blue-ink)]">
                      {rev.status === 'pending' ? '待审核选址' : '已回复选址'}
                    </span>
                    <span className={cn('text-[11px]', subText)}>
                      {rev.submitter} 推送
                    </span>
                  </div>
                  <div className="text-[14.5px] font-semibold leading-snug">
                    {rev.mallName}
                  </div>
                  <div className={cn('text-[12.5px] leading-snug', subText)}>
                    {[rev.province, rev.city, rev.address].filter(Boolean).join(' · ')}
                  </div>
                </button>
              ))}
            </div>
          </section>
        ) : null}

        {matchedNotifications.length > 0 ? (
          <section className="space-y-1.5">
            <h3 className={cn('px-1 text-[12px] font-semibold', subText)}>
              推送消息
            </h3>
            <div className={cn('divide-y overflow-hidden rounded-[18px]', groupBg, dividerCls)}>
              {matchedNotifications.map((ntf) => (
                <button
                  key={ntf.id}
                  type="button"
                  onClick={() => {
                    markNotificationRead(ntf.id)
                    onOpenChange(false)
                    navigate(notificationTargetUrl(ntf))
                  }}
                  className={cn(
                    'flex w-full flex-col gap-1 px-4 py-3 text-left transition-colors',
                    rowActive
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[14px] font-semibold">{ntf.customerTitle}</span>
                    <span className={cn('text-[11px]', subText)}>{ntf.assignedBy}</span>
                  </div>
                  {ntf.note ? (
                    <div className={cn('text-[12.5px] leading-snug', subText)}>{ntf.note}</div>
                  ) : null}
                </button>
              ))}
            </div>
          </section>
        ) : null}

        {matchedStores.length > 0 ? (
          <section className="space-y-1.5">
            <h3 className={cn('px-1 text-[12px] font-semibold', subText)}>全部门店</h3>
            <div className={cn('divide-y overflow-hidden rounded-[18px]', groupBg, dividerCls)}>
              {matchedStores.map((store) => (
                <button
                  key={store.id}
                  type="button"
                  onClick={() => {
                    onOpenChange(false)
                    navigate(`/stores?q=${encodeURIComponent(store.name)}`)
                  }}
                  className={cn(
                    'flex min-h-[52px] w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors',
                    rowActive
                  )}
                >
                  <div className="min-w-0">
                    <div className="truncate text-[14px] font-semibold">{store.name}</div>
                    <div className={cn('truncate text-[12px]', subText)}>
                      {[store.province, store.city, store.status].filter(Boolean).join(' · ')}
                    </div>
                  </div>
                  <Ico name="chevron-right" size={15} className={subText} />
                </button>
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </MobileBottomSheet>
  )
}
