import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { MotionConfig } from 'motion/react'
import { initTheme } from './lib/theme'
import { initTaskRecords } from './services'
import { ensureSeeded } from './utils/auth'
import AppRoutes from './router'
import './styles/tailwind.css'
import '@fontsource-variable/inter'
import './styles/fonts.css'
import './styles/base.css'
import './styles/extra.css'
import './styles/minimal.css'
import './styles/theme.css'

/* 首帧渲染前落主题，避免刷新时先亮后暗 */
initTheme()

/*
 * 先加载任务档案再挂载应用：保证首屏的任务列表 / 进度 / 表单回显
 * 都能直接读到已填报数据，不会出现「先空后填」的闪烁。
 */
void Promise.all([initTaskRecords(), ensureSeeded()]).finally(() => {
  createRoot(document.getElementById('root') as HTMLElement).render(
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </MotionConfig>
  )
})
