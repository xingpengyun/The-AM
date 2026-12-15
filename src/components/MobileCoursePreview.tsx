import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import AchievementBadgeSvg from '@/components/AchievementBadgeSvg'
import Ico from '@/components/Ico'
import MobileDocumentViewer from '@/components/MobileDocumentViewer'
import MobileInspectionPanel, {
  type MobileInspectionRole
} from '@/components/MobileInspectionPanel'
import RankNameplate from '@/components/RankNameplate'
import SecureStreamVideoPlayer from '@/components/SecureStreamVideoPlayer'
import { SkinThemeMotif } from '@/components/SkinThemeMotif'
import { resolveCourseMediaUrl } from '@/data/course-manage'
import { syncCloudScope } from '@/api/cloud-sync'
import {
  ALL_100_ACHIEVEMENTS,
  NATIONAL_PEERS,
  RANK_TIERS,
  achievementOfScore,
  computeLearnerRanking
} from '@/data/course-ranking'
import {
  COURSE_SKINS,
  DEFAULT_POP_SKIN,
  SKIN_STORAGE_KEY,
  readActiveSkinId
} from '@/data/course-skins'
import { toast } from '@/lib/toast'
import { findStoreStaffByPhone } from '@/data/inspection-training'
import { changeMyPassword, getSession, type Session } from '@/utils/auth'
import type { CourseCategory, CoursewareItem, CoursewareType } from '@/types/domain'

