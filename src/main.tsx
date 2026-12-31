import { createRoot } from 'react-dom/client'
import { BrowserRouter, HashRouter } from 'react-router-dom'
import { MotionConfig } from 'motion/react'
import { IS_STANDALONE_LEARNER } from './api/client'
import { detectStoredSessionScope, initCloudSync } from './api/cloud-sync'
import { GlobalImageLightbox } from './components/GlobalImageLightbox'
import { initTheme } from './lib/theme'
import { initUiScale } from './lib/ui-scale'
import './styles/tailwind.css'
import './styles/fonts.css'
import './styles/base.css'
import './styles/extra.css'
import './styles/collectorThemes.css'
import './styles/minimal.css'
import './styles/theme.css'

/* 首帧渲染前落主题与默认视距缩放，避免刷新时闪烁 */
initTheme()
initUiScale()

/* 一次性清空浏览器本地业务缓存与人员账号缓存（严格保留巡检设置、当前登录态与主题偏好） */
const CLEAN_RESET_FLAG = 'bonbon:clean-reset:20261231-a'
const KEEP_LOCAL_KEYS = new Set([
  CLEAN_RESET_FLAG,
  'bonbon:patrol-config:v1',
  'bonbon.accounts.v1',
  'bonbon:quyu-supervisors:v2',
  'bonbon.session.v1',
  'bonbon:session',
  'bonbon_session',
  'bonbon:backend-jwt',
  'bonbon.login-guard.v1',
  'bonbon-theme',
  'bonbon:theme',
  'bonbon.theme.v1',
  'bonbon.workspace-theme.v1',
  'bonbon-sidebar-collapsed',
  'bonbon:sidebar-collapsed',
  'bonbon:ui-scale',
  'bonbon.ui-scale.v2',
  'bonbon:floating-bot-pos'
])
try {
  if (window.localStorage.getItem(CLEAN_RESET_FLAG) !== '1') {
    const keysToRemove: string[] = []
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i)
      if (!k || KEEP_LOCAL_KEYS.has(k)) continue
      if (k.startsWith('bonbon') || k.startsWith('aman:')) {
        keysToRemove.push(k)
      }
    }
    keysToRemove.forEach((k) => window.localStorage.removeItem(k))
    window.localStorage.setItem(CLEAN_RESET_FLAG, '1')
  }
} catch {
  /* ignore */
}

/*
 * 按当前会话范围同步云端数据：
 * - 外部门店账号（isExternal）：仅拉取课程与外部账号校验数据，不加载/缓存其他后台业务数据；
 * - 未登录（auth）：仅拉取登录校验所需的账号表；
 * - 内部账号（full）：拉取完整后台业务数据并初始化门店任务档案。
 */
async function bootstrap(): Promise<void> {
  const initialScope = detectStoredSessionScope()
  await initCloudSync(initialScope).catch(() => undefined)

  if (initialScope === 'external') {
    const { default: AppRoutes } = await import('./router')
    const Router = IS_STANDALONE_LEARNER ? HashRouter : BrowserRouter
    createRoot(document.getElementById('root') as HTMLElement).render(
      <MotionConfig reducedMotion="user">
        <Router>
          <AppRoutes />
        </Router>
        <GlobalImageLightbox />
      </MotionConfig>
    )
    return
  }

  const [{ initTaskRecords }, { ensureSeeded }, { default: AppRoutes }] = await Promise.all([
    import('./services'),
    import('./utils/auth'),
    import('./router')
  ])
  const initTasks: Array<Promise<unknown>> = [ensureSeeded()]
  if (initialScope === 'full') {
    initTasks.push(initTaskRecords())
  }
  await Promise.all(initTasks).catch(() => undefined)
  createRoot(document.getElementById('root') as HTMLElement).render(
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
      <GlobalImageLightbox />
    </MotionConfig>
  )
}

void bootstrap().catch((err) => {
  console.error('[bootstrap]', err)
  const root = document.getElementById('root')
  if (!root) return
  const msg = err instanceof Error ? err.message : String(err)
  root.innerHTML = `<div style="min-height:100dvh;display:flex;align-items:center;justify-content:center;padding:24px;font-family:-apple-system,BlinkMacSystemFont,sans-serif;background:#f4f4f5;color:#18181b;"><div style="max-width:360px;width:100%;background:#fff;border-radius:16px;padding:24px;text-align:center;box-shadow:0 8px 24px rgba(0,0,0,0.08);"><div style="font-size:16px;font-weight:600;">页面启动异常</div><div style="margin-top:8px;font-size:12px;color:#71717a;word-break:break-word;">${msg.replace(/</g, '&lt;')}</div><button onclick="window.location.href='/login'" style="margin-top:16px;width:100%;padding:10px 16px;border:0;border-radius:10px;background:#4f46e5;color:#fff;font-size:13px;font-weight:600;cursor:pointer;">重新进入登录页</button></div></div>`
})
