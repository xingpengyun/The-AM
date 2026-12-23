import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import Ico from '@/components/Ico'
import { SPRING_PANEL } from '@/lib/motion'
import { departments } from '@/data/org'
import { useStoresStore } from '@/data/stores'
import type { IconName } from '@/data/icons'
import {
  allowedDepartmentsOf,
  canAccessModule,
  canAccessStores,
  getSession,
  isAnyAdmin,
  isExternalSession
} from '@/utils/auth'

interface SearchItem {
  id: string
  group: '页面' | '部门' | '门店'
  label: string
  sub?: string
  icon: IconName
  to: string
}

export interface GlobalSearchModalProps {
  open: boolean
  onClose: () => void
  anchorRef: RefObject<HTMLButtonElement | null>
}

interface AnchorRect {
  top: number
  left: number
  width: number
}

export default function GlobalSearchModal({ open, onClose, anchorRef }: GlobalSearchModalProps) {
  const navigate = useNavigate()
  const inputRef = useRef<HTMLInputElement | null>(null)
  const panelRef = useRef<HTMLDivElement | null>(null)
  const [query, setQuery] = useState('')
  const [activeIdx, setActiveIdx] = useState(0)
  const [rect, setRect] = useState<AnchorRect | null>(null)
  const stores = useStoresStore()
  const session = getSession()

  useLayoutEffect(() => {
    if (!open) return
    const updateRect = () => {
      const el = anchorRef.current
      if (!el) return
      const r = el.getBoundingClientRect()
      const minW = Math.min(290, window.innerWidth - 24)
      const width = Math.max(r.width, minW)
      const left = Math.max(12, Math.min(r.left, window.innerWidth - width - 12))
      setRect({ top: r.top, left, width })
    }
    updateRect()
    window.addEventListener('resize', updateRect)
    window.addEventListener('scroll', updateRect, true)
    return () => {
      window.removeEventListener('resize', updateRect)
      window.removeEventListener('scroll', updateRect, true)
    }
  }, [open, anchorRef])

  useEffect(() => {
    if (!open) return
    setQuery('')
    setActiveIdx(0)
    const timer = window.setTimeout(() => inputRef.current?.focus(), 20)
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node | null
      if (!target) return
      if (panelRef.current?.contains(target)) return
      if (anchorRef.current?.contains(target)) return
      onClose()
    }
    document.addEventListener('mousedown', onPointerDown)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('mousedown', onPointerDown)
    }
  }, [open, onClose, anchorRef])

  const allItems = useMemo<SearchItem[]>(() => {
    if (isExternalSession(session)) {
      return [
        {
          id: 'mod-course',
          group: '页面',
          label: '课程预览',
          icon: 'book',
          to: '/course-manage'
        }
      ]
    }
    const items: SearchItem[] = []
    const scope = allowedDepartmentsOf(session)
    if (!scope || scope.length === 0) {
      items.push(
        { id: 'page-home', group: '页面', label: '首页看板', icon: 'home', to: '/home' },
        { id: 'page-overview', group: '页面', label: '全周期总览', icon: 'layers', to: '/overview' }
      )
    }
    if (canAccessStores(session)) {
      items.push({ id: 'page-stores', group: '页面', label: '全门店管理', icon: 'store', to: '/stores' })
    }
    if (canAccessModule('inspection', session)) {
      items.push({ id: 'page-insp', group: '页面', label: '督导巡店', icon: 'check', to: '/inspection' })
    }
    if (canAccessModule('training', session)) {
      items.push({ id: 'page-train', group: '页面', label: '加盟商管理', icon: 'users', to: '/training' })
    }
    if (canAccessModule('course_manage', session)) {
      items.push({ id: 'page-course', group: '页面', label: '培训管理', icon: 'book', to: '/course-manage' })
    }
    items.push({ id: 'page-settings', group: '页面', label: '系统设置', icon: 'settings', to: '/settings' })
    if (isAnyAdmin(session)) {
      items.push({
        id: 'page-perm',
        group: '页面',
        label: '人员权限',
        sub: '系统设置',
        icon: 'shield',
        to: '/settings/permissions'
      })
    }

    departments.forEach((d) => {
      if (scope && scope.length > 0 && !scope.includes(d.key)) return
      items.push({
        id: `dept-${d.key}`,
        group: '部门',
        label: d.name,
        sub: d.short,
        icon: d.icon as IconName,
        to: `/dept/${d.key}`
      })
    })

    if (canAccessStores(session)) {
      stores.slice(0, 60).forEach((s) => {
        items.push({
          id: `store-${s.id}`,
          group: '门店',
          label: s.name,
          sub: [s.province, s.city, s.status].filter(Boolean).join(' · '),
          icon: 'store',
          to: '/stores'
        })
      })
    }
    return items
  }, [session, stores])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return allItems.slice(0, 10)
    return allItems
      .filter((item) => {
        const hay = `${item.label} ${item.sub ?? ''} ${item.group}`.toLowerCase()
        return hay.includes(q)
      })
      .slice(0, 14)
  }, [allItems, query])

  useEffect(() => {
    setActiveIdx(0)
  }, [query])

  function handleSelect(item: SearchItem) {
    onClose()
    navigate(item.to)
  }

  if (typeof document === 'undefined') return null

  return createPortal(
    <AnimatePresence>
      {open && rect ? (
        <motion.div
          ref={panelRef}
          className="gsearch-popover"
          role="dialog"
          aria-label="全局搜索"
          style={{
            top: `${rect.top}px`,
            left: `${rect.left}px`,
            width: `${rect.width}px`
          }}
          initial={{ opacity: 0, y: -4, scale: 0.99 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -4, scale: 0.99 }}
          transition={SPRING_PANEL}
        >
          <div className="gsearch-input-row">
            <Ico name="search" size={14} />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.preventDefault()
                  onClose()
                  return
                }
                if (e.key === 'ArrowDown') {
                  e.preventDefault()
                  setActiveIdx((prev) => (filtered.length ? (prev + 1) % filtered.length : 0))
                  return
                }
                if (e.key === 'ArrowUp') {
                  e.preventDefault()
                  setActiveIdx((prev) =>
                    filtered.length ? (prev - 1 + filtered.length) % filtered.length : 0
                  )
                  return
                }
                if (e.key === 'Enter' && filtered[activeIdx]) {
                  e.preventDefault()
                  handleSelect(filtered[activeIdx])
                }
              }}
              placeholder="搜索门店、部门或页面…"
              className="gsearch-input"
            />
            <kbd className="gsearch-kbd">Esc</kbd>
          </div>

          <div className="gsearch-list">
            {filtered.length === 0 ? (
              <div className="gsearch-empty">未找到匹配结果</div>
            ) : (
              filtered.map((item, idx) => (
                <button
                  key={item.id}
                  type="button"
                  className={`gsearch-item${idx === activeIdx ? ' is-active' : ''}`}
                  onMouseEnter={() => setActiveIdx(idx)}
                  onClick={() => handleSelect(item)}
                >
                  <span className="gsearch-item-ico">
                    <Ico name={item.icon} size={15} />
                  </span>
                  <span className="gsearch-item-main">
                    <span className="gsearch-item-label">{item.label}</span>
                    {item.sub ? <span className="gsearch-item-sub">{item.sub}</span> : null}
                  </span>
                  <span className="gsearch-item-group">{item.group}</span>
                </button>
              ))
            )}
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body
  )
}
