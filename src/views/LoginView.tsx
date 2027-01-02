import { Suspense, lazy, useEffect, useState, type FormEvent } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import Ico from '@/components/Ico'
import EyeRobot from '@/components/EyeRobot'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { toggleTheme, useTheme } from '@/lib/theme'
import { toast } from '@/lib/toast'
import { isMobileOrTabletViewport } from '@/lib/viewport'
import { IS_STANDALONE_LEARNER } from '@/api/client'
import { syncCloudScope } from '@/api/cloud-sync'
import { initTaskRecords } from '@/services'
import {
  allowedDepartmentsOf,
  ensureSeeded,
  formatLockRemaining,
  getLoginLockRemainingMs,
  login
} from '@/utils/auth'

/* Vue Bits 官方 HoloMosaic（WebGL2）与深色流体着色器按需加载，移动端不加载 WebGL 避免白屏 */
const HoloMosaic = lazy(() => import('@/components/HoloMosaic'))
const LoginFluidShader = lazy(() => import('@/components/LoginFluidShader'))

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
  const [loadingStage, setLoadingStage] = useState('正在登录…')
  const [errorText, setErrorText] = useState('')
  const [lockRemainingMs, setLockRemainingMs] = useState(0)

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

  /* 监听当前输入账号的锁定状态，每秒刷新剩余倒计时，归零后自动解除提示 */
  useEffect(() => {
    const syncRemaining = () => {
      const ms = getLoginLockRemainingMs(model.account)
      setLockRemainingMs(ms)
      return ms
    }
    const initialMs = syncRemaining()
    if (initialMs <= 0) return
    const timer = window.setInterval(() => {
      if (syncRemaining() <= 0) {
        window.clearInterval(timer)
        setErrorText('')
      }
    }, 1000)
    return () => window.clearInterval(timer)
  }, [model.account, lockRemainingMs > 0])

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
      .catch(() => undefined)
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

    const lockedMs = getLoginLockRemainingMs(model.account)
    if (lockedMs > 0) {
      setLockRemainingMs(lockedMs)
      return
    }

    setLoading(true)
    setLoadingStage('正在校验账号…')
    /* 先让浏览器完成一帧绘制，确保移动端点击瞬间立刻出现“登录中”提示，不卡死按钮 */
    await new Promise<void>((resolve) => {
      if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
        window.requestAnimationFrame(() => window.setTimeout(resolve, 0))
      } else {
        setTimeout(resolve, 0)
      }
    })
    try {
      /* 本地校验：PBKDF2-SHA256 + 每账号独立 salt，见 utils/auth.ts 顶部说明 */
      let session
      try {
        session = await login(model.account, model.password, model.remember)
      } catch (firstErr) {
        /* 已触发锁定则不再重复尝试，直接展示倒计时 */
        if (getLoginLockRemainingMs(model.account) > 0) {
          throw firstErr
        }
        /* 首次失败时拉取一次最新云端账号名录再重试，避免跨设备或刚开通时尚未同步完成 */
        setLoadingStage('正在同步账号名录…')
        await syncCloudScope(IS_STANDALONE_LEARNER ? 'external' : 'auth').catch(() => undefined)
        if (!IS_STANDALONE_LEARNER) {
          await ensureSeeded().catch(() => undefined)
        }
        try {
          setLoadingStage('正在验证身份…')
          session = await login(model.account, model.password, model.remember)
        } catch {
          throw firstErr
        }
      }
      setLoadingStage('正在同步业务数据…')
      if (IS_STANDALONE_LEARNER || session.isExternal) {
        await syncCloudScope('external').catch(() => undefined)
      } else {
        await syncCloudScope('full').catch(() => undefined)
        await initTaskRecords().catch(() => undefined)
      }
      setLoadingStage('即将进入工作台…')
      toast(`欢迎回来，${session.displayName}`, 'success')
      const isMobile =
        isMobileOrTabletViewport() || (typeof window !== 'undefined' && window.innerWidth < 768)
      const queryRedirect = new URLSearchParams(location.search).get('redirect')
      const scope = allowedDepartmentsOf(session)
      const defaultTarget = isMobile
        ? '/m-admin/home'
        : scope && scope.length > 0
          ? `/dept/${scope[0]}`
          : '/home'
      const redirect =
        IS_STANDALONE_LEARNER || session.isExternal
          ? '/course-manage'
          : isMobile
            ? queryRedirect && queryRedirect.startsWith('/m-admin')
              ? queryRedirect
              : '/m-admin/home'
            : queryRedirect || defaultTarget
      navigate(redirect, { replace: true })
    } catch (err) {
      const nextLockMs = getLoginLockRemainingMs(model.account)
      if (nextLockMs > 0) {
        setLockRemainingMs(nextLockMs)
      } else {
        setErrorText(err instanceof Error ? err.message : '登录失败，请稍后重试')
      }
    } finally {
      setLoading(false)
    }
  }

  const displayErrorText =
    lockRemainingMs > 0
      ? `登录失败次数过多，请 ${formatLockRemaining(lockRemainingMs)} 后再试`
      : errorText

  function forgot(): void {
    toast('演示环境请在代码中重置本地账号，或联系系统管理员', 'info', 2600)
  }

  function goRegister(): void {
    navigate('/register')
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
              <label className="flex cursor-pointer select-none items-center gap-2 text-[13px] text-white/70">
                <input
                  type="checkbox"
                  checked={model.remember}
                  onChange={(e) => setModel((prev) => ({ ...prev, remember: e.target.checked }))}
                  className="sr-only"
                />
                <span
                  aria-hidden="true"
                  className={`grid h-4 w-4 shrink-0 place-items-center rounded-[5px] transition ${
                    model.remember
                      ? 'bg-[#635bff] text-white'
                      : 'bg-white/10 ring-1 ring-white/25'
                  }`}
                >
                  {model.remember ? <Ico name="check" size={11} /> : null}
                </span>
                7 天免登录
              </label>
              <span className="text-[12px] text-white/40">忘记密码请联系总部</span>
            </div>

            {displayErrorText ? (
              <div className="rounded-xl bg-rose-500/15 px-3.5 py-2.5 text-[12.5px] leading-relaxed tabular-nums text-rose-300">
                {displayErrorText}
              </div>
            ) : null}

            <button
              type="submit"
              disabled={loading}
              className="mt-2 flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#635bff] text-[15.5px] font-semibold text-white shadow-[0_12px_28px_-10px_rgba(99,91,255,0.7)] transition active:scale-[0.985] disabled:opacity-75"
            >
              {loading ? (
                <>
                  <span
                    aria-hidden="true"
                    className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white"
                  />
                  <span>{loadingStage}</span>
                </>
              ) : (
                '立即登录'
              )}
            </button>
          </form>
        </div>

        <p className="pt-6 text-center text-[11.5px] text-white/30">
          云阿蛮门店内部培训系统 · 仅供授权门店学习使用
        </p>

        {loading ? (
          <div
            role="status"
            aria-live="polite"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-6 backdrop-blur-[3px]"
          >
            <div className="flex flex-col items-center gap-3 rounded-2xl bg-[#151828]/95 px-7 py-5 text-white shadow-[0_20px_50px_-14px_rgba(0,0,0,0.7)]">
              <span
                aria-hidden="true"
                className="h-7 w-7 animate-spin rounded-full border-[2.5px] border-white/20 border-t-[#7c93ff]"
              />
              <span className="text-[13.5px] font-semibold tracking-wide">{loadingStage}</span>
            </div>
          </div>
        ) : null}
      </div>
    )
  }

  return (
    <div className="auth-page auth-login">
      {/* 全屏背景层：浅色用 HoloMosaic；深色用哑光黑 #111111 + 3D 翻页色片滚动特效 */}
      {theme !== 'dark' ? (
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
      ) : holoReady ? (
        <Suspense fallback={null}>
          <LoginFluidShader />
        </Suspense>
      ) : null}

      {theme !== 'dark' ? <div className="auth-scrim"></div> : null}

      {/* 品牌文案覆盖层：限制在左侧安全区，不压住居中的卡片 */}
      <section className="auth-copy">
        <div className="auth-brand">
          <div className="auth-logo">B</div>
          <div className="auth-brand-text">
            <b>云阿蛮</b>
            <span>运营中台</span>
          </div>
        </div>

        {theme !== 'dark' ? (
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
              主责 / 协办分层，全周期链路协同
            </li>
            <li>
              <span className="auth-point-ico">
                <Ico name="shield" size={14} />
              </span>
              权限与数据口径统一，减少重复核对
            </li>
          </ul>
          </div>
        ) : null}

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

            {displayErrorText ? (
              <Alert variant="error" className="mb-3 tabular-nums">
                {displayErrorText}
              </Alert>
            ) : null}

            <Button type="submit" size="lg" block className="auth-submit" loading={loading}>
              {loading ? loadingStage : '登录'}
            </Button>
          </form>

          {loading ? (
            <div
              role="status"
              aria-live="polite"
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 px-6 backdrop-blur-[2px] sm:bg-black/20"
            >
              <div className="flex items-center gap-3 rounded-2xl bg-[var(--surface)] px-5 py-3.5 text-[var(--ink)] shadow-[0_20px_48px_-16px_rgba(15,23,42,0.35)] dark:bg-[#1a1a1d] dark:text-white">
                <span
                  aria-hidden="true"
                  className="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-[var(--primary)]/25 border-t-[var(--primary)]"
                />
                <span className="text-[13.5px] font-semibold">{loadingStage}</span>
              </div>
            </div>
          ) : null}

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-3.5 text-[11.5px] text-muted-foreground">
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
