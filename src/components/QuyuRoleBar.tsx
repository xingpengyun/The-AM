import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import Ico from '@/components/Ico'
import { SPRING_PANEL, SPRING_PILL } from '@/lib/motion'
import type { QuyuAccessContext, QuyuPerspective } from '@/lib/quyu-access'
import './QuyuRoleBar.css'

export interface QuyuRoleBarProps {
  access: QuyuAccessContext
  perspective: QuyuPerspective
  onPerspectiveChange: (next: QuyuPerspective) => void
  selectedManagerName: string
  onSelectManagerName: (name: string) => void
  selectedSupervisorLaneId: string
  onSelectSupervisorLaneId: (laneId: string) => void
  managerFilterLaneId: string
  onManagerFilterLaneIdChange: (laneId: string) => void
  allLanesForPicker: Array<{ id: string; name: string; managerName?: string }>
  scheduledStoreCount: number
  /** schedule: 行程管理模式（显示门店/已排/待排统计）；self_check: 门店自检模式（仅显示视角与切换器） */
  mode?: 'schedule' | 'self_check'
}

type OpenMenuKind = 'manager' | 'supervisor' | 'member_filter' | null

interface PickerItem {
  value: string
  label: string
  hint?: string
}

export function QuyuRoleBar({
  access,
  perspective,
  onPerspectiveChange,
  selectedManagerName,
  onSelectManagerName,
  selectedSupervisorLaneId,
  onSelectSupervisorLaneId,
  managerFilterLaneId,
  onManagerFilterLaneIdChange,
  allLanesForPicker,
  scheduledStoreCount,
  mode = 'schedule'
}: QuyuRoleBarProps) {
  const totalStores = access.visiblePreparingStores.length
  const pendingCount = Math.max(0, totalStores - scheduledStoreCount)

  const [openMenu, setOpenMenu] = useState<OpenMenuKind>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [menuPos, setMenuPos] = useState<{ top: number; left: number; width: number } | null>(null)

  const managerBtnRef = useRef<HTMLButtonElement | null>(null)
  const supervisorBtnRef = useRef<HTMLButtonElement | null>(null)
  const memberFilterBtnRef = useRef<HTMLButtonElement | null>(null)
  const menuRef = useRef<HTMLDivElement | null>(null)

  const activeItems = useMemo<PickerItem[]>(() => {
    if (openMenu === 'manager') {
      return access.managerOptions.map((name) => ({
        value: name,
        label: name
      }))
    }
    if (openMenu === 'supervisor') {
      return allLanesForPicker.map((lane) => ({
        value: lane.id,
        label: lane.name,
        hint: lane.managerName ? `${lane.managerName}组` : undefined
      }))
    }
    if (openMenu === 'member_filter') {
      return [
        { value: '', label: '全部成员' },
        ...access.supervisorLanes.map((lane) => ({
          value: lane.id,
          label: lane.name
        }))
      ]
    }
    return []
  }, [access.managerOptions, access.supervisorLanes, allLanesForPicker, openMenu])

  const enableSearch = activeItems.length >= 8

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!enableSearch || !q) return activeItems
    return activeItems.filter(
      (it) =>
        it.label.toLowerCase().includes(q) ||
        (it.hint && it.hint.toLowerCase().includes(q))
    )
  }, [activeItems, enableSearch, searchQuery])

  const updateMenuPosition = () => {
    const anchor =
      openMenu === 'manager'
        ? managerBtnRef.current
        : openMenu === 'supervisor'
          ? supervisorBtnRef.current
          : openMenu === 'member_filter'
            ? memberFilterBtnRef.current
            : null
    if (!anchor) return
    const rect = anchor.getBoundingClientRect()
    const width = 200
    const left = Math.max(12, Math.min(rect.right - width, window.innerWidth - width - 12))
    setMenuPos({
      top: rect.bottom + 8,
      left,
      width
    })
  }

  useLayoutEffect(() => {
    if (!openMenu) {
      setMenuPos(null)
      setSearchQuery('')
      return
    }
    updateMenuPosition()
    const onReflow = () => updateMenuPosition()
    window.addEventListener('resize', onReflow)
    window.addEventListener('scroll', onReflow, true)
    return () => {
      window.removeEventListener('resize', onReflow)
      window.removeEventListener('scroll', onReflow, true)
    }
  }, [openMenu])

  useEffect(() => {
    if (!openMenu) return
    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as Node
      if (
        menuRef.current?.contains(target) ||
        managerBtnRef.current?.contains(target) ||
        supervisorBtnRef.current?.contains(target) ||
        memberFilterBtnRef.current?.contains(target)
      ) {
        return
      }
      setOpenMenu(null)
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null)
    }
    document.addEventListener('mousedown', onMouseDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onMouseDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [openMenu])

  const handleTabClick = (tabId: QuyuPerspective) => {
    if (tabId === 'gm_all') {
      setOpenMenu(null)
      onPerspectiveChange('gm_all')
      return
    }
    const hasOptions =
      tabId === 'manager'
        ? access.managerOptions.length > 0
        : allLanesForPicker.length > 0

    if (perspective !== tabId) {
      onPerspectiveChange(tabId)
      setOpenMenu(hasOptions ? tabId : null)
    } else {
      setOpenMenu((prev) => (prev === tabId ? null : hasOptions ? tabId : null))
    }
  }

  const currentSelectedValue =
    openMenu === 'manager'
      ? selectedManagerName || access.managerOptions[0] || ''
      : openMenu === 'supervisor'
        ? selectedSupervisorLaneId || allLanesForPicker[0]?.id || ''
        : openMenu === 'member_filter'
          ? managerFilterLaneId
          : ''

  const activeMemberLabel = useMemo(() => {
    if (!managerFilterLaneId) return '全部成员'
    return (
      access.supervisorLanes.find((lane) => lane.id === managerFilterLaneId)?.name ?? '全部成员'
    )
  }, [access.supervisorLanes, managerFilterLaneId])

  return (
    <div className="quyu-role-bar" role="region" aria-label="区域运营三级权限控制栏">
      <div className="quyu-role-left">
        <div className="quyu-role-summary">
          <span className="quyu-role-badge">
            <Ico name={access.readOnly ? 'lock' : 'shield'} size={12} />
            <span>{access.activeLabel}</span>
          </span>
        </div>
      </div>

      <div className="quyu-role-right">
        {mode === 'schedule' ? (
          <div className="quyu-role-metrics" aria-label="当前可见范围统计">
            <span className="quyu-metric-chip">
              门店 <b>{totalStores}</b>
            </span>
            <span className="quyu-metric-chip is-mint">
              已排 <b>{scheduledStoreCount}</b>
            </span>
            {!access.readOnly ? (
              <span className="quyu-metric-chip is-amber">
                待排 <b>{pendingCount}</b>
              </span>
            ) : null}
            <span className="quyu-metric-chip">
              成员 <b>{access.visibleLanes.length}</b>
            </span>
          </div>
        ) : null}

        {/* 部门管理专属：三级视角切换（下拉弹层浮起，不改变顶栏布局宽度） */}
        {access.canSwitchPerspective ? (
          <div className="quyu-gm-controls">
            <div className="quyu-seg-switch" role="tablist" aria-label="部门管理视角切换">
              {(
                [
                  { id: 'gm_all', label: '全部权限', hasMenu: false },
                  {
                    id: 'manager',
                    label: '区域管理',
                    hasMenu: access.managerOptions.length > 0
                  },
                  {
                    id: 'supervisor',
                    label: '区域督导',
                    hasMenu: allLanesForPicker.length > 0
                  }
                ] as const
              ).map((tab) => {
                const active = perspective === tab.id
                const isMenuOpen = openMenu === tab.id
                return (
                  <button
                    key={tab.id}
                    ref={
                      tab.id === 'manager'
                        ? managerBtnRef
                        : tab.id === 'supervisor'
                          ? supervisorBtnRef
                          : undefined
                    }
                    type="button"
                    role="tab"
                    aria-selected={active}
                    aria-expanded={tab.hasMenu ? isMenuOpen : undefined}
                    aria-haspopup={tab.hasMenu ? 'listbox' : undefined}
                    className={`quyu-seg-btn${active ? ' is-active' : ''}`}
                    onClick={() => handleTabClick(tab.id)}
                  >
                    {active ? (
                      <motion.span
                        layoutId="quyu-role-perspective-pill"
                        className="quyu-seg-pill"
                        transition={SPRING_PILL}
                        aria-hidden="true"
                      />
                    ) : null}
                    <span className="quyu-seg-label inline-flex items-center gap-1">
                      <span>{tab.label}</span>
                      {tab.hasMenu ? (
                        <svg
                          className={`h-3 w-3 opacity-75 transition-transform duration-150${
                            isMenuOpen ? ' rotate-180' : ''
                          }`}
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <polyline points="6 9 12 15 18 9" />
                        </svg>
                      ) : null}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        ) : null}

        {/* 区域管理专属：下拉筛选名下督导，避免人多时撑爆顶栏 */}
        {!access.canSwitchPerspective &&
        access.effectiveRole === 'regional_manager' &&
        access.supervisorLanes.length > 0 ? (
          <div className="quyu-sup-filter" role="group" aria-label="筛选下属区域督导">
            <button
              ref={memberFilterBtnRef}
              type="button"
              aria-haspopup="listbox"
              aria-expanded={openMenu === 'member_filter'}
              className="quyu-sup-chip is-active inline-flex items-center gap-1.5"
              onClick={() =>
                setOpenMenu((prev) => (prev === 'member_filter' ? null : 'member_filter'))
              }
            >
              <span>{activeMemberLabel}</span>
              <svg
                className={`h-3 w-3 opacity-85 transition-transform duration-150${
                  openMenu === 'member_filter' ? ' rotate-180' : ''
                }`}
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <polyline points="6 9 12 15 18 9" />
              </svg>
            </button>
          </div>
        ) : null}

        {/* 区域督导只读标识 */}
        {access.effectiveRole === 'supervisor' ? (
          <span className="quyu-readonly-tag">
            <Ico name="lock" size={11} />
            <span>我的排期 · 只读</span>
          </span>
        ) : null}
      </div>

      {/* Portal 悬浮下拉选择器：不挤压、不改变顶栏任何布局 */}
      {createPortal(
        <AnimatePresence>
          {openMenu && menuPos ? (
            <motion.div
              ref={menuRef}
              role="listbox"
              aria-label={
                openMenu === 'manager'
                  ? '选择区域管理'
                  : openMenu === 'member_filter'
                    ? '筛选团队成员'
                    : '选择区域督导'
              }
              initial={{ opacity: 0, scale: 0.97, y: -4 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: -3 }}
              transition={SPRING_PANEL}
              style={{
                position: 'fixed',
                top: menuPos.top,
                left: menuPos.left,
                width: menuPos.width,
                transformOrigin: 'top right'
              }}
              className="ui-select-popover"
            >
              {enableSearch ? (
                <div className="ui-select-search">
                  <svg
                    className="ui-select-search-ico"
                    width="13"
                    height="13"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <circle cx="11" cy="11" r="7" />
                    <path d="m20 20-3.5-3.5" />
                  </svg>
                  <input
                    type="text"
                    value={searchQuery}
                    placeholder="搜索姓名…"
                    onChange={(e) => setSearchQuery(e.target.value)}
                    autoFocus
                  />
                </div>
              ) : null}

              <div className="ui-select-list">
                {filteredItems.length === 0 ? (
                  <div className="ui-select-empty">无匹配成员</div>
                ) : (
                  filteredItems.map((item) => {
                    const isSelected = item.value === currentSelectedValue
                    return (
                      <button
                        key={item.value}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => {
                          if (openMenu === 'manager') {
                            onSelectManagerName(item.value)
                          } else if (openMenu === 'member_filter') {
                            onManagerFilterLaneIdChange(item.value)
                          } else {
                            onSelectSupervisorLaneId(item.value)
                          }
                          setOpenMenu(null)
                        }}
                        className={`ui-select-option${isSelected ? ' is-selected' : ''}`}
                      >
                        <span className="ui-select-option-label">{item.label}</span>
                        {item.hint ? (
                          <span className="ui-select-option-hint">{item.hint}</span>
                        ) : null}
                        {isSelected ? (
                          <svg
                            className="ui-select-check"
                            width="14"
                            height="14"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.4"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                          >
                            <polyline points="20 6 9 17 4 12" />
                          </svg>
                        ) : null}
                      </button>
                    )
                  })
                )}
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>,
        document.body
      )}
    </div>
  )
}
