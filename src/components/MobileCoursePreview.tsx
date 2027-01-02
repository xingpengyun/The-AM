import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import '@/styles/windowThemes.css'
import Ico from '@/components/Ico'
import AchievementPassCard, { PASS_STAGES, resolvePassStage } from '@/components/AchievementPassCard'
import StudyCheckinHeatmap from '@/components/StudyCheckinHeatmap'
import WeatherPullRefreshHeader from '@/components/WeatherPullRefreshHeader'
import { useWeatherPullRefresh } from '@/lib/useWeatherPullRefresh'
import { FloatingPillTabBar } from '@/components/FloatingPillTabBar'
import MobileDocumentViewer from '@/components/MobileDocumentViewer'
import MobileInboxView, { useMobileInboxUnreadCount } from '@/components/MobileInboxView'
import { StorePatrolReportView } from '@/components/patrol/StorePatrolReportView'
import { SupervisorRatingModal } from '@/components/patrol/SupervisorRatingModal'
import {
  getPendingBossRatings,
  isSelfCheckReport,
  normalizeStoreNameForMatch,
  submitSupervisorRating,
  usePatrolReports,
  type PendingBossRatingItem
} from '@/data/patrol-reports'
import {
  HealthCertUploadSheet,
  InitialHealthCertGate,
  MonthlyHealthCertPromptModal,
  MonthlyStaffInventoryModal
} from '@/components/training/StoreHealthCertModals'
import {
  findMyHealthCert,
  getCurrentYearMonth,
  needsInitialHealthCertGate,
  shouldPromptMonthlyHealthCert,
  shouldPromptMonthlyInventory,
  useStaffHealthCompliance
} from '@/data/staff-health-cert'
import MobileExamTabView from '@/components/training/MobileExamTabView'
import MobileVideoQuizModal from '@/components/training/MobileVideoQuizModal'
import { useTrainingExamStore } from '@/data/training-exam'
import { StoreSelfCheckPanel } from '@/components/patrol/StoreSelfCheckPanel'
import type { MobileInspectionRole } from '@/components/MobileInspectionPanel'
import SecureStreamVideoPlayer from '@/components/SecureStreamVideoPlayer'
import { resolveCourseMediaUrl } from '@/data/course-manage'
import { detectStoredSessionScope, syncCloudScope } from '@/api/cloud-sync'
import {
  NATIONAL_PEERS,
  computeLearnerRanking
} from '@/data/course-ranking'
import { DEFAULT_POP_SKIN, LIGHT_EDITORIAL_SKIN } from '@/data/course-skins'
import {
  setWorkspaceThemePreference,
  useWorkspaceTheme,
  useWorkspaceThemePreference,
  type ThemePreference
} from '@/lib/theme'
import { toast } from '@/lib/toast'
import { findStoreStaffByPhone, useInspectionTrainingStore } from '@/data/inspection-training'
import { changeMyPassword, getSession, type Session } from '@/utils/auth'
import type { CourseCategory, CoursewareItem, CoursewareType } from '@/types/domain'

function resolveMobileInspectionRole(session: Session | null): MobileInspectionRole | null {
  if (!session) return null
  /* 超级管理员始终可预览；外部账号以最新员工名录职位为准（仅店长 / 加盟商可见，降职为店员后立即失效） */
  if (session.role === 'admin') return 'store_admin'
  if (session.isExternal) {
    const liveStaff = findStoreStaffByPhone(session.username)
    const effectiveRole = liveStaff?.role ?? session.externalRole
    if (effectiveRole === '店长' || effectiveRole === '加盟商') {
      return 'store_admin'
    }
  }
  return null
}

const TYPE_META: Record<CoursewareType, { label: string; icon: 'video' | 'file' | 'book' }> = {
  video: { label: '视频', icon: 'video' },
  pdf: { label: '文档', icon: 'file' },
  doc: { label: '文档', icon: 'book' }
}

type DockTab = 'home' | 'exam' | 'explore' | 'inspection' | 'settings'

const ADDED_COURSES_KEY = 'bonbon:learner-added-courses'
const STUDY_HISTORY_KEY = 'bonbon:learner-study-history'
const STUDY_PROGRESS_KEY = 'bonbon:learner-study-progress'
const STUDY_ELAPSED_KEY = 'bonbon:learner-study-elapsed'
const STUDY_SECONDS_KEY = 'bonbon:course-study-seconds'
const ITEM_STUDY_SECONDS_KEY = 'bonbon:item-study-seconds'
const CHECKED_DAYS_KEY_PREFIX = 'bonbon:learner-checked-days:v3:'

function checkedDaysStorageKey(username?: string | null): string {
  const clean = (username ?? 'guest').trim().toLowerCase() || 'guest'
  return `${CHECKED_DAYS_KEY_PREFIX}${clean}`
}

function readCheckedDays(username?: string | null): number[] {
  try {
    const raw = window.localStorage.getItem(checkedDaysStorageKey(username))
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed)
      ? parsed.filter((x): x is number => typeof x === 'number' && x >= 0 && x <= 6)
      : []
  } catch {
    return []
  }
}

function readItemStudySecondsMap(): Record<string, number> {
  try {
    const raw = window.localStorage.getItem(ITEM_STUDY_SECONDS_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, number>) : {}
  } catch {
    return {}
  }
}

function readProgressMap(): Record<string, number> {
  try {
    const raw = window.localStorage.getItem(STUDY_PROGRESS_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, number>) : {}
  } catch {
    return {}
  }
}

function readElapsedMap(): Record<string, number> {
  try {
    const raw = window.localStorage.getItem(STUDY_ELAPSED_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, number>) : {}
  } catch {
    return {}
  }
}

function formatStudyTime(sec: number): string {
  const s = Math.max(0, Math.round(sec))
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  const rem = s % 60
  return rem > 0 ? `${m}m${rem}s` : `${m}m`
}

function formatCountdown(sec: number): string {
  const s = Math.max(0, Math.ceil(sec))
  const m = Math.floor(s / 60)
  const rem = s % 60
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`
}

function readDefaultStudySeconds(): number {
  try {
    const raw = window.localStorage.getItem(STUDY_SECONDS_KEY)
    const n = raw ? Number(raw) : 180
    return Number.isFinite(n) && n >= 10 ? Math.round(n) : 180
  } catch {
    return 180
  }
}

function ProgressRing({
  pct,
  active,
  size = 42,
  strokeWidth = 3.4,
  strokeColor,
  trackColor,
  textColor
}: {
  pct: number
  active: boolean
  size?: number
  strokeWidth?: number
  strokeColor?: string
  trackColor?: string
  textColor?: string
}) {
  const safe = Math.max(0, Math.min(100, Math.round(pct)))
  const center = size / 2
  const r = (size - strokeWidth * 2) / 2
  const c = 2 * Math.PI * r
  const offset = c - (safe / 100) * c
  const resolvedStroke =
    strokeColor ??
    (safe >= 100 || active || safe > 0 ? '#5F33E1' : 'rgba(110,106,124,0.28)')
  const resolvedTrack = trackColor ?? 'rgba(95,51,225,0.12)'
  return (
    <div
      style={{ width: size, height: size }}
      className="relative grid shrink-0 place-items-center"
    >
      <svg
        viewBox={`0 0 ${size} ${size}`}
        style={{ width: size, height: size }}
        className="-rotate-90"
        aria-hidden="true"
      >
        <circle
          cx={center}
          cy={center}
          r={r}
          fill="none"
          stroke={resolvedTrack}
          strokeWidth={strokeWidth}
        />
        <circle
          cx={center}
          cy={center}
          r={r}
          fill="none"
          stroke={resolvedStroke}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 0.35s ease' }}
        />
      </svg>
      <span
        style={textColor ? { color: textColor } : undefined}
        className={`absolute font-bold tabular-nums leading-none ${
          size >= 64
            ? 'text-[14px]'
            : size >= 42
              ? 'text-[10px]'
              : 'text-[8.5px]'
        } ${textColor ? '' : 'text-[#24252C] dark:text-white'}`}
      >
        {safe}%
      </span>
    </div>
  )
}

interface StudyHistoryEntry {
  id: string
  courseId: string
  attId?: string
  title: string
  catTitle: string
  type: CoursewareType
  progressLabel: string
  visitedAt: string
}

function readAddedCourseIds(): string[] | null {
  try {
    const raw = window.localStorage.getItem(ADDED_COURSES_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : null
  } catch {
    return null
  }
}

function readStudyHistory(): StudyHistoryEntry[] {
  try {
    const raw = window.localStorage.getItem(STUDY_HISTORY_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as StudyHistoryEntry[]) : []
  } catch {
    return []
  }
}

function nowTimeLabel(): string {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getHours())}:${p(d.getMinutes())}`
}

function todayDateLabel(): string {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

function WatermarkOverlay({ text, lightSurface = false }: { text: string; lightSurface?: boolean }) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-10 overflow-hidden select-none"
    >
      <div className="grid h-[160%] w-[160%] -translate-x-[15%] -translate-y-[15%] -rotate-24 grid-cols-3 place-items-center gap-6">
        {Array.from({ length: 12 }).map((_, i) => (
          <span
            key={i}
            className={`whitespace-nowrap text-[11px] font-semibold tracking-wider ${
              lightSurface
                ? 'text-slate-600/22 drop-shadow-[0_1px_1px_rgba(255,255,255,0.4)]'
                : 'text-white/22 drop-shadow-[0_1px_2px_rgba(0,0,0,0.5)]'
            }`}
          >
            {text}
          </span>
        ))}
      </div>
    </div>
  )
}

export interface MobileCoursePreviewProps {
  categories: CourseCategory[]
  courses: CoursewareItem[]
  mode?: 'phone' | 'responsive'
  learnerBadge?: string
  justSynced?: boolean
  /** 纯文件课程达到 100% 所需的阅读学习时长（秒） */
  studySeconds?: number
  /** 单个视频 / 课件的单独达标学习时长映射（秒） */
  itemStudySecondsMap?: Record<string, number>
  /** 外部学员端退出登录回调（传入时在「设置」页底部展示退出按钮） */
  onLogout?: () => void
  /** 内部管理员在移动端预览时返回管理后台 */
  onExitToAdmin?: () => void
}

