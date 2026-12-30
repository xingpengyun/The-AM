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
import {
  devSwitchAccount,
  canViewOperationLogs,
  getSession,
  isAnyAdmin,
  listDevSwitchAccounts,
  logout,
  roleLabel as formatAccountRole
} from '@/utils/auth'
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
  const showPermissions = isAnyAdmin(session)
  const showOperationLogs = canViewOperationLogs(session)

  const [themeSheetOpen, setThemeSheetOpen] = useState(false)
  const [switchSheetOpen, setSwitchSheetOpen] = useState(false)
  const isDevEnv = import.meta.env.DEV
  const devAccounts = isDevEnv && switchSheetOpen ? listDevSwitchAccounts() : []

  const deptLabel = session?.department ? departmentByKey[session.department]?.name : '总部全局'
  const roleLabel = session ? (ROLE_LABELS[session.role] ?? '内部成员') : '未登录'

  const cardSurface = isDark
    ? 'border border-white/[0.08] bg-white/[0.045] shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_18px_38px_-18px_rgba(0,0,0,0.85)] backdrop-blur-2xl'
    : 'border border-white/95 bg-white/76 shadow-[inset_0_1px_0_rgba(255,255,255,1),0_18px_38px_-20px_rgba(15,23,42,0.14)] backdrop-blur-2xl'

  return (
    <div className="space-y-5">
      <header className="pt-1 text-center">
        <h1
          className={cn(
            'text-[14px] font-semibold tracking-[0.16em] uppercase',
            isDark ? 'text-white/90' : 'text-[#1E293B]'
          )}
        >
          我的
        </h1>
      </header>

      {/* 黑白同构电光蓝光环头像名片卡 */}
      <section className={cn('flex items-center gap-3.5 rounded-[24px] p-4', cardSurface)}>
        <div
          className={cn(
            'grid h-12 w-12 shrink-0 place-items-center rounded-full text-[17px] font-bold ring-2',
            isDark
              ? 'bg-[#10172A] text-[#60A5FA] ring-[#2E7CF6]/80 shadow-[0_0_18px_rgba(46,124,246,0.45)]'
              : 'bg-white text-[#2563EB] ring-[#2563EB]/65 shadow-[0_8px_20px_-6px_rgba(37,99,235,0.28)]'
          )}
        >
          {(session?.displayName ?? '管').slice(0, 1)}
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[16.5px] font-bold tracking-[-0.01em]">
            {session?.displayName ?? '内部成员'}
          </div>
          <div className={cn('mt-0.5 truncate text-[12px]', isDark ? 'text-[#7C88A1]' : 'text-[#64748B]')}>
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

          {showOperationLogs ? (
            <button
              type="button"
              onClick={() => navigate('/settings/logs')}
              className={cn(
                'flex min-h-[58px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors',
                isDark ? 'active:bg-white/[0.04]' : 'active:bg-black/[0.025]'
              )}
            >
              <span className="flex items-center gap-3">
                <span
                  className={cn(
                    'grid h-9 w-9 place-items-center rounded-[11px]',
                    isDark ? 'bg-[#637BFF]/20 text-[#9BB0FF]' : 'bg-[#EEF2FF] text-[#4F46E5]'
                  )}
                >
                  <Ico name="history" size={17} />
                </span>
                <span className="text-[14.5px] font-semibold">操作日志</span>
              </span>
              <Ico name="chevron-right" size={15} className={isDark ? 'text-white/40' : 'text-[#6E6A7C]'} />
            </button>
          ) : null}

          {isDevEnv ? (
            <button
              type="button"
              onClick={() => setSwitchSheetOpen(true)}
              className={cn(
                'flex min-h-[58px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors',
                isDark ? 'active:bg-white/[0.04]' : 'active:bg-black/[0.025]'
              )}
            >
              <span className="flex items-center gap-3">
                <span
                  className={cn(
                    'grid h-9 w-9 place-items-center rounded-[11px]',
                    isDark ? 'bg-[#637BFF]/20 text-[#9BB0FF]' : 'bg-[#EEF2FF] text-[#4F46E5]'
                  )}
                >
                  <Ico name="users" size={17} />
                </span>
                <span className="text-[14.5px] font-semibold">快速切号</span>
              </span>
              <span
                className={cn(
                  'flex items-center gap-1.5 text-[12.5px] font-medium',
                  isDark ? 'text-white/55' : 'text-[#6E6A7C]'
                )}
              >
                <span>{session?.displayName ?? ''}</span>
                <Ico name="chevron-right" size={15} />
              </span>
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

      {/* 本地开发专用：快速切号底部抽屉 */}
      {isDevEnv ? (
        <MobileBottomSheet
          open={switchSheetOpen}
          onOpenChange={setSwitchSheetOpen}
          title="快速切号"
        >
          <div className="space-y-1.5 py-1">
            {devAccounts.map((acc) => {
              const isCurrent = acc.username === session?.username
              const deptName = acc.department ? departmentByKey[acc.department]?.short : '全局'
              return (
                <button
                  key={acc.username}
                  type="button"
                  disabled={isCurrent}
                  onClick={() => {
                    try {
                      const next = devSwitchAccount(acc.username)
                      setSwitchSheetOpen(false)
                      toast(`已切换为 ${next.displayName}`, 'success')
                      window.location.href = '/m-admin/home'
                    } catch (err) {
                      toast(err instanceof Error ? err.message : '切号失败', 'warning')
                    }
                  }}
                  className={cn(
                    'flex min-h-[54px] w-full items-center justify-between gap-3 rounded-[14px] px-4 py-2.5 text-left transition-colors active:scale-[0.985]',
                    isCurrent
                      ? isDark
                        ? 'bg-[#637BFF]/20 text-white'
                        : 'bg-[#EEF2FF] text-[#4F46E5]'
                      : isDark
                        ? 'bg-[#1A1A1D] text-white/90 active:bg-white/[0.06]'
                        : 'bg-[#FFFFFF] text-[#18181B] shadow-[0_2px_10px_-6px_rgba(24,24,27,0.08)] active:bg-black/[0.03]'
                  )}
                >
                  <div className="min-w-0">
                    <div className="truncate text-[14.5px] font-semibold">{acc.displayName}</div>
                    <div
                      className={cn(
                        'truncate text-[12px]',
                        isCurrent
                          ? isDark
                            ? 'text-[#9BB0FF]'
                            : 'text-[#4F46E5]/80'
                          : isDark
                            ? 'text-white/50'
                            : 'text-[#71717A]'
                      )}
                    >
                      {deptName} · {formatAccountRole(acc.role)}
                    </div>
                  </div>
                  {isCurrent ? (
                    <Ico name="check" size={16} className="shrink-0" />
                  ) : (
                    <Ico
                      name="chevron-right"
                      size={15}
                      className={cn('shrink-0', isDark ? 'text-white/40' : 'text-[#71717A]')}
                    />
                  )}
                </button>
              )
            })}
          </div>
        </MobileBottomSheet>
      ) : null}
    </div>
  )
}
