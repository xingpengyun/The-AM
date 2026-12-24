import { createRoot } from 'react-dom/client'
import { BrowserRouter, HashRouter } from 'react-router-dom'
import { MotionConfig } from 'motion/react'
import { IS_STANDALONE_LEARNER } from './api/client'
import { detectStoredSessionScope, initCloudSync } from './api/cloud-sync'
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
    </MotionConfig>
  )
}

void bootstrap()