export default function MobileCoursePreview({
  categories,
  courses,
  mode = 'phone',
  learnerBadge,
  justSynced = false,
  studySeconds: studySecondsProp,
  itemStudySecondsMap: itemStudySecondsMapProp,
  onLogout,
  onExitToAdmin
}: MobileCoursePreviewProps) {
  const effectiveStudySeconds = studySecondsProp ?? readDefaultStudySeconds()
  const effectiveItemStudyMap = itemStudySecondsMapProp ?? readItemStudySecondsMap()
  const getTargetSeconds = (itemId: string) =>
    effectiveItemStudyMap[itemId] ?? effectiveStudySeconds
  const getDocRequiredSeconds = (itemId: string) => getTargetSeconds(itemId)
  const session = getSession()
  const inspectionRole = useMemo(() => resolveMobileInspectionRole(session), [session])
  const watermarkText = `云阿蛮 · ${session?.displayName ?? '门店学员'} · ${todayDateLabel()}`

  const [dockTab, setDockTab] = useState<DockTab>('home')
  const [selectedNameplateId, setSelectedNameplateId] = useState<string | null>(() => {
    try {
      return window.localStorage.getItem('aman:selected-nameplate:v1')
    } catch {
      return null
    }
  })
  const [typeFilter, setTypeFilter] = useState<'all' | CoursewareType>('all')
  const [keyword, setKeyword] = useState('')
  const [openedCourseId, setOpenedCourseId] = useState<string | null>(null)
  const [openedAttachmentId] = useState<string | null>(null)
  const [simPlaying, setSimPlaying] = useState(false)
  const [simPage, setSimPage] = useState(1)

  /* 考试与视频随堂 5 题状态 */
  const examStore = useTrainingExamStore()
  const [pendingVideoQuiz, setPendingVideoQuiz] = useState<{
    itemId: string
    title: string
  } | null>(null)
  const [videoReplayNonce, setVideoReplayNonce] = useState(0)

  const [pwdModalOpen, setPwdModalOpen] = useState(false)
  const [pwdCurrent, setPwdCurrent] = useState('')
  const [pwdNext, setPwdNext] = useState('')
  const [pwdConfirm, setPwdConfirm] = useState('')
  const [pwdError, setPwdError] = useState('')
  const [pwdSaving, setPwdSaving] = useState(false)

  function openPwdModal(): void {
    setPwdCurrent('')
    setPwdNext('')
    setPwdConfirm('')
    setPwdError('')
    setPwdModalOpen(true)
  }

  async function handleSaveMyPassword(): Promise<void> {
    setPwdError('')
    if (!pwdCurrent.trim()) {
      setPwdError('请输入当前密码（首次修改为手机号后 4 位）')
      return
    }
    if (pwdNext.trim().length < 4 || pwdNext.trim().length > 20) {
      setPwdError('新密码长度需为 4～20 位')
      return
    }
    if (pwdNext.trim() !== pwdConfirm.trim()) {
      setPwdError('两次输入的新密码不一致')
      return
    }
    setPwdSaving(true)
    try {
      await changeMyPassword(pwdCurrent, pwdNext)
      setPwdModalOpen(false)
      toast('密码修改成功，下次登录请使用新密码', 'success')
    } catch (err) {
      setPwdError(err instanceof Error ? err.message : '修改密码失败')
    } finally {
      setPwdSaving(false)
    }
  }

  /* 设置 Tab 状态 */
  const workspaceTheme = useWorkspaceTheme()
  const themePref = useWorkspaceThemePreference()
  const activeSkin = workspaceTheme === 'dark' ? DEFAULT_POP_SKIN : LIGHT_EDITORIAL_SKIN

  const [autoPlay, setAutoPlay] = useState(true)
  const [wifiOnly, setWifiOnly] = useState(true)
  const [notifyNew, setNotifyNew] = useState(true)

  /* 首页打卡日历 & 轮播 & 岗位详情 & 添加课程 & 历史记录状态 */
  const [searchOpen, setSearchOpen] = useState(false)
  const [calendarOpen, setCalendarOpen] = useState(false)
  const [addCourseOpen, setAddCourseOpen] = useState(false)
  const [addCourseCatId, setAddCourseCatId] = useState<string>('all')
  const [historyOpen, setHistoryOpen] = useState(false)
  const [inboxOpen, setInboxOpen] = useState(false)
  const [rectifyOpen, setRectifyOpen] = useState(false)
  const [activeRectifyTaskId, setActiveRectifyTaskId] = useState<string | null>(null)
  const [, setInboxReadTick] = useState(0)
  const inboxUnreadCount = useMobileInboxUnreadCount(session?.storeName)
  const allPatrolReports = usePatrolReports()
  const { staffAccounts } = useInspectionTrainingStore()
  const healthState = useStaffHealthCompliance()

  const sessionUsername = session?.username ?? ''
  const sessionDisplayName = session?.displayName ?? ''
  const sessionStoreName = session?.storeName ?? ''
  const sessionRole = session?.role ?? ''
  const sessionIsExternal = Boolean(session?.isExternal)
  const sessionExternalRole = session?.externalRole ?? ''

  const liveStaffAccount = useMemo(
    () =>
      sessionIsExternal
        ? staffAccounts.find((a) => a.phone.trim() === sessionUsername.trim()) ?? null
        : undefined,
    [sessionIsExternal, sessionUsername, staffAccounts]
  )

  const currentStaffProfile = useMemo(() => {
    if (!sessionUsername) return null
    return {
      staffId: liveStaffAccount?.id,
      name: liveStaffAccount?.name || sessionDisplayName || sessionUsername,
      phone: liveStaffAccount?.phone || sessionUsername,
      storeId: liveStaffAccount?.storeId || sessionStoreName || '',
      storeName: liveStaffAccount?.storeName || sessionStoreName || '当前门店',
      region: liveStaffAccount?.region || ''
    }
  }, [sessionUsername, sessionDisplayName, sessionStoreName, liveStaffAccount])

  const isStoreManagerOrBoss = useMemo(() => {
    if (!sessionUsername) return false
    if (sessionRole === 'admin') return true
    if (sessionIsExternal) {
      const effectiveRole = liveStaffAccount?.role ?? sessionExternalRole
      return effectiveRole === '加盟商' || effectiveRole === '老板' || effectiveRole === '店长'
    }
    return false
  }, [sessionUsername, sessionRole, sessionIsExternal, sessionExternalRole, liveStaffAccount])

  const sameStoreStaff = useMemo(() => {
    const targetNorm = normalizeStoreNameForMatch(currentStaffProfile?.storeName)
    if (!targetNorm) {
      return sessionRole === 'admin' ? staffAccounts.filter((s) => s.accountType !== 'company') : []
    }
    return staffAccounts.filter(
      (s) =>
        s.accountType !== 'company' &&
        normalizeStoreNameForMatch(s.storeName) === targetNorm
    )
  }, [staffAccounts, currentStaffProfile?.storeName, sessionRole])

  const myHealthCert = useMemo(
    () =>
      currentStaffProfile
        ? findMyHealthCert(healthState.certs, {
            staffId: currentStaffProfile.staffId,
            phone: currentStaffProfile.phone
          })
        : undefined,
    [healthState.certs, currentStaffProfile]
  )

  const needsInitialGate = Boolean(
    mode === 'responsive' &&
      session?.isExternal &&
      currentStaffProfile &&
      needsInitialHealthCertGate(myHealthCert)
  )

  const [healthUploadMode, setHealthUploadMode] = useState<'self' | 'other' | 'renewal' | null>(null)
  const [inventoryModalOpen, setInventoryModalOpen] = useState(false)
  const [dismissedMonthlyCert, setDismissedMonthlyCert] = useState(false)
  const [dismissedMonthlyInv, setDismissedMonthlyInv] = useState(false)

  const showMonthlyCertAutoPrompt = Boolean(
    !needsInitialGate &&
      mode === 'responsive' &&
      session?.isExternal &&
      !dismissedMonthlyCert &&
      shouldPromptMonthlyHealthCert(myHealthCert)
  )

  const showMonthlyInvAutoPrompt = Boolean(
    !needsInitialGate &&
      !showMonthlyCertAutoPrompt &&
      mode === 'responsive' &&
      session?.isExternal &&
      isStoreManagerOrBoss &&
      !dismissedMonthlyInv &&
      shouldPromptMonthlyInventory(healthState.inventoryLogs, currentStaffProfile?.storeName)
  )

  const currentMonthInventoryDone = useMemo(() => {
    const ym = getCurrentYearMonth()
    const norm = normalizeStoreNameForMatch(currentStaffProfile?.storeName)
    if (!norm) return false
    return healthState.inventoryLogs.some(
      (l) => l.month === ym && normalizeStoreNameForMatch(l.storeName) === norm
    )
  }, [healthState.inventoryLogs, currentStaffProfile?.storeName])

  const canRateSupervisor = useMemo(() => {
    if (!session) return false
    if (session.role === 'admin') return true
    if (session.isExternal) {
      const liveStaff = findStoreStaffByPhone(session.username)
      const effectiveRole = liveStaff?.role ?? session.externalRole ?? ''
      return effectiveRole === '加盟商' || effectiveRole === '老板'
    }
    return false
  }, [session])

  const pendingBossRatings = useMemo(() => {
    if (!canRateSupervisor) return []
    if (!session?.storeName) {
      return session?.role === 'admin' ? getPendingBossRatings(allPatrolReports).slice(0, 10) : []
    }
    return getPendingBossRatings(allPatrolReports, session.storeName)
  }, [allPatrolReports, canRateSupervisor, session?.storeName, session?.role])

  const [dismissedRatingIds, setDismissedRatingIds] = useState<string[]>([])
  const [manualRatingItem, setManualRatingItem] = useState<PendingBossRatingItem | null>(null)
  const activeBossRating = useMemo<PendingBossRatingItem | null>(() => {
    if (manualRatingItem) return manualRatingItem
    if (!canRateSupervisor || mode !== 'responsive') return null
    return pendingBossRatings.find((it) => !dismissedRatingIds.includes(it.reportId)) ?? null
  }, [manualRatingItem, canRateSupervisor, mode, pendingBossRatings, dismissedRatingIds])

  const storePatrolReports = useMemo(() => {
    const storeFacing = allPatrolReports.filter(
      (r) => !isSelfCheckReport(r) && (r.category === 'offline' || r.category === 'online')
    )
    if (!session?.storeName) {
      /* 仅超级管理员预览时展示最近报告，其他未绑定门店的内部/外部账号不越权泄露全国巡检 */
      return session?.role === 'admin' ? storeFacing.slice(0, 30) : []
    }
    const norm = (v?: string) =>
      (v ?? '').trim().replace(/^云阿蛮[·.\-\s]*/, '').replace(/[（(]/g, '(').replace(/[）)]/g, ')').replace(/\s+/g, '').toLowerCase()
    const target = norm(session.storeName)
    return storeFacing.filter((r) => norm(r.storeName) === target)
  }, [allPatrolReports, session?.storeName, session?.role])
  const [addedCourseIds, setAddedCourseIds] = useState<string[] | null>(readAddedCourseIds)
  const [studyHistory, setStudyHistory] = useState<StudyHistoryEntry[]>(readStudyHistory)
  const checkedDaysOwner = session?.username ?? 'guest'
  const [checkedDays, setCheckedDays] = useState<number[]>(() =>
    readCheckedDays(checkedDaysOwner)
  )

  useEffect(() => {
    setCheckedDays(readCheckedDays(checkedDaysOwner))
  }, [checkedDaysOwner])

  useEffect(() => {
    try {
      window.localStorage.setItem(
        checkedDaysStorageKey(checkedDaysOwner),
        JSON.stringify(checkedDays)
      )
    } catch {
      /* ignore */
    }
  }, [checkedDays, checkedDaysOwner])

  const [carouselIdx, setCarouselIdx] = useState(0)
  const [openedCatId, setOpenedCatId] = useState<string | null>(null)
  const [activeFolderItemId, setActiveFolderItemId] = useState<string | null>(null)
  const [showPureFileDoc, setShowPureFileDoc] = useState(false)
  const scrollContainerRef = useRef<HTMLDivElement | null>(null)
  
  const [videoPlaying, setVideoPlaying] = useState(false)
  const [videoErrorSrc, setVideoErrorSrc] = useState<string | null>(null)
  const [fullscreenDocItem, setFullscreenDocItem] = useState<{
    id: string
    name: string
    type: CoursewareType
    mediaUrl?: string
    summary?: string
  } | null>(null)
  const { pullY, pullState, dragging: pullDragging } = useWeatherPullRefresh({
    containerRef: scrollContainerRef,
    enabled: !fullscreenDocItem,
    threshold: 72,
    onRefresh: () => syncCloudScope(detectStoredSessionScope())
  })
  const [progressMap, setProgressMap] = useState<Record<string, number>>(readProgressMap)
  const [elapsedMap, setElapsedMap] = useState<Record<string, number>>(readElapsedMap)
  const [courseSortMode, setCourseSortMode] = useState<'default' | 'in_progress' | 'progress'>(
    'default'
  )
  const [progressSortDir, setProgressSortDir] = useState<'asc' | 'desc'>('asc')

  const updateItemProgress = (itemId: string, pct: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(pct)))
    setProgressMap((prev) => {
      if ((prev[itemId] ?? 0) >= clamped && clamped < 100) return prev
      const next = { ...prev, [itemId]: Math.max(prev[itemId] ?? 0, clamped) }
      try {
        window.localStorage.setItem(STUDY_PROGRESS_KEY, JSON.stringify(next))
      } catch {
        /* 忽略 */
      }
      return next
    })
  }

  const homeCourses = useMemo(() => {
    if (addedCourseIds === null) return courses
    const set = new Set(addedCourseIds)
    return courses.filter((c) => set.has(c.id))
  }, [courses, addedCourseIds])

  const persistAdded = (next: string[] | null) => {
    setAddedCourseIds(next)
    try {
      if (next === null) window.localStorage.removeItem(ADDED_COURSES_KEY)
      else window.localStorage.setItem(ADDED_COURSES_KEY, JSON.stringify(next))
    } catch {
      /* 忽略本地存储异常 */
    }
  }

  const toggleAddedCourse = (courseId: string) => {
    const current = addedCourseIds === null ? courses.map((c) => c.id) : addedCourseIds
    const exists = current.includes(courseId)
    const next = exists ? current.filter((id) => id !== courseId) : [...current, courseId]
    persistAdded(next)
  }

  const recordHistory = (entry: Omit<StudyHistoryEntry, 'visitedAt'>) => {
    const nextItem: StudyHistoryEntry = { ...entry, visitedAt: nowTimeLabel() }
    setStudyHistory((prev) => {
      const next = [nextItem, ...prev.filter((x) => x.id !== nextItem.id)].slice(0, 20)
      try {
        window.localStorage.setItem(STUDY_HISTORY_KEY, JSON.stringify(next))
      } catch {
        /* 忽略本地存储异常 */
      }
      return next
    })
  }

  const jumpToHistory = (entry: StudyHistoryEntry) => {
    setDockTab('home')
    setOpenedCourseId(null)
    setOpenedCatId(entry.courseId)
    setActiveFolderItemId(entry.attId ?? null)
    setHistoryOpen(false)
    setSimPlaying(false)
    setSimPage(1)
  }

  const catMap = useMemo(() => {
    const map = new Map<string, CourseCategory>()
    categories.forEach((c) => map.set(c.id, c))
    return map
  }, [categories])

  const carouselSlides = useMemo(
    () => (homeCourses.length > 0 ? homeCourses.slice(0, Math.min(5, homeCourses.length)) : []),
    [homeCourses]
  )

  useEffect(() => {
    if (dockTab !== 'home' || openedCourseId || carouselSlides.length <= 1) return
    const timer = window.setInterval(() => {
      setCarouselIdx((prev) => (prev + 1) % carouselSlides.length)
    }, 4500)
    return () => window.clearInterval(timer)
  }, [dockTab, openedCourseId, carouselSlides.length])

  const openedCourse = useMemo(
    () => (openedCourseId ? courses.find((c) => c.id === openedCourseId) ?? null : null),
    [courses, openedCourseId]
  )
  const openedAttachment = useMemo(() => {
    if (!openedCourse || !openedAttachmentId) return null
    return (openedCourse.attachments ?? []).find((a) => a.id === openedAttachmentId) ?? null
  }, [openedCourse, openedAttachmentId])

  const activeMediaType: CoursewareType = openedAttachment?.type ?? openedCourse?.type ?? 'video'
  const activeMediaTitle = openedAttachment?.name ?? openedCourse?.title ?? ''
  const activeMediaDuration = openedAttachment?.durationOrPages ?? openedCourse?.durationOrPages ?? ''
  const activeMediaSize = openedAttachment?.sizeLabel ?? openedCourse?.fileSizeLabel ?? ''
  const openedMediaUrl = openedAttachment
    ? resolveCourseMediaUrl({ id: openedAttachment.id, mediaUrl: openedAttachment.mediaUrl })
    : openedCourse
      ? resolveCourseMediaUrl(openedCourse)
      : undefined

  /* 严格计时：只有「全屏/内联文件已打开」或「视频正在播放」才计入学习时长，关掉或暂停立即停止 */
  const activeStudyItemId = useMemo<string | null>(() => {
    if (fullscreenDocItem) return fullscreenDocItem.id
    if (dockTab !== 'home' || !openedCatId || addCourseOpen || historyOpen || inboxOpen || openedCourseId) {
      return null
    }
    const folderCourse = courses.find((c) => c.id === openedCatId) ?? null
    const list = folderCourse
      ? folderCourse.attachments && folderCourse.attachments.length > 0
        ? folderCourse.attachments.map((att) => ({
            id: att.id,
            type: att.type,
            hasVideo: Boolean(att.videoName || att.videoUrl || att.type === 'video')
          }))
        : folderCourse.fileSizeLabel !== '待上传'
          ? [
              {
                id: folderCourse.id,
                type: folderCourse.type,
                hasVideo: folderCourse.type === 'video'
              }
            ]
          : []
      : []
    const hasFiles = list.some((x) => x.type !== 'video')
    const visible = (hasFiles ? list.filter((x) => x.type !== 'video') : list).filter(
      (x) => typeFilter === 'all' || x.type === typeFilter
    )
    const active = visible.find((x) => x.id === activeFolderItemId) ?? visible[0]
    if (!active) return null
    if (active.hasVideo) {
      return simPlaying || videoPlaying ? active.id : null
    }
    return showPureFileDoc ? active.id : null
  }, [
    fullscreenDocItem,
    dockTab,
    openedCatId,
    addCourseOpen,
    historyOpen,
    inboxOpen,
    openedCourseId,
    courses,
    typeFilter,
    activeFolderItemId,
    simPlaying,
    videoPlaying,
    showPureFileDoc
  ])

  const getDocRemainingSeconds = (itemId: string): number => {
    if ((progressMap[itemId] ?? 0) >= 100) return 0
    const required = getDocRequiredSeconds(itemId)
    const elapsed = elapsedMap[itemId] ?? 0
    return Math.max(0, required - elapsed)
  }

  const getActiveLockedDoc = (): { id: string; remaining: number } | null => {
    if (fullscreenDocItem) {
      const remaining = getDocRemainingSeconds(fullscreenDocItem.id)
      if (remaining > 0) return { id: fullscreenDocItem.id, remaining }
    }
    if (showPureFileDoc && activeStudyItemId) {
      const remaining = getDocRemainingSeconds(activeStudyItemId)
      if (remaining > 0) return { id: activeStudyItemId, remaining }
    }
    return null
  }

  useEffect(() => {
    if (mode !== 'responsive' || typeof document === 'undefined') return
    const prevOverscrollX = document.documentElement.style.overscrollBehaviorX
    const prevTouchAction = document.documentElement.style.touchAction
    document.documentElement.style.overscrollBehaviorX = 'none'
    document.documentElement.style.touchAction = 'manipulation'

    /* 阻止 iOS Safari 双指捏合缩放整个页面，但保留垂直下拉刷新 */
    const blockGesture = (e: Event) => {
      e.preventDefault()
    }
    /* 从后台切回 App 时自动拉取最新课程/视频，无需手动重登 */
    const handleVisible = () => {
      if (document.visibilityState === 'visible') {
        void syncCloudScope(detectStoredSessionScope()).catch(() => undefined)
      }
    }
    document.addEventListener('gesturestart', blockGesture, { passive: false })
    document.addEventListener('gesturechange', blockGesture, { passive: false })
    document.addEventListener('visibilitychange', handleVisible)
    return () => {
      document.documentElement.style.overscrollBehaviorX = prevOverscrollX
      document.documentElement.style.touchAction = prevTouchAction
      document.removeEventListener('gesturestart', blockGesture)
      document.removeEventListener('gesturechange', blockGesture)
      document.removeEventListener('visibilitychange', handleVisible)
    }
  }, [mode])

  useEffect(() => {
    setShowPureFileDoc(false)
    setSimPlaying(false)
    setVideoPlaying(false)
  }, [openedCatId, activeFolderItemId, dockTab])

  useEffect(() => {
    if (!activeStudyItemId) return
    const targetSec =
      fullscreenDocItem || showPureFileDoc
        ? getDocRequiredSeconds(activeStudyItemId)
        : getTargetSeconds(activeStudyItemId)
    const timer = window.setInterval(() => {
      setElapsedMap((prev) => {
        const nextSec = (prev[activeStudyItemId] ?? 0) + 1
        const pct = Math.min(100, Math.round((nextSec / targetSec) * 100))
        updateItemProgress(activeStudyItemId, pct)
        const next = { ...prev, [activeStudyItemId]: nextSec }
        try {
          window.localStorage.setItem(STUDY_ELAPSED_KEY, JSON.stringify(next))
        } catch {
          // ignore
        }
        return next
      })
    }, 1000)
    return () => window.clearInterval(timer)
  }, [activeStudyItemId, fullscreenDocItem, showPureFileDoc, effectiveStudySeconds, effectiveItemStudyMap])

  const learnerRanking = useMemo(() => {
    const itemIds: string[] = []
    courses.forEach((c) => {
      if (c.attachments && c.attachments.length > 0) {
        c.attachments.forEach((att) => {
          if (att.type !== 'video') itemIds.push(att.id)
        })
        if (c.attachments.every((att) => att.type === 'video')) {
          c.attachments.forEach((att) => itemIds.push(att.id))
        }
      } else if (c.fileSizeLabel !== '待上传') {
        itemIds.push(c.id)
      }
    })
    const itemDurationRatios = itemIds.map((id) => {
      const target = getTargetSeconds(id)
      const elapsed = elapsedMap[id] ?? 0
      const ratioFromTime = target > 0 ? Math.min(1, elapsed / target) : 0
      const ratioFromPct = Math.min(1, Math.max(0, (progressMap[id] ?? 0) / 100))
      return Math.max(ratioFromTime, ratioFromPct)
    })
    const startedCount = itemIds.filter(
      (id) => (elapsedMap[id] ?? 0) > 0 || (progressMap[id] ?? 0) > 0
    ).length
    const totalStudySeconds = itemIds.reduce((sum, id) => sum + (elapsedMap[id] ?? 0), 0)
    return computeLearnerRanking({
      totalItems: itemIds.length,
      itemDurationRatios,
      startedCount,
      checkedDaysCount: checkedDays.length,
      totalStudySeconds
    })
  }, [courses, progressMap, elapsedMap, checkedDays.length, effectiveStudySeconds, effectiveItemStudyMap])

  if (needsInitialGate && currentStaffProfile) {
    return (
      <InitialHealthCertGate
        cert={myHealthCert}
        currentStaff={currentStaffProfile}
        onRefreshStatus={() => {
          void syncCloudScope('external')
            .then(() => toast('已刷新健康证审核状态', 'info'))
            .catch(() => undefined)
        }}
        onLogout={onLogout}
      />
    )
  }

  const screenBody = (
    <div
      data-ios-skin={activeSkin.id}
      data-theme="default"
      style={{
        ...(activeSkin.vars as CSSProperties),
        background: activeSkin.screenBg,
        ...(mode === 'responsive'
          ? {
              borderRadius: 0,
              touchAction: 'pan-y',
              overscrollBehaviorX: 'none',
              WebkitTapHighlightColor: 'transparent',
              WebkitTextSizeAdjust: '100%'
            }
          : {})
      }}
      className={`ios-preview-frame ios-screen relative flex flex-col overflow-hidden transition-all duration-300 ${
        mode === 'phone'
          ? 'h-[710px]'
          : 'min-h-[100dvh] w-full flex-1 rounded-none border-0'
      } ${justSynced ? 'ring-2 ring-[var(--ios-orange)] ring-offset-2 ring-offset-[var(--paper)]' : ''}`}
    >
      {/* SVG 液态玻璃透镜折射 + 边缘色散滤镜（供 backdrop-filter: url(#ios-liquid-glass) 调用） */}
      <svg width="0" height="0" className="pointer-events-none absolute" aria-hidden="true">
        <defs>
          <filter id="ios-liquid-glass" x="-10%" y="-10%" width="120%" height="120%" colorInterpolationFilters="sRGB">
            <feImage
              href={`data:image/svg+xml;utf8,${encodeURIComponent(
                '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" preserveAspectRatio="none">' +
                  '<defs>' +
                  '<linearGradient id="gx" x1="0%" y1="0%" x2="100%" y2="0%">' +
                  '<stop offset="0%" stop-color="rgb(255,128,0)"/><stop offset="16%" stop-color="rgb(128,128,0)"/>' +
                  '<stop offset="84%" stop-color="rgb(128,128,0)"/><stop offset="100%" stop-color="rgb(0,128,0)"/>' +
                  '</linearGradient>' +
                  '<linearGradient id="gy" x1="0%" y1="0%" x2="0%" y2="100%">' +
                  '<stop offset="0%" stop-color="rgb(128,255,0)"/><stop offset="22%" stop-color="rgb(128,128,0)"/>' +
                  '<stop offset="78%" stop-color="rgb(128,128,0)"/><stop offset="100%" stop-color="rgb(128,0,0)"/>' +
                  '</linearGradient>' +
                  '</defs>' +
                  '<rect width="200" height="200" fill="rgb(128,128,0)"/>' +
                  '<rect width="200" height="200" fill="url(#gx)" style="mix-blend-mode:overlay"/>' +
                  '<rect width="200" height="200" fill="url(#gy)" style="mix-blend-mode:overlay"/>' +
                  '</svg>'
              )}`}
              result="dispMap"
              preserveAspectRatio="none"
            />
            <feDisplacementMap in="SourceGraphic" in2="dispMap" scale="20" xChannelSelector="R" yChannelSelector="G" result="dispR" />
            <feColorMatrix in="dispR" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="red" />
            <feDisplacementMap in="SourceGraphic" in2="dispMap" scale="15" xChannelSelector="R" yChannelSelector="G" result="dispG" />
            <feColorMatrix in="dispG" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="green" />
            <feDisplacementMap in="SourceGraphic" in2="dispMap" scale="10" xChannelSelector="R" yChannelSelector="G" result="dispB" />
            <feColorMatrix in="dispB" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="blue" />
            <feBlend in="red" in2="green" mode="screen" result="rg" />
            <feBlend in="rg" in2="blue" mode="screen" />
          </filter>
        </defs>
      </svg>
      {/* 暗夜影廊背光 */}
      <div
        aria-hidden="true"
        className={`brand-default-wallpaper ${mode === 'phone' ? 'is-contained' : ''}`}
      />
      <div
        aria-hidden="true"
        className={`brand-default-glint ${mode === 'phone' ? 'is-contained' : ''}`}
      />
      {/* 柔和弥散浅彩氛围背景（顶部 0~92px 通过 mask 强制纯透明，确保与 iOS 灵动岛、Android 状态栏及顶栏 0 色差融合） */}
      <div
        aria-hidden="true"
        style={{
          background:
            'radial-gradient(circle 220px at 8% 32%, rgba(167, 243, 208, 0.24) 0%, transparent 72%), radial-gradient(circle 240px at 94% 36%, rgba(254, 240, 138, 0.26) 0%, transparent 72%), radial-gradient(circle 260px at 86% 78%, rgba(237, 232, 255, 0.55) 0%, transparent 74%), radial-gradient(circle 220px at 14% 84%, rgba(252, 231, 243, 0.28) 0%, transparent 72%)',
          maskImage: 'linear-gradient(to bottom, transparent 0px, transparent 92px, black 190px)',
          WebkitMaskImage: 'linear-gradient(to bottom, transparent 0px, transparent 92px, black 190px)'
        }}
        className="pointer-events-none absolute inset-0 z-0 opacity-95 dark:opacity-15"
      />
      {/* iOS 状态栏 + 灵动岛（与页面顶部、iOS/Android 状态栏严格同色） */}
      {mode === 'phone' ? (
        <div className="brand-status-bar relative z-20 flex shrink-0 items-center justify-between bg-white px-6 pt-3 pb-1 text-[11px] font-semibold tracking-tight text-[#24252C] dark:bg-[#09090b] dark:text-white">
          <span className="tabular-nums">7:18</span>
          <div className="h-[22px] w-[86px] rounded-full border border-white/10 bg-black" aria-hidden="true" />
          <div className="flex items-center gap-1.5 text-[10px] font-bold">
            <span>5G</span>
            <span className="rounded-[4px] border border-current px-1 py-0.2 leading-none tabular-nums">
              88
            </span>
          </div>
        </div>
      ) : null}

      {/* 主体内容容器：顶部弹性下拉刷新置于标题栏上方，下拉时标题栏与内容整体顺滑下移 */}
      <div className="relative z-10 flex min-h-0 flex-1 flex-col">
        <div
          className={`pointer-events-none inset-x-0 top-0 z-30 ${
            mode === 'responsive' ? 'fixed' : 'absolute'
          }`}
        >
          <WeatherPullRefreshHeader
            pullY={pullY}
            state={pullState}
            threshold={72}
            dragging={pullDragging}
            safeAreaTop={mode === 'responsive'}
          />
        </div>
        {!openedCourse && dockTab === 'home' && !historyOpen && !inboxOpen && !rectifyOpen && !addCourseOpen && !openedCatId ? (
          <header
            style={{
              transform: pullY > 0 ? `translate3d(0, ${pullY}px, 0)` : undefined,
              transition: pullDragging ? 'none' : 'transform 360ms cubic-bezier(0.22, 1, 0.36, 1)'
            }}
            className={`inset-x-0 top-0 z-20 border-b border-black/[0.06] bg-white dark:border-white/[0.08] dark:bg-[#09090b] ${
              mode === 'responsive'
                ? 'fixed pt-[max(10px,env(safe-area-inset-top,0px))] pb-2.5'
                : 'absolute pt-2 pb-2.5'
            }`}
          >
            <div
              className={`space-y-2.5 ${
                mode === 'responsive' ? 'mx-auto w-full max-w-[1160px] px-4 sm:px-6' : 'px-4'
              }`}
            >
              {/* 独立固定顶栏：统一品牌标识 + 右侧快捷操作（切回工作台入口移至「设置」页） */}
              <div className="flex h-10 items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setSearchOpen(false)
                    setKeyword('')
                    setCalendarOpen(false)
                    setCourseSortMode('default')
                  }}
                  className="flex min-w-0 items-baseline gap-1.5 text-left"
                >
                  <span className="truncate text-[16px] font-bold tracking-[0.12em] text-[#24252C] dark:text-white">
                    AMAN<span className="text-[var(--primary,#4f46e5)]">·</span>ACADEMY
                  </span>
                </button>

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setSearchOpen((v) => {
                        const next = !v
                        if (!next) setKeyword('')
                        return next
                      })
                      setCalendarOpen(false)
                    }}
                    aria-label="搜索课程"
                    className={`grid h-9 w-9 place-items-center rounded-full transition-colors active:scale-90 ${
                      searchOpen || keyword
                        ? 'bg-[#5F33E1] text-white'
                        : 'text-[#6E6A7C] hover:bg-[#EDE8FF] hover:text-[#5F33E1] dark:text-white/70 dark:hover:bg-white/[0.08] dark:hover:text-white'
                    }`}
                  >
                    <Ico name="search" size={17} />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCalendarOpen((v) => !v)
                      setAddCourseOpen(false)
                      setHistoryOpen(false)
                    }}
                    aria-label="学习打卡日历"
                    className={`grid h-9 w-9 place-items-center rounded-full transition-colors active:scale-90 ${
                      calendarOpen
                        ? 'bg-[#5F33E1] text-white'
                        : 'text-[#6E6A7C] hover:bg-[#EDE8FF] hover:text-[#5F33E1] dark:text-white/70 dark:hover:bg-white/[0.08] dark:hover:text-white'
                    }`}
                  >
                    <Ico name="calendar" size={17} />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setInboxOpen(true)
                      setAddCourseOpen(false)
                      setCalendarOpen(false)
                      setHistoryOpen(false)
                    }}
                    aria-label="门店收件箱"
                    title="巡检报告与整改通知"
                    className="relative grid h-9 w-9 place-items-center rounded-full text-[#6E6A7C] transition-colors hover:bg-[#EDE8FF] hover:text-[#5F33E1] active:scale-90 dark:text-white/70 dark:hover:bg-white/[0.08] dark:hover:text-white"
                  >
                    <Ico name="inbox" size={17} />
                    {inboxUnreadCount > 0 ? (
                      <span
                        aria-hidden="true"
                        className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#F43F5E] ring-2 ring-white dark:ring-[#09090b]"
                      />
                    ) : null}
                  </button>
                </div>
              </div>

              {/* 可展开的搜索条（收拢在固定顶栏区域内） */}
              {searchOpen ? (
                <div className="flex h-10 items-center gap-2 rounded-[14px] bg-[#F5F3FF] px-3.5 dark:bg-[#1A1A1D]">
                  <Ico name="search" size={15} className="shrink-0 text-[#5F33E1]" />
                  <input
                    type="text"
                    autoFocus
                    value={keyword}
                    onChange={(e) => setKeyword(e.target.value)}
                    placeholder="搜索课程、分类或课件…"
                    className="w-full min-w-0 bg-transparent text-[14px] leading-none text-[#24252C] outline-none placeholder:text-[13px] placeholder:text-[#6E6A7C] dark:text-white dark:placeholder:text-white/45"
                  />
                  {keyword ? (
                    <button
                      type="button"
                      onClick={() => setKeyword('')}
                      className="shrink-0 px-1 text-[13px] text-[#5F33E1] dark:text-[#c4b5fd]"
                    >
                      ×
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
          </header>
        ) : null}

      {/* 主滚动区域（支持真机触控与预览框鼠标下拉，整体随弹性刷新头下移） */}
      <div
        ref={scrollContainerRef}
        style={{
          overscrollBehaviorY: 'contain',
          transform: pullY > 0 ? `translate3d(0, ${pullY}px, 0)` : undefined,
          transition: pullDragging ? 'none' : 'transform 360ms cubic-bezier(0.22, 1, 0.36, 1)'
        }}
        className={`relative z-10 flex-1 overflow-x-hidden overflow-y-auto no-scrollbar ${
          mode === 'responsive'
            ? `mx-auto w-full max-w-[1160px] px-4 sm:px-6 pb-[calc(7rem+env(safe-area-inset-bottom,0px))] space-y-4 ${
                !openedCourse && dockTab === 'home' && !historyOpen && !inboxOpen && !rectifyOpen && !addCourseOpen && !openedCatId
                  ? searchOpen
                    ? 'pt-[calc(122px+env(safe-area-inset-top,0px))]'
                    : 'pt-[calc(72px+env(safe-area-inset-top,0px))]'
                  : 'pt-[calc(0.75rem+env(safe-area-inset-top,0px))]'
              }`
            : `px-4 pb-24 space-y-3.5 ${
                !openedCourse && dockTab === 'home' && !historyOpen && !inboxOpen && !rectifyOpen && !addCourseOpen && !openedCatId
                  ? searchOpen
                    ? 'pt-[118px]'
                    : 'pt-[68px]'
                  : 'pt-2'
              }`
        }`}
      >
        {openedCourse ? (
          /* ==================== 课程详情 / 播放器 ==================== */
          <div className="space-y-3.5 pt-1">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setOpenedCourseId(null)}
                className="ios-card grid h-9 w-9 place-items-center rounded-full text-[var(--ios-ink)] transition-transform active:scale-90"
                aria-label="返回"
              >
                <Ico name="chevron-left" size={16} />
              </button>
              <span className="text-[13px] font-semibold text-[var(--ios-ink)]">
                {catMap.get(openedCourse.categoryId)?.name ?? '课件学习'}
              </span>
              <span className="bg-[var(--primary,#4f46e5)] text-white rounded-full px-2.5 py-1 text-[10.5px] font-bold">
                {TYPE_META[activeMediaType].label}
              </span>
            </div>

            {activeMediaType === 'video' ? (
              <div
                onContextMenu={(e) => e.preventDefault()}
                style={{
                  transform: 'translateZ(0)',
                  isolation: 'isolate',
                  WebkitMaskImage: '-webkit-radial-gradient(white, black)'
                }}
                className="ios-card relative overflow-hidden rounded-[22px] bg-black select-none"
              >
                {openedMediaUrl ? (
                  <SecureStreamVideoPlayer
                    key={`${openedAttachment?.id ?? openedCourse.id}-${videoReplayNonce}`}
                    src={openedMediaUrl}
                    preventSeek={(progressMap[openedAttachment?.id ?? openedCourse.id] ?? 0) < 100}
                    onSeekBlocked={() => toast('首次观看视频不支持拖动进度', 'info')}
                    onEnded={() => {
                      const vidId = openedAttachment?.id ?? openedCourse.id
                      if (!examStore.passedVideoQuizIds.includes(vidId)) {
                        setPendingVideoQuiz({
                          itemId: vidId,
                          title: openedAttachment?.videoName || openedAttachment?.name || openedCourse.title
                        })
                      } else {
                        updateItemProgress(vidId, 100)
                      }
                    }}
                    className="aspect-video w-full object-contain"
                  />
                ) : (
                  <div className="flex aspect-video flex-col items-center justify-center gap-2.5 text-white">
                    <button
                      type="button"
                      onClick={() => setSimPlaying((v) => !v)}
                      className="bg-[var(--primary,#4f46e5)] text-white relative z-20 grid h-12 w-12 place-items-center rounded-full transition-transform hover:scale-105 active:scale-95"
                    >
                      <Ico name={simPlaying ? 'pause' : 'play'} size={18} />
                    </button>
                    <span className="text-[11px] text-[var(--ios-ink-2)]">
                      {simPlaying ? '正在播放…' : activeMediaDuration}
                    </span>
                  </div>
                )}
                <WatermarkOverlay text={watermarkText} />
              </div>
            ) : (activeMediaType === 'pdf' || activeMediaType === 'doc') && openedMediaUrl ? (
              <div className="ios-card relative overflow-hidden rounded-[22px] select-none">
                <MobileDocumentViewer
                  url={openedMediaUrl}
                  type={activeMediaType}
                  title={activeMediaTitle}
                  compact
                  watermarkText={watermarkText}
                  fallbackSummary={openedCourse.summary}
                />
              </div>
            ) : (
              <div
                onContextMenu={(e) => e.preventDefault()}
                className="ios-card relative overflow-hidden rounded-[22px] p-4 space-y-3 select-none"
              >
                <WatermarkOverlay text={watermarkText} />
                <div className="relative z-20 flex items-center justify-between text-[11px] text-[var(--ios-ink-3)]">
                  <span>{TYPE_META[activeMediaType].label}阅读</span>
                  <span>{simPage} / 6</span>
                </div>
                <div className="relative z-20 rounded-[16px] bg-[var(--ios-surface-2)] p-4 text-[12.5px] leading-relaxed text-[var(--ios-ink)]">
                  <p className="font-semibold">{activeMediaTitle}</p>
                  <p className="mt-2 text-[var(--ios-ink-2)]">{openedCourse.summary}</p>
                </div>
                <div className="relative z-20 flex items-center justify-between">
                  <button
                    type="button"
                    disabled={simPage <= 1}
                    onClick={() => setSimPage((p) => Math.max(1, p - 1))}
                    className="ios-segment rounded-full px-3.5 py-1 text-[11px] font-medium disabled:opacity-40"
                  >
                    上一页
                  </button>
                  <button
                    type="button"
                    disabled={simPage >= 6}
                    onClick={() => setSimPage((p) => Math.min(6, p + 1))}
                    className="bg-[var(--primary,#4f46e5)] text-white rounded-full px-3.5 py-1 text-[11px] font-bold disabled:opacity-40"
                  >
                    下一页
                  </button>
                </div>
              </div>
            )}

            <div className="ios-card rounded-[22px] p-4 space-y-2">
              <div className="flex items-center justify-between text-[11px] text-[var(--ios-ink-3)]">
                <span>{openedCourse.title}</span>
                <span>
                  {activeMediaDuration} · {activeMediaSize}
                </span>
              </div>
              <h3 className="text-[15.5px] font-semibold leading-snug text-[var(--ios-ink)]">
                {activeMediaTitle}
              </h3>
              <p className="text-[12px] leading-relaxed text-[var(--ios-ink-2)]">
                {openedCourse.summary}
              </p>
            </div>
          </div>
        ) : dockTab === 'home' && inboxOpen ? (
          <MobileInboxView
            storeName={session?.storeName}
            onBack={() => setInboxOpen(false)}
            onJumpToExam={() => {
              setInboxOpen(false)
              setRectifyOpen(false)
              setDockTab('exam')
            }}
            onJumpToRectify={(reportId) => {
              setInboxOpen(false)
              setActiveRectifyTaskId(reportId)
              setRectifyOpen(true)
            }}
            onReadChange={() => setInboxReadTick((n) => n + 1)}
          />
        ) : dockTab === 'home' && rectifyOpen ? (
          <StorePatrolReportView
            reports={storePatrolReports}
            initialReportId={activeRectifyTaskId}
            pendingBossRatings={pendingBossRatings}
            onOpenBossRating={(item) => setManualRatingItem(item)}
            onBack={() => {
              setRectifyOpen(false)
              setActiveRectifyTaskId(null)
              setInboxOpen(true)
            }}
          />
        ) : dockTab === 'home' && historyOpen ? (
          /* ==================== 整页视图：学习历史记录 ==================== */
          <div className="space-y-3.5 pt-1">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => setHistoryOpen(false)}
                  className="ios-glass grid h-9 w-9 shrink-0 place-items-center rounded-full text-[var(--ios-ink)] transition-transform active:scale-90"
                  aria-label="返回首页"
                >
                  <Ico name="chevron-left" size={16} />
                </button>
                <h2 className="truncate text-[18px] font-bold tracking-tight text-[var(--ios-ink)]">
                  历史记录
                </h2>
              </div>
              {studyHistory.length > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setStudyHistory([])
                    try {
                      window.localStorage.removeItem(STUDY_HISTORY_KEY)
                    } catch {
                      /* 忽略 */
                    }
                  }}
                  className="text-[11px] font-medium text-[var(--ios-ink-3)] hover:text-[var(--ios-ink)]"
                >
                  清空记录
                </button>
              ) : null}
            </div>

            {studyHistory.length === 0 ? (
              <div className="ios-card rounded-[22px] p-8 text-center text-[12px] text-[var(--ios-ink-3)]">
                暂无观看记录，点击任意课程或菜品文件后会自动记录进度
              </div>
            ) : (
              <div className="space-y-2.5">
                {studyHistory.map((item) => (
                  <button
                    key={`his-page-${item.id}`}
                    type="button"
                    onClick={() => jumpToHistory(item)}
                    className="ios-card flex w-full items-center justify-between gap-3 rounded-[20px] p-3.5 text-left transition-opacity active:opacity-80"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13.5px] font-semibold text-[var(--ios-ink)]">
                        {item.title}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-[var(--ios-ink-3)]">
                        {item.catTitle} · {item.progressLabel} · {item.visitedAt}
                      </p>
                    </div>
                    <span className="bg-[var(--primary,#4f46e5)] text-white shrink-0 rounded-full px-3 py-1 text-[11px] font-bold">
                      继续看 →
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : dockTab === 'home' && addCourseOpen ? (
          /* ==================== 整页视图：添加课程（100% 还原 Figma Add Project 卡片式表单风格） ==================== */
          (() => {
            const GROUP_PALETTES = [
              { bg: 'bg-[#FFE4F2] dark:bg-[#F478B8]/18', text: 'text-[#F478B8]', icon: 'briefcase' as const },
              { bg: 'bg-[#EDE4FF] dark:bg-[#9260F4]/18', text: 'text-[#9260F4]', icon: 'graduation' as const },
              { bg: 'bg-[#FFE6D4] dark:bg-[#FF9142]/18', text: 'text-[#FF9142]', icon: 'book' as const },
              { bg: 'bg-[#E3F2FF] dark:bg-[#0087FF]/18', text: 'text-[#0087FF]', icon: 'layers' as const }
            ]

            const filteredAddCourses = courses.filter((c) => {
              if (addCourseCatId !== 'all' && c.categoryId !== addCourseCatId) return false
              const kw = keyword.trim().toLowerCase()
              return (
                !kw ||
                c.title.toLowerCase().includes(kw) ||
                c.summary.toLowerCase().includes(kw) ||
                (catMap.get(c.categoryId)?.name ?? '').toLowerCase().includes(kw)
              )
            })

            return (
              <div className="space-y-4 pt-1">
                {/* 顶部居中标题栏 */}
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setAddCourseOpen(false)}
                    className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white text-[#24252C] shadow-[0_6px_18px_-8px_rgba(36,37,44,0.16)] transition-transform active:scale-90 dark:bg-[#1A1A1D] dark:text-white"
                    aria-label="返回首页"
                  >
                    <Ico name="chevron-left" size={16} />
                  </button>
                  <h2 className="truncate text-[18px] font-bold tracking-[-0.02em] text-[#24252C] dark:text-white">
                    添加课程
                  </h2>
                  <span className="shrink-0 rounded-full bg-[#EDE8FF] px-2.5 py-1 text-[11px] font-bold tabular-nums text-[#5F33E1] dark:bg-[#5F33E1]/22 dark:text-[#c4b5fd]">
                    {homeCourses.length}/{courses.length}
                  </span>
                </div>

                {/* 字段卡 1：课程分组筛选 */}
                <div className="rounded-[18px] bg-white p-4 shadow-[0_8px_24px_-12px_rgba(36,37,44,0.08)] dark:bg-[#1A1A1D] dark:shadow-[0_12px_28px_-16px_rgba(0,0,0,0.72)]">
                  <p className="text-[11px] font-medium text-[#6E6A7C] dark:text-white/55">
                    课程分组
                  </p>
                  <div className="mt-2.5 flex items-center gap-2 overflow-x-auto pb-0.5 no-scrollbar">
                    <button
                      type="button"
                      onClick={() => setAddCourseCatId('all')}
                      className={`shrink-0 rounded-[10px] px-3.5 py-1.5 text-[12px] font-semibold transition-all active:scale-95 ${
                        addCourseCatId === 'all'
                          ? 'bg-[#5F33E1] text-white shadow-[0_6px_14px_-4px_rgba(95,51,225,0.5)]'
                          : 'bg-[#EDE8FF] text-[#5F33E1] dark:bg-[#5F33E1]/18 dark:text-[#c4b5fd]'
                      }`}
                    >
                      全部
                    </button>
                    {categories.map((cat) => {
                      const active = addCourseCatId === cat.id
                      return (
                        <button
                          key={`cat-pill-${cat.id}`}
                          type="button"
                          onClick={() => setAddCourseCatId(cat.id)}
                          className={`shrink-0 rounded-[10px] px-3.5 py-1.5 text-[12px] font-semibold transition-all active:scale-95 ${
                            active
                              ? 'bg-[#5F33E1] text-white shadow-[0_6px_14px_-4px_rgba(95,51,225,0.5)]'
                              : 'bg-[#EDE8FF] text-[#5F33E1] dark:bg-[#5F33E1]/18 dark:text-[#c4b5fd]'
                          }`}
                        >
                          {cat.name}
                        </button>
                      )
                    })}
                  </div>
                </div>

                {/* 字段卡 2：搜索与快捷操作 */}
                <div className="flex items-center gap-2 rounded-[18px] bg-white px-3.5 py-2.5 shadow-[0_8px_24px_-12px_rgba(36,37,44,0.08)] dark:bg-[#1A1A1D] dark:shadow-[0_12px_28px_-16px_rgba(0,0,0,0.72)]">
                  <Ico name="search" size={15} className="shrink-0 text-[#5F33E1]" />
                  <input
                    type="text"
                    value={keyword}
                    onChange={(e) => setKeyword(e.target.value)}
                    placeholder="搜索课程名称或关键词…"
                    className="w-full bg-transparent text-[16px] leading-none text-[#24252C] outline-none placeholder:text-[12.5px] placeholder:text-[#6E6A7C] sm:text-[13px] dark:text-white dark:placeholder:text-white/45"
                  />
                  <button
                    type="button"
                    onClick={() => persistAdded(null)}
                    className="shrink-0 rounded-[10px] bg-[#EDE8FF] px-2.5 py-1.5 text-[11px] font-semibold text-[#5F33E1] active:scale-95 dark:bg-[#5F33E1]/20 dark:text-[#c4b5fd]"
                  >
                    全选
                  </button>
                  <button
                    type="button"
                    onClick={() => persistAdded([])}
                    className="shrink-0 rounded-[10px] bg-[#F4F4F6] px-2.5 py-1.5 text-[11px] font-semibold text-[#6E6A7C] active:scale-95 dark:bg-white/8 dark:text-white/60"
                  >
                    清空
                  </button>
                </div>

                {/* 课程列表（Task Groups 纯白独立圆角卡） */}
                {filteredAddCourses.length === 0 ? (
                  <div className="rounded-[18px] bg-white p-8 text-center text-[12.5px] text-[#6E6A7C] shadow-[0_8px_24px_-12px_rgba(36,37,44,0.08)] dark:bg-[#1A1A1D] dark:text-white/55">
                    当前分组下暂无可添加的课程
                  </div>
                ) : (
                  <div className="space-y-3">
                    {filteredAddCourses.map((c, idx) => {
                      const isAdded = addedCourseIds === null || addedCourseIds.includes(c.id)
                      const fileCount =
                        c.attachments && c.attachments.length > 0
                          ? c.attachments.length
                          : c.fileSizeLabel === '待上传'
                            ? 0
                            : 1
                      const pal = GROUP_PALETTES[idx % GROUP_PALETTES.length]
                      const catName = catMap.get(c.categoryId)?.name ?? TYPE_META[c.type].label
                      return (
                        <div
                          key={`add-card-${c.id}`}
                          className="flex items-center justify-between gap-3 rounded-[18px] bg-white p-3.5 shadow-[0_8px_24px_-12px_rgba(36,37,44,0.08)] dark:bg-[#1A1A1D] dark:shadow-[0_12px_28px_-16px_rgba(0,0,0,0.72)]"
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-3">
                            <span
                              className={`grid h-10 w-10 shrink-0 place-items-center rounded-[12px] ${pal.bg} ${pal.text}`}
                            >
                              <Ico name={pal.icon} size={18} />
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-[14px] font-semibold text-[#24252C] dark:text-white">
                                {c.title}
                              </p>
                              <p className="mt-0.5 truncate text-[11.5px] text-[#6E6A7C] dark:text-white/55">
                                {catName} · <span className="tabular-nums">{fileCount}</span> 份资料
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => toggleAddedCourse(c.id)}
                            className={`shrink-0 rounded-[10px] px-3.5 py-1.5 text-[12px] font-bold transition-all active:scale-95 ${
                              isAdded
                                ? 'bg-[#5F33E1] text-white shadow-[0_6px_14px_-4px_rgba(95,51,225,0.48)]'
                                : 'bg-[#EDE8FF] text-[#5F33E1] dark:bg-[#5F33E1]/20 dark:text-[#c4b5fd]'
                            }`}
                          >
                            {isAdded ? '已添加' : '+ 添加'}
                          </button>
                        </div>
                      )
                    })}
                  </div>
                )}

                {/* 底部主紫大圆角确认按钮（100% 还原 Add Project 按钮） */}
                <button
                  type="button"
                  onClick={() => setAddCourseOpen(false)}
                  className="w-full rounded-[16px] bg-[#5F33E1] py-3.5 text-[14.5px] font-bold text-white shadow-[0_12px_24px_-8px_rgba(95,51,225,0.58)] transition-transform active:scale-[0.985]"
                >
                  完成并返回首页（{homeCourses.length} 门）
                </button>
              </div>
            )
          })()
        ) : dockTab === 'home' && openedCatId ? (
          /* ==================== 上方播放器 + 底下资料列表（点击底下资料，上面切换对应视频/PDF） ==================== */
          (() => {
            interface FolderMediaItem {
              id: string
              attId?: string
              course: CoursewareItem
              name: string
              type: CoursewareType
              sizeLabel: string
              durationOrPages: string
              mediaUrl?: string
              videoName?: string
              videoUrl?: string
              videoDuration?: string
            }
            const folderCourse = courses.find((c) => c.id === openedCatId) ?? null
            const rawItems: FolderMediaItem[] = folderCourse
              ? folderCourse.attachments && folderCourse.attachments.length > 0
                ? folderCourse.attachments.map((att) => ({
                    id: att.id,
                    attId: att.id,
                    course: folderCourse,
                    name: att.name,
                    type: att.type,
                    sizeLabel: att.sizeLabel,
                    durationOrPages: att.durationOrPages,
                    mediaUrl: resolveCourseMediaUrl({ id: att.id, mediaUrl: att.mediaUrl }),
                    videoName: att.videoName,
                    videoUrl: att.videoName
                      ? resolveCourseMediaUrl({ id: `${att.id}-video`, mediaUrl: att.videoUrl })
                      : undefined,
                    videoDuration: att.videoDuration
                  }))
                : folderCourse.fileSizeLabel !== '待上传'
                  ? [
                      {
                        id: folderCourse.id,
                        attId: undefined,
                        course: folderCourse,
                        name: folderCourse.fileName,
                        type: folderCourse.type,
                        sizeLabel: folderCourse.fileSizeLabel,
                        durationOrPages: folderCourse.durationOrPages,
                        mediaUrl: resolveCourseMediaUrl(folderCourse)
                      }
                    ]
                  : []
              : courses
                  .filter((c) => c.fileSizeLabel !== '待上传' || (c.attachments && c.attachments.length > 0))
                  .flatMap<FolderMediaItem>((c) =>
                    c.attachments && c.attachments.length > 0
                      ? c.attachments.map((att) => ({
                          id: att.id,
                          attId: att.id,
                          course: c,
                          name: att.name,
                          type: att.type,
                          sizeLabel: att.sizeLabel,
                          durationOrPages: att.durationOrPages,
                          mediaUrl: resolveCourseMediaUrl({ id: att.id, mediaUrl: att.mediaUrl }),
                          videoName: att.videoName,
                          videoUrl: att.videoName
                            ? resolveCourseMediaUrl({ id: `${att.id}-video`, mediaUrl: att.videoUrl })
                            : undefined,
                          videoDuration: att.videoDuration
                        }))
                      : [
                          {
                            id: c.id,
                            attId: undefined,
                            course: c,
                            name: c.title,
                            type: c.type,
                            sizeLabel: c.fileSizeLabel,
                            durationOrPages: c.durationOrPages,
                            mediaUrl: resolveCourseMediaUrl(c)
                          }
                        ]
                  )

            /* 同一品类下支持同时展示多个独立视频与多个文档，按顶部「全部 / 视频 / 文档」筛选 */
            const visibleItems = rawItems.filter((item) => {
              if (typeFilter === 'all') return true
              if (typeFilter === 'video') {
                return item.type === 'video' || Boolean(item.videoUrl || item.videoName)
              }
              return item.type === 'pdf' || item.type === 'doc'
            })
            /* 上方播放区始终锁定当前视频（切到「文档」tab 或打开文档时都不替换视频，直到点选下一个视频） */
            const videoCandidates = rawItems.filter(
              (item) => item.type === 'video' || Boolean(item.videoUrl || item.videoName)
            )
            const selectedItem =
              videoCandidates.find((i) => i.id === activeFolderItemId) ??
              videoCandidates[0] ??
              rawItems[0] ??
              null

            const folderCatName = folderCourse
              ? (catMap.get(folderCourse.categoryId)?.name ?? TYPE_META[folderCourse.type].label)
              : '全部分类'
            const folderAvgPct =
              rawItems.length > 0
                ? Math.round(
                    rawItems.reduce((sum, it) => sum + (progressMap[it.id] ?? 0), 0) /
                      rawItems.length
                  )
                : 0
            const folderIsAdded = folderCourse
              ? addedCourseIds === null || addedCourseIds.includes(folderCourse.id)
              : true

            return (
              <div className="space-y-4 pt-1">
                {/* 顶部悬浮感导航栏（100% 还原 Today's Tasks 顶栏） */}
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const locked = getActiveLockedDoc()
                      if (locked) {
                        toast(`请继续浏览文件，还需 ${formatCountdown(locked.remaining)} 后可返回`, 'info')
                        return
                      }
                      setOpenedCatId(null)
                      setActiveFolderItemId(null)
                      setTypeFilter('all')
                    }}
                    className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white text-[#24252C] shadow-[0_6px_18px_-8px_rgba(36,37,44,0.16)] transition-transform active:scale-90 dark:bg-[#1A1A1D] dark:text-white"
                    aria-label="返回首页"
                  >
                    <Ico name="chevron-left" size={16} />
                  </button>
                  <h2 className="truncate text-[18px] font-bold tracking-[-0.02em] text-[#24252C] dark:text-white">
                    {folderCourse ? folderCourse.title : '全部学习资料'}
                  </h2>
                  {folderCourse ? (
                    <button
                      type="button"
                      onClick={() => toggleAddedCourse(folderCourse.id)}
                      aria-label={folderIsAdded ? '移出我的课程' : '添加到我的课程'}
                      className={`grid h-10 w-10 shrink-0 place-items-center rounded-full transition-all active:scale-90 ${
                        folderIsAdded
                          ? 'bg-[#5F33E1] text-white shadow-[0_8px_18px_-6px_rgba(95,51,225,0.6)]'
                          : 'bg-white text-[#6E6A7C] shadow-[0_6px_18px_-8px_rgba(36,37,44,0.16)] dark:bg-[#1A1A1D] dark:text-white/70'
                      }`}
                    >
                      <Ico name={folderIsAdded ? 'check' : 'bookmark'} size={15} />
                    </button>
                  ) : (
                    <span className="h-10 w-10 shrink-0" />
                  )}
                </div>

                {/* 上方：点击底下菜品/文件后，优先播放该文件绑定的实操视频；打开全屏文档时自动停止视频 */}
                {selectedItem && !fullscreenDocItem ? (
                  <div className="space-y-2">
                    {selectedItem.videoUrl || selectedItem.videoName || selectedItem.type === 'video' ? (
                      <div
                        onContextMenu={(e) => e.preventDefault()}
                        style={{
                          background: '#090b14',
                          transform: 'translateZ(0)',
                          isolation: 'isolate',
                          WebkitMaskImage: '-webkit-radial-gradient(white, black)'
                        }}
                        className="relative overflow-hidden rounded-[20px] select-none"
                      >
                        {selectedItem.videoUrl || (selectedItem.type === 'video' && selectedItem.mediaUrl) ? (
                          (() => {
                            const videoSrc = selectedItem.videoUrl ?? selectedItem.mediaUrl ?? ''
                            const hasDecodeError = videoErrorSrc === videoSrc
                            return hasDecodeError ? (
                              <div className="flex aspect-video flex-col items-center justify-center gap-2 px-4 text-center text-white">
                                <span className="text-[12.5px] font-semibold text-amber-300">
                                  视频仅有声音无画面（浏览器不支持 H.265 / HEVC 编码）
                                </span>
                                <span className="text-[10.5px] leading-relaxed text-white/75">
                                  手机或微信导出的视频常为 H.265 编码，Windows 浏览器无法解码画面。请用剪映 / 格式工厂转为 MP4 (H.264) 后点右侧「更换视频」重新上传。
                                </span>
                              </div>
                            ) : (
                              <SecureStreamVideoPlayer
                                key={`${selectedItem.id}-${videoSrc}-${videoReplayNonce}`}
                                src={videoSrc}
                                preventSeek={(progressMap[selectedItem.id] ?? 0) < 100}
                                onSeekBlocked={() => toast('首次观看视频不支持拖动进度', 'info')}
                                onError={() => setVideoErrorSrc(videoSrc)}
                                onPlay={() => {
                                  setVideoPlaying(true)
                                }}
                                onPause={() => setVideoPlaying(false)}
                                onTimeUpdate={(el) => {
                                  if (el.duration > 0) {
                                    const rawPct = (el.currentTime / el.duration) * 100
                                    const needQuiz = !examStore.passedVideoQuizIds.includes(selectedItem.id)
                                    updateItemProgress(
                                      selectedItem.id,
                                      needQuiz ? Math.min(99, rawPct) : rawPct
                                    )
                                  }
                                }}
                                onEnded={() => {
                                  setVideoPlaying(false)
                                  if (!examStore.passedVideoQuizIds.includes(selectedItem.id)) {
                                    setPendingVideoQuiz({
                                      itemId: selectedItem.id,
                                      title: selectedItem.videoName || selectedItem.name
                                    })
                                  } else {
                                    updateItemProgress(selectedItem.id, 100)
                                  }
                                }}
                                className="aspect-video w-full object-contain"
                              />
                            )
                          })()
                        ) : (
                          <div className="flex aspect-video flex-col items-center justify-center gap-2 px-4 text-center text-white">
                            <span className="text-[12px] font-semibold text-amber-300">
                              视频文件未缓存到本机
                            </span>
                            <span className="text-[10.5px] text-white/75">
                              请在右侧对应文件点击「更换视频」重新上传一次（上传后将自动持久保存）
                            </span>
                          </div>
                        )}
                        <WatermarkOverlay text={watermarkText} />
                      </div>
                    ) : (() => {
                      const posterSrc = selectedItem.course.posterUrl
                        ? resolveCourseMediaUrl({
                            id: `${selectedItem.course.id}-poster`,
                            mediaUrl: selectedItem.course.posterUrl
                          })
                        : undefined
                      const elapsed = elapsedMap[selectedItem.id] ?? 0
                      const targetSec = getDocRequiredSeconds(selectedItem.id)
                      const remainingSec = getDocRemainingSeconds(selectedItem.id)
                      const pct = progressMap[selectedItem.id] ?? 0
                      return (
                        <div className="space-y-2">
                          <div
                            onContextMenu={(e) => e.preventDefault()}
                            style={
                              posterSrc
                                ? {
                                    backgroundImage: `linear-gradient(180deg, rgba(7,9,20,0.22) 0%, rgba(7,9,20,0.88) 100%), url(${posterSrc})`,
                                    backgroundSize: 'cover',
                                    backgroundPosition: 'center'
                                  }
                                : {
                                    background: 'linear-gradient(135deg, #6d4aff 0%, #2a1868 58%, #0d1024 100%)'
                                  }
                            }
                            className="ios-card relative flex aspect-video flex-col justify-between overflow-hidden rounded-[20px] p-4 select-none"
                          >
                            <WatermarkOverlay text={watermarkText} />
                            <div className="relative z-20 flex items-center justify-between gap-2">
                              <span className="rounded-full bg-black/35 px-2.5 py-0.5 text-[10px] font-semibold text-white backdrop-blur-sm">
                                纯文件学习 · 主题海报
                              </span>
                              <span className="rounded-full bg-black/35 px-2.5 py-0.5 text-[10px] font-bold tabular-nums text-[#d9ff3f] backdrop-blur-sm">
                                {pct >= 100
                                  ? '已学完 100%'
                                  : showPureFileDoc
                                    ? `计时中 ${Math.min(elapsed, targetSec)}s / ${targetSec}s`
                                    : `已暂停 · ${Math.min(elapsed, targetSec)}s / ${targetSec}s`}
                              </span>
                            </div>
                            <div className="relative z-20 flex items-end justify-between gap-2">
                              <div className="min-w-0">
                                <p className="truncate text-[15px] font-bold text-white drop-shadow-sm">
                                  {selectedItem.name}
                                </p>
                                <p className="mt-0.5 text-[11px] text-white/75">
                                  {selectedItem.course.title} · 达标时长 {targetSec} 秒
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  if (showPureFileDoc && remainingSec > 0) {
                                    toast(
                                      `文件需浏览满 3 分钟后方可关闭（剩余 ${formatCountdown(remainingSec)}）`,
                                      'info'
                                    )
                                    return
                                  }
                                  setShowPureFileDoc((v) => !v)
                                }}
                                className={`shrink-0 rounded-full px-3 py-1 text-[10.5px] font-bold transition ${
                                  showPureFileDoc && remainingSec > 0
                                    ? 'bg-white/20 text-white/80 backdrop-blur-sm'
                                    : 'bg-[var(--primary,#4f46e5)] text-white'
                                }`}
                              >
                                {showPureFileDoc
                                  ? remainingSec > 0
                                    ? `剩余 ${formatCountdown(remainingSec)}`
                                    : '收起文档'
                                  : '查看文档'}
                              </button>
                            </div>
                          </div>

                          {showPureFileDoc ? (
                            <div className="ios-card relative overflow-hidden rounded-[20px] select-none">
                              <MobileDocumentViewer
                                key={selectedItem.id}
                                url={selectedItem.mediaUrl}
                                type={selectedItem.type}
                                title={selectedItem.name}
                                compact
                                watermarkText={watermarkText}
                                fallbackSummary={
                                  selectedItem.course.summary ||
                                  '机密内部资料，仅限在线浏览，禁止下载与外传。'
                                }
                                onRequestFullscreen={() =>
                                  setFullscreenDocItem({
                                    id: selectedItem.id,
                                    name: selectedItem.name,
                                    type: selectedItem.type,
                                    mediaUrl: selectedItem.mediaUrl
                                  })
                                }
                              />
                            </div>
                          ) : null}
                        </div>
                      )
                    })()}
                  </div>
                ) : null}

                {/* 课程概要与进度条 */}
                <div className="flex items-center justify-between gap-3 rounded-[18px] bg-white px-4 py-3 shadow-[0_8px_24px_-12px_rgba(36,37,44,0.08)] dark:bg-[#1A1A1D] dark:shadow-[0_12px_28px_-16px_rgba(0,0,0,0.72)]">
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-[#6E6A7C] dark:text-white/55">
                      {folderCatName} · <span className="tabular-nums">{rawItems.length}</span> 节课件
                    </p>
                    {folderCourse?.summary ? (
                      <p className="mt-0.5 line-clamp-1 text-[12.5px] font-medium text-[#24252C] dark:text-white/90">
                        {folderCourse.summary}
                      </p>
                    ) : null}
                  </div>
                  <ProgressRing
                    pct={folderAvgPct}
                    active={folderAvgPct > 0}
                    size={42}
                    strokeWidth={3.6}
                    strokeColor="#5F33E1"
                    trackColor="rgba(95,51,225,0.14)"
                  />
                </div>

                {/* 淡紫筛选胶囊条 */}
                <div className="-mx-4 flex items-center gap-2 overflow-x-auto px-4 pb-0.5 no-scrollbar">
                  {(
                    [
                      { key: 'all', label: '全部' },
                      { key: 'video', label: '只看视频' },
                      { key: 'doc', label: '只看文档' }
                    ] as const
                  ).map((f) => {
                    const active = typeFilter === f.key
                    return (
                      <button
                        key={f.key}
                        type="button"
                        onClick={() => {
                          setTypeFilter(f.key)
                          if (f.key !== 'doc') {
                            setShowPureFileDoc(false)
                          }
                        }}
                        className={`shrink-0 rounded-[10px] px-4 py-1.5 text-[12.5px] font-semibold transition-all active:scale-95 ${
                          active
                            ? 'bg-[#5F33E1] text-white shadow-[0_6px_16px_-4px_rgba(95,51,225,0.52)]'
                            : 'bg-[#EDE8FF] text-[#5F33E1] dark:bg-[#5F33E1]/18 dark:text-[#c4b5fd]'
                        }`}
                      >
                        {f.label}
                      </button>
                    )
                  })}
                </div>

                {/* 独立纯白任务卡列表 */}
                {visibleItems.length === 0 ? (
                  <div className="rounded-[18px] bg-white p-8 text-center text-[12.5px] text-[#6E6A7C] shadow-[0_8px_24px_-12px_rgba(36,37,44,0.08)] dark:bg-[#1A1A1D] dark:text-white/55">
                    {typeFilter === 'video'
                      ? '本分类暂无视频'
                      : typeFilter === 'doc'
                        ? '本分类暂无文档'
                        : '该课件分类下暂未上传视频或资料'}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {visibleItems.map((item, idx) => {
                      const isCurrent = selectedItem?.id === item.id
                      const pct = Math.round(progressMap[item.id] ?? 0)
                      const BADGE_THEMES = [
                        { bg: 'bg-[#FFE4F2] dark:bg-[#F478B8]/18', text: 'text-[#F478B8]' },
                        { bg: 'bg-[#EDE4FF] dark:bg-[#9260F4]/18', text: 'text-[#9260F4]' },
                        { bg: 'bg-[#FFE6D4] dark:bg-[#FF9142]/18', text: 'text-[#FF9142]' },
                        { bg: 'bg-[#E3F2FF] dark:bg-[#0087FF]/18', text: 'text-[#0087FF]' }
                      ]
                      const iconTheme = BADGE_THEMES[idx % BADGE_THEMES.length]
                      const statusPill =
                        pct >= 100
                          ? {
                              label: '已完成',
                              cls: 'bg-[#EDE8FF] text-[#5F33E1] dark:bg-[#5F33E1]/22 dark:text-[#c4b5fd]'
                            }
                          : isCurrent || pct > 0
                            ? {
                                label: pct > 0 ? `学习中 ${pct}%` : '播放中',
                                cls: 'bg-[#FFE9E1] text-[#FF7D53] dark:bg-[#FF7D53]/20 dark:text-[#ffb499]'
                              }
                            : {
                                label: '待学习',
                                cls: 'bg-[#E3F2FF] text-[#0087FF] dark:bg-[#0087FF]/20 dark:text-[#7cc4ff]'
                              }

                      const isDocItem = item.type === 'pdf' || item.type === 'doc'
                      const hasBoundVideo = isDocItem && Boolean(item.videoName || item.videoUrl)

                      const openVideo = () => {
                        setSimPlaying(false)
                        setSimPage(1)
                        setShowPureFileDoc(false)
                        setActiveFolderItemId(item.id)
                        scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
                        recordHistory({
                          id: `${item.course.id}:${item.attId ?? item.id}`,
                          courseId: item.course.id,
                          attId: item.attId,
                          title: item.videoName || item.name,
                          catTitle: item.course.title,
                          type: 'video',
                          progressLabel: '实操视频'
                        })
                      }

                      const openDoc = () => {
                        setSimPlaying(false)
                        setSimPage(1)
                        setVideoPlaying(false)
                        setFullscreenDocItem({
                          id: item.id,
                          name: item.name,
                          type: item.type,
                          mediaUrl: item.mediaUrl,
                          summary: item.course.summary
                        })
                        recordHistory({
                          id: `${item.course.id}:${item.attId ?? item.id}`,
                          courseId: item.course.id,
                          attId: item.attId,
                          title: item.name,
                          catTitle: item.course.title,
                          type: item.type,
                          progressLabel: TYPE_META[item.type].label
                        })
                      }

                      /* 「全部」视图下，绑定了视频的文档以「视频在上 + 配套文档内嵌子槽在下」成组卡片呈现 */
                      if (hasBoundVideo && typeFilter === 'all') {
                        return (
                          <div
                            key={item.id}
                            className="overflow-hidden rounded-[20px] bg-white shadow-[0_8px_24px_-12px_rgba(36,37,44,0.09)] dark:bg-[#1A1A1D] dark:shadow-[0_12px_28px_-16px_rgba(0,0,0,0.72)]"
                          >
                            {/* 上半区：实操视频主行（圆形播放按钮 + 标题时长 + 状态胶囊） */}
                            <button
                              type="button"
                              onClick={openVideo}
                              className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-black/[0.015] active:scale-[0.99] dark:hover:bg-white/[0.02]"
                            >
                              <div className="flex min-w-0 items-center gap-3">
                                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[13px] bg-[#5F33E1] text-white shadow-[0_8px_18px_-6px_rgba(95,51,225,0.55)]">
                                  <svg
                                    viewBox="0 0 24 24"
                                    className="ml-0.5 h-4 w-4 fill-current"
                                    aria-hidden="true"
                                  >
                                    <path d="M8 5.14v14l11-7-11-7z" />
                                  </svg>
                                </span>
                                <div className="min-w-0">
                                  <p className="truncate text-[14.5px] font-semibold tracking-[-0.01em] text-[#24252C] dark:text-white">
                                    {item.videoName || item.name}
                                  </p>
                                  <p className="mt-0.5 truncate text-[11.5px] tabular-nums text-[#6E6A7C] dark:text-white/55">
                                    实操视频 ·{' '}
                                    {item.videoDuration ||
                                      ((elapsedMap[item.id] ?? 0) > 0
                                        ? `已学 ${formatStudyTime(elapsedMap[item.id] ?? 0)}`
                                        : '点击播放')}
                                  </p>
                                </div>
                              </div>
                              <span
                                className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold tabular-nums ${statusPill.cls}`}
                              >
                                {statusPill.label}
                              </span>
                            </button>

                            {/* 下半区：内嵌圆角配套文档子槽 */}
                            <div className="px-3 pb-3">
                              <button
                                type="button"
                                onClick={openDoc}
                                className="flex w-full items-center justify-between gap-2.5 rounded-[14px] bg-[#F5F4FA] px-3 py-2.5 text-left transition-colors hover:bg-[#EEEBF8] active:scale-[0.99] dark:bg-white/[0.05] dark:hover:bg-white/[0.08]"
                              >
                                <div className="flex min-w-0 items-center gap-2.5">
                                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-[9px] bg-white text-[#5F33E1] shadow-[0_2px_6px_rgba(36,37,44,0.06)] dark:bg-white/10 dark:text-[#C4B5FD]">
                                    <Ico name={TYPE_META[item.type].icon} size={13} />
                                  </span>
                                  <div className="min-w-0">
                                    <p className="truncate text-[12.5px] font-semibold text-[#24252C] dark:text-white/90">
                                      {item.name}
                                    </p>
                                    <p className="truncate text-[10.5px] text-[#6E6A7C] dark:text-white/50">
                                      配套文档 · {item.durationOrPages || item.sizeLabel}
                                    </p>
                                  </div>
                                </div>
                                <Ico
                                  name="chevron-right"
                                  size={14}
                                  className="shrink-0 text-[#9B96AA] dark:text-white/40"
                                />
                              </button>
                            </div>
                          </div>
                        )
                      }

                      /* 「实操视频」筛选下，绑定视频的条目以视频身份展示并直接播视频 */
                      const showAsVideo = item.type === 'video' || (hasBoundVideo && typeFilter === 'video')
                      const cardTitle = showAsVideo && item.videoName ? item.videoName : item.name
                      const cardTypeLabel = showAsVideo ? '实操视频' : TYPE_META[item.type].label
                      const cardIcon = showAsVideo ? 'video' : TYPE_META[item.type].icon

                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            if (showAsVideo) {
                              openVideo()
                            } else if (isDocItem) {
                              openDoc()
                            } else {
                              openVideo()
                            }
                          }}
                          className={`w-full rounded-[18px] bg-white p-4 text-left shadow-[0_8px_24px_-12px_rgba(36,37,44,0.08)] transition-transform duration-150 active:scale-[0.985] dark:bg-[#1A1A1D] dark:shadow-[0_12px_28px_-16px_rgba(0,0,0,0.72)] ${
                            isCurrent ? 'ring-2 ring-[#5F33E1]/35' : ''
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="truncate text-[11px] font-medium text-[#6E6A7C] dark:text-white/50">
                              {item.course.title} · {cardTypeLabel}
                            </span>
                            <span
                              className={`grid h-7 w-7 shrink-0 place-items-center rounded-[8px] ${iconTheme.bg} ${iconTheme.text}`}
                            >
                              <Ico name={cardIcon} size={13} />
                            </span>
                          </div>

                          <p className="mt-1 line-clamp-1 text-[15px] font-semibold tracking-[-0.01em] text-[#24252C] dark:text-white">
                            {cardTitle}
                          </p>

                          {showAsVideo && hasBoundVideo ? (
                            <p className="mt-0.5 truncate text-[11px] text-[#6E6A7C] dark:text-white/50">
                              配套文档：{item.name}
                            </p>
                          ) : null}

                          <div className="mt-2.5 flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-[11.5px] font-medium tabular-nums text-[#AB94FF]">
                              <svg
                                width="13"
                                height="13"
                                viewBox="0 0 16 16"
                                fill="currentColor"
                                aria-hidden="true"
                              >
                                <path d="M8 1.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13Zm.6 3.25a.6.6 0 0 0-1.2 0v3.5c0 .22.12.42.31.53l2.4 1.35a.6.6 0 1 0 .58-1.05L8.6 7.9V4.75Z" />
                              </svg>
                              <span>
                                {(elapsedMap[item.id] ?? 0) > 0
                                  ? `已学 ${formatStudyTime(elapsedMap[item.id] ?? 0)}`
                                  : (showAsVideo && item.videoDuration) ||
                                    item.durationOrPages ||
                                    item.sizeLabel}
                              </span>
                            </span>
                            <span
                              className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold tabular-nums ${statusPill.cls}`}
                            >
                              {statusPill.label}
                            </span>
                          </div>
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })()
        ) : dockTab === 'home' ? (
          /* ==================== Tab 1：首页（顶部固定操作栏 + 中间轮播 + 底下课程方块依次排开） ==================== */
          <>
            {/* 展开的方块打卡日历面板 */}
            {calendarOpen ? (
              <div className="ios-card space-y-3 rounded-[24px] p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[12.5px] font-semibold text-[var(--ios-ink)]">
                    本周学习打卡 · {checkedDays.length} 天
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setCheckedDays((prev) => (prev.includes(3) ? prev : [...prev, 3]))
                    }
                    className={`rounded-full px-3 py-1 text-[10.5px] font-medium transition-transform active:scale-95 ${
                      checkedDays.includes(3)
                        ? 'bg-[var(--ios-surface-2)] text-[var(--ios-ink-2)]'
                        : 'bg-[var(--primary,#4f46e5)] text-white'
                    }`}
                  >
                    {checkedDays.includes(3) ? '今日已签' : '今日签到'}
                  </button>
                </div>
                <div className="grid grid-cols-7 gap-1.5">
                  {['一', '二', '三', '四', '五', '六', '日'].map((day, idx) => {
                    const done = checkedDays.includes(idx)
                    const isToday = idx === 3
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() =>
                          setCheckedDays((prev) =>
                            prev.includes(idx) ? prev.filter((d) => d !== idx) : [...prev, idx]
                          )
                        }
                        className={`flex flex-col items-center justify-center rounded-xl py-2 text-[10.5px] font-medium transition-all active:scale-95 ${
                          done
                            ? 'bg-[var(--primary,#4f46e5)] text-white'
                            : isToday
                              ? 'bg-[var(--ios-surface-2)] text-[var(--ios-ink)] ring-1 ring-black/15'
                              : 'bg-[var(--ios-surface-2)]/70 text-[var(--ios-ink-3)]'
                        }`}
                      >
                        <span>{day}</span>
                        <span className="mt-0.5 text-[9px]">{done ? '✓' : '·'}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            ) : null}

            {/* 课程整体预览（圆形横向概览 + 上下可滑动糖果叠卡） */}
            {(() => {
              const kw = keyword.trim().toLowerCase()
              const filteredCourseCards = kw
                ? homeCourses.filter(
                    (c) =>
                      c.title.toLowerCase().includes(kw) ||
                      (catMap.get(c.categoryId)?.name ?? '').toLowerCase().includes(kw) ||
                      c.summary.toLowerCase().includes(kw)
                  )
                : homeCourses

              const getCourseAvgProgress = (course: CoursewareItem) => {
                const ids =
                  course.attachments && course.attachments.length > 0
                    ? course.attachments.map((a) => a.id)
                    : [course.id]
                const total = ids.reduce((sum, id) => sum + (progressMap[id] ?? 0), 0)
                return total / ids.length
              }

              const visibleCourseCards =
                courseSortMode === 'default'
                  ? filteredCourseCards
                  : courseSortMode === 'in_progress'
                    ? filteredCourseCards.filter((c) => getCourseAvgProgress(c) < 100)
                    : [...filteredCourseCards].sort((a, b) => {
                        const diff = getCourseAvgProgress(a) - getCourseAvgProgress(b)
                        return progressSortDir === 'asc' ? diff : -diff
                      })

              if (homeCourses.length === 0) {
                return (
                  <div className="ios-card rounded-[22px] p-6 text-center space-y-2.5">
                    <p className="text-[12px] text-[var(--ios-ink-2)]">
                      主页暂未添加课程，点击右上角「+」选择需要学习的课程
                    </p>
                    <button
                      type="button"
                      onClick={() => setAddCourseOpen(true)}
                      className="bg-[var(--primary,#4f46e5)] text-white rounded-full px-3.5 py-1.5 text-[11px] font-bold"
                    >
                      + 添加课程
                    </button>
                  </div>
                )
              }

              if (visibleCourseCards.length === 0) {
                return (
                  <div className="ios-card rounded-[22px] p-8 text-center text-[12px] text-[var(--ios-ink-3)]">
                    暂无匹配的课件分类
                  </div>
                )
              }

              const activeIdx = carouselSlides.length > 0 ? carouselIdx % carouselSlides.length : 0
              const slide = carouselSlides[activeIdx]

              const getFileCount = (course: CoursewareItem) =>
                course.attachments && course.attachments.length > 0
                  ? course.attachments.length
                  : course.fileSizeLabel === '待上传'
                    ? 0
                    : 1

              const openCourseCard = (course: CoursewareItem, fileCount: number) => {
                setTypeFilter('all')
                setOpenedCatId(course.id)
                recordHistory({
                  id: `${course.id}:`,
                  courseId: course.id,
                  title: course.title,
                  catTitle: course.title,
                  type: course.type,
                  progressLabel: `${fileCount} 份学习资料`
                })
              }

              const overallProgressPct =
                homeCourses.length > 0
                  ? Math.round(
                      homeCourses.reduce((sum, c) => sum + getCourseAvgProgress(c), 0) /
                        homeCourses.length
                    )
                  : 0
              const recentEntry = studyHistory[0]
              const continueCourse =
                (recentEntry ? homeCourses.find((c) => c.id === recentEntry.courseId) : undefined) ??
                visibleCourseCards.find((c) => getCourseAvgProgress(c) < 100) ??
                slide ??
                visibleCourseCards[0] ??
                null

              /* 100% 还原 Figma Home 的 Task Groups 粉彩圆角图标 + 对应彩色进度环 */
              const TASK_GROUP_THEMES = [
                {
                  iconBg: 'bg-[#FFE4F2] dark:bg-[#F478B8]/18',
                  iconText: 'text-[#F478B8]',
                  ringColor: '#F478B8',
                  ringTrack: 'rgba(244, 120, 184, 0.18)',
                  icon: 'briefcase' as const
                },
                {
                  iconBg: 'bg-[#EDE4FF] dark:bg-[#9260F4]/18',
                  iconText: 'text-[#9260F4]',
                  ringColor: '#9260F4',
                  ringTrack: 'rgba(146, 96, 244, 0.18)',
                  icon: 'user' as const
                },
                {
                  iconBg: 'bg-[#FFE6D4] dark:bg-[#FF9142]/18',
                  iconText: 'text-[#FF9142]',
                  ringColor: '#FF9142',
                  ringTrack: 'rgba(255, 145, 66, 0.18)',
                  icon: 'book' as const
                },
                {
                  iconBg: 'bg-[#E3F2FF] dark:bg-[#0087FF]/18',
                  iconText: 'text-[#0087FF]',
                  ringColor: '#0087FF',
                  ringTrack: 'rgba(0, 135, 255, 0.18)',
                  icon: 'graduation' as const
                }
              ] as const

              const displayName = session?.displayName ?? '学员'

              return (
                <div className="space-y-5 pt-0.5">
                  {/* 顶部头像问候行（100% 还原 Figma Home 顶部 Hello! + 姓名） */}
                  <div className="flex items-center justify-between gap-3 px-0.5">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#5F33E1] to-[#9260F4] text-[15px] font-bold text-white shadow-[0_8px_18px_-6px_rgba(95,51,225,0.55)]">
                        {displayName.slice(0, 1)}
                      </div>
                      <div className="min-w-0">
                        <p className="text-[12px] font-medium text-[#6E6A7C] dark:text-white/55">
                          你好！
                        </p>
                        <h1 className="truncate text-[19px] font-bold leading-tight tracking-[-0.02em] text-[#24252C] dark:text-white">
                          {displayName}
                        </h1>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setHistoryOpen(true)
                        setAddCourseOpen(false)
                        setCalendarOpen(false)
                      }}
                      aria-label="最近学习记录"
                      className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white text-[#24252C] shadow-[0_6px_18px_-8px_rgba(36,37,44,0.14)] transition-transform active:scale-90 dark:bg-[#1A1A1D] dark:text-white"
                    >
                      <Ico name="history" size={17} />
                    </button>
                  </div>

                  {/* 主紫今日学习进度大卡（100% 还原 Figma Home #5F33E1 Hero Card + 粗白进度圆环） */}
                  <div className="relative flex items-center justify-between gap-4 overflow-hidden rounded-[24px] bg-[#5F33E1] p-5 text-white shadow-[0_16px_34px_-12px_rgba(95,51,225,0.55)]">
                    <div className="relative z-10 flex min-w-0 flex-1 flex-col items-start gap-4">
                      <p className="text-[14.5px] font-medium leading-snug text-white/95">
                        {overallProgressPct >= 80
                          ? '今日学习进度即将达成！'
                          : overallProgressPct > 0
                            ? '学习计划稳步推进中！'
                            : '开启今日的课程学习吧！'}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          if (continueCourse) {
                            openCourseCard(continueCourse, getFileCount(continueCourse))
                          } else {
                            setAddCourseOpen(true)
                          }
                        }}
                        className="rounded-[12px] bg-[#EEE9FF] px-4 py-2 text-[13px] font-bold text-[#5F33E1] shadow-sm transition-transform active:scale-95"
                      >
                        {continueCourse ? '继续学习' : '添加课程'}
                      </button>
                    </div>

                    <div className="relative z-10 flex shrink-0 items-center">
                      <ProgressRing
                        pct={overallProgressPct}
                        active
                        size={76}
                        strokeWidth={7}
                        strokeColor="#FFFFFF"
                        trackColor="rgba(255,255,255,0.24)"
                        textColor="#FFFFFF"
                      />
                    </div>
                  </div>

                  {/* 我的课程列表（紧接主进度卡，移除重复的「学习中」横向区） */}
                  <section className="space-y-3">
                    <div className="flex items-center justify-between gap-2 px-0.5">
                      <div className="flex items-center gap-2">
                        <h2 className="text-[18px] font-bold tracking-[-0.02em] text-[#24252C] dark:text-white">
                          我的课程
                        </h2>
                        <span className="grid h-5 min-w-[20px] place-items-center rounded-full bg-[#EDE8FF] px-1.5 text-[11px] font-bold tabular-nums text-[#5F33E1] dark:bg-[#5F33E1]/22 dark:text-[#c4b5fd]">
                          {visibleCourseCards.length}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setAddCourseCatId('all')
                          setAddCourseOpen(true)
                        }}
                        className="text-[12px] font-semibold text-[#5F33E1] active:opacity-75 dark:text-[#b9a5ff]"
                      >
                        添加课程 ({courses.length})
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5 px-0.5">
                      <button
                        type="button"
                        onClick={() => setCourseSortMode('default')}
                        className={`rounded-[9px] px-2.5 py-1 text-[11px] font-semibold transition-all active:scale-95 ${
                          courseSortMode === 'default'
                            ? 'bg-[#5F33E1] text-white'
                            : 'bg-[#EDE8FF] text-[#5F33E1] dark:bg-[#5F33E1]/18 dark:text-[#c4b5fd]'
                        }`}
                      >
                        全部
                      </button>
                      <button
                        type="button"
                        onClick={() => setCourseSortMode('in_progress')}
                        className={`rounded-[9px] px-2.5 py-1 text-[11px] font-semibold transition-all active:scale-95 ${
                          courseSortMode === 'in_progress'
                            ? 'bg-[#5F33E1] text-white'
                            : 'bg-[#EDE8FF] text-[#5F33E1] dark:bg-[#5F33E1]/18 dark:text-[#c4b5fd]'
                        }`}
                      >
                        未学完
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (courseSortMode === 'progress') {
                            setProgressSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
                          } else {
                            setCourseSortMode('progress')
                          }
                        }}
                        className={`inline-flex items-center gap-0.5 rounded-[9px] px-2.5 py-1 text-[11px] font-semibold transition-all active:scale-95 ${
                          courseSortMode === 'progress'
                            ? 'bg-[#5F33E1] text-white'
                            : 'bg-[#EDE8FF] text-[#5F33E1] dark:bg-[#5F33E1]/18 dark:text-[#c4b5fd]'
                        }`}
                      >
                        <span>进度</span>
                        <span aria-hidden="true" className="text-[10px]">
                          {progressSortDir === 'asc' ? '↑' : '↓'}
                        </span>
                      </button>
                    </div>

                    <div className="space-y-3">
                      {visibleCourseCards.map((course, idx) => {
                        const fileCount = getFileCount(course)
                        const pct = Math.round(getCourseAvgProgress(course))
                        const catName = catMap.get(course.categoryId)?.name ?? TYPE_META[course.type].label
                        const theme = TASK_GROUP_THEMES[idx % TASK_GROUP_THEMES.length]
                        const demoPostersByCat: Record<string, string> = {
                          'cat-store-skills': '/demo-posters/store-skills.jpg',
                          'cat-online-ops': '/demo-posters/online-ops.svg',
                          'cat-front-sop': '/demo-posters/front-sop.jpg',
                          'cat-product-sop': '/demo-posters/product-sop.svg'
                        }
                        const fallbackDemoPosters = [
                          '/demo-posters/store-skills.jpg',
                          '/demo-posters/online-ops.svg',
                          '/demo-posters/front-sop.jpg',
                          '/demo-posters/product-sop.svg'
                        ]
                        const posterSrc =
                          (course.posterUrl
                            ? resolveCourseMediaUrl({
                                id: `${course.id}-poster`,
                                mediaUrl: course.posterUrl
                              })
                            : undefined) ??
                          demoPostersByCat[course.categoryId] ??
                          fallbackDemoPosters[idx]
                        return (
                          <button
                            key={`group-${course.id}`}
                            type="button"
                            onClick={() => openCourseCard(course, fileCount)}
                            style={
                              posterSrc
                                ? {
                                    backgroundImage: `url(${posterSrc})`,
                                    backgroundSize: 'cover',
                                    backgroundPosition: 'center'
                                  }
                                : undefined
                            }
                            className={`relative flex w-full items-center justify-between gap-3 overflow-hidden rounded-[18px] px-4 py-3.5 text-left transition-transform duration-150 active:scale-[0.985] ${
                              posterSrc
                                ? 'min-h-[84px] shadow-[0_12px_28px_-14px_rgba(15,18,32,0.38)]'
                                : 'min-h-[70px] bg-white shadow-[0_8px_24px_-12px_rgba(36,37,44,0.08)] dark:bg-[#1A1A1D] dark:shadow-[0_12px_28px_-16px_rgba(0,0,0,0.72)]'
                            }`}
                          >
                            {posterSrc ? (
                              <span
                                aria-hidden="true"
                                className="pointer-events-none absolute inset-0 bg-gradient-to-r from-black/72 via-black/48 to-black/30"
                              />
                            ) : null}
                            <div className="relative z-10 flex min-w-0 items-center gap-3.5">
                              <span
                                className={`grid h-10 w-10 shrink-0 place-items-center rounded-[12px] ${
                                  posterSrc
                                    ? 'bg-white/18 text-white backdrop-blur-md'
                                    : `${theme.iconBg} ${theme.iconText}`
                                }`}
                              >
                                <Ico name={theme.icon} size={18} />
                              </span>
                              <div className="min-w-0">
                                <p
                                  className={`truncate text-[14.5px] font-semibold tracking-[-0.01em] ${
                                    posterSrc
                                      ? 'text-white drop-shadow-sm'
                                      : 'text-[#24252C] dark:text-white'
                                  }`}
                                >
                                  {course.title}
                                </p>
                                <p
                                  className={`mt-0.5 truncate text-[11.5px] ${
                                    posterSrc
                                      ? 'text-white/82'
                                      : 'text-[#6E6A7C] dark:text-white/55'
                                  }`}
                                >
                                  <span className="tabular-nums">{fileCount}</span> 份课件 · {catName}
                                </p>
                              </div>
                            </div>
                            <div className="relative z-10 shrink-0">
                              <ProgressRing
                                pct={pct}
                                active={pct > 0}
                                size={44}
                                strokeWidth={4}
                                strokeColor={posterSrc ? '#FFFFFF' : theme.ringColor}
                                trackColor={posterSrc ? 'rgba(255,255,255,0.28)' : theme.ringTrack}
                                textColor={posterSrc ? '#FFFFFF' : undefined}
                              />
                            </div>
                          </button>
                        )
                      })}
                    </div>
                  </section>
                </div>
              )
            })()}
          </>
        ) : dockTab === 'exam' ? (
          <MobileExamTabView
            mode={mode}
            storeName={session?.storeName}
            learnerName={session?.displayName ?? '门店学员'}
          />
        ) : dockTab === 'explore' ? (
          /* ==================== Tab 3：探索（可撕开 3D 荣誉通行证 + 学习数据与榜单） ==================== */
          <div className="space-y-5 pt-2">
            {(() => {
              const isRootPreview = session?.role === 'admin' && !session?.isExternal
              return (
                <>
                  <AchievementPassCard
                    holderName={session?.displayName ?? '授权学员'}
                    storeName={session?.storeName ?? '云阿蛮生烫牛肉米线'}
                    score={learnerRanking.score}
                    previewAllUnlocked={isRootPreview}
                  />

                  <StudyCheckinHeatmap
                    totalStudySeconds={learnerRanking.totalStudySeconds}
                    checkedToday={checkedDays.includes(3)}
                    onToggleToday={() =>
                      setCheckedDays((prev) =>
                        prev.includes(3) ? prev.filter((d) => d !== 3) : [...prev, 3]
                      )
                    }
                    demoPreview={isRootPreview}
                    passRate={
                      isRootPreview
                        ? learnerRanking.coverageRate > 0
                          ? Math.min(100, Math.max(82, learnerRanking.coverageRate))
                          : 96
                        : learnerRanking.coverageRate
                    }
                  />
                </>
              )
            })()}

            <section className="space-y-2.5">
              <div className="flex items-center justify-between px-0.5">
                <span className="text-[10px] font-semibold tracking-[0.16em] text-[var(--ios-ink-3)] uppercase">
                  03 / 学习榜单
                </span>
                <span className="text-[10.5px] tabular-nums text-[var(--ios-ink-3)]">
                  {learnerRanking.score} 分
                </span>
              </div>

              <div className="ios-card divide-y divide-[var(--ios-border)] overflow-hidden rounded-[22px]">
                {(() => {
                  const meEntry = {
                    id: 'me',
                    name: session?.displayName ?? '当前学员',
                    store: session?.storeName ?? '学习中心',
                    score: learnerRanking.score,
                    isMe: true
                  }
                  const combined = [
                    ...NATIONAL_PEERS.map((p) => ({ ...p, isMe: false })),
                    ...(meEntry.score > 0 ? [meEntry] : [])
                  ]
                    .sort((a, b) => b.score - a.score)
                    .slice(0, 50)

                  if (combined.length === 0) {
                    return (
                      <div className="px-4 py-10 text-center text-[12px] text-[var(--ios-ink-3)]">
                        完成课程学习与打卡后将自动更新排名
                      </div>
                    )
                  }

                  return combined.map((person, idx) => {
                    const pos = idx + 1
                    return (
                      <div
                        key={person.id}
                        className="flex items-center justify-between gap-3 px-4 py-3"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span
                            className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-[11px] font-semibold tabular-nums ${
                              pos <= 3
                                ? 'bg-[var(--primary,#4f46e5)] text-white'
                                : 'bg-[var(--ios-surface-2)] text-[var(--ios-ink-2)]'
                            }`}
                          >
                            {pos}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-[13px] font-medium text-[var(--ios-ink)]">
                              {person.name}
                            </p>
                            <p className="truncate text-[11px] text-[var(--ios-ink-3)]">
                              {person.store}
                            </p>
                          </div>
                        </div>
                        <span className="shrink-0 text-[13px] font-semibold tabular-nums text-[var(--primary,#4f46e5)]">
                          {person.score}
                        </span>
                      </div>
                    )
                  })
                })()}
              </div>
            </section>
          </div>
        ) : dockTab === 'inspection' && inspectionRole ? (
          /* ==================== 设置子页：门店开收档自检（仅门店店长 / 加盟商可见） ==================== */
          <StoreSelfCheckPanel
            onBack={() => setDockTab('settings')}
            onNotice={(msg) => toast(msg, 'success')}
          />
        ) : (
          /* ==================== Tab 4：我的（随成就阶段自动升级的曜石金属铭牌 + 设置） ==================== */
          <div className="space-y-4 pt-1">
            {(() => {
              const isRootPreview = session?.role === 'admin' && !session?.isExternal
              const unlockedStage =
                [...PASS_STAGES]
                  .reverse()
                  .find((s) => learnerRanking.score >= s.minScore) ?? null
              const tier = isRootPreview
                ? ((selectedNameplateId
                    ? PASS_STAGES.find((s) => s.id === selectedNameplateId)
                    : undefined) ?? resolvePassStage(learnerRanking.score))
                : unlockedStage
              const isLockedNameplate = !tier
              const tierCode = tier ? tier.code.toUpperCase() : '未解锁'
              const accent = tier ? tier.accent : '#94a3b8'
              const serial = tier ? tier.serial : '№ ----'
              return (
                <div className="space-y-2.5">
                  <style>{`
                    @keyframes amanNameplateShimmer {
                      0% { background-position: 0% 50%; }
                      100% { background-position: 220% 50%; }
                    }
                  `}</style>
                  <button
                    type="button"
                    onClick={() => setDockTab('explore')}
                    style={{
                      background: tier
                        ? `radial-gradient(circle 160px at 92% 0%, ${tier.palette[2]}1a 0%, transparent 65%), linear-gradient(155deg, #16161a 0%, #0d0d10 100%)`
                        : 'linear-gradient(155deg, #16161a 0%, #0d0d10 100%)',
                      boxShadow: '0 18px 36px -18px rgba(0,0,0,0.68), inset 0 1px 0 rgba(255,255,255,0.09)'
                    }}
                    className="relative flex w-full items-center gap-3.5 overflow-hidden rounded-[24px] px-5 py-4.5 text-left text-white transition-transform duration-200 active:scale-[0.985]"
                  >
                    {/* 极简磨砂头像圆徽 */}
                    <div
                      style={{
                        color: accent,
                        boxShadow: `inset 0 0 0 1px ${accent}30`
                      }}
                      className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/[0.05] text-[15px] font-semibold"
                    >
                      {(session?.displayName ?? '学').slice(0, 1)}
                    </div>

                    {/* 主视觉：同源金属流光称号 + 极简姓名 */}
                    <div className="min-w-0 flex-1">
                      <p className="flex min-w-0 items-baseline gap-1.5 truncate text-[15px] font-semibold tracking-tight text-white">
                        {isLockedNameplate ? (
                          <span className="text-[14px] font-semibold text-white/45">
                            {tierCode}
                          </span>
                        ) : (
                          <span
                            style={{
                              backgroundImage: `linear-gradient(110deg, ${tier.palette[2]} 0%, ${tier.palette[3]} 30%, ${tier.palette[1]} 55%, ${tier.palette[3]} 80%, ${tier.palette[2]} 100%)`,
                              backgroundSize: '220% 100%',
                              WebkitBackgroundClip: 'text',
                              backgroundClip: 'text',
                              WebkitTextFillColor: 'transparent',
                              filter: `drop-shadow(0 0 6px ${tier.palette[2]}44)`,
                              animation: 'amanNameplateShimmer 4.8s linear infinite'
                            }}
                            className="font-mono text-[16px] font-black tracking-[0.04em]"
                          >
                            {tierCode}
                          </span>
                        )}
                        <span className="text-white/90">学员</span>
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-white/45">
                        {session?.displayName ?? learnerBadge ?? '授权学员'} · {session?.username ?? '已开通学习权限'}
                      </p>
                    </div>

                    {/* 右侧留白 + 编号与箭头 */}
                    <div className="flex shrink-0 items-center gap-2">
                      <span
                        style={{ color: accent }}
                        className="font-mono text-[10px] font-medium tracking-[0.12em] opacity-75"
                      >
                        {serial}
                      </span>
                      <Ico name="chevron-right" size={14} className="text-white/35" />
                    </div>
                  </button>

                  {/* 铭牌样式切换栏：仅超级管理员可见 */}
                  {isRootPreview ? (
                    <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto px-0.5 py-0.5">
                      {PASS_STAGES.map((s) => {
                        const active = tier ? s.id === tier.id : false
                        const high = s.code === 'gold' || s.code === 'apex' || s.code === 'icon'
                        return (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => {
                              setSelectedNameplateId(s.id)
                              try {
                                window.localStorage.setItem('aman:selected-nameplate:v1', s.id)
                              } catch {
                                // ignore storage quota errors
                              }
                            }}
                            style={
                              active
                                ? {
                                    background: `linear-gradient(135deg, ${s.palette[1]} 0%, ${s.palette[2]} 70%, ${s.palette[3]} 100%)`,
                                    color: high ? '#09090b' : '#ffffff',
                                    boxShadow: `0 6px 14px -4px ${s.palette[2]}75`
                                  }
                                : undefined
                            }
                            className={`shrink-0 rounded-full px-3 py-1 font-mono text-[10.5px] font-bold tracking-[0.08em] uppercase transition active:scale-95 ${
                              active
                                ? ''
                                : 'bg-[var(--ios-surface)] text-[var(--ios-ink-3)] hover:text-[var(--ios-ink)]'
                            }`}
                          >
                            {s.code}
                          </button>
                        )
                      })}
                    </div>
                  ) : null}
                </div>
              )
            })()}

            {/* 外观主题（与 PC 端双向同步） */}
            <div className="ios-card flex items-center justify-between gap-3 rounded-[22px] px-4 py-3.5">
              <div className="min-w-0">
                <p className="text-[13px] font-medium text-[var(--ios-ink)]">外观主题</p>
                <p className="mt-0.5 text-[11px] text-[var(--ios-ink-3)]">与电脑端实时同步</p>
              </div>
              <div className="ios-segment inline-flex shrink-0 items-center rounded-full p-0.5 text-[11px] font-medium">
                {(
                  [
                    { key: 'light', label: '浅色' },
                    { key: 'dark', label: '深色' },
                    { key: 'system', label: '系统' }
                  ] as Array<{ key: ThemePreference; label: string }>
                ).map((opt) => {
                  const active = themePref === opt.key
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setWorkspaceThemePreference(opt.key)}
                      className={`rounded-full px-2.5 py-1 transition-all active:scale-95 ${
                        active
                          ? 'bg-[var(--ios-ink)] text-[var(--ios-bg)] shadow-xs'
                          : 'text-[var(--ios-ink-3)] hover:text-[var(--ios-ink)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* 健康证与门店人员管理（我的健康证 + 店长/加盟商专属他人上传与月底人员盘点） */}
            {currentStaffProfile ? (
              <div className="ios-card divide-y divide-[var(--ios-border)] rounded-[22px] px-4">
                <button
                  type="button"
                  onClick={() => setHealthUploadMode('self')}
                  className="flex min-h-[54px] w-full items-center justify-between gap-3 py-3 text-left text-[13px] transition active:scale-[0.99]"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-[var(--ios-ink)]">我的健康证</p>
                    <p className="mt-0.5 truncate text-[11px] text-[var(--ios-ink-3)]">
                      {myHealthCert?.certNo
                        ? `编号：${myHealthCert.certNo}`
                        : myHealthCert
                          ? `提交于 ${myHealthCert.submittedAt}`
                          : '支持上传正反面照片或填写编号'}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        myHealthCert?.status === 'approved'
                          ? 'bg-[var(--min-mint-soft)] text-[var(--min-mint-ink)]'
                          : myHealthCert?.status === 'pending_review'
                            ? 'bg-[var(--min-amber-soft)] text-[var(--min-amber-ink)]'
                            : myHealthCert?.status === 'rejected'
                              ? 'bg-[var(--min-coral-soft)] text-[var(--min-coral-ink)]'
                              : 'bg-black/[0.06] text-[var(--ios-ink-3)] dark:bg-white/10'
                      }`}
                    >
                      {myHealthCert?.status === 'approved'
                        ? '已确认'
                        : myHealthCert?.status === 'pending_review'
                          ? '待审核'
                          : myHealthCert?.status === 'rejected'
                            ? '已退回'
                            : '未上传'}
                    </span>
                    <Ico name="chevron-right" size={16} className="text-[var(--ios-ink-3)]" />
                  </div>
                </button>

                {isStoreManagerOrBoss ? (
                  <button
                    type="button"
                    onClick={() => setHealthUploadMode('other')}
                    className="flex min-h-[54px] w-full items-center justify-between gap-3 py-3 text-left text-[13px] transition active:scale-[0.99]"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-[var(--ios-ink)]">上传他人健康证</p>
                      <p className="mt-0.5 text-[11px] text-[var(--ios-ink-3)]">
                        代本店其他员工提交正反面或编号
                      </p>
                    </div>
                    <Ico name="chevron-right" size={16} className="shrink-0 text-[var(--ios-ink-3)]" />
                  </button>
                ) : null}

                {isStoreManagerOrBoss ? (
                  <button
                    type="button"
                    onClick={() => setInventoryModalOpen(true)}
                    className="flex min-h-[54px] w-full items-center justify-between gap-3 py-3 text-left text-[13px] transition active:scale-[0.99]"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-[var(--ios-ink)]">门店人员盘点</p>
                      <p className="mt-0.5 text-[11px] text-[var(--ios-ink-3)]">
                        本店已注册 {sameStoreStaff.length} 人 · 离职一键提报总部
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          currentMonthInventoryDone
                            ? 'bg-[var(--min-mint-soft)] text-[var(--min-mint-ink)]'
                            : 'bg-[var(--min-amber-soft)] text-[var(--min-amber-ink)]'
                        }`}
                      >
                        {currentMonthInventoryDone ? '本月已盘' : '待盘点'}
                      </span>
                      <Ico name="chevron-right" size={16} className="text-[var(--ios-ink-3)]" />
                    </div>
                  </button>
                ) : null}
              </div>
            ) : null}

            <button
              type="button"
              onClick={openPwdModal}
              className="ios-card flex w-full items-center justify-between rounded-[22px] px-4 py-3.5 text-left text-[13px] transition active:scale-[0.985]"
            >
              <div>
                <p className="font-medium text-[var(--ios-ink)]">修改登录密码</p>
                <p className="mt-0.5 text-[11px] text-[var(--ios-ink-3)]">
                  默认密码为手机号后 4 位
                </p>
              </div>
              <Ico name="chevron-right" size={16} className="shrink-0 text-[var(--ios-ink-3)]" />
            </button>

            <div className="ios-card divide-y divide-[var(--ios-border)] rounded-[22px] px-4">
              {[
                {
                  label: '视频自动连播下一节',
                  active: autoPlay,
                  toggle: () => setAutoPlay((v) => !v)
                },
                {
                  label: '仅 Wi-Fi 加载高清课件',
                  active: wifiOnly,
                  toggle: () => setWifiOnly((v) => !v)
                },
                {
                  label: '新课件上线提醒',
                  active: notifyNew,
                  toggle: () => setNotifyNew((v) => !v)
                }
              ].map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={item.toggle}
                  role="switch"
                  aria-checked={item.active}
                  className="flex w-full items-center justify-between py-3.5 text-left text-[13px]"
                >
                  <span className="font-medium text-[var(--ios-ink)]">{item.label}</span>
                  <span
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors duration-200 ${
                      item.active ? 'bg-[var(--primary,#4f46e5)]' : 'bg-black/15 dark:bg-white/15'
                    }`}
                  >
                    <span
                      className={`h-5 w-5 rounded-full bg-white shadow-xs transition-transform duration-200 ${
                        item.active ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </span>
                </button>
              ))}
            </div>

            {onExitToAdmin ? (
              <button
                type="button"
                onClick={onExitToAdmin}
                className="ios-card flex min-h-[52px] w-full items-center justify-between rounded-[22px] px-4 py-3.5 text-left text-[13px] transition active:scale-[0.985]"
              >
                <span className="font-semibold text-[var(--primary,#4f46e5)]">
                  {mode === 'responsive' ? '切换到工作台' : '返回管理后台'}
                </span>
                <Ico name="chevron-right" size={16} className="shrink-0 text-[var(--ios-ink-3)]" />
              </button>
            ) : null}

            {onLogout ? (
              <button
                type="button"
                onClick={onLogout}
                className="ios-card w-full rounded-[22px] py-3.5 text-center text-[13px] font-medium text-rose-500 transition active:scale-[0.985]"
              >
                退出登录
              </button>
            ) : null}
          </div>
        )}
      </div>
      </div>

      {/* 修改登录密码弹窗 */}
      {pwdModalOpen ? (
        <div
          className={`${mode === 'responsive' ? 'fixed' : 'absolute'} inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm`}
          role="dialog"
          aria-modal="true"
          aria-label="修改登录密码"
          onClick={() => setPwdModalOpen(false)}
        >
          <div
            className="w-full max-w-[320px] space-y-3.5 rounded-[26px] bg-[#141417]/96 p-5 text-left text-white shadow-2xl backdrop-blur-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-[15px] font-semibold">修改登录密码</p>
                <p className="mt-0.5 text-[11px] text-white/50">
                  首次修改请输入手机号后 4 位
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPwdModalOpen(false)}
                aria-label="关闭弹窗"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/10 text-[13px] text-white/80"
              >
                ×
              </button>
            </div>

            <div className="space-y-2.5 text-[12px]">
              <label className="block space-y-1">
                <span className="text-[11px] text-white/65">当前密码</span>
                <input
                  type="password"
                  value={pwdCurrent}
                  onChange={(e) => setPwdCurrent(e.target.value)}
                  placeholder="首次修改请输入手机号后 4 位"
                  className="w-full rounded-xl border border-white/12 bg-white/8 px-3 py-2.5 text-[12.5px] text-white placeholder:text-white/35 focus:border-[var(--primary,#4f46e5)] focus:outline-none"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] text-white/65">新密码</span>
                <input
                  type="password"
                  value={pwdNext}
                  onChange={(e) => setPwdNext(e.target.value)}
                  placeholder="请输入 4～20 位新密码"
                  className="w-full rounded-xl border border-white/12 bg-white/8 px-3 py-2.5 text-[12.5px] text-white placeholder:text-white/35 focus:border-[var(--primary,#4f46e5)] focus:outline-none"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] text-white/65">确认新密码</span>
                <input
                  type="password"
                  value={pwdConfirm}
                  onChange={(e) => setPwdConfirm(e.target.value)}
                  placeholder="请再次输入新密码"
                  className="w-full rounded-xl border border-white/12 bg-white/8 px-3 py-2.5 text-[12.5px] text-white placeholder:text-white/35 focus:border-[var(--primary,#4f46e5)] focus:outline-none"
                />
              </label>

              {pwdError ? (
                <p className="rounded-xl bg-rose-500/20 px-3 py-2 text-[11px] text-rose-200">
                  {pwdError}
                </p>
              ) : null}
            </div>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPwdModalOpen(false)}
                className="min-h-[42px] flex-1 rounded-2xl bg-white/10 text-[12.5px] font-medium text-white/85 transition active:scale-[0.98]"
              >
                取消
              </button>
              <button
                type="button"
                disabled={pwdSaving}
                onClick={() => void handleSaveMyPassword()}
                className="min-h-[42px] flex-1 rounded-2xl bg-[var(--primary,#4f46e5)] text-[12.5px] font-semibold text-white transition active:scale-[0.98] disabled:opacity-60"
              >
                {pwdSaving ? '保存中…' : '确认修改'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* 底部安全区渐隐底罩：在安卓虚拟按键/手势条区域自然融合页面底色，避免出现无色断层 */}
      {mode === 'responsive' ? (
        <div
          aria-hidden="true"
          style={{
            height: 'calc(5.2rem + env(safe-area-inset-bottom, 0px))'
          }}
          className="pointer-events-none fixed inset-x-0 bottom-0 z-20 bg-gradient-to-t from-[#F5F5F7] via-[#F5F5F7]/85 to-transparent dark:from-[#09090b] dark:via-[#09090b]/85"
        />
      ) : null}

      {/* 底部悬浮胶囊导航栏 */}
      <div
        className={`pointer-events-none inset-x-0 z-30 flex justify-center px-4 ${
          mode === 'responsive' ? 'fixed bottom-[calc(1rem+env(safe-area-inset-bottom,0px))]' : 'absolute bottom-4'
        }`}
      >
        <FloatingPillTabBar
          ariaLabel="底部主导航"
          size={mode === 'responsive' ? 'lg' : 'default'}
          tone={workspaceTheme === 'dark' ? 'dark' : 'auto'}
          iconOnly
          activeKey={!openedCourse ? dockTab : null}
          items={[
            { key: 'home', icon: 'home', label: '首页' },
            { key: 'exam', icon: 'book', label: '考试' },
            { key: 'explore', icon: 'trophy', label: '探索' },
            ...(inspectionRole === 'store_admin'
              ? [{ key: 'inspection', icon: 'clipboard' as const, label: '自检' }]
              : []),
            { key: 'settings', icon: 'user', label: '我的' }
          ]}
          onSelect={(key) => {
            const locked = getActiveLockedDoc()
            if (locked) {
              toast(`请继续浏览文件，还需 ${formatCountdown(locked.remaining)} 后可切换`, 'info')
              return
            }
            setOpenedCourseId(null)
            setAddCourseOpen(false)
            setHistoryOpen(false)
            setInboxOpen(false)
            setRectifyOpen(false)
            setActiveRectifyTaskId(null)
            setDockTab(key as DockTab)
          }}
        />
      </div>

      {currentStaffProfile ? (
        <>
          <HealthCertUploadSheet
            open={healthUploadMode !== null}
            mode={healthUploadMode ?? 'self'}
            existingCert={myHealthCert}
            currentStaff={currentStaffProfile}
            storePeers={sameStoreStaff}
            onClose={() => setHealthUploadMode(null)}
          />

          <MonthlyHealthCertPromptModal
            cert={showMonthlyCertAutoPrompt ? myHealthCert ?? null : null}
            onUploadNew={() => {
              setDismissedMonthlyCert(true)
              setHealthUploadMode('renewal')
            }}
            onClose={() => setDismissedMonthlyCert(true)}
          />

          <MonthlyStaffInventoryModal
            open={inventoryModalOpen || showMonthlyInvAutoPrompt}
            storeId={currentStaffProfile.storeId}
            storeName={currentStaffProfile.storeName}
            operatorName={currentStaffProfile.name}
            operatorPhone={currentStaffProfile.phone}
            storeStaff={sameStoreStaff}
            onClose={() => {
              setInventoryModalOpen(false)
              setDismissedMonthlyInv(true)
            }}
          />
        </>
      ) : null}

      <SupervisorRatingModal
        item={activeBossRating}
        totalPending={pendingBossRatings.length}
        onDismiss={() => {
          if (manualRatingItem) {
            setManualRatingItem(null)
            return
          }
          if (activeBossRating) {
            setDismissedRatingIds((prev) =>
              prev.includes(activeBossRating.reportId)
                ? prev
                : [...prev, activeBossRating.reportId]
            )
          }
        }}
        onSubmit={({ reportId, rating, comment }) => {
          const saved = submitSupervisorRating({
            reportId,
            rating,
            comment,
            ratedBy: session?.displayName || session?.username || '门店老板'
          })
          if (saved) {
            toast(`已提交 ${rating} 星评价，结果已同步至合规管理部`, 'success')
          }
          if (manualRatingItem?.reportId === reportId) {
            setManualRatingItem(null)
          }
        }}
      />

      {pendingVideoQuiz ? (
        <MobileVideoQuizModal
          key={`${pendingVideoQuiz.itemId}-${videoReplayNonce}`}
          itemId={pendingVideoQuiz.itemId}
          videoTitle={pendingVideoQuiz.title}
          mode={mode}
          onPassed={() => updateItemProgress(pendingVideoQuiz.itemId, 100)}
          onRewatchVideo={() => {
            updateItemProgress(pendingVideoQuiz.itemId, 0)
            setVideoReplayNonce((n) => n + 1)
            setPendingVideoQuiz(null)
            toast('请重新观看本节视频，播完后再次完成 5 道测验', 'info')
          }}
          onClose={() => setPendingVideoQuiz(null)}
        />
      ) : null}

      {/* 全屏文档浏览浮层（桌面预览内使用 absolute，真实手机端通过 Portal 挂载到 body，避免被任何容器或刘海遮挡） */}
      {fullscreenDocItem
        ? (() => {
            const fsRemaining = getDocRemainingSeconds(fullscreenDocItem.id)
            const fsLocked = fsRemaining > 0
            const overlay = (
              <div
                onContextMenu={(e) => e.preventDefault()}
                style={{
                  background: '#eef1f5',
                  paddingBottom: mode === 'responsive' ? 'env(safe-area-inset-bottom, 0px)' : undefined
                }}
                className={`${
                  mode === 'responsive'
                    ? 'fixed inset-0 z-[9999] h-[100dvh] w-screen'
                    : 'absolute inset-0 z-50'
                } flex flex-col overflow-hidden select-none`}
              >
                <div
                  style={
                    mode === 'responsive'
                      ? { paddingTop: 'max(14px, calc(10px + env(safe-area-inset-top, 0px)))' }
                      : undefined
                  }
                  className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--line-soft)] bg-[var(--surface)] px-3.5 pb-2.5 pt-2.5 text-[var(--ink)] shadow-[0_1px_4px_rgba(15,23,42,0.06)] dark:bg-[#141418]"
                >
                  <button
                    type="button"
                    aria-label={fsLocked ? `剩余 ${formatCountdown(fsRemaining)} 后可返回` : '返回'}
                    onClick={() => {
                      if (fsLocked) {
                        toast(
                          `文件需浏览满 3 分钟后方可返回（剩余 ${formatCountdown(fsRemaining)}）`,
                          'info'
                        )
                        return
                      }
                      setFullscreenDocItem(null)
                    }}
                    className={`inline-flex shrink-0 items-center justify-center rounded-full transition ${
                      fsLocked
                        ? 'h-9 cursor-not-allowed gap-1 bg-[var(--neutral-3)] px-3 text-[12px] font-semibold text-[var(--ink-3)] tabular-nums'
                        : 'h-9 w-9 bg-[var(--neutral-3)] text-[var(--ink)] hover:bg-[var(--neutral-4)] active:scale-90'
                    }`}
                  >
                    <Ico name="chevron-left" size={18} />
                    {fsLocked ? <span>{formatCountdown(fsRemaining)}</span> : null}
                  </button>
                  <span className="min-w-0 flex-1 truncate text-center text-[14px] font-semibold text-[var(--ink)]">
                    {fullscreenDocItem.name}
                  </span>
                  <span className={fsLocked ? 'w-16 shrink-0' : 'w-9 shrink-0'} />
                </div>
                <div className="relative flex min-h-0 flex-1 overflow-hidden">
                  <MobileDocumentViewer
                    key={`fs-doc-${fullscreenDocItem.id}`}
                    url={fullscreenDocItem.mediaUrl}
                    type={fullscreenDocItem.type}
                    title={fullscreenDocItem.name}
                    watermarkText={watermarkText}
                  />
                </div>
              </div>
            )
            return mode === 'responsive' && typeof document !== 'undefined'
              ? createPortal(overlay, document.body)
              : overlay
          })()
        : null}
    </div>
  )

  if (mode === 'responsive') {
    return screenBody
  }

  return (
    <div className="mx-auto flex w-full max-w-[384px] flex-col items-center">
      <div
        style={{
          background: activeSkin.bezelBg,
          boxShadow: `0 0 0 1.5px ${activeSkin.bezelRing}, 0 28px 56px -14px rgba(4, 6, 18, 0.42)`
        }}
        className="ios-bezel w-full"
      >
        {screenBody}
      </div>
    </div>
  )
}
