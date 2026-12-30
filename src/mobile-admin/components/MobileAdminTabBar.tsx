import { useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { motion } from 'motion/react'
import Ico from '@/components/Ico'
import type { IconName } from '@/data/icons'
import { springSnappy } from '@/lib/motion'
import { useWorkspaceTheme } from '@/lib/theme'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'
import MobileBottomSheet from './MobileBottomSheet'
import { setMobileQuickShortcut, useMobileQuickShortcut } from '../shortcut'

interface MobileNavTab {
  key: string
  label: string
  to: string
  icon: IconName
  match: (pathname: string) => boolean
}

/**
 * 黑白同构毛玻璃底部导航栏（5 槽位 + 居中可自定义电光蓝发光 `+` 主钮）：
 * - 短按 `+`：立即打开当前自定义的工作台板块（督导默认现场巡店，其余部门默认所属主部门）
 * - 长按 `+`：弹出自定义快捷板块面板，可自由切换任意已授权板块
 */
export default function MobileAdminTabBar() {
  const location = useLocation()
  const navigate = useNavigate()
  const isDark = useWorkspaceTheme() === 'dark'
  const { activeKey: shortcutKey, activeOption, options: shortcutOptions } = useMobileQuickShortcut()

  const [pickerOpen, setPickerOpen] = useState(false)
  const longPressTimerRef = useRef<number | null>(null)
  const longPressFiredRef = useRef(false)

  const tabs: MobileNavTab[] = [
    {
      key: 'home',
      label: '总览',
      to: '/m-admin/home',
      icon: 'home',
      match: (p) =>
        p === '/m-admin' ||
        p === '/m-admin/' ||
        p.startsWith('/m-admin/home') ||
        p === '/home' ||
        p === '/overview'
    },
    {
      key: 'workbench',
      label: '工作台',
      to: '/m-admin/workbench',
      icon: 'briefcase',
      match: (p) =>
        p.startsWith('/m-admin/workbench') ||
        p.startsWith('/dept/') ||
        p.startsWith('/patrol') ||
        p.startsWith('/training')
    },
    {
      key: 'list',
      label: '待办',
      to: '/m-admin/list',
      icon: 'inbox',
      match: (p) => p.startsWith('/m-admin/list')
    },
    {
      key: 'profile',
      label: '我的',
      to: '/m-admin/profile',
      icon: 'user',
      match: (p) => p.startsWith('/m-admin/profile') || p.startsWith('/settings')
    }
  ]

  const activeKey = tabs.find((t) => t.match(location.pathname))?.key ?? 'home'
  const leftTabs = tabs.slice(0, 2)
  const rightTabs = tabs.slice(2, 4)

  const clearLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current)
      longPressTimerRef.current = null
    }
  }

  const handleCenterPointerDown = () => {
    longPressFiredRef.current = false
    clearLongPress()
    longPressTimerRef.current = window.setTimeout(() => {
      longPressFiredRef.current = true
      setPickerOpen(true)
    }, 420)
  }

  const handleCenterClick = () => {
    clearLongPress()
    if (longPressFiredRef.current) {
      longPressFiredRef.current = false
      return
    }
    if (activeOption) {
      navigate(activeOption.to)
      return
    }
    navigate('/m-admin/workbench')
  }

  const renderTabButton = (tab: MobileNavTab) => {
    const isActive = tab.key === activeKey
    return (
      <button
        key={tab.key}
        type="button"
        aria-label={tab.label}
        aria-current={isActive ? 'page' : undefined}
        onClick={() => {
          if (location.pathname !== tab.to) navigate(tab.to)
        }}
        className="relative flex h-full flex-col items-center justify-center gap-1 select-none transition-transform duration-150 active:scale-[0.9]"
      >
        <motion.span
          animate={{ scale: isActive ? 1.06 : 1, y: isActive ? -1 : 0 }}
          transition={springSnappy}
          className="relative z-10 flex items-center justify-center"
        >
          <Ico
            name={tab.icon}
            size={20}
            strokeWidth={isActive ? 2.15 : 1.75}
            weight={isActive ? 'fill' : 'regular'}
            className={cn(
              'transition-colors duration-150',
              isActive
                ? 'text-[var(--primary)]'
                : isDark
                  ? 'text-white/44'
                  : 'text-[#8490A4]'
            )}
          />
        </motion.span>
        <span
          className={cn(
            'relative z-10 text-[10px] leading-none font-semibold tracking-[0.01em] transition-colors duration-150',
            isActive
              ? 'text-[var(--primary)]'
              : isDark
                ? 'text-white/44'
                : 'text-[#8490A4]'
          )}
        >
          {tab.label}
        </span>
        {isActive ? (
          <motion.span
            layoutId="m-admin-tab-dot"
            transition={springSnappy}
            aria-hidden="true"
            className="absolute bottom-1.5 h-[3px] w-4 rounded-full bg-[var(--primary)]"
          />
        ) : null}
      </button>
    )
  }

  return (
    <>
      <nav
        aria-label="移动端管理主导航"
        className={cn(
          'fixed inset-x-0 bottom-0 z-40 transform-gpu rounded-t-[26px] backdrop-blur-[22px] backdrop-saturate-[180%] [-webkit-tap-highlight-color:transparent]',
          isDark
            ? 'bg-[#121215]/86 shadow-[inset_0_1px_0_rgba(255,255,255,0.07),0_-16px_40px_rgba(0,0,0,0.72)]'
            : 'bg-white/84 shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_-10px_32px_-12px_rgba(15,23,42,0.1)]'
        )}
        style={{ paddingBottom: 'max(10px, env(safe-area-inset-bottom, 0px))' }}
      >
        <div className="mx-auto grid h-[62px] max-w-xl grid-cols-5 items-center px-2">
          {leftTabs.map(renderTabButton)}

          {/* 居中可自定义品牌主按钮（短按直达，长按自定义） */}
          <div className="relative flex h-full items-center justify-center">
            <button
              type="button"
              aria-label={activeOption ? `快捷直达：${activeOption.label}` : '自定义快捷直达'}
              title={activeOption ? `短按进入「${activeOption.label}」，长按自定义` : '自定义快捷直达'}
              onPointerDown={handleCenterPointerDown}
              onPointerUp={clearLongPress}
              onPointerLeave={clearLongPress}
              onPointerCancel={clearLongPress}
              onContextMenu={(e) => {
                e.preventDefault()
                clearLongPress()
                setPickerOpen(true)
              }}
              onClick={handleCenterClick}
              className={cn(
                'relative -mt-5 grid h-[52px] w-[52px] place-items-center rounded-full bg-[var(--primary)] text-white transition-transform duration-150 select-none active:scale-[0.9]',
                isDark
                  ? 'shadow-[inset_0_1px_0_rgba(255,255,255,0.32),0_10px_24px_-6px_rgba(79,110,247,0.6),0_0_0_4px_rgba(18,18,21,0.92)]'
                  : 'shadow-[inset_0_1px_0_rgba(255,255,255,0.34),0_10px_24px_-6px_rgba(59,91,219,0.45),0_0_0_4px_rgba(255,255,255,0.94)]'
              )}
            >
              <Ico name={activeOption?.icon ?? 'plus'} size={21} strokeWidth={2.2} />
            </button>
          </div>

          {rightTabs.map(renderTabButton)}
        </div>
      </nav>

      <MobileBottomSheet
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        title="自定义底栏快捷直达"
      >
        <div className="space-y-2 pb-2">
          {shortcutOptions.map((opt) => {
            const selected = opt.key === shortcutKey
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => {
                  setMobileQuickShortcut(opt.key)
                  setPickerOpen(false)
                  toast(`底栏快捷直达已设为「${opt.label}」`, 'success')
                }}
                className={cn(
                  'flex min-h-[56px] w-full items-center justify-between gap-3 rounded-[16px] px-3.5 py-2.5 text-left transition active:scale-[0.985]',
                  selected
                    ? 'bg-[var(--brand-soft)] text-[var(--ink)]'
                    : isDark
                      ? 'bg-white/[0.04] text-white/90'
                      : 'bg-[var(--neutral-3)]/65 text-[var(--ink)]'
                )}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className={cn(
                      'grid h-9 w-9 shrink-0 place-items-center rounded-full',
                      selected
                        ? 'bg-[var(--primary)] text-white'
                        : isDark
                          ? 'bg-white/[0.08] text-[var(--primary)]'
                          : 'bg-white text-[var(--primary)] shadow-xs'
                    )}
                  >
                    <Ico name={opt.icon} size={17} />
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-[14px] font-semibold">{opt.label}</div>
                    <div className="truncate text-[11.5px] text-[var(--ink-3)]">{opt.desc}</div>
                  </div>
                </div>
                {selected ? (
                  <Ico name="check" size={16} className="shrink-0 text-[var(--primary)]" />
                ) : null}
              </button>
            )
          })}
        </div>
      </MobileBottomSheet>
    </>
  )
}
