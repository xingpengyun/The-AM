import type { ReactNode } from 'react'
import { Drawer } from 'vaul'
import Ico from '@/components/Ico'
import { cn } from '@/lib/utils'

export interface MobileBottomSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  children: ReactNode
  footer?: ReactNode
  className?: string
}

/**
 * 基于 vaul 的原生底部拖拽抽屉（Bottom Sheet）：
 * - 100% 复用项目现有 SnowUI 浅色 / OLED 深色 CSS 变量，无外边框
 * - 支持跟手下拉关闭、背景联动缩放与全面屏底部安全区
 */
export default function MobileBottomSheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  className
}: MobileBottomSheetProps) {
  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange}>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-50 bg-black/42 backdrop-blur-[4px] dark:bg-black/68" />
        <Drawer.Content
          className={cn(
            'fixed inset-x-0 bottom-0 z-50 flex max-h-[88dvh] flex-col rounded-t-[26px] border-0 outline-none will-change-transform',
            'bg-[var(--bg-surface,#ffffff)] text-[var(--text-primary,#14181f)]',
            'shadow-[0_-14px_42px_-12px_rgba(15,23,42,0.2)] dark:bg-[#16161a] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_-18px_48px_-12px_rgba(0,0,0,0.88)]',
            '[-webkit-tap-highlight-color:transparent]',
            className
          )}
        >
          {/* 顶部拖拽抓手 */}
          <div className="flex shrink-0 justify-center pt-2.5 pb-1.5">
            <span
              aria-hidden="true"
              className="h-1 w-9 rounded-full bg-[var(--text-muted,#626d7f)]/28"
            />
          </div>

          {/* 标题栏 */}
          <div className="flex shrink-0 items-center justify-between gap-3 px-5 pt-0.5 pb-3">
            <div className="min-w-0 flex-1">
              <Drawer.Title className="truncate text-[17px] font-bold tracking-[-0.015em] text-[var(--text-primary)]">
                {title}
              </Drawer.Title>
              {description ? (
                <Drawer.Description className="mt-0.5 truncate text-[12.5px] text-[var(--text-muted)]">
                  {description}
                </Drawer.Description>
              ) : (
                <Drawer.Description className="sr-only">{title}</Drawer.Description>
              )}
            </div>

            <Drawer.Close asChild>
              <button
                type="button"
                aria-label="关闭抽屉"
                className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[var(--bg-surface-subtle)] text-[var(--text-secondary)] transition-transform active:scale-90"
              >
                <Ico name="chevron-down" size={17} strokeWidth={2} />
              </button>
            </Drawer.Close>
          </div>

          {/* 滚动内容区 */}
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5 [-webkit-overflow-scrolling:touch]">
            {children}
          </div>

          {/* 底部操作栏（含全面屏安全区） */}
          {footer ? (
            <div
              className="shrink-0 bg-[var(--bg-surface)] px-5 pt-3 shadow-[0_-1px_0_var(--border-default)]"
              style={{
                paddingBottom: 'max(16px, calc(12px + env(safe-area-inset-bottom, 0px)))'
              }}
            >
              {footer}
            </div>
          ) : (
            <div
              className="shrink-0"
              style={{ height: 'env(safe-area-inset-bottom, 0px)' }}
            />
          )}
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  )
}
