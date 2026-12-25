import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Ico from '@/components/Ico'
import { departmentByKey } from '@/data/org'
import {
  setWorkspaceThemePreference,
  useWorkspaceTheme,
  useWorkspaceThemePreference,
  type ThemePreference
} from '@/lib/theme'
import { toast } from '@/lib/toast'
import { cn } from '@/lib/utils'
import { canAccessModule, getSession, isAnyAdmin, logout } from '@/utils/auth'
import MobileBottomSheet from '../components/MobileBottomSheet'

const THEME_LABELS: Record<ThemePreference, string> = {
  light: '浅色',
  dark: '深色',
  system: '跟随系统'
}

const ROLE_LABELS: Record<string, string> = {
  admin: '超级管理员',
  dept_admin: '部门管理员',
  region_admin: '区域管理员',
  staff: '内部成员'
}

/**
 * Tab 4：100% 统一 Task Management 风格个人与偏好设置页
 */
export default function MobileProfilePage() {
  const navigate = useNavigate()
  const isDark = useWorkspaceTheme() === 'dark'
  const themePref = useWorkspaceThemePreference()
  const session = getSession()
  const canAccessAcademy = canAccessModule('course_manage', session)
  const showPermissions = isAnyAdmin(session)

  const [themeSheetOpen, setThemeSheetOpen] = useState(false)

  const deptLabel = session?.department ? departmentByKey[session.department]?.name : '总部全局'
  const roleLabel = session ? (ROLE_LABELS[session.role] ?? '内部成员') : '未登录'

  const cardSurface = isDark
    ? 'bg-[#1A1A1D] shadow-[0_12px_28px_-16px_rgba(0,0,0,0.72)]'
    : 'bg-white shadow-[0_8px_24px_-12px_rgba(36,37,44,0.08)]'

  return (
    <div className="space-y-5">
      <header className="px-0.5">
        <h1 className="text-[22px] font-bold tracking-[-0.02em]">我的</h1>
      </header>

      {/* 主紫渐变头像名片卡 */}
      <section className={cn('flex items-center gap-3.5 rounded-[20px] p-4', cardSurface)}>
        <div className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#5F33E1] to-[#9260F4] text-[17px] font-bold text-white shadow-[0_8px_18px_-6px_rgba(95,51,225,0.55)]">
          {(session?.displayName ?? '管').slice(0, 1)}
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[16.5px] font-bold tracking-[-0.01em]">
            {session?.displayName ?? '内部成员'}
          </div>
          <div className={cn('mt-0.5 truncate text-[12px]', isDark ? 'text-white/55' : 'text-[#6E6A7C]')}>
            {roleLabel} · {deptLabel}
          </div>
        </div>
      </section>

      {/* 原生分组设置列表（统一粉彩圆角图标块） */}
      <section className="space-y-2.5">
        <div className={cn('px-0.5 text-[12px] font-semibold', isDark ? 'text-white/50' : 'text-[#6E6A7C]')}>
          空间与偏好
        </div>
        <div
          className={cn(
            'divide-y overflow-hidden rounded-[20px]',
            isDark ? 'divide-white/[0.06]' : 'divide-black/[0.05]',
            cardSurface
          )}
        >
          {canAccessAcademy ? (
            <button
              type="button"
              onClick={() => navigate('/course-manage')}
              className={cn(
                'flex min-h-[58px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors',
                isDark ? 'active:bg-white/[0.04]' : 'active:bg-black/[0.025]'
              )}
            >
              <span className="flex items-center gap-3">
                <span
                  className={cn(
                    'grid h-9 w-9 place-items-center rounded-[11px]',
                    isDark ? 'bg-[#9260F4]/20 text-[#c4b5fd]' : 'bg-[#EDE4FF] text-[#5F33E1]'
                  )}
                >
                  <Ico name="graduation" size={17} />
                </span>
                <span className="text-[14.5px] font-semibold">切换到阿蛮学院</span>
              </span>
              <Ico name="chevron-right" size={15} className={isDark ? 'text-white/40' : 'text-[#6E6A7C]'} />
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => setThemeSheetOpen(true)}
            className={cn(
              'flex min-h-[58px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors',
              isDark ? 'active:bg-white/[0.04]' : 'active:bg-black/[0.025]'
            )}
          >
            <span className="flex items-center gap-3">
              <span
                className={cn(
                  'grid h-9 w-9 place-items-center rounded-[11px]',
                  isDark ? 'bg-[#FF9142]/20 text-[#ffb884]' : 'bg-[#FFE6D4] text-[#FF9142]'
                )}
              >
                <Ico name={isDark ? 'moon' : 'sun'} size={17} />
              </span>
              <span className="text-[14.5px] font-semibold">外观主题</span>
            </span>
            <span
              className={cn(
                'flex items-center gap-1.5 text-[12.5px] font-medium',
                isDark ? 'text-white/55' : 'text-[#6E6A7C]'
              )}
            >
              <span>{THEME_LABELS[themePref]}</span>
              <Ico name="chevron-right" size={15} />
            </span>
          </button>

          {showPermissions ? (
            <button
              type="button"
              onClick={() => navigate('/settings/permissions')}
              className={cn(
                'flex min-h-[58px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors',
                isDark ? 'active:bg-white/[0.04]' : 'active:bg-black/[0.025]'
              )}
            >
              <span className="flex items-center gap-3">
                <span
                  className={cn(
                    'grid h-9 w-9 place-items-center rounded-[11px]',
                    isDark ? 'bg-[#F478B8]/20 text-[#F478B8]' : 'bg-[#FFE4F2] text-[#F478B8]'
                  )}
                >
                  <Ico name="shield" size={17} />
                </span>
                <span className="text-[14.5px] font-semibold">人员与权限</span>
              </span>
              <Ico name="chevron-right" size={15} className={isDark ? 'text-white/40' : 'text-[#6E6A7C]'} />
            </button>
          ) : null}
        </div>
      </section>

      {/* 独立退出卡片 */}
      <section>
        <button
          type="button"
          onClick={() => {
            logout()
            toast('已退出登录', 'info')
            navigate('/login', { replace: true })
          }}
          className={cn(
            'flex h-[52px] w-full items-center justify-center gap-2 rounded-[18px] text-[14.5px] font-semibold text-[#EF4444] transition-colors',
            isDark ? 'active:bg-white/[0.04]' : 'active:bg-black/[0.025]',
            cardSurface
          )}
        >
          <span>退出登录</span>
        </button>
      </section>

      {/* 外观主题抽屉 */}
      <MobileBottomSheet
        open={themeSheetOpen}
        onOpenChange={setThemeSheetOpen}
        title="外观主题"
      >
        <div className="space-y-2 py-1">
          {(['light', 'dark', 'system'] as ThemePreference[]).map((pref) => {
            const active = themePref === pref
            return (
              <button
                key={pref}
                type="button"
                onClick={() => {
                  setWorkspaceThemePreference(pref)
                  setThemeSheetOpen(false)
                }}
                className={cn(
                  'flex h-12 w-full items-center justify-between rounded-[14px] px-4 text-[14.5px] font-semibold transition-transform active:scale-[0.985]',
                  active
                    ? 'bg-[#5F33E1] text-white shadow-[0_8px_18px_-6px_rgba(95,51,225,0.6)]'
                    : 'bg-[#EDE8FF] text-[#5F33E1] dark:bg-[#5F33E1]/18 dark:text-[#c4b5fd]'
                )}
              >
                <span>{THEME_LABELS[pref]}</span>
                {active ? <Ico name="check" size={17} /> : null}
              </button>
            )
          })}
        </div>
      </MobileBottomSheet>
    </div>
  )
}
