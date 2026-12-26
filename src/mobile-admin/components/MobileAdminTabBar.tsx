import { useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import Ico from '@/components/Ico'
import type { IconName } from '@/data/icons'
import { useWorkspaceTheme } from '@/lib/theme'
import { toast } from '@/lib/toast'
import { canAccessStores, getSession } from '@/utils/auth'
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
  const session = getSession()
  const showStores = canAccessStores(session)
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
      label: showStores ? '门店' : '待办',
      to: '/m-admin/list',
      icon: showStores ? 'store' : 'inbox',
      match: (p) => p.startsWith('/m-admin/list') || p.startsWith('/stores')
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
        className="relative flex h-full flex-col items-center justify-center gap-1 select-none transition-transform duration-150 active:scale-90"
      >
        {isActive ? (
          <span
            aria-hidden="true"
            className={cn(
              'pointer-events-none absolute top-2.5 h-8 w-8 rounded-full blur-md',
              isDark ? 'bg-white/[0.14]' : 'bg-[#2563EB]/[0.18]'
            )}
          />
        ) : null}
        <Ico
          name={tab.icon}
          size={20}
          strokeWidth={isActive ? 2.15 : 1.75}
          weight={isActive ? 'fill' : 'regular'}
          className={cn(
            'relative z-10 transition-colors',
            isActive
              ? isDark
                ? 'text-white drop-shadow-[0_0_10px_rgba(255,255,255,0.65)]'
                : 'text-[#2563EB]'
              : isDark
                ? 'text-[#5A657E]'
                : 'text-[#94A3B8]'
          )}
        />
        <span
          className={cn(
            'relative z-10 text-[10px] leading-none font-medium tracking-[0.01em]',
            isActive
              ? isDark
                ? 'text-white/95'
                : 'text-[#2563EB]'
              : isDark
                ? 'text-[#5A657E]'
                : 'text-[#94A3B8]'
          )}
        >
          {tab.label}
        </span>
      </button>
    )
  }

  return (
    <>
      <nav
        aria-label="移动端管理主导航"
        className={cn(
          'fixed inset-x-0 bottom-0 z-40 rounded-t-[28px] backdrop-blur-2xl [-webkit-tap-highlight-color:transparent]',
          isDark
            ? 'border-t border-white/[0.08] bg-[#0C111E]/88 shadow-[0_-16px_40px_rgba(0,0,0,0.78)]'
            : 'border-t border-white/90 bg-white/78 shadow-[0_-12px_36px_-12px_rgba(15,23,42,0.12)]'
        )}
        style={{ paddingBottom: 'max(10px, env(safe-area-inset-bottom, 0px))' }}
      >
        <div className="mx-auto grid h-[64px] max-w-xl grid-cols-5 items-center px-2">
          {leftTabs.map(renderTabButton)}

          {/* 居中可自定义电光蓝发光主按钮（短按直达，长按自定义） */}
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
              style={{
                background: 'linear-gradient(145deg, #60A5FA 0%, #2E7CF6 50%, #1D4ED8 100%)'
              }}
              className={cn(
                'relative -mt-6 grid h-[54px] w-[54px] place-items-center rounded-full text-white transition-transform duration-150 select-none active:scale-90',
                isDark
                  ? 'shadow-[0_10px_28px_rgba(46,124,246,0.7),0_0_0_4px_rgba(12,17,30,0.94)]'
                  : 'shadow-[0_12px_28px_-4px_rgba(37,99,235,0.58),0_0_0_4px_rgba(255,255,255,0.92)]'
              )}
            >
              <Ico name={activeOption?.icon ?? 'plus'} size={22} strokeWidth={2.2} />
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
                    ? isDark
                      ? 'bg-[#2563EB]/22 text-white ring-1 ring-[#60A5FA]/40'
                      : 'bg-[#2563EB]/10 text-[#1E293B] ring-1 ring-[#2563EB]/30'
                    : isDark
                      ? 'bg-white/[0.04] text-white/90'
                      : 'bg-slate-100/80 text-[#1E293B]'
                )}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className={cn(
                      'grid h-9 w-9 shrink-0 place-items-center rounded-full',
                      selected
                        ? 'bg-[#2563EB] text-white'
                        : isDark
                          ? 'bg-white/[0.08] text-[#93C5FD]'
                          : 'bg-white text-[#2563EB]'
                    )}
                  >
                    <Ico name={opt.icon} size={17} />
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-[14px] font-semibold">{opt.label}</div>
                    <div
                      className={cn(
                        'truncate text-[11.5px]',
                        isDark ? 'text-white/50' : 'text-slate-500'
                      )}
                    >
                      {opt.desc}
                    </div>
                  </div>
                </div>
                {selected ? (
                  <Ico name="check" size={16} className="shrink-0 text-[#2563EB]" />
                ) : null}
              </button>
            )
          })}
        </div>
      </MobileBottomSheet>
    </>
  )
}
