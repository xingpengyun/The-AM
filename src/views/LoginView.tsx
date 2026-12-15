import { Suspense, lazy, useEffect, useState, type FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import Ico from '@/components/Ico'
import AuthCardSparkleOverlay from '@/components/AuthCardSparkleOverlay'
import EyeRobot from '@/components/EyeRobot'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { toggleTheme, useTheme } from '@/lib/theme'
import { toast } from '@/lib/toast'
import { IS_STANDALONE_LEARNER } from '@/api/client'
import { syncCloudScope } from '@/api/cloud-sync'
import { initTaskRecords } from '@/services'
import { departments } from '@/data/org'
import {
  ensureSeeded,
  login,
  quickDemoLogin,
  quickExternalDemoLogin,
  type AccountRole
} from '@/utils/auth'
import type { DepartmentKey } from '@/types/domain'

/* Vue Bits 官方 HoloMosaic（WebGL2）按需加载，避免进入首屏 chunk */
const HoloMosaic = lazy(() => import('@/components/HoloMosaic'))

/* 玻璃卡里的输入框：颜色全部走 Tailwind 令牌，不外露色值 */
const fieldClass =
  'h-12 rounded-[11px] border-login-border bg-login-field pl-9 text-[16px] sm:text-[13.5px] text-login-ink placeholder:text-[13.5px] placeholder:text-login-placeholder hover:border-login-border-hover focus-visible:border-login-focus focus-visible:ring-login-ring'

export default function LoginView() {
  const location = useLocation()
  const navigate = useNavigate()
  const theme = useTheme()

  /* WebGL2 与指针能力探测：触屏 / 不支持时回退静态渐变 */
  const [holoReady, setHoloReady] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [errorText, setErrorText] = useState('')

  const initialAccount = new URLSearchParams(location.search).get('account') ?? ''
  const [model, setModel] = useState({
    account: initialAccount || 'admin',
    password: initialAccount ? '' : '123',
    remember: true
  })
  const [errors, setErrors] = useState({ account: '', password: '' })

  useEffect(() => {
    document.title = '云阿蛮 · 登录'
  }, [])

  useEffect(() => {
    const coarse = window.matchMedia('(hover: none) and (pointer: coarse)').matches
    const probe = document.createElement('canvas')
    setHoloReady(!coarse && Boolean(probe.getContext('webgl2')))
    if (IS_STANDALONE_LEARNER) {
      void syncCloudScope('external').catch(() => undefined)
      return
    }
    void syncCloudScope('auth')
      .catch(() => undefined)
      .then(() => ensureSeeded())
  }, [])

  function validate(): boolean {
    const next = {
      account: model.account.trim() ? '' : '请输入账号',
      password: model.password ? '' : '请输入密码'
    }
    setErrors(next)
    return !next.account && !next.password
  }

  async function submit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    if (loading) return
    setErrorText('')
    if (!validate()) return

    setLoading(true)
    try {
      /* 本地校验：PBKDF2-SHA256 + 每账号独立 salt，见 utils/auth.ts 顶部说明 */
      let session
      try {
        session = await login(model.account, model.password, model.remember)
      } catch (firstErr) {
        /* 首次失败时拉取一次最新云端账号名录再重试，避免跨设备或刚开通时尚未同步完成 */
        await syncCloudScope(IS_STANDALONE_LEARNER ? 'external' : 'auth').catch(() => undefined)
        if (!IS_STANDALONE_LEARNER) {
          await ensureSeeded().catch(() => undefined)
        }
        try {
          session = await login(model.account, model.password, model.remember)
        } catch {
          throw firstErr
        }
      }
      if (IS_STANDALONE_LEARNER || session.isExternal) {
        await syncCloudScope('external').catch(() => undefined)
      } else {
        await syncCloudScope('full').catch(() => undefined)
        await initTaskRecords().catch(() => undefined)
      }
      toast(`欢迎回来，${session.displayName}`, 'success')
      const redirect =
        IS_STANDALONE_LEARNER || session.isExternal
          ? '/course-manage'
          : new URLSearchParams(location.search).get('redirect') || '/home'
      navigate(redirect, { replace: true })
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : '登录失败，请稍后重试')
    } finally {
      setLoading(false)
    }
  }

  function forgot(): void {
    toast('演示环境请在代码中重置本地账号，或联系系统管理员', 'info', 2600)
  }

  function goRegister(): void {
    navigate('/register')
  }

  async function handleQuickLogin(
    role: AccountRole,
    deptKey?: DepartmentKey,
    index = 0,
    redirectTo?: string
  ): Promise<void> {
    if (loading) return
    setErrorText('')
    setLoading(true)
    try {
      const session = await quickDemoLogin(role, deptKey, index)
      await syncCloudScope('full').catch(() => undefined)
      await initTaskRecords().catch(() => undefined)
      toast(`已快捷登录：${session.displayName}`, 'success')
      const target = redirectTo ?? (role === 'admin' ? '/home' : `/dept/${deptKey ?? 'zhaoshang'}`)
      navigate(target, { replace: true })
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : '快捷登录失败')
    } finally {
      setLoading(false)
    }
  }

  if (IS_STANDALONE_LEARNER) {
    return (
      <div
        className="flex min-h-[100dvh] w-full flex-col justify-between bg-[#090c18] px-6 text-white select-none"
        style={{
          paddingTop: 'max(48px, env(safe-area-inset-top))',
          paddingBottom: 'max(28px, env(safe-area-inset-bottom))',
          touchAction: 'manipulation',
          overscrollBehaviorX: 'none',
          WebkitTapHighlightColor: 'transparent'
        }}
      >
        <div className="mx-auto flex w-full max-w-[400px] flex-1 flex-col justify-center">
          {/* 顶部移动端 App 品牌区 */}
          <div className="mb-9 flex flex-col items-center text-center">
            <div className="mb-4 grid h-16 w-16 place-items-center rounded-[20px] bg-gradient-to-br from-[#635bff] to-[#4338ca] text-[26px] font-extrabold tracking-tight text-white shadow-[0_14px_34px_-10px_rgba(99,91,255,0.65)]">
              云
            </div>
            <h1 className="text-[24px] font-bold tracking-tight text-white">云阿蛮 · 门店学习</h1>
            <p className="mt-1.5 text-[13px] text-white/55">使用总部开通的门店手机号登录学习</p>
          </div>

          {/* 移动端原生风格表单（无弹窗卡片，大触控区，16px 防 iOS 放大） */}
          <form className="space-y-4" noValidate onSubmit={submit}>
            <div>
              <div className="relative">
                <Ico
                  name="user"
                  size={17}
                  className="pointer-events-none absolute left-4 top-1/2 z-[1] -translate-y-1/2 text-white/40"
                />
                <input
                  value={model.account}
                  onChange={(e) => {
                    setModel((prev) => ({ ...prev, account: e.target.value }))
                    setErrors((prev) => ({ ...prev, account: '' }))
                  }}
                  type="tel"
                  inputMode="tel"
                  autoComplete="username"
                  placeholder="请输入手机号"
                  aria-label="手机号"
                  className="h-[52px] w-full rounded-2xl bg-white/[0.08] pl-11 pr-4 text-[16px] text-white outline-none transition placeholder:text-[14px] placeholder:text-white/35 focus:bg-white/[0.12] focus:ring-2 focus:ring-[#635bff]/60"
                />
              </div>
              {errors.account ? (
                <p className="mt-1.5 pl-1 text-[12px] text-rose-400">{errors.account}</p>
              ) : null}
            </div>

            <div>
              <div className="relative">
                <Ico
                  name="shield"
                  size={17}
                  className="pointer-events-none absolute left-4 top-1/2 z-[1] -translate-y-1/2 text-white/40"
                />
                <input
                  value={model.password}
                  onChange={(e) => {
                    setModel((prev) => ({ ...prev, password: e.target.value }))
                    setErrors((prev) => ({ ...prev, password: '' }))
                  }}
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="请输入登录密码"
                  aria-label="密码"
                  className="h-[52px] w-full rounded-2xl bg-white/[0.08] pl-11 pr-16 text-[16px] text-white outline-none transition placeholder:text-[14px] placeholder:text-white/35 focus:bg-white/[0.12] focus:ring-2 focus:ring-[#635bff]/60"
                />
                <button
                  type="button"
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 px-1.5 py-1 text-[12.5px] font-medium text-white/50 active:text-white"
                  aria-label={showPassword ? '隐藏密码' : '显示密码'}
                  onClick={() => setShowPassword((v) => !v)}
                >
                  {showPassword ? '隐藏' : '显示'}
                </button>
              </div>
              {errors.password ? (
                <p className="mt-1.5 pl-1 text-[12px] text-rose-400">{errors.password}</p>
              ) : null}
            </div>

            <div className="flex items-center justify-between px-1 pt-0.5">
              <label className="flex cursor-pointer items-center gap-2 text-[13px] text-white/70">
                <input
                  type="checkbox"
                  checked={model.remember}
                  onChange={(e) => setModel((prev) => ({ ...prev, remember: e.target.checked }))}
                  className="h-4 w-4 rounded accent-[#635bff]"
                />
                7 天免登录
              </label>
              <span className="text-[12px] text-white/40">忘记密码请联系总部</span>
            </div>

            {errorText ? (
              <div className="rounded-xl bg-rose-500/15 px-3.5 py-2.5 text-[12.5px] leading-relaxed text-rose-300">
                {errorText}
              </div>
            ) : null}

            <button
              type="submit"
              disabled={loading}
              className="mt-2 flex h-[52px] w-full items-center justify-center rounded-2xl bg-[#635bff] text-[15.5px] font-semibold text-white shadow-[0_12px_28px_-10px_rgba(99,91,255,0.7)] transition active:scale-[0.985] disabled:opacity-60"
            >
              {loading ? '正在登录…' : '立即登录'}
            </button>
          </form>
        </div>

        <p className="pt-6 text-center text-[11.5px] text-white/30">
          云阿蛮门店内部培训系统 · 仅供授权门店学习使用
        </p>
      </div>
    )
  }

  return (
    <div className="auth-page auth-login">
      {/* 全屏全息背景层：马赛克铺满整个视口 */}
      <div className="auth-holo">
        {holoReady ? (
          <Suspense fallback={null}>
            <HoloMosaic
              color="#000000"
              metalColor="#C7CBD3"
              spectrum="full"
              tileSize={1.5}
              gap={0.08}
              scatter={0.3}
              tilt={0.35}
              saturation={0.1}
              intensity={1.25}
              ripple={0.6}
              glitter={0.85}
              sheen={0.8}
              grain={0.08}
              speed={0.5}
              intro={true}
              mouseInteraction={true}
              flipOnClick={true}
              roundness={0.15}
              bevel={0.35}
              rotation={0}
              swirl={1}
              bands={1.3}
              softness={0.5}
              variation={0}
              filter="none"
              filterSize={1}
              fade={0}
              opacity={1}
              mouseStrength={1}
              mouseRadius={0.25}
              lightMode={false}
            />
          </Suspense>
        ) : (
          <div className="auth-holo-fallback"></div>
        )}
      </div>

      <div className="auth-scrim"></div>

      {/* 品牌文案覆盖层：限制在左侧安全区，不压住居中的卡片 */}
      <section className="auth-copy">
        <div className="auth-brand">
          <div className="auth-logo">B</div>
          <div className="auth-brand-text">
            <b>云阿蛮</b>
            <span>运营中台</span>
          </div>
        </div>

        <div className="auth-hero-body">
          <div className="auth-kicker">
            <Ico name="sparkle" size={12} /> BONBON BUSINESS
          </div>
          <h1>
            星随光动，
            <br />
            万店共生
          </h1>

          <ul className="auth-points">
            <li>
              <span className="auth-point-ico">
                <Ico name="map" size={14} />
              </span>
              全国门店分布，一屏掌握覆盖与密度
            </li>
            <li>
              <span className="auth-point-ico">
                <Ico name="users" size={14} />
              </span>
              主责 / 协办分层，S1–S11 全链路协同
            </li>
            <li>
              <span className="auth-point-ico">
                <Ico name="shield" size={14} />
              </span>
              权限与数据口径统一，减少重复核对
            </li>
          </ul>

          {/* 左侧空白处：测试阶段各职位免密快捷登录面板（不改动右侧登录卡样式） */}
          <aside
            aria-label="测试快捷登录"
            className="pointer-events-auto relative z-10 mt-5 w-full max-w-[460px] rounded-2xl border border-white/15 bg-black/45 p-3 text-white/95 shadow-lg backdrop-blur-md"
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-[11.5px] font-bold tracking-wide text-white">
                测试快捷登录（免密）
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={loading}
                  title="以培训部主管身份登录并直达「加盟商管理」"
                  onClick={() => void handleQuickLogin('dept_admin', 'peixun', 0, '/training')}
                  className="rounded-full border border-white/25 bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold text-white transition hover:bg-white/25"
                >
                  加盟商管理
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void handleQuickLogin('admin')}
                  className="rounded-full border border-white/25 bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold text-white transition hover:bg-white/25"
                >
                  总管理员 · 邢鹏昀
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <div>
                <div className="mb-1 text-[10px] font-semibold text-white/65">部门管理</div>
                <div className="grid grid-cols-5 gap-1">
                  {departments.map((d) => (
                    <button
                      key={`adm-${d.key}`}
                      type="button"
                      disabled={loading}
                      title={`以「${d.name}」部门管理登录`}
                      onClick={() => void handleQuickLogin('dept_admin', d.key)}
                      className="truncate rounded-md border border-white/15 bg-white/10 px-1.5 py-1 text-center text-[10.5px] font-medium text-white/90 transition hover:border-white/40 hover:bg-white/20"
                    >
                      {d.short}主管
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-1 text-[10px] font-semibold text-white/65">部门员工</div>
                <div className="grid grid-cols-5 gap-1">
                  {departments.map((d) => (
                    <button
                      key={`stf-${d.key}`}
                      type="button"
                      disabled={loading}
                      title={`以「${d.name}」员工登录`}
                      onClick={() => void handleQuickLogin('staff', d.key)}
                      className="truncate rounded-md border border-white/15 bg-white/10 px-1.5 py-1 text-center text-[10.5px] font-medium text-white/90 transition hover:border-white/40 hover:bg-white/20"
                    >
                      {d.short}员工
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={loading}
                    title="以「招商中心」第二位员工（陈亦）登录"
                    onClick={() => void handleQuickLogin('staff', 'zhaoshang', 1)}
                    className="truncate rounded-md border border-white/15 bg-white/10 px-1.5 py-1 text-center text-[10.5px] font-medium text-white/90 transition hover:border-white/40 hover:bg-white/20"
                  >
                    招商员工2
                  </button>
                </div>
              </div>
            </div>
          </aside>
        </div>

        <div className="auth-hero-foot">© 2026 Bonbon Business · 仅用于视觉方向确认</div>
      </section>

      {/* 登录卡片：相对整个视口居中 */}
      <section className="auth-panel">
        <button
          type="button"
          className="auth-theme-btn"
          aria-label={theme === 'dark' ? '切换到浅色模式' : '切换到深色模式'}
          onClick={toggleTheme}
        >
          <Ico name={theme === 'dark' ? 'sun' : 'moon'} size={15} />
          <span>{theme === 'dark' ? '浅色' : '深色'}</span>
        </button>

        <div className="auth-card">
          {/* 外沿宽带像素方阵流光（参考 vibrant.design） */}
          <AuthCardSparkleOverlay radius={28} />

          <div className="login-eyes">
            <EyeRobot />
          </div>

          <div className="auth-card-head">
            <h2>欢迎回来</h2>
            <p>登录后进入运营工作台</p>
          </div>

          <form className="mt-[24px] space-y-3.5" noValidate onSubmit={submit}>
            <div>
              <div className="relative">
                <Ico
                  name="user"
                  size={15}
                  className="pointer-events-none absolute left-3 top-1/2 z-[1] -translate-y-1/2 text-login-placeholder"
                />
                <Input
                  value={model.account}
                  onChange={(e) => {
                    setModel((prev) => ({ ...prev, account: e.target.value }))
                    setErrors((prev) => ({ ...prev, account: '' }))
                  }}
                  className={fieldClass}
                  placeholder="账号"
                  autoComplete="username"
                  aria-label="账号"
                />
              </div>
              {errors.account ? (
                <p className="mt-1.5 text-[11px] font-medium text-destructive-ink">{errors.account}</p>
              ) : null}
            </div>

            <div>
              <div className="relative">
                <Ico
                  name="shield"
                  size={15}
                  className="pointer-events-none absolute left-3 top-1/2 z-[1] -translate-y-1/2 text-login-placeholder"
                />
                <Input
                  value={model.password}
                  onChange={(e) => {
                    setModel((prev) => ({ ...prev, password: e.target.value }))
                    setErrors((prev) => ({ ...prev, password: '' }))
                  }}
                  type={showPassword ? 'text' : 'password'}
                  className={`${fieldClass} pr-14`}
                  placeholder="密码"
                  autoComplete="current-password"
                  aria-label="密码"
                />
                <button
                  type="button"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-semibold text-login-placeholder transition-colors hover:text-login-ink"
                  aria-label={showPassword ? '隐藏密码' : '显示密码'}
                  onClick={() => setShowPassword((v) => !v)}
                >
                  {showPassword ? '隐藏' : '显示'}
                </button>
              </div>
              {errors.password ? (
                <p className="mt-1.5 text-[11px] font-medium text-destructive-ink">{errors.password}</p>
              ) : null}
            </div>

            <div className="auth-row">
              <label className="flex cursor-pointer items-center gap-2 text-[12px] text-login-ink">
                <Checkbox
                  checked={model.remember}
                  onCheckedChange={(checked) => setModel((prev) => ({ ...prev, remember: checked }))}
                />
                记住我
              </label>
              <button className="auth-link" type="button" onClick={forgot}>
                忘记密码？
              </button>
            </div>

            {errorText ? (
              <Alert variant="error" className="mb-3">
                {errorText}
              </Alert>
            ) : null}

            <Button type="submit" size="lg" block className="auth-submit" loading={loading}>
              {loading ? '登录中…' : '登录'}
            </Button>
          </form>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3.5 text-[11.5px] text-muted-foreground">
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                className="text-left transition-colors hover:text-foreground"
                onClick={() => {
                  setModel((prev) => ({ ...prev, account: 'admin', password: '123' }))
                  setErrors({ account: '', password: '' })
                }}
              >
                演示：<span className="font-mono font-semibold text-foreground">admin / 123</span>
              </button>
              <button
                type="button"
                className="rounded-md bg-[var(--min-blue-soft,rgba(99,91,255,0.1))] px-2 py-0.5 text-[11px] font-semibold text-[var(--min-blue-ink,#4f46e5)] transition-colors hover:opacity-85"
                onClick={() => {
                  if (loading) return
                  setErrorText('')
                  setLoading(true)
                  void (async () => {
                    try {
                      const session = quickExternalDemoLogin()
                      await syncCloudScope('external').catch(() => undefined)
                      toast(`已进入外部员工视图：${session.storeName ?? ''} · ${session.displayName}`, 'success')
                      navigate('/course-manage', { replace: true })
                    } catch (err) {
                      setErrorText(err instanceof Error ? err.message : '快捷登录失败')
                    } finally {
                      setLoading(false)
                    }
                  })()
                }}
              >
                非公司员工课程预览
              </button>
            </div>
            <span>
              还没有账号？
              <button type="button" className="auth-link ml-1" onClick={goRegister}>
                立即注册
              </button>
            </span>
          </div>
        </div>
      </section>
    </div>
  )
}