function resolveMobileInspectionRole(session: Session | null): MobileInspectionRole | null {
  if (!session) return null
  if (session.isExternal) {
    if (session.externalRole === '店长' || session.externalRole === '加盟商') {
      return 'store_admin'
    }
    if (session.externalRole === '公司员工') {
      const staff = findStoreStaffByPhone(session.username)
      const deptText = `${staff?.department ?? ''} ${session.storeName ?? ''}`
      if (/区域|督导|总部/.test(deptText)) {
        return 'supervisor'
      }
    }
    return null
  }
  if (
    session.role === 'admin' ||
    session.role === 'region_admin' ||
    session.quyuRole === 'supervisor' ||
    session.department === 'quyu' ||
    Boolean(session.departments?.includes('quyu'))
  ) {
    return 'supervisor'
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
const CHECKED_DAYS_KEY = 'bonbon:learner-checked-days'

function readCheckedDays(): number[] {
  try {
    const raw = window.localStorage.getItem(CHECKED_DAYS_KEY)
    if (!raw) return [0, 1, 2, 4]
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed)
      ? parsed.filter((x): x is number => typeof x === 'number' && x >= 0 && x <= 6)
      : [0, 1, 2, 4]
  } catch {
    return [0, 1, 2, 4]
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

function readDefaultStudySeconds(): number {
  try {
    const raw = window.localStorage.getItem(STUDY_SECONDS_KEY)
    const n = raw ? Number(raw) : 60
    return Number.isFinite(n) && n >= 10 ? Math.round(n) : 60
  } catch {
    return 60
  }
}

function ProgressRing({ pct, active }: { pct: number; active: boolean }) {
  const safe = Math.max(0, Math.min(100, Math.round(pct)))
  const r = 13
  const c = 2 * Math.PI * r
  const offset = c - (safe / 100) * c
  return (
    <div className="relative grid h-9 w-9 shrink-0 place-items-center">
      <svg viewBox="0 0 34 34" className="h-9 w-9 -rotate-90" aria-hidden="true">
        <circle
          cx="17"
          cy="17"
          r={r}
          fill="none"
          stroke="rgba(255,255,255,0.14)"
          strokeWidth="2.8"
        />
        <circle
          cx="17"
          cy="17"
          r={r}
          fill="none"
          stroke={safe >= 100 || active || safe > 0 ? '#d9ff3f' : 'rgba(255,255,255,0.28)'}
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 0.35s ease' }}
        />
      </svg>
      <span
        className={`absolute text-[8.5px] font-bold tabular-nums leading-none ${
          safe >= 100 || active ? 'text-[var(--ios-accent-text)]' : 'text-[var(--ios-ink-2)]'
        }`}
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

const EXAM_MODULES = [
  { key: 'm1', tag: 'S6', label: '开业', score: '96', active: true },
  { key: 'm2', tag: 'QSC', label: '清洁', score: '88', active: false },
  { key: 'm3', tag: '食安', label: '效期', score: '92', active: false },
  { key: 'm4', tag: '饮品', label: '萃取', score: '85', active: false },
  { key: 'm5', tag: '服务', label: '话术', score: '90', active: false },
  { key: 'm6', tag: '总测', label: '认证', score: '—', active: false }
] as const

const DEMO_QUIZ = {
  prompt: '开封后的常温牛奶转入冷藏柜保存，最长效期不得超过多少小时？',
  options: ['12 小时', '24 小时', '48 小时', '72 小时'],
  correctIndex: 2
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
  const session = getSession()
  const inspectionRole = useMemo(() => resolveMobileInspectionRole(session), [session])
  const watermarkText = `云阿蛮 · ${session?.displayName ?? '门店学员'} · ${todayDateLabel()}`

  const [dockTab, setDockTab] = useState<DockTab>('home')
  const [typeFilter, setTypeFilter] = useState<'all' | CoursewareType>('all')
  const [keyword, setKeyword] = useState('')
  const [openedCourseId, setOpenedCourseId] = useState<string | null>(null)
  const [openedAttachmentId] = useState<string | null>(null)
  const [simPlaying, setSimPlaying] = useState(false)
  const [simPage, setSimPage] = useState(1)

  /* 考试 Tab 状态 */
  const [examSegment, setExamSegment] = useState<'todo' | 'passed' | 'wrong'>('todo')
  const [selectedExamKey, setSelectedExamKey] = useState<string>('m1')
  const [quizAnswer, setQuizAnswer] = useState<number | null>(null)

  /* 探索 Tab（全国排行 & 100 名成就 & 10 套皮肤）状态 */
  const [exploreTab, setExploreTab] = useState<'rank' | 'achievements' | 'skins'>('rank')
  const [flippedAchievementTiers, setFlippedAchievementTiers] = useState<number[]>([])
  const [previewTier, setPreviewTier] = useState<number | null>(() => {
    try {
      const raw = window.localStorage.getItem('bonbon:learner-active-title-tier')
      if (!raw) return null
      const parsed = Number(raw)
      return Number.isInteger(parsed) && parsed >= 1 && parsed <= 10 ? parsed : null
    } catch {
      return null
    }
  })
  const selectTitleTier = (tier: number | null) => {
    setPreviewTier(tier)
    try {
      if (tier === null) {
        window.localStorage.removeItem('bonbon:learner-active-title-tier')
      } else {
        window.localStorage.setItem('bonbon:learner-active-title-tier', String(tier))
      }
    } catch {
      // ignore storage errors
    }
  }
  const [phoneNotice, setPhoneNotice] = useState<string | null>(null)
  const [activeSkinId, setActiveSkinId] = useState<string>(readActiveSkinId)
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

  const activeSkin = useMemo(
    () =>
      activeSkinId === 'skin-default'
        ? DEFAULT_POP_SKIN
        : (COURSE_SKINS.find((s) => s.id === activeSkinId) ?? DEFAULT_POP_SKIN),
    [activeSkinId]
  )

  const selectSkin = (skinId: string) => {
    setActiveSkinId(skinId)
    try {
      window.localStorage.setItem(SKIN_STORAGE_KEY, skinId)
    } catch {
      /* 忽略 */
    }
  }

  /* 设置 Tab 状态 */
  const [autoPlay, setAutoPlay] = useState(true)
  const [wifiOnly, setWifiOnly] = useState(true)
  const [notifyNew, setNotifyNew] = useState(true)

  /* 首页打卡日历 & 轮播 & 岗位详情 & 添加课程 & 历史记录状态 */
  const [calendarOpen, setCalendarOpen] = useState(false)
  const [addCourseOpen, setAddCourseOpen] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [addedCourseIds, setAddedCourseIds] = useState<string[] | null>(readAddedCourseIds)
  const [studyHistory, setStudyHistory] = useState<StudyHistoryEntry[]>(readStudyHistory)
  const [checkedDays, setCheckedDays] = useState<number[]>(readCheckedDays)
  const [scoreFormulaOpen, setScoreFormulaOpen] = useState(false)
  const scorePressTimerRef = useRef<number | null>(null)

  useEffect(() => {
    try {
      window.localStorage.setItem(CHECKED_DAYS_KEY, JSON.stringify(checkedDays))
    } catch {
      /* ignore */
    }
  }, [checkedDays])

  useEffect(() => {
    return () => {
      if (scorePressTimerRef.current !== null) {
        window.clearTimeout(scorePressTimerRef.current)
      }
    }
  }, [])

  function startScoreLongPress(): void {
    if (scorePressTimerRef.current !== null) {
      window.clearTimeout(scorePressTimerRef.current)
    }
    scorePressTimerRef.current = window.setTimeout(() => {
      scorePressTimerRef.current = null
      setScoreFormulaOpen(true)
    }, 420)
  }

  function cancelScoreLongPress(): void {
    if (scorePressTimerRef.current !== null) {
      window.clearTimeout(scorePressTimerRef.current)
      scorePressTimerRef.current = null
    }
  }
  const [carouselIdx, setCarouselIdx] = useState(0)
  const [openedCatId, setOpenedCatId] = useState<string | null>(null)
  const [activeFolderItemId, setActiveFolderItemId] = useState<string | null>(null)
  const [showPureFileDoc, setShowPureFileDoc] = useState(false)
  const scrollContainerRef = useRef<HTMLDivElement | null>(null)
  const touchStartYRef = useRef<number | null>(null)
  const [pullY, setPullY] = useState(0)
  const [pullState, setPullState] = useState<'idle' | 'pulling' | 'ready' | 'refreshing' | 'done'>('idle')
  const [videoPlaying, setVideoPlaying] = useState(false)
  const [videoErrorSrc, setVideoErrorSrc] = useState<string | null>(null)
  const [fullscreenDocItem, setFullscreenDocItem] = useState<{
    id: string
    name: string
    type: CoursewareType
    mediaUrl?: string
    summary?: string
  } | null>(null)
  const [progressMap, setProgressMap] = useState<Record<string, number>>(readProgressMap)
  const [elapsedMap, setElapsedMap] = useState<Record<string, number>>(readElapsedMap)
  const [courseSortMode, setCourseSortMode] = useState<'default' | 'subscribed' | 'progress'>(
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

  /* 严格计时：只有「文件已打开（showPureFileDoc）」或「视频正在播放（simPlaying / videoPlaying）」才计入学习时长，关掉或暂停立即停止 */
  const activeStudyItemId = useMemo(() => {
    if (dockTab !== 'home' || !openedCatId || addCourseOpen || historyOpen || openedCourseId) {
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
    dockTab,
    openedCatId,
    addCourseOpen,
    historyOpen,
    openedCourseId,
    courses,
    typeFilter,
    activeFolderItemId,
    simPlaying,
    videoPlaying,
    showPureFileDoc
  ])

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
        void syncCloudScope('external').catch(() => undefined)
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
    const targetSec = getTargetSeconds(activeStudyItemId)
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
  }, [activeStudyItemId, effectiveStudySeconds, effectiveItemStudyMap])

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

  const screenBody = (
    <div
      data-ios-skin={activeSkin.id}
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
      <SkinThemeMotif skinId={activeSkin.id} variant="screen" />

      {/* 手机内居中毛玻璃弹窗提示 */}
      {phoneNotice ? (
        <div
          role="alertdialog"
          aria-modal="true"
          onClick={() => setPhoneNotice(null)}
          className={`${
            mode === 'responsive' ? 'fixed inset-0 z-50' : 'absolute inset-0 z-50'
          } flex items-center justify-center bg-black/45 px-6 backdrop-blur-[2px]`}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[270px] overflow-hidden rounded-[22px] border border-white/25 bg-[var(--ios-surface)] p-4 text-center shadow-[0_18px_40px_-10px_rgba(0,0,0,0.45)] backdrop-blur-xl"
          >
            <div className="mx-auto mb-2.5 flex h-9 w-9 items-center justify-center rounded-full bg-amber-500/15 text-amber-500">
              <Ico name="lock" size={18} />
            </div>
            <p className="text-[13px] font-bold leading-relaxed text-[var(--ios-ink)]">
              {phoneNotice}
            </p>
            <button
              type="button"
              onClick={() => setPhoneNotice(null)}
              className="ios-orange-card mt-3.5 w-full rounded-full py-2 text-[12px] font-bold transition active:scale-95"
            >
              知道了，去学习
            </button>
          </div>
        </div>
      ) : null}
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
      {/* 支付宝风格顶部丝绸曲线装饰层 */}
      <svg
        viewBox="0 0 380 180"
        className="pointer-events-none absolute inset-x-0 top-0 z-0 h-[180px] w-full opacity-90"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          d="M0,0 L380,0 L380,108 C305,152 210,64 118,108 C55,138 18,120 0,96 Z"
          fill={activeSkin.silkTint}
        />
        <path
          d="M0,0 L380,0 L380,76 C290,118 220,38 112,78 C54,99 20,86 0,68 Z"
          fill={activeSkin.silkTint}
          opacity="0.7"
        />
      </svg>
      {/* iOS 状态栏 + 灵动岛 */}
      {mode === 'phone' ? (
        <div className="flex shrink-0 items-center justify-between px-6 pt-3 pb-1 text-[11px] font-semibold tracking-tight text-[var(--ios-ink)]">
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

      {/* 主体内容容器：首页顶部玻璃胶囊悬浮在滚动区之上，内容可从顶部玻璃与底部 Dock 背后透出 */}
      <div className="relative flex min-h-0 flex-1 flex-col">
        {!openedCourse && dockTab === 'home' && !historyOpen && !addCourseOpen && !openedCatId ? (
          <div
            className={`pointer-events-none inset-x-0 top-0 z-20 ${
              mode === 'responsive'
                ? 'fixed mx-auto w-full max-w-[1160px] px-4 sm:px-6 pt-[calc(0.75rem+env(safe-area-inset-top,0px))]'
                : 'absolute px-4 pt-2.5'
            }`}
          >
            <div className="pointer-events-auto flex items-center gap-2">
            {mode === 'responsive' && onExitToAdmin ? (
              <button
                type="button"
                onClick={onExitToAdmin}
                aria-label="返回管理后台"
                title="返回管理后台"
                className="ios-glass grid h-11 w-11 shrink-0 place-items-center rounded-full text-[var(--ios-ink)] transition-all duration-200 active:scale-90"
              >
                <svg
                  viewBox="0 0 16 16"
                  width={18}
                  height={18}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M10 3.5 5.5 8 10 12.5" />
                </svg>
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => {
                setCalendarOpen((v) => !v)
                setAddCourseOpen(false)
                setHistoryOpen(false)
              }}
              aria-label="学习打卡日历"
              className={`relative grid shrink-0 place-items-center rounded-full transition-all duration-200 active:scale-90 ${
                mode === 'responsive' ? 'h-11 w-11' : 'h-10 w-10'
              } ${
                calendarOpen ? 'ios-lime-pill' : 'ios-glass text-[var(--ios-ink)]'
              }`}
            >
              <Ico name="calendar" size={19} />
              <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-[var(--ios-bg)] bg-[var(--ios-orange)]" />
            </button>

            <div className="ios-glass flex h-10 flex-1 items-center gap-2 rounded-full pl-3.5 pr-2">
              <Ico name="search" size={16} className="shrink-0 text-[var(--ios-ink-3)]" />
              <input
                type="text"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="搜索课程或课件…"
                className="w-full min-w-0 bg-transparent text-[16px] leading-none text-[var(--ios-ink)] outline-none placeholder:text-[13px] placeholder:text-[var(--ios-ink-3)] sm:text-[13px]"
              />
              {keyword ? (
                <button
                  type="button"
                  onClick={() => setKeyword('')}
                  className="shrink-0 px-1 text-[12px] text-[var(--ios-ink-3)]"
                >
                  ×
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => {
                  setHistoryOpen(true)
                  setAddCourseOpen(false)
                  setCalendarOpen(false)
                }}
                aria-label="学习历史记录"
                title="历史记录"
                className="relative grid h-7 w-7 shrink-0 place-items-center rounded-full text-[var(--ios-ink-2)] transition-colors hover:bg-white/10 hover:text-[var(--ios-ink)]"
              >
                <Ico name="history" size={15} />
                {studyHistory.length > 0 ? (
                  <span className="absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full bg-[var(--ios-lime)]" />
                ) : null}
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setAddCourseOpen(true)
                setCalendarOpen(false)
                setHistoryOpen(false)
              }}
              aria-label="添加课程到主页"
              title="添加课程"
              className="ios-glass grid h-10 w-10 shrink-0 place-items-center rounded-full text-[var(--ios-ink)] transition-all duration-200 active:scale-90"
            >
              <Ico name="plus" size={18} />
            </button>
          </div>
        </div>
      ) : null}

      {/* 手机端自定义弹性下拉刷新指示胶囊（浏览器与添加到桌面全屏 App 模式均生效） */}
      {mode === 'responsive' && (pullY > 0 || pullState !== 'idle') ? (
        <div
          aria-live="polite"
          style={{
            top: 'calc(12px + env(safe-area-inset-top, 0px))',
            transform: `translate(-50%, ${Math.max(0, pullY - 28)}px) scale(${0.86 + Math.min(0.14, pullY / 380)})`,
            opacity: pullState === 'refreshing' || pullState === 'done' ? 1 : Math.min(1, pullY / 30),
            transition:
              touchStartYRef.current !== null
                ? 'none'
                : 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease'
          }}
          className="ios-glass pointer-events-none fixed left-1/2 z-40 flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[11.5px] font-semibold text-[var(--ios-ink)] shadow-[0_8px_24px_rgba(15,23,42,0.22)]"
        >
          {pullState === 'refreshing' ? (
            <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current/25 border-t-current" />
          ) : pullState === 'done' ? (
            <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500 text-[10px] font-bold text-white">
              ✓
            </span>
          ) : (
            <svg
              viewBox="0 0 16 16"
              className="h-3.5 w-3.5 transition-transform duration-200"
              style={{ transform: pullState === 'ready' ? 'rotate(180deg)' : 'rotate(0deg)' }}
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M8 3v10" />
              <path d="M4.5 9.5 8 13l3.5-3.5" />
            </svg>
          )}
          <span>
            {pullState === 'refreshing'
              ? '正在同步最新课程…'
              : pullState === 'done'
                ? '已更新至最新'
                : pullState === 'ready'
                  ? '松开立即刷新'
                  : '下拉刷新课程'}
          </span>
        </div>
      ) : null}

      {/* 主滚动区域（顶部与底部均留出悬浮玻璃空间，内容可从上下玻璃背后隐约透出） */}
      <div
        ref={scrollContainerRef}
        onTouchStart={(e) => {
          if (mode !== 'responsive' || fullscreenDocItem || pullState === 'refreshing' || pullState === 'done') {
            return
          }
          const top = scrollContainerRef.current?.scrollTop ?? 0
          if (top <= 2 && window.scrollY <= 2 && e.touches.length === 1) {
            touchStartYRef.current = e.touches[0].clientY
          } else {
            touchStartYRef.current = null
          }
        }}
        onTouchMove={(e) => {
          if (touchStartYRef.current === null || e.touches.length !== 1) return
          const delta = e.touches[0].clientY - touchStartYRef.current
          if (delta <= 6) {
            if (pullY > 0) {
              setPullY(0)
              setPullState('idle')
            }
            return
          }
          const nextPull = Math.min(84, Math.round(delta * 0.45))
          setPullY(nextPull)
          setPullState(nextPull >= 52 ? 'ready' : 'pulling')
        }}
        onTouchEnd={() => {
          if (touchStartYRef.current === null) return
          touchStartYRef.current = null
          if (pullY >= 52) {
            setPullState('refreshing')
            setPullY(52)
            void Promise.all([
              syncCloudScope('external').catch(() => undefined),
              new Promise<void>((resolve) => window.setTimeout(resolve, 480))
            ]).then(() => {
              setPullState('done')
              window.setTimeout(() => {
                setPullY(0)
                setPullState('idle')
              }, 680)
            })
          } else {
            setPullY(0)
            setPullState('idle')
          }
        }}
        style={
          mode === 'responsive' && pullY > 0
            ? {
                transform: `translateY(${pullY}px)`,
                transition:
                  touchStartYRef.current !== null
                    ? 'none'
                    : 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)'
              }
            : mode === 'responsive'
              ? { transition: 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)' }
              : undefined
        }
        className={`flex-1 overflow-y-auto no-scrollbar ${
          mode === 'responsive'
            ? `mx-auto w-full max-w-[1160px] px-4 sm:px-6 pb-[calc(7rem+env(safe-area-inset-bottom,0px))] space-y-4 ${
                !openedCourse && dockTab === 'home' && !historyOpen && !addCourseOpen && !openedCatId
                  ? 'pt-[calc(68px+env(safe-area-inset-top,0px))]'
                  : 'pt-[calc(0.75rem+env(safe-area-inset-top,0px))]'
              }`
            : `px-4 pb-24 space-y-3.5 ${
                !openedCourse && dockTab === 'home' && !historyOpen && !addCourseOpen && !openedCatId
                  ? 'pt-[58px]'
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
              <span className="ios-lime-pill rounded-full px-2.5 py-1 text-[10.5px] font-bold">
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
                    src={openedMediaUrl}
                    className="aspect-video w-full object-contain"
                  />
                ) : (
                  <div className="flex aspect-video flex-col items-center justify-center gap-2.5 text-white">
                    <button
                      type="button"
                      onClick={() => setSimPlaying((v) => !v)}
                      className="ios-orange-card relative z-20 grid h-12 w-12 place-items-center rounded-full transition-transform hover:scale-105 active:scale-95"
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
                    className="ios-lime-pill rounded-full px-3.5 py-1 text-[11px] font-bold disabled:opacity-40"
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
                    <span className="ios-lime-pill shrink-0 rounded-full px-3 py-1 text-[11px] font-bold">
                      继续看 →
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        ) : dockTab === 'home' && addCourseOpen ? (
          /* ==================== 整页视图：添加课程到主页 ==================== */
          <div className="space-y-3.5 pt-1">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAddCourseOpen(false)}
                  className="ios-glass grid h-9 w-9 shrink-0 place-items-center rounded-full text-[var(--ios-ink)] transition-transform active:scale-90"
                  aria-label="返回首页"
                >
                  <Ico name="chevron-left" size={16} />
                </button>
                <h2 className="truncate text-[18px] font-bold tracking-tight text-[var(--ios-ink)]">
                  添加课程
                </h2>
              </div>
              <span className="shrink-0 text-[11px] font-semibold text-[var(--ios-ink-2)]">
                已选 {homeCourses.length} / {courses.length}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="ios-glass flex h-9 flex-1 items-center gap-2 rounded-full px-3">
                <Ico name="search" size={14} className="shrink-0 text-[var(--ios-ink-3)]" />
                <input
                  type="text"
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  placeholder="筛选可添加的课程…"
                  className="w-full bg-transparent text-[16px] leading-none text-[var(--ios-ink)] outline-none placeholder:text-[12.5px] placeholder:text-[var(--ios-ink-3)] sm:text-[12px]"
                />
              </div>
              <button
                type="button"
                onClick={() => persistAdded(null)}
                className="ios-card rounded-full px-3 py-1.5 text-[11px] font-semibold text-[var(--ios-ink)] active:scale-95"
              >
                全部添加
              </button>
              <button
                type="button"
                onClick={() => persistAdded([])}
                className="ios-card rounded-full px-3 py-1.5 text-[11px] font-semibold text-[var(--ios-ink-3)] hover:text-[var(--ios-ink)] active:scale-95"
              >
                清空
              </button>
            </div>

            {courses.length === 0 ? (
              <div className="ios-card rounded-[22px] p-8 text-center text-[12px] text-[var(--ios-ink-3)]">
                暂无可添加的课程分类
              </div>
            ) : (
              <div className="space-y-2.5">
                {courses
                  .filter((c) => {
                    const kw = keyword.trim().toLowerCase()
                    return !kw || c.title.toLowerCase().includes(kw) || c.summary.toLowerCase().includes(kw)
                  })
                  .map((c) => {
                    const isAdded = addedCourseIds === null || addedCourseIds.includes(c.id)
                    const fileCount =
                      c.attachments && c.attachments.length > 0
                        ? c.attachments.length
                        : c.fileSizeLabel === '待上传'
                          ? 0
                          : 1
                    return (
                      <div
                        key={`add-page-${c.id}`}
                        className="ios-card flex items-center justify-between gap-3 rounded-[20px] p-3.5"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[13.5px] font-semibold text-[var(--ios-ink)]">
                            {c.title}
                          </p>
                          <p className="mt-0.5 line-clamp-1 text-[11px] text-[var(--ios-ink-3)]">
                            {fileCount} 份资料 · {c.summary}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => toggleAddedCourse(c.id)}
                          className={`shrink-0 rounded-full px-3.5 py-1.5 text-[11.5px] font-bold transition-transform active:scale-95 ${
                            isAdded
                              ? 'ios-lime-pill'
                              : 'bg-white/12 text-[var(--ios-ink)] hover:bg-white/20'
                          }`}
                        >
                          {isAdded ? '已添加 ✓' : '+ 添加'}
                        </button>
                      </div>
                    )
                  })}
              </div>
            )}

            <button
              type="button"
              onClick={() => setAddCourseOpen(false)}
              className="ios-orange-card w-full rounded-full py-2.5 text-[12.5px] font-bold transition-transform active:scale-98"
            >
              完成并返回首页 ({homeCourses.length} 门课程)
            </button>
          </div>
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

            return (
              <div className="space-y-3.5 pt-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setOpenedCatId(null)
                        setActiveFolderItemId(null)
                        setTypeFilter('all')
                      }}
                      className="ios-card grid h-9 w-9 shrink-0 place-items-center rounded-full text-[var(--ios-ink)] transition-transform active:scale-90"
                      aria-label="返回首页"
                    >
                      <Ico name="chevron-left" size={15} />
                    </button>
                    <h2 className="truncate text-[18px] font-bold tracking-tight text-[var(--ios-ink)]">
                      {folderCourse ? folderCourse.title : '全部学习资料'}
                    </h2>
                  </div>
                  <span className="shrink-0 text-[11px] font-semibold text-[var(--ios-ink-3)]">
                    {visibleItems.length} 份资料
                  </span>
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
                                key={`${selectedItem.id}-${videoSrc}`}
                                src={videoSrc}
                                onError={() => setVideoErrorSrc(videoSrc)}
                                onPlay={() => {
                                  setVideoPlaying(true)
                                }}
                                onPause={() => setVideoPlaying(false)}
                                onTimeUpdate={(el) => {
                                  if (el.duration > 0) {
                                    updateItemProgress(selectedItem.id, (el.currentTime / el.duration) * 100)
                                  }
                                }}
                                onEnded={() => {
                                  setVideoPlaying(false)
                                  updateItemProgress(selectedItem.id, 100)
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
                      const targetSec = getTargetSeconds(selectedItem.id)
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
                                onClick={() => setShowPureFileDoc((v) => !v)}
                                className="ios-lime-pill shrink-0 rounded-full px-3 py-1 text-[10.5px] font-bold"
                              >
                                {showPureFileDoc ? '收起文档' : '查看文档'}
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

                {/* 底下：格式筛选 + 相关资料列表（点击切换上方视频；在「文档」下点击条目在底部展开机密文档浏览区，视频继续播放） */}
                <div className="ios-segment grid grid-cols-3 rounded-full p-1 text-[11px] font-semibold">
                  {(
                    [
                      { key: 'all', label: '全部' },
                      { key: 'video', label: '视频' },
                      { key: 'doc', label: '文档' }
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.key}
                      type="button"
                      onClick={() => {
                        setTypeFilter(f.key)
                        if (f.key !== 'doc') {
                          setShowPureFileDoc(false)
                        }
                      }}
                      className={`rounded-full py-1 transition-all ${
                        typeFilter === f.key
                          ? 'bg-white/14 text-[var(--ios-ink)]'
                          : 'text-[var(--ios-ink-3)]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                {visibleItems.length === 0 ? (
                  <div className="ios-card rounded-[22px] p-8 text-center text-[12px] text-[var(--ios-ink-3)]">
                    该课件分类下暂未上传视频或资料
                  </div>
                ) : (
                  <div className="ios-card divide-y divide-[var(--ios-border)] overflow-hidden rounded-[22px]">
                    {visibleItems.map((item) => {
                      const isCurrent = selectedItem?.id === item.id
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setSimPlaying(false)
                            setSimPage(1)
                            const isDocItem = item.type === 'pdf' || item.type === 'doc'
                            const switchVideoOnly =
                              item.type === 'video' ||
                              (typeFilter === 'video' && Boolean(item.videoUrl || item.videoName))
                            if (switchVideoOnly) {
                              setActiveFolderItemId(item.id)
                            } else if (isDocItem) {
                              /* 点击文档直接全屏打开，不替换上方正在展示的视频 */
                              setVideoPlaying(false)
                              setFullscreenDocItem({
                                id: item.id,
                                name: item.name,
                                type: item.type,
                                mediaUrl: item.mediaUrl,
                                summary: item.course.summary
                              })
                            } else {
                              setActiveFolderItemId(item.id)
                            }
                            recordHistory({
                              id: `${item.course.id}:${item.attId ?? item.id}`,
                              courseId: item.course.id,
                              attId: item.attId,
                              title: item.name,
                              catTitle: item.course.title,
                              type: item.type,
                              progressLabel: item.videoName ? `实操视频：${item.videoName}` : TYPE_META[item.type].label
                            })
                          }}
                          className="flex w-full items-center justify-between gap-2.5 py-3 text-left transition-opacity active:opacity-75"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span
                              className={`grid h-8 w-8 shrink-0 place-items-center rounded-xl ${
                                isCurrent
                                  ? 'ios-orange-card'
                                  : 'bg-[var(--ios-surface-2)] text-[var(--ios-accent-text)]'
                              }`}
                            >
                              <Ico name={TYPE_META[item.type].icon} size={14} />
                            </span>
                            <div className="min-w-0">
                              <p
                                className={`truncate text-[12.5px] font-medium ${
                                  isCurrent ? 'text-[var(--ios-orange)]' : 'text-[var(--ios-ink)]'
                                }`}
                              >
                                {item.name}
                              </p>
                              <p className="text-[10.5px] text-[var(--ios-ink-3)]">
                                {TYPE_META[item.type].label} · {item.sizeLabel}
                                {(elapsedMap[item.id] ?? 0) > 0
                                  ? ` · 已学 ${formatStudyTime(elapsedMap[item.id] ?? 0)}`
                                  : ''}
                                {item.videoName ? ' · 含绑定视频' : ''}
                              </p>
                            </div>
                          </div>
                          <ProgressRing pct={progressMap[item.id] ?? 0} active={isCurrent} />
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
              <div className="ios-card rounded-[20px] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-semibold text-[var(--ios-ink)]">
                    本周学习打卡 · 已连续 {checkedDays.length} 天
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setCheckedDays((prev) => (prev.includes(3) ? prev : [...prev, 3]))
                    }
                    className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-bold transition-transform active:scale-95 ${
                      checkedDays.includes(3)
                        ? 'bg-[var(--ios-lime-soft)] text-[var(--ios-accent-text)]'
                        : 'ios-orange-card'
                    }`}
                  >
                    {checkedDays.includes(3) ? '今日已打卡 ✓' : '今日打卡'}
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
                        className={`flex flex-col items-center justify-center rounded-[11px] py-1.5 text-[10.5px] font-semibold transition-all ${
                          done
                            ? 'bg-[var(--ios-lime)] text-[#111215]'
                            : isToday
                              ? 'border border-[var(--ios-orange)] text-[var(--ios-orange)]'
                              : 'bg-[var(--ios-surface-2)] text-[var(--ios-ink-3)]'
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

              const subscribedSet = new Set(addedCourseIds ?? [])
              const historyCourseSet = new Set(studyHistory.map((h) => h.courseId))

              const visibleCourseCards =
                courseSortMode === 'default'
                  ? filteredCourseCards
                  : [...filteredCourseCards].sort((a, b) => {
                      if (courseSortMode === 'subscribed') {
                        const aSub =
                          subscribedSet.has(a.id) || historyCourseSet.has(a.id) ? 1 : 0
                        const bSub =
                          subscribedSet.has(b.id) || historyCourseSet.has(b.id) ? 1 : 0
                        return bSub - aSub
                      }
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
                      className="ios-lime-pill rounded-full px-3.5 py-1.5 text-[11px] font-bold"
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
              const slidePoster = slide?.posterUrl
                ? resolveCourseMediaUrl({ id: `${slide.id}-poster`, mediaUrl: slide.posterUrl })
                : undefined

              const GALLERY_GRADIENTS = [
                'linear-gradient(135deg, #2b1d5e 0%, #6d4aff 100%)',
                'linear-gradient(135deg, #0f2942 0%, #2563eb 100%)',
                'linear-gradient(135deg, #0b332c 0%, #059669 100%)',
                'linear-gradient(135deg, #3b1724 0%, #e11d48 100%)',
                'linear-gradient(135deg, #36230c 0%, #d97706 100%)'
              ] as const

              return (
                <div className="space-y-3.5">
                  {/* 顶部全幅轮播图 Banner（参考图顶部大图排布） */}
                  {slide ? (
                    <div
                      style={
                        slidePoster
                          ? {
                              backgroundImage: `linear-gradient(90deg, rgba(8,10,18,0.88) 0%, rgba(8,10,18,0.52) 55%, rgba(8,10,18,0.22) 100%), url(${slidePoster})`,
                              backgroundSize: 'cover',
                              backgroundPosition: 'center'
                            }
                          : {
                              background: 'linear-gradient(135deg, #1b1538 0%, #4c2db8 58%, #0d1326 100%)'
                            }
                      }
                      className="ios-card relative flex min-h-[138px] flex-col justify-between overflow-hidden rounded-[22px] p-4"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-semibold text-white backdrop-blur-sm">
                          <Ico name={TYPE_META[slide.type].icon} size={11} />
                          精选推荐 · {TYPE_META[slide.type].label}
                        </span>
                        {carouselSlides.length > 1 ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                setCarouselIdx(
                                  (i) => (i - 1 + carouselSlides.length) % carouselSlides.length
                                )
                              }
                              className="grid h-6 w-6 place-items-center rounded-full bg-black/35 text-white/85 backdrop-blur-sm hover:text-white"
                              aria-label="上一张"
                            >
                              <Ico name="chevron-left" size={12} />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setCarouselIdx((i) => (i + 1) % carouselSlides.length)
                              }
                              className="grid h-6 w-6 place-items-center rounded-full bg-black/35 text-white/85 backdrop-blur-sm hover:text-white"
                              aria-label="下一张"
                            >
                              <Ico name="chevron-right" size={12} />
                            </button>
                          </div>
                        ) : null}
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setTypeFilter('all')
                          setOpenedCatId(slide.id)
                          recordHistory({
                            id: `${slide.id}:`,
                            courseId: slide.id,
                            title: slide.title,
                            catTitle: slide.title,
                            type: slide.type,
                            progressLabel: '精选轮播进入'
                          })
                        }}
                        className="mt-2 block w-full text-left"
                      >
                        <h3 className="ios-hero-title line-clamp-1 text-[17px] font-extrabold tracking-tight text-white drop-shadow-sm">
                          {slide.title}
                        </h3>
                        <p className="mt-0.5 line-clamp-1 text-[11px] text-white/80">
                          {slide.summary}
                        </p>
                      </button>

                      <div className="mt-2 flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          {carouselSlides.map((s, idx) => (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => setCarouselIdx(idx)}
                              aria-label={`切换到第 ${idx + 1} 张`}
                              className={`h-1.5 rounded-full transition-all duration-300 ${
                                idx === activeIdx ? 'w-5 bg-[#d9ff3f]' : 'w-1.5 bg-white/35'
                              }`}
                            />
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setTypeFilter('all')
                            setOpenedCatId(slide.id)
                            recordHistory({
                              id: `${slide.id}:`,
                              courseId: slide.id,
                              title: slide.title,
                              catTitle: slide.title,
                              type: slide.type,
                              progressLabel: '精选轮播进入'
                            })
                          }}
                          className="rounded-full bg-white/18 px-2.5 py-0.5 text-[10.5px] font-bold text-white backdrop-blur-sm hover:bg-white/28"
                        >
                          立即学习 →
                        </button>
                      </div>
                    </div>
                  ) : null}

                  {/* 下方：我的课程 双列画廊卡片（底部深色半透标题条 + ↗ 箭头，复刻参考图排布） */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2 px-0.5">
                      <h2 className="shrink-0 text-[15px] font-bold tracking-tight text-[var(--ios-ink)]">
                        我的课程 ({visibleCourseCards.length})
                      </h2>
                      <div
                        role="group"
                        aria-label="课程排序"
                        className="ios-segment inline-flex items-center gap-0.5 rounded-full p-0.5 text-[10.5px] font-semibold"
                      >
                        <button
                          type="button"
                          onClick={() => setCourseSortMode('default')}
                          className={`rounded-full px-2.5 py-1 transition-all ${
                            courseSortMode === 'default'
                              ? 'ios-lime-pill shadow-xs'
                              : 'text-[var(--ios-ink-2)] hover:text-[var(--ios-ink)]'
                          }`}
                        >
                          默认
                        </button>
                        <button
                          type="button"
                          onClick={() => setCourseSortMode('subscribed')}
                          className={`rounded-full px-2.5 py-1 transition-all ${
                            courseSortMode === 'subscribed'
                              ? 'ios-lime-pill shadow-xs'
                              : 'text-[var(--ios-ink-2)] hover:text-[var(--ios-ink)]'
                          }`}
                        >
                          订阅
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
                          title={
                            progressSortDir === 'asc'
                              ? '进度：未学过 → 已学过（点击切换顺序）'
                              : '进度：已学过 → 未学过（点击切换顺序）'
                          }
                          className={`inline-flex items-center gap-0.5 rounded-full px-2.5 py-1 transition-all ${
                            courseSortMode === 'progress'
                              ? 'ios-lime-pill shadow-xs'
                              : 'text-[var(--ios-ink-2)] hover:text-[var(--ios-ink)]'
                          }`}
                        >
                          <span>进度</span>
                          <span aria-hidden="true" className="text-[11px] leading-none font-bold">
                            {progressSortDir === 'asc' ? '↑' : '↓'}
                          </span>
                        </button>
                      </div>
                    </div>

                    <div
                      className={`grid gap-2.5 ${
                        mode === 'responsive'
                          ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4'
                          : 'grid-cols-2'
                      }`}
                    >
                      {visibleCourseCards.map((course, idx) => {
                        const fileCount =
                          course.attachments && course.attachments.length > 0
                            ? course.attachments.length
                            : course.fileSizeLabel === '待上传'
                              ? 0
                              : 1
                        const posterSrc = course.posterUrl
                          ? resolveCourseMediaUrl({
                              id: `${course.id}-poster`,
                              mediaUrl: course.posterUrl
                            })
                          : undefined
                        const bgFallback = GALLERY_GRADIENTS[idx % GALLERY_GRADIENTS.length]

                        return (
                          <button
                            key={course.id}
                            type="button"
                            onClick={() => {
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
                            }}
                            style={
                              posterSrc
                                ? {
                                    backgroundImage: `url(${posterSrc})`,
                                    backgroundSize: 'cover',
                                    backgroundPosition: 'center'
                                  }
                                : { background: bgFallback }
                            }
                            className="ios-card group relative flex min-h-[144px] flex-col justify-between overflow-hidden rounded-[20px] p-2.5 text-left transition-transform duration-200 hover:-translate-y-0.5 active:scale-[0.97]"
                          >
                            {/* 顶部角标：左份数 + 右类型图标 */}
                            <div className="flex items-center justify-between">
                              <span className="rounded-full bg-black/45 px-2 py-0.5 text-[9.5px] font-bold text-white backdrop-blur-sm">
                                {fileCount} 份
                              </span>
                              <span className="grid h-6 w-6 place-items-center rounded-full bg-black/40 text-white/90 backdrop-blur-sm">
                                <Ico name={TYPE_META[course.type].icon} size={12} />
                              </span>
                            </div>

                            {/* 底部半透明深色标题条 + 右侧 ↗ 箭头（完全复刻参考图样式） */}
                            <div className="mt-auto flex items-center justify-between gap-1.5 rounded-xl bg-black/55 px-2.5 py-1.5 backdrop-blur-md">
                              <span className="truncate text-[11.5px] font-semibold text-white">
                                {course.title}
                              </span>
                              <span className="shrink-0 text-[11px] font-bold text-white/85 transition-transform group-hover:translate-x-0.5">
                                ↗
                              </span>
                            </div>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                </div>
              )
            })()}
          </>
        ) : dockTab === 'exam' ? (
          /* ==================== Tab 2：考试（复刻图一 Evenings + 图二 荧光绿日期/模块条） ==================== */
          <div className="space-y-4 pt-1">
            <div className="flex items-center justify-between">
              <h2 className="text-[24px] font-bold tracking-tight text-[var(--ios-ink)]">
                随堂考核
              </h2>
              <button
                type="button"
                onClick={() => setQuizAnswer(null)}
                className="ios-card grid h-9 w-9 place-items-center rounded-full text-[var(--ios-lime)]"
                title="重置测验"
              >
                <Ico name="refresh" size={14} />
              </button>
            </div>

            {/* 分段切换 */}
            <div className="ios-segment grid grid-cols-3 rounded-full p-1 text-[11.5px] font-semibold">
              {(
                [
                  { key: 'todo', label: '待考核' },
                  { key: 'passed', label: '已认证' },
                  { key: 'wrong', label: '错题本' }
                ] as const
              ).map((seg) => (
                <button
                  key={seg.key}
                  type="button"
                  onClick={() => setExamSegment(seg.key)}
                  className={`rounded-full py-1.5 transition-all ${
                    examSegment === seg.key
                      ? 'bg-white/14 text-[var(--ios-ink)] shadow-xs'
                      : 'text-[var(--ios-ink-3)]'
                  }`}
                >
                  {seg.label}
                </button>
              ))}
            </div>

            {/* 6 槽模块切换条（选中态为高亮荧光绿胶囊，复刻图二 Thu 3） */}
            <div className="grid grid-cols-6 gap-1.5">
              {EXAM_MODULES.map((mod) => {
                const selected = selectedExamKey === mod.key
                return (
                  <button
                    key={mod.key}
                    type="button"
                    onClick={() => {
                      setSelectedExamKey(mod.key)
                      setQuizAnswer(null)
                    }}
                    className={`flex flex-col items-center justify-between rounded-[14px] py-2.5 text-center transition-all ${
                      selected
                        ? 'ios-lime-pill font-bold'
                        : 'ios-card text-[var(--ios-ink-2)]'
                    }`}
                  >
                    <span className="text-[9.5px] opacity-80">{mod.tag}</span>
                    <span
                      className={`my-1.5 h-3.5 w-1 rounded-full ${
                        selected ? 'bg-black/70' : 'bg-white/25'
                      }`}
                    />
                    <span className="text-[11px] tabular-nums">{mod.score}</span>
                  </button>
                )
              })}
            </div>

            {/* 随堂自测卡 */}
            <div className="ios-card rounded-[22px] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[10.5px] font-semibold tracking-wider text-[var(--ios-orange)]">
                  单题快测 · 80 分及格
                </span>
                {quizAnswer !== null ? (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      quizAnswer === DEMO_QUIZ.correctIndex
                        ? 'bg-[var(--ios-lime-soft)] text-[var(--ios-accent-text)]'
                        : 'bg-[var(--ios-orange-soft)] text-[var(--ios-orange)]'
                    }`}
                  >
                    {quizAnswer === DEMO_QUIZ.correctIndex ? '回答正确' : '建议复习'}
                  </span>
                ) : null}
              </div>

              <p className="text-[13px] font-medium leading-snug text-[var(--ios-ink)]">
                {DEMO_QUIZ.prompt}
              </p>

              <div className="space-y-1.5">
                {DEMO_QUIZ.options.map((opt, idx) => {
                  const chosen = quizAnswer === idx
                  const isCorrect = idx === DEMO_QUIZ.correctIndex
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setQuizAnswer(idx)}
                      className={`flex w-full items-center justify-between rounded-[14px] px-3 py-2 text-left text-[12px] transition-all ${
                        chosen
                          ? isCorrect
                            ? 'bg-[var(--ios-lime)] font-semibold text-[#111215]'
                            : 'bg-[var(--ios-orange)] font-semibold text-[#111215]'
                          : 'bg-[var(--ios-surface-2)] text-[var(--ios-ink-2)] hover:text-[var(--ios-ink)]'
                      }`}
                    >
                      <span>{opt}</span>
                      {chosen ? <span>{isCorrect ? '✓' : '×'}</span> : null}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* 历史考试记录 */}
            <div className="ios-card divide-y divide-[var(--ios-border)] rounded-[22px] px-4">
              {[
                { date: '食安合规 · S6', val: '96 分', color: 'text-[var(--ios-accent-text)]' },
                { date: '现制茶底萃取', val: '88 分', color: 'text-[var(--ios-ink-2)]' },
                { date: '高峰客诉话术', val: '待考', color: 'text-[var(--ios-orange)]' }
              ].map((row) => (
                <div key={row.date} className="flex items-center justify-between py-3 text-[12px]">
                  <span className="text-[var(--ios-ink)]">{row.date}</span>
                  <span className={`font-semibold tabular-nums ${row.color}`}>{row.val} &gt;</span>
                </div>
              ))}
            </div>
          </div>
        ) : dockTab === 'explore' ? (
          /* ==================== Tab 3：探索（全国学习进度排行 + 100 名段位成就墙） ==================== */
          <div className="space-y-3.5 pt-1">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[22px] font-bold tracking-tight text-[var(--ios-ink)]">
                排行与成就
              </h2>
              <span className="ios-lime-pill rounded-full px-2.5 py-0.5 text-[10.5px] font-bold">
                第 {learnerRanking.rank} 名 · 超越 {learnerRanking.beatPercent}%
              </span>
            </div>

            {/* 个人段位成就总览卡 */}
            {(() => {
              const displayedAchievement = previewTier
                ? (ALL_100_ACHIEVEMENTS.find((a) => a.tier === previewTier) ??
                  learnerRanking.achievement)
                : learnerRanking.achievement
              return (
                <div className="ios-orange-card rounded-[22px] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="space-y-1.5">
                      <p className="text-[10.5px] font-semibold text-white/75">
                        {previewTier ? '当前佩戴铭牌' : '当前荣誉铭牌'}
                      </p>
                      <RankNameplate achievement={displayedAchievement} skinId={activeSkin.id} />
                    </div>
                    <button
                      type="button"
                      onPointerDown={startScoreLongPress}
                      onPointerUp={cancelScoreLongPress}
                      onPointerLeave={cancelScoreLongPress}
                      onPointerCancel={cancelScoreLongPress}
                      onContextMenu={(e) => {
                        e.preventDefault()
                        setScoreFormulaOpen(true)
                      }}
                      title="长按查看计分规则"
                      aria-label="综合学习分，长按查看算法解释"
                      className="shrink-0 select-none whitespace-nowrap rounded-2xl bg-black/30 px-3 py-1.5 text-center backdrop-blur-sm transition active:scale-95"
                    >
                      <p className="text-[9.5px] text-white/75">综合学习分</p>
                      <p className="text-[18px] font-bold leading-tight tabular-nums text-[#d9ff3f]">
                        {learnerRanking.score}
                      </p>
                      <p className="mt-0.5 text-[8.5px] text-white/55">长按看算法</p>
                    </button>
                  </div>

              <div className="grid grid-cols-3 gap-2 rounded-2xl bg-black/20 p-2.5 text-center">
                <div>
                  <p className="text-[10px] text-white/70">课程时长</p>
                  <p className="mt-0.5 text-[13px] font-bold tabular-nums text-white">
                    +{learnerRanking.durationScore}
                    <span className="text-[10px] font-normal text-white/60"> 分</span>
                  </p>
                  <p className="mt-0.5 text-[9.5px] tabular-nums text-white/60">
                    {formatStudyTime(learnerRanking.totalStudySeconds)}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-white/70">课程覆盖</p>
                  <p className="mt-0.5 text-[13px] font-bold tabular-nums text-white">
                    +{learnerRanking.coverageScore}
                    <span className="text-[10px] font-normal text-white/60"> 分</span>
                  </p>
                  <p className="mt-0.5 text-[9.5px] tabular-nums text-white/60">
                    已学 {learnerRanking.startedCount} 节
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-white/70">学习打卡</p>
                  <p className="mt-0.5 text-[13px] font-bold tabular-nums text-white">
                    +{learnerRanking.streakScore}
                    <span className="text-[10px] font-normal text-white/60"> 分</span>
                  </p>
                  <p className="mt-0.5 text-[9.5px] tabular-nums text-white/60">
                    已打卡 {learnerRanking.checkedDaysCount} 天
                  </p>
                </div>
              </div>

              <p className="text-[11px] text-white/85">
                {learnerRanking.nextAchievement
                  ? `再提升 ${Math.max(1, learnerRanking.nextAchievement.minScore - learnerRanking.score)} 分即可解锁第 ${learnerRanking.nextAchievement.rank} 名「${learnerRanking.nextAchievement.fullTitle}」`
                  : '已登顶第 1 名「登峰造极 · X」，全国巅峰成就！'}
              </p>

              {/* 默认开通全部 10 阶称号自由切换佩戴（手机端与管理端同步可用） */}
              <div className="space-y-1.5 border-t border-white/15 pt-2.5">
                <div className="flex items-center justify-between text-[10px] text-white/75">
                  <span>切换佩戴称号</span>
                  {previewTier !== null ? (
                    <button
                      type="button"
                      onClick={() => selectTitleTier(null)}
                      className="font-semibold text-[#d9ff3f] hover:underline"
                    >
                      恢复真实段位
                    </button>
                  ) : null}
                </div>
                <div className="flex gap-1 overflow-x-auto no-scrollbar pb-0.5">
                  {RANK_TIERS.map((t) => (
                    <button
                      key={`pv-tier-${t.tier}`}
                      type="button"
                      onClick={() => selectTitleTier(previewTier === t.tier ? null : t.tier)}
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[9.5px] font-semibold transition-colors ${
                        previewTier === t.tier
                          ? 'bg-[#d9ff3f] text-[#090b14]'
                          : 'bg-black/25 text-white/80 hover:bg-black/40'
                      }`}
                    >
                      {t.tier}.{t.name}
                    </button>
                  ))}
                </div>
              </div>
            </div>
              )
            })()}

            {/* 分段切换：全国榜单 / 100 名成就墙 / 10 套成就皮肤 */}
            <div className="ios-segment grid grid-cols-3 rounded-full p-1 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setExploreTab('rank')}
                className={`rounded-full py-1.5 transition-all ${
                  exploreTab === 'rank'
                    ? 'bg-white/14 text-[var(--ios-ink)] shadow-xs'
                    : 'text-[var(--ios-ink-3)]'
                }`}
              >
                全国前50
              </button>
              <button
                type="button"
                onClick={() => setExploreTab('achievements')}
                className={`rounded-full py-1.5 transition-all ${
                  exploreTab === 'achievements'
                    ? 'bg-white/14 text-[var(--ios-ink)] shadow-xs'
                    : 'text-[var(--ios-ink-3)]'
                }`}
              >
                成就 (10/10)
              </button>
              <button
                type="button"
                onClick={() => setExploreTab('skins')}
                className={`rounded-full py-1.5 transition-all ${
                  exploreTab === 'skins'
                    ? 'bg-white/14 text-[var(--ios-ink)] shadow-xs'
                    : 'text-[var(--ios-ink-3)]'
                }`}
              >
                个性皮肤 (10)
              </button>
            </div>

            {exploreTab === 'rank' ? (
              <div className="space-y-2.5">
                <div className="ios-card divide-y divide-[var(--ios-border)] overflow-hidden rounded-[22px]">
                  {(() => {
                    const meEntry = {
                      id: 'me',
                      name: `${session?.displayName ?? '当前学员'}（我）`,
                      store: session?.storeName ?? '直营/加盟学习中心',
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
                        <div className="py-8 text-center text-[12px] text-[var(--ios-ink-3)]">
                          暂无上榜学员，完成课程学习与打卡后将自动记录真实排名
                        </div>
                      )
                    }

                    return combined.map((person, idx) => {
                      const pos = idx + 1
                      const ach = achievementOfScore(person.score)
                      return (
                        <div
                          key={person.id}
                          className={`flex items-center justify-between gap-2.5 px-3.5 py-2.5 ${
                            person.isMe ? 'bg-[var(--ios-lime-soft)]' : ''
                          }`}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span
                              className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-[11px] font-bold tabular-nums ${
                                pos <= 3
                                  ? 'ios-lime-pill'
                                  : person.isMe
                                    ? 'ios-orange-card'
                                    : 'bg-[var(--ios-surface-2)] text-[var(--ios-ink-2)]'
                              }`}
                            >
                              {pos}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-[13px] font-semibold text-[var(--ios-ink)]">
                                {person.name}
                              </p>
                              <p className="truncate text-[11px] text-[var(--ios-ink-3)]">
                                {person.store} · {ach?.fullTitle}
                              </p>
                            </div>
                          </div>
                          <span className="shrink-0 text-[13px] font-bold tabular-nums text-[var(--ios-accent-text)]">
                            {person.score} 分
                          </span>
                        </div>
                      )
                    })
                  })()}
                </div>
              </div>
            ) : exploreTab === 'achievements' ? (
              <div className="grid grid-cols-2 gap-2.5">
                {RANK_TIERS.map((t) => {
                  const lv = 11 - t.tier
                  const TRAD_STAGE_LABELS = [
                    '',
                    '壹階',
                    '貳階',
                    '參階',
                    '肆階',
                    '伍階',
                    '陸階',
                    '柒階',
                    '捌階',
                    '玖階',
                    '拾階'
                  ] as const
                  const stageLabel = TRAD_STAGE_LABELS[lv] ?? `${lv}階`
                  const isCurrent = (previewTier ?? learnerRanking.achievement.tier) === t.tier
                  const isFlipped = flippedAchievementTiers.includes(t.tier)
                  const tierIntroMap: Record<number, string> = {
                    1: '全国限量 5 席，百城榜首宗师之境，享昆仑曦光至尊荣誉。',
                    2: '全国限量 10 席，门店经营与学习双优标杆，气场全开。',
                    3: '全国限量 20 席，区域领军骨干，督导与实操兼修。',
                    4: '全国限量 30 席，体系融会贯通，跻身全国高阶榜单。',
                    5: '积分保底晋级，势头正盛，稳步迈入高阶抢座门槛。',
                    6: '积分保底晋级，门店核心主理能力已成，可独立带教。',
                    7: '积分保底晋级，课程覆盖与打卡保持高水准。',
                    8: '积分保底晋级，SOP 标准熟练掌握，初显锋芒。',
                    9: '积分保底晋级，勤学蓄力，踏实稳步进阶中。',
                    10: '全员默认起步称号，开启云阿蛮成长进阶之路。'
                  }
                  const isHero = t.tier === 1
                  const scarcityLabel =
                    t.tier === 1
                      ? '全国仅 5 席'
                      : t.tier === 2
                        ? '全国前 10'
                        : t.tier === 3
                          ? '全国前 20'
                          : t.tier === 4
                            ? '全国前 30'
                            : '积分达标'
                  const crystalBase =
                    'linear-gradient(145deg, rgba(255,255,255,0.92) 0%, rgba(255,255,255,0.68) 48%, rgba(248,250,255,0.82) 100%)'
                  const tierStageMap: Record<
                    number,
                    {
                      bg: string
                      border: string
                      glow: string
                      accent: string
                      pillBg: string
                      pillText: string
                      floorShadow: string
                      dark?: boolean
                    }
                  > = {
                    // Lv.10 登峰造极：通栏至尊殿堂 · 黑金香槟琉璃玻璃
                    1: {
                      bg: 'linear-gradient(135deg, rgba(255,251,235,0.22) 0%, rgba(255,255,255,0.03) 36%, transparent 56%, rgba(253,224,71,0.12) 100%), linear-gradient(145deg, #1d170d 0%, #332612 52%, #120e08 100%)',
                      border: 'rgba(253, 224, 71, 0.62)',
                      glow: '0 14px 30px -12px rgba(180, 130, 20, 0.45), inset 0 1px 1px rgba(255,255,255,0.42)',
                      accent: '#fef08a',
                      pillBg: 'rgba(253, 224, 71, 0.18)',
                      pillText: '#fef08a',
                      floorShadow: 'radial-gradient(ellipse, rgba(253,224,71,0.34) 0%, transparent 72%)',
                      dark: true
                    },
                    // Lv.9 盖世英雄：明澈香槟琉璃白玻璃（衬托黑金奖章超高对比度）
                    2: {
                      bg: `radial-gradient(circle at 85% 12%, rgba(251,191,36,0.24) 0%, transparent 52%), ${crystalBase}`,
                      border: 'rgba(245, 158, 11, 0.44)',
                      glow: '0 10px 24px -12px rgba(180, 83, 9, 0.28), inset 0 1px 1px rgba(255,255,255,0.95)',
                      accent: '#b45309',
                      pillBg: 'rgba(245, 158, 11, 0.14)',
                      pillText: '#b45309',
                      floorShadow: 'radial-gradient(ellipse, rgba(180,83,9,0.28) 0%, transparent 72%)'
                    },
                    // Lv.8 威震一方：明澈绯金琉璃玻璃
                    3: {
                      bg: `radial-gradient(circle at 85% 12%, rgba(244,63,94,0.18) 0%, transparent 52%), ${crystalBase}`,
                      border: 'rgba(225, 29, 72, 0.34)',
                      glow: '0 10px 22px -12px rgba(190, 18, 60, 0.24), inset 0 1px 1px rgba(255,255,255,0.95)',
                      accent: '#be123c',
                      pillBg: 'rgba(225, 29, 72, 0.12)',
                      pillText: '#be123c',
                      floorShadow: 'radial-gradient(ellipse, rgba(190,18,60,0.25) 0%, transparent 72%)'
                    },
                    // Lv.7 风云人物：明澈梅紫香槟琉璃玻璃
                    4: {
                      bg: `radial-gradient(circle at 85% 12%, rgba(168,85,247,0.18) 0%, transparent 52%), ${crystalBase}`,
                      border: 'rgba(147, 51, 234, 0.30)',
                      glow: '0 10px 22px -12px rgba(126, 34, 206, 0.22), inset 0 1px 1px rgba(255,255,255,0.95)',
                      accent: '#7e22ce',
                      pillBg: 'rgba(147, 51, 234, 0.11)',
                      pillText: '#7e22ce',
                      floorShadow: 'radial-gradient(ellipse, rgba(126,34,206,0.24) 0%, transparent 72%)'
                    },
                    // Lv.6 武林新锐：明澈香槟琥珀玻璃
                    5: {
                      bg: `radial-gradient(circle at 85% 12%, rgba(251,191,36,0.20) 0%, transparent 52%), ${crystalBase}`,
                      border: 'rgba(217, 119, 6, 0.28)',
                      glow: '0 8px 20px -12px rgba(180, 83, 9, 0.20), inset 0 1px 1px rgba(255,255,255,0.95)',
                      accent: '#b45309',
                      pillBg: 'rgba(245, 158, 11, 0.12)',
                      pillText: '#b45309',
                      floorShadow: 'radial-gradient(ellipse, rgba(180,83,9,0.22) 0%, transparent 72%)'
                    },
                    // Lv.5 独当一面：明澈翡翠绿晶玻璃
                    6: {
                      bg: `radial-gradient(circle at 85% 12%, rgba(16,185,129,0.18) 0%, transparent 52%), ${crystalBase}`,
                      border: 'rgba(16, 185, 129, 0.26)',
                      glow: '0 8px 18px -12px rgba(5, 150, 105, 0.18), inset 0 1px 1px rgba(255,255,255,0.95)',
                      accent: '#047857',
                      pillBg: 'rgba(16, 185, 129, 0.10)',
                      pillText: '#047857',
                      floorShadow: 'radial-gradient(ellipse, rgba(5,150,105,0.20) 0%, transparent 72%)'
                    },
                    // Lv.4 声名渐起：明澈冰蓝水晶玻璃
                    7: {
                      bg: `radial-gradient(circle at 85% 12%, rgba(56,189,248,0.20) 0%, transparent 52%), ${crystalBase}`,
                      border: 'rgba(14, 165, 233, 0.26)',
                      glow: '0 8px 18px -12px rgba(2, 132, 199, 0.18), inset 0 1px 1px rgba(255,255,255,0.95)',
                      accent: '#0369a1',
                      pillBg: 'rgba(14, 165, 233, 0.10)',
                      pillText: '#0369a1',
                      floorShadow: 'radial-gradient(ellipse, rgba(2,132,199,0.20) 0%, transparent 72%)'
                    },
                    // Lv.3 崭露头角：明澈精钢冷银玻璃
                    8: {
                      bg: `radial-gradient(circle at 85% 12%, rgba(148,163,184,0.18) 0%, transparent 52%), ${crystalBase}`,
                      border: 'rgba(100, 116, 139, 0.24)',
                      glow: '0 8px 16px -12px rgba(51, 65, 85, 0.15), inset 0 1px 1px rgba(255,255,255,0.95)',
                      accent: '#475569',
                      pillBg: 'rgba(100, 116, 139, 0.10)',
                      pillText: '#475569',
                      floorShadow: 'radial-gradient(ellipse, rgba(51,65,85,0.18) 0%, transparent 72%)'
                    },
                    // Lv.2 小有所成：明澈暖古铜玻璃
                    9: {
                      bg: `radial-gradient(circle at 85% 12%, rgba(180,126,76,0.16) 0%, transparent 52%), ${crystalBase}`,
                      border: 'rgba(161, 108, 60, 0.24)',
                      glow: '0 8px 16px -12px rgba(120, 72, 34, 0.14), inset 0 1px 1px rgba(255,255,255,0.95)',
                      accent: '#854d0e',
                      pillBg: 'rgba(161, 108, 60, 0.10)',
                      pillText: '#854d0e',
                      floorShadow: 'radial-gradient(ellipse, rgba(120,72,34,0.18) 0%, transparent 72%)'
                    },
                    // Lv.1 初入江湖：明澈素银磨砂玻璃
                    10: {
                      bg: crystalBase,
                      border: 'rgba(148, 163, 184, 0.28)',
                      glow: '0 6px 14px -10px rgba(15, 23, 42, 0.12), inset 0 1px 1px rgba(255,255,255,0.95)',
                      accent: '#475569',
                      pillBg: 'rgba(100, 116, 139, 0.10)',
                      pillText: '#475569',
                      floorShadow: 'radial-gradient(ellipse, rgba(15,23,42,0.16) 0%, transparent 72%)'
                    }
                  }
                  const stage = tierStageMap[t.tier] ?? tierStageMap[10]
                  const toggleFlip = () => {
                    setFlippedAchievementTiers((prev) =>
                      prev.includes(t.tier) ? prev.filter((item) => item !== t.tier) : [...prev, t.tier]
                    )
                  }
                  return (
                    <button
                      key={t.tier}
                      type="button"
                      onClick={toggleFlip}
                      aria-pressed={isFlipped}
                      className={`badge-flip-scene text-left cursor-pointer focus:outline-none ${
                        isHero ? 'col-span-2' : ''
                      }`}
                    >
                      <div
                        className={`badge-flip-card ${isHero ? 'badge-flip-card--hero' : ''} ${
                          isFlipped ? 'is-flipped' : ''
                        }`}
                      >
                        {/* 正面：高通透水晶玻璃陈列柜 + 立体悬停奖章 + 称号与稀缺席位 */}
                        <div
                          style={{
                            background: stage.bg,
                            borderColor: stage.border,
                            boxShadow: stage.glow
                          }}
                          className={`badge-flip-face relative flex overflow-hidden rounded-[20px] border backdrop-blur-xl backdrop-saturate-150 ${
                            isHero
                              ? 'flex-row items-center gap-3.5 px-4 py-3'
                              : 'flex-col items-center justify-between px-2.5 pt-2 pb-2.5'
                          }`}
                        >
                          {/* 顶部水晶玻璃折射高光 */}
                          <span
                            aria-hidden="true"
                            className={`pointer-events-none absolute inset-x-3 top-0 h-[38%] rounded-b-[50%] bg-gradient-to-b ${
                              stage.dark
                                ? 'from-white/[0.16] via-white/[0.04] to-transparent'
                                : 'from-white/80 via-white/25 to-transparent'
                            }`}
                          />

                          {isHero ? (
                            <>
                              <div className="relative z-10 flex shrink-0 flex-col items-center">
                                <AchievementBadgeSvg
                                  tier={t.tier}
                                  skinId={activeSkin.id}
                                  size={104}
                                />
                                <span
                                  aria-hidden="true"
                                  style={{ background: stage.floorShadow }}
                                  className="-mt-1.5 h-2.5 w-20 rounded-full"
                                />
                              </div>
                              <div className="relative z-10 min-w-0 flex-1">
                                <div className="flex items-center gap-1.5">
                                  <span
                                    style={{ background: stage.pillBg, color: stage.pillText }}
                                    className="rounded-full px-2 py-0.5 text-[9.5px] font-bold tracking-wide"
                                  >
                                    最高殿堂 · {scarcityLabel}
                                  </span>
                                  {isCurrent ? (
                                    <span className="ios-lime-pill rounded-full px-1.5 py-0.5 text-[9px] font-bold leading-none">
                                      当前
                                    </span>
                                  ) : null}
                                </div>
                                <div className="mt-1.5 flex items-baseline gap-1.5">
                                  <span className="text-[17px] font-extrabold tracking-wide text-amber-100">
                                    {t.name}
                                  </span>
                                  <span className="text-[11px] font-bold text-amber-300/85">
                                    {stageLabel}
                                  </span>
                                </div>
                                <p className="mt-1 text-[10.5px] leading-snug text-amber-100/75">
                                  {t.ruleLabel} · 点击翻看荣耀说明
                                </p>
                              </div>
                            </>
                          ) : (
                            <>
                              <div className="relative z-10 flex w-full items-center justify-between gap-1">
                                <span
                                  style={{ color: stage.accent }}
                                  className="text-[10.5px] font-extrabold tracking-wide"
                                >
                                  {stageLabel}
                                </span>
                                {isCurrent ? (
                                  <span className="ios-lime-pill rounded-full px-1.5 py-0.5 text-[8.5px] font-bold leading-none">
                                    当前
                                  </span>
                                ) : (
                                  <span
                                    style={{ background: stage.pillBg, color: stage.pillText }}
                                    className="rounded-full px-1.5 py-0.5 text-[8.5px] font-bold leading-none"
                                  >
                                    {scarcityLabel}
                                  </span>
                                )}
                              </div>

                              <div className="relative z-10 flex flex-col items-center">
                                <AchievementBadgeSvg
                                  tier={t.tier}
                                  skinId={activeSkin.id}
                                  size={t.tier <= 4 ? 86 : t.tier <= 6 ? 80 : 76}
                                />
                                <span
                                  aria-hidden="true"
                                  style={{ background: stage.floorShadow }}
                                  className="-mt-1 h-2 w-14 rounded-full"
                                />
                              </div>

                              <div className="relative z-10 w-full text-center leading-tight">
                                <div className="text-[12.5px] font-extrabold tracking-tight text-slate-900">
                                  {t.name}
                                </div>
                                <div className="mt-0.5 truncate text-[9.5px] font-medium text-slate-500">
                                  {t.minScore > 0 ? `≥${t.minScore}分` : '全员默认起步'}
                                </div>
                              </div>
                            </>
                          )}
                        </div>

                        {/* 背面：等级、名次区间与详细说明 */}
                        <div
                          style={{
                            background: stage.bg,
                            borderColor: stage.border,
                            boxShadow: stage.glow
                          }}
                          className="badge-flip-face badge-flip-back flex flex-col justify-between overflow-hidden rounded-[20px] border p-3 backdrop-blur-xl backdrop-saturate-150"
                        >
                          <div>
                            <div className="flex items-center justify-between gap-1">
                              <span
                                className="text-[11.5px] font-extrabold"
                                style={{ color: stage.accent }}
                              >
                                {stageLabel} · {t.name}
                              </span>
                              <span
                                style={{ background: stage.pillBg, color: stage.pillText }}
                                className="shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-bold"
                              >
                                {t.badgeTag}
                              </span>
                            </div>
                            <p
                              className={`mt-1.5 text-[11px] leading-relaxed ${
                                stage.dark ? 'text-amber-50/90' : 'text-slate-700'
                              }`}
                            >
                              {tierIntroMap[t.tier]}
                            </p>
                          </div>
                          <div
                            className={`flex items-center justify-between border-t pt-1.5 text-[9.5px] ${
                              stage.dark
                                ? 'border-amber-200/20 text-amber-100/75'
                                : 'border-slate-900/10 text-slate-500'
                            }`}
                          >
                            <span className="truncate">{t.ruleLabel}</span>
                            <span className="shrink-0 font-semibold">翻回</span>
                          </div>
                        </div>
                      </div>
                    </button>
                  )
                })}
              </div>
            ) : (
              <div className="space-y-2.5">
                {activeSkin.id !== 'skin-default' ? (
                  <button
                    type="button"
                    onClick={() => selectSkin('skin-default')}
                    className="ios-card flex w-full items-center justify-between rounded-[18px] px-3.5 py-2.5 text-[12px] font-semibold text-[var(--ios-ink)]"
                  >
                    <span>恢复默认「清透白昼｜经典默认」</span>
                    <span className="rounded-full bg-[#6d4aff] px-2.5 py-0.5 text-[10.5px] font-bold text-white">
                      恢复默认
                    </span>
                  </button>
                ) : null}
                {COURSE_SKINS.map((skin) => {
                  // 测试阶段全部开启；正式上线时改为 false 即可按段位阶数解锁并触发手机内弹窗提示
                  const SKIN_UNLOCK_ALL_FOR_TEST = true
                  const effectiveTier = previewTier ?? learnerRanking.achievement.tier
                  const unlocked = SKIN_UNLOCK_ALL_FOR_TEST || effectiveTier <= skin.tier
                  const isActive = activeSkin.id === skin.id
                  const handleSelectSkin = () => {
                    if (!unlocked) {
                      setPhoneNotice('当前级别不够，快去努力学习将前者斩入马下吧')
                      return
                    }
                    selectSkin(skin.id)
                  }
                  return (
                    <div
                      key={skin.id}
                      className={`ios-card overflow-hidden rounded-[20px] p-3 transition-all ${
                        isActive ? 'ring-2 ring-[var(--ios-lime)]' : ''
                      }`}
                    >
                      {/* 皮肤迷你预览渐变条 + 动物/植物/星象矢量元素 + 对应成就徽章 */}
                      <div
                        style={{ background: skin.screenBg }}
                        className="relative mb-2.5 flex h-16 items-center justify-between overflow-hidden rounded-xl border border-white/15 px-3"
                      >
                        <SkinThemeMotif skinId={skin.id} variant="banner" />
                        <div className="relative z-10 flex items-center gap-2">
                          <AchievementBadgeSvg
                            tier={skin.tier}
                            skinId={skin.id}
                            size={48}
                          />
                        </div>
                        <span className="relative z-10 rounded-full bg-black/48 px-2.5 py-0.5 text-[10px] font-bold tracking-wide text-white backdrop-blur-sm">
                          {skin.stageLabel} · {skin.shortName}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-bold text-[var(--ios-ink)]">
                            {skin.tierName}
                          </p>
                          <p className="truncate text-[10.5px] text-[var(--ios-ink-3)]">
                            {skin.subtitle}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={handleSelectSkin}
                          className={`shrink-0 rounded-full px-3 py-1.5 text-[10.5px] font-bold transition-transform active:scale-95 ${
                            isActive
                              ? 'ios-lime-pill'
                              : unlocked
                                ? 'ios-orange-card'
                                : 'border border-[var(--ios-border)] bg-black/10 text-[var(--ios-ink-3)]'
                          }`}
                        >
                          {isActive
                            ? '使用中 ✓'
                            : unlocked
                              ? '换上皮肤'
                              : `需${skin.stageLabel}`}
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        ) : dockTab === 'inspection' && inspectionRole ? (
          /* ==================== Tab：巡店（仅公司督导 / 门店管理员可见） ==================== */
          <MobileInspectionPanel
            accessRole={inspectionRole}
            inspectorName={session?.displayName ?? '区域督导'}
            mode={mode}
            onNotice={(msg) => toast(msg, 'success')}
          />
        ) : (
          /* ==================== Tab 4：设置 ==================== */
          <div className="space-y-4 pt-1">
            <h2 className="text-[24px] font-bold tracking-tight text-[var(--ios-ink)]">
              学习设置
            </h2>

            <div className="ios-card flex items-center gap-3 rounded-[22px] p-4">
              <div className="ios-orange-card grid h-11 w-11 shrink-0 place-items-center rounded-full text-[15px] font-bold">
                {(session?.displayName ?? '学').slice(0, 1)}
              </div>
              <div className="min-w-0">
                <p className="truncate text-[14px] font-semibold text-[var(--ios-ink)]">
                  {learnerBadge ?? '授权学员'}
                </p>
                <p className="text-[11px] text-[var(--ios-ink-3)]">
                  {session?.username ? `账号：${session.username} · ` : ''}已开通学习权限
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={openPwdModal}
              className="ios-card flex w-full items-center justify-between rounded-[22px] px-4 py-3.5 text-left text-[12.5px] transition active:scale-[0.985]"
            >
              <div>
                <p className="font-semibold text-[var(--ios-ink)]">修改登录密码</p>
                <p className="mt-0.5 text-[10.5px] text-[var(--ios-ink-3)]">
                  默认密码为手机号后 4 位，可随时自定义
                </p>
              </div>
              <span className="shrink-0 font-semibold text-[var(--ios-accent-text)]">修改 &gt;</span>
            </button>

            <div className="ios-card divide-y divide-[var(--ios-border)] rounded-[22px] px-4">
              {[
                {
                  label: '视频自动连播下一节',
                  val: autoPlay ? '已开启' : '已关闭',
                  active: autoPlay,
                  toggle: () => setAutoPlay((v) => !v)
                },
                {
                  label: '仅 Wi-Fi 加载高清课件',
                  val: wifiOnly ? '已开启' : '已关闭',
                  active: wifiOnly,
                  toggle: () => setWifiOnly((v) => !v)
                },
                {
                  label: '新课件上线提醒',
                  val: notifyNew ? '已开启' : '已关闭',
                  active: notifyNew,
                  toggle: () => setNotifyNew((v) => !v)
                }
              ].map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={item.toggle}
                  className="flex w-full items-center justify-between py-3.5 text-left text-[12.5px]"
                >
                  <span className="text-[var(--ios-ink)]">{item.label}</span>
                  <span
                    className={`font-semibold ${
                      item.active ? 'text-[var(--ios-accent-text)]' : 'text-[var(--ios-ink-3)]'
                    }`}
                  >
                    {item.val} &gt;
                  </span>
                </button>
              ))}
            </div>

            {onExitToAdmin ? (
              <button
                type="button"
                onClick={onExitToAdmin}
                className="ios-card flex w-full items-center justify-between rounded-[22px] px-4 py-3.5 text-left text-[12.5px]"
              >
                <span className="text-[var(--ios-ink)]">返回管理后台</span>
                <span className="font-semibold text-[var(--ios-orange)]">切换 &gt;</span>
              </button>
            ) : null}

            {onLogout ? (
              <button
                type="button"
                onClick={onLogout}
                className="ios-card w-full rounded-[22px] py-3.5 text-center text-[13px] font-semibold text-rose-400 transition active:scale-[0.98]"
              >
                退出登录
              </button>
            ) : null}
          </div>
        )}
      </div>
      </div>

      {/* 综合学习分计分规则弹窗：手机预览模式下约束在手机屏内，全屏移动端下覆盖全视口 */}
      {scoreFormulaOpen ? (
        <div
          className={`${mode === 'responsive' ? 'fixed' : 'absolute'} inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm`}
          role="dialog"
          aria-modal="true"
          aria-label="综合学习分算法说明"
          onClick={() => setScoreFormulaOpen(false)}
        >
          <div
            className="w-full max-w-[320px] space-y-3 rounded-3xl border border-white/20 bg-[#14172b]/95 p-4 text-left text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-[14.5px] font-bold">综合学习分计分规则</p>
                <p className="mt-0.5 text-[11px] text-white/65">
                  三维度累积计分，无满分封顶，谁分高谁上榜
                </p>
              </div>
              <span className="shrink-0 whitespace-nowrap rounded-xl bg-[#d9ff3f]/15 px-2.5 py-1 text-[13.5px] font-bold tabular-nums text-[#d9ff3f]">
                {learnerRanking.score} 分
              </span>
            </div>

            <div className="space-y-2 rounded-2xl bg-white/6 p-3 text-[11.5px] leading-relaxed">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-white">1. 课程学习时长（不封顶）</p>
                  <p className="text-[10.5px] text-white/65">
                    累计有效学习每 10 秒 +2 分（每分钟 +12 分），学得越久积分越高。
                  </p>
                </div>
                <span className="shrink-0 font-bold tabular-nums text-[#d9ff3f]">
                  +{learnerRanking.durationScore} 分
                </span>
              </div>

              <div className="h-px bg-white/10" />

              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-white">2. 课程覆盖数（不封顶）</p>
                  <p className="text-[10.5px] text-white/65">
                    每学习 1 节不同课件/文档 +25 分（当前已学 {learnerRanking.startedCount} 节）。
                  </p>
                </div>
                <span className="shrink-0 font-bold tabular-nums text-[#d9ff3f]">
                  +{learnerRanking.coverageScore} 分
                </span>
              </div>

              <div className="h-px bg-white/10" />

              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-white">3. 学习打卡天数（不封顶）</p>
                  <p className="text-[10.5px] text-white/65">
                    每完成 1 天学习打卡 +30 分，坚持打卡越多得分越高（当前已打卡 {learnerRanking.checkedDaysCount} 天）。
                  </p>
                </div>
                <span className="shrink-0 font-bold tabular-nums text-[#d9ff3f]">
                  +{learnerRanking.streakScore} 分
                </span>
              </div>

              <div className="h-px bg-white/10" />

              <div>
                <p className="font-semibold text-white">双轨金字塔晋级机制</p>
                <p className="text-[10.5px] text-white/65">
                  全员默认「初入江湖」起步；前 6 阶（至武林新锐）按个人积分达标保底晋级；高阶 4 档按全国限量席位竞争：登峰造极 5 席、盖世英雄 10 席、威震一方 20 席、风云人物 30 席。
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setScoreFormulaOpen(false)}
              className="min-h-[44px] w-full rounded-2xl bg-[#d9ff3f] text-[13px] font-bold text-[#090b14] transition active:scale-[0.98]"
            >
              知道了
            </button>
          </div>
        </div>
      ) : null}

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
            className="w-full max-w-[320px] space-y-3 rounded-3xl border border-white/20 bg-[#14172b]/95 p-4 text-left text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-[14.5px] font-bold">修改登录密码</p>
                <p className="mt-0.5 text-[10.5px] text-white/65">
                  首次修改请输入默认密码（手机号后 4 位）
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
                <span className="text-[11px] text-white/75">当前密码</span>
                <input
                  type="password"
                  value={pwdCurrent}
                  onChange={(e) => setPwdCurrent(e.target.value)}
                  placeholder="首次修改请输入手机号后 4 位"
                  className="w-full rounded-xl border border-white/15 bg-white/10 px-3 py-2.5 text-[12.5px] text-white placeholder:text-white/40 focus:border-[#d9ff3f] focus:outline-none"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] text-white/75">新密码</span>
                <input
                  type="password"
                  value={pwdNext}
                  onChange={(e) => setPwdNext(e.target.value)}
                  placeholder="请输入 4～20 位新密码"
                  className="w-full rounded-xl border border-white/15 bg-white/10 px-3 py-2.5 text-[12.5px] text-white placeholder:text-white/40 focus:border-[#d9ff3f] focus:outline-none"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] text-white/75">确认新密码</span>
                <input
                  type="password"
                  value={pwdConfirm}
                  onChange={(e) => setPwdConfirm(e.target.value)}
                  placeholder="请再次输入新密码"
                  className="w-full rounded-xl border border-white/15 bg-white/10 px-3 py-2.5 text-[12.5px] text-white placeholder:text-white/40 focus:border-[#d9ff3f] focus:outline-none"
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
                className="min-h-[42px] flex-1 rounded-2xl bg-white/10 text-[12.5px] font-semibold text-white/85 transition active:scale-[0.98]"
              >
                取消
              </button>
              <button
                type="button"
                disabled={pwdSaving}
                onClick={() => void handleSaveMyPassword()}
                className="min-h-[42px] flex-1 rounded-2xl bg-[#d9ff3f] text-[12.5px] font-bold text-[#090b14] transition active:scale-[0.98] disabled:opacity-60"
              >
                {pwdSaving ? '保存中…' : '确认修改'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* 底部暗色烟熏毛玻璃霓虹波浪胶囊栏 */}
      <div
        className={`pointer-events-none inset-x-0 z-30 flex justify-center px-4 ${
          mode === 'responsive' ? 'fixed bottom-[calc(1rem+env(safe-area-inset-bottom,0px))]' : 'absolute bottom-4'
        }`}
      >
        <nav
          aria-label="底部主导航"
          className={`ios-neon-dock pointer-events-auto relative grid h-[60px] w-full items-center overflow-hidden rounded-full ${
            inspectionRole ? 'max-w-[356px] grid-cols-5' : 'max-w-[326px] grid-cols-4'
          }`}
        >
          {(() => {
            const dockTabs: Array<{
              key: DockTab
              icon: 'home' | 'shield' | 'book' | 'clipboard' | 'user'
              label: string
            }> = [
              { key: 'home', icon: 'home', label: '首页' },
              { key: 'exam', icon: 'shield', label: '考试' },
              { key: 'explore', icon: 'book', label: '探索' },
              ...(inspectionRole
                ? [{ key: 'inspection' as const, icon: 'clipboard' as const, label: '巡店' }]
                : []),
              { key: 'settings', icon: 'user', label: '我的' }
            ]
            const activeIndex = dockTabs.findIndex((t) => t.key === dockTab)
            const showIndicator = !openedCourse && activeIndex >= 0
            const shiftPct =
              ((Math.max(0, activeIndex) + 0.5) / dockTabs.length - 0.5) * 50
            return (
              <>
                <div
                  aria-hidden="true"
                  className="ios-neon-dock-wave-wrap pointer-events-none absolute inset-0 overflow-hidden rounded-full"
                  style={{ opacity: showIndicator ? 1 : 0 }}
                >
                  <div
                    className="ios-neon-dock-wave-track"
                    style={{ transform: `translate3d(${shiftPct}%, 0, 0)` }}
                  >
                    <svg
                      viewBox="0 0 800 60"
                      preserveAspectRatio="none"
                      className="block h-full w-full"
                    >
                      <defs>
                        <linearGradient id="iosNeonWaveFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="rgba(124, 252, 227, 0.24)" />
                          <stop offset="55%" stopColor="rgba(94, 234, 212, 0.10)" />
                          <stop offset="100%" stopColor="rgba(94, 234, 212, 0.02)" />
                        </linearGradient>
                        <filter id="iosNeonWaveGlow" x="-15%" y="-35%" width="130%" height="170%">
                          <feGaussianBlur stdDeviation="2.6" result="blur" />
                        </filter>
                      </defs>
                      <path
                        d="M 0 58.5 L 350 58.5 C 372 58.5, 372 7.5, 400 7.5 C 428 7.5, 428 58.5, 450 58.5 L 800 58.5 L 800 60 L 0 60 Z"
                        fill="url(#iosNeonWaveFill)"
                      />
                      <path
                        d="M 0 58.5 L 350 58.5 C 372 58.5, 372 7.5, 400 7.5 C 428 7.5, 428 58.5, 450 58.5 L 800 58.5"
                        fill="none"
                        stroke="#5EEAD4"
                        strokeWidth={4}
                        strokeLinecap="round"
                        vectorEffect="non-scaling-stroke"
                        filter="url(#iosNeonWaveGlow)"
                        opacity={0.78}
                      />
                      <path
                        d="M 0 58.5 L 350 58.5 C 372 58.5, 372 7.5, 400 7.5 C 428 7.5, 428 58.5, 450 58.5 L 800 58.5"
                        fill="none"
                        stroke="#7CFCE3"
                        strokeWidth={1.75}
                        strokeLinecap="round"
                        vectorEffect="non-scaling-stroke"
                      />
                    </svg>
                  </div>
                </div>
                {dockTabs.map((tab) => {
                  const active = !openedCourse && dockTab === tab.key
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      aria-label={tab.label}
                      title={tab.label}
                      onClick={() => {
                        setOpenedCourseId(null)
                        setAddCourseOpen(false)
                        setHistoryOpen(false)
                        setDockTab(tab.key)
                      }}
                      className={`relative z-10 flex h-full flex-col items-center justify-center pt-0.5 transition-colors duration-200 active:scale-95 ${
                        active
                          ? 'text-white'
                          : 'text-white/60 hover:text-white/90'
                      }`}
                    >
                      <Ico
                        name={tab.icon}
                        size={17}
                        strokeWidth={active ? 2.15 : 1.75}
                        className={`shrink-0 transition-transform duration-300 ${
                          active ? '-translate-y-px text-white' : ''
                        }`}
                      />
                      <span
                        aria-hidden="true"
                        className={`ios-neon-dock-dot mt-[2px] mb-[1px] ${
                          active ? 'scale-100 opacity-100' : 'scale-0 opacity-0'
                        }`}
                      />
                      <span
                        className={`text-[10px] leading-[1.1] tracking-wide transition-colors duration-200 ${
                          active ? 'font-semibold text-white' : 'font-medium text-white/65'
                        }`}
                      >
                        {tab.label}
                      </span>
                    </button>
                  )
                })}
              </>
            )
          })()}
        </nav>
      </div>

      {/* 全屏文档浏览浮层（桌面预览内使用 absolute，真实手机端通过 Portal 挂载到 body，避免被任何容器或刘海遮挡） */}
      {fullscreenDocItem
        ? (() => {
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
                  className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-white px-3.5 pb-2.5 pt-2.5 text-slate-900 shadow-[0_1px_4px_rgba(15,23,42,0.06)]"
                >
                  <button
                    type="button"
                    onClick={() => setFullscreenDocItem(null)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-full bg-slate-900 px-3.5 py-1.5 text-[13px] font-semibold text-white shadow-sm transition active:scale-95"
                  >
                    <Ico name="chevron-left" size={15} />
                    返回
                  </button>
                  <span className="min-w-0 flex-1 truncate text-center text-[13.5px] font-bold text-slate-900">
                    {fullscreenDocItem.name}
                  </span>
                  <span className="w-16 shrink-0" />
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
    <div
      style={{
        background: activeSkin.bezelBg,
        boxShadow: `0 0 0 1.5px ${activeSkin.bezelRing}, 0 28px 56px -14px rgba(4, 6, 18, 0.5)`
      }}
      className="ios-bezel mx-auto w-full max-w-[384px]"
    >
      {screenBody}
    </div>
  )
}
