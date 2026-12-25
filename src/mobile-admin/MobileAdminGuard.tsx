import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { IS_STANDALONE_LEARNER } from '@/api/client'
import { getSession, isExternalSession, isLoggedIn } from '@/utils/auth'

interface MobileAdminGuardProps {
  children: ReactNode
}

/**
 * 移动端内部管理端（/m-admin/*）专属守卫：
 * 1. 未登录强制跳转登录页并保留回跳地址；
 * 2. 外部账号或独立学习端构建强制重定向至学习软件 /course-manage。
 */
export default function MobileAdminGuard({ children }: MobileAdminGuardProps) {
  const location = useLocation()

  if (!isLoggedIn()) {
    const fullPath = `${location.pathname}${location.search}`
    const redirect = fullPath && fullPath !== '/' ? fullPath : undefined
    return (
      <Navigate
        to={redirect ? `/login?redirect=${encodeURIComponent(redirect)}` : '/login'}
        replace
      />
    )
  }

  const session = getSession()
  if (IS_STANDALONE_LEARNER || isExternalSession(session)) {
    return <Navigate to="/course-manage" replace />
  }

  return <>{children}</>
}
