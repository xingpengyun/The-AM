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
import { departments } from '@/data/org'
import {
  ensureSeeded,
  login,
  quickDemoLogin,
  quickDemoLoginByUsername,
  quickExternalDemoLogin,
  type AccountRole
} from '@/utils/auth'
import type { DepartmentKey } from '@/types/domain'

/* Vue Bits 官方 HoloMosaic（WebGL2）按需加载，避免进入首屏 chunk */
const HoloMosaic = lazy(() => import('@/components/HoloMosaic'))

/* 玻璃卡里的输入框：颜色全部走 Tailwind 令牌，不外露色值 */
const fieldClass =
  'h-12 rounded-[11px] border-login-border bg-login-field pl-9 text-[13.5px] text-login-ink placeholder:text-login-placeholder hover:border-login-border-hover focus-visible:border-login-focus focus-visible:ring-login-ring'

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
    void ensureSeeded()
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
      const session = await login(model.account, model.password, model.remember)
      toast(`欢迎回来，${session.displayName}`, 'success')
      const redirect = session.isExternal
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
      toast(`已快捷登录：${session.displayName}`, 'success')
      const target = redirectTo ?? (role === 'admin' ? '/home' : `/dept/${deptKey ?? 'zhaoshang'}`)
      navigate(target, { replace: true })
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : '快捷登录失败')
    } finally {
      setLoading(false)
    }
  }

  async function handleQuickAccountLogin(username: string, redirectTo = '/dept/quyu'): Promise<void> {
    if (loading) return
    setErrorText('')
    setLoading(true)
    try {
      const session = await quickDemoLoginByUsername(username)
      toast(`已快捷登录：${session.displayName}`, 'success')
      navigate(redirectTo, { replace: true })
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : '快捷登录失败')
    } finally {
      setLoading(false)
    }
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
                <div className="mb-1 text-[10px] font-semibold text-white/65">部门管理员</div>
                <div className="grid grid-cols-5 gap-1">
                  {departments.map((d) => (
                    <button
                      key={`adm-${d.key}`}
                      type="button"
                      disabled={loading}
                      title={`以「${d.name}」部门管理员登录`}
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

              <div>
                <div className="mb-1 text-[10px] font-semibold text-white/65">
                  区域运营三级权限（部门管理员 &gt; 区域管理员 &gt; 部门成员）
                </div>
                <div className="grid grid-cols-5 gap-1">
                  {(
                    [
                      { username: '13800138010', label: '部门管理·周远' },
                      { username: '13800138011', label: '区域管理·李明' },
                      { username: '13800138012', label: '区域管理·陈宇' },
                      { username: '13800138013', label: '部门成员·罗晴' },
                      { username: '13800138015', label: '部门成员·林悦' }
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.username}
                      type="button"
                      disabled={loading}
                      onClick={() => void handleQuickAccountLogin(item.username)}
                      className="truncate rounded-md border border-white/15 bg-white/10 px-1.5 py-1 text-center text-[10.5px] font-medium text-white/90 transition hover:border-white/40 hover:bg-white/20"
                    >
                      {item.label}
                    </button>
                  ))}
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
                  try {
                    const session = quickExternalDemoLogin()
                    toast(`已进入外部员工视图：${session.storeName ?? ''} · ${session.displayName}`, 'success')
                    navigate('/course-manage', { replace: true })
                  } catch (err) {
                    setErrorText(err instanceof Error ? err.message : '快捷登录失败')
                  }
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
