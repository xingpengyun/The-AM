import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { MotionConfig } from 'motion/react'
import { initCloudSync } from './api/cloud-sync'
import { initTheme } from './lib/theme'
import './styles/tailwind.css'
import '@fontsource-variable/inter'
import '@fontsource-variable/noto-sans-sc'
import './styles/fonts.css'
import './styles/base.css'
import './styles/extra.css'
import './styles/minimal.css'
import './styles/theme.css'

/* 首帧渲染前落主题，避免刷新时先亮后暗 */
initTheme()

/*
 * 先同步云端业务数据，再动态加载各数据模块与任务档案，
 * 确保页面首帧就能直接读到云端（或本地降级）的最新真实数据。
 */
async function bootstrap(): Promise<void> {
  await initCloudSync().catch(() => undefined)
  const [{ initTaskRecords }, { ensureSeeded }, { default: AppRoutes }] = await Promise.all([
    import('./services'),
    import('./utils/auth'),
    import('./router')
  ])
  await Promise.all([initTaskRecords(), ensureSeeded()]).catch(() => undefined)
  createRoot(document.getElementById('root') as HTMLElement).render(
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </MotionConfig>
  )
}

void bootstrap()
