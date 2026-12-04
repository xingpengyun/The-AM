import { useEffect, useMemo, useState } from 'react'
import Ico from '@/components/Ico'
import { resolveCourseMediaUrl } from '@/data/course-manage'
import { getSession } from '@/utils/auth'
import type { CourseCategory, CoursewareItem, CoursewareType } from '@/types/domain'

const TYPE_META: Record<CoursewareType, { label: string; icon: 'video' | 'file' | 'book' }> = {
  video: { label: '视频', icon: 'video' },
  pdf: { label: 'PDF', icon: 'file' },
  doc: { label: '文档', icon: 'book' }
}

type DockTab = 'home' | 'exam' | 'explore' | 'settings'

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
  onLogout,
  onExitToAdmin
}: MobileCoursePreviewProps) {
  const session = getSession()
  const watermarkText = `云阿蛮 · ${session?.displayName ?? '门店学员'} · ${todayDateLabel()}`

  const [dockTab, setDockTab] = useState<DockTab>('home')
  const [typeFilter, setTypeFilter] = useState<'all' | CoursewareType>('all')
  const [keyword, setKeyword] = useState('')
  const [openedCourseId, setOpenedCourseId] = useState<string | null>(null)
  const [openedAttachmentId, setOpenedAttachmentId] = useState<string | null>(null)
  const [simPlaying, setSimPlaying] = useState(false)
  const [simPage, setSimPage] = useState(1)

  /* 考试 Tab 状态 */
  const [examSegment, setExamSegment] = useState<'todo' | 'passed' | 'wrong'>('todo')
  const [selectedExamKey, setSelectedExamKey] = useState<string>('m1')
  const [quizAnswer, setQuizAnswer] = useState<number | null>(null)

  /* 设置 Tab 状态 */
  const [autoPlay, setAutoPlay] = useState(true)
  const [wifiOnly, setWifiOnly] = useState(true)
  const [notifyNew, setNotifyNew] = useState(true)

  /* 首页打卡日历 & 轮播 & 岗位详情状态 */
  const [calendarOpen, setCalendarOpen] = useState(false)
  const [checkedDays, setCheckedDays] = useState<number[]>([0, 1, 2, 4])
  const [carouselIdx, setCarouselIdx] = useState(0)
  const [openedCatId, setOpenedCatId] = useState<string | null>(null)
  const [activeFolderItemId, setActiveFolderItemId] = useState<string | null>(null)

  const catMap = useMemo(() => {
    const map = new Map<string, CourseCategory>()
    categories.forEach((c) => map.set(c.id, c))
    return map
  }, [categories])

  const carouselSlides = useMemo(
    () => (courses.length > 0 ? courses.slice(0, Math.min(5, courses.length)) : []),
    [courses]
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

  const openCourse = (course: CoursewareItem, attId?: string) => {
    setOpenedCourseId(course.id)
    setOpenedAttachmentId(attId ?? null)
    setSimPlaying(false)
    setSimPage(1)
  }

  const screenBody = (
    <div
      style={mode === 'responsive' ? { borderRadius: 0 } : undefined}
      className={`ios-preview-frame ios-screen relative flex flex-col overflow-hidden transition-all duration-300 ${
        mode === 'phone'
          ? 'h-[710px]'
          : 'min-h-[100dvh] w-full flex-1 rounded-none border-0'
      } ${justSynced ? 'ring-2 ring-[var(--ios-orange)] ring-offset-2 ring-offset-[var(--paper)]' : ''}`}
    >
      {/* iOS 状态栏 + 灵动岛 */}
      {mode === 'phone' ? (
        <div className="flex shrink-0 items-center justify-between px-6 pt-3 pb-1 text-[11px] font-semibold tracking-tight text-[var(--ios-ink)]">
          <span className="tabular-nums">7:18</span>
          <div className="h-[22px] w-[86px] rounded-full bg-black" aria-hidden="true" />
          <div className="flex items-center gap-1.5 text-[10px] font-bold">
            <span>5G</span>
            <span className="rounded-[4px] border border-current px-1 py-0.2 leading-none tabular-nums">
              88
            </span>
          </div>
        </div>
      ) : null}

      {/* 主滚动区域（底部留出透明 Dock 空间，内容可滚动到 Dock 背后呈现高透毛玻璃） */}
      <div
        className={`flex-1 overflow-y-auto no-scrollbar ${
          mode === 'responsive'
            ? 'mx-auto w-full max-w-[1160px] px-4 sm:px-6 pt-3 pb-28 space-y-4'
            : 'px-4 pt-2 pb-24 space-y-3.5'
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
                className="ios-card relative overflow-hidden rounded-[22px] bg-black select-none"
              >
                {openedMediaUrl ? (
                  <video
                    src={openedMediaUrl}
                    controls
                    controlsList="nodownload noplaybackrate"
                    disablePictureInPicture
                    playsInline
                    onContextMenu={(e) => e.preventDefault()}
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
            ) : activeMediaType === 'pdf' && openedMediaUrl ? (
              <div
                onContextMenu={(e) => e.preventDefault()}
                className="ios-card relative overflow-hidden rounded-[22px] select-none"
              >
                <iframe
                  src={`${openedMediaUrl}#toolbar=0&navpanes=0`}
                  title={activeMediaTitle}
                  className="h-[330px] w-full border-0"
                />
                <WatermarkOverlay text={watermarkText} lightSurface />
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
                    mediaUrl: resolveCourseMediaUrl({ id: att.id, mediaUrl: att.mediaUrl })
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
                          mediaUrl: resolveCourseMediaUrl({ id: att.id, mediaUrl: att.mediaUrl })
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

            const visibleItems = rawItems.filter(
              (item) => typeFilter === 'all' || item.type === typeFilter
            )
            const selectedItem =
              visibleItems.find((i) => i.id === activeFolderItemId) ?? visibleItems[0] ?? null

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

                {/* 上方：当前选中资料的视频播放器 / PDF 阅读区 */}
                {selectedItem ? (
                  <div className="space-y-2">
                    {selectedItem.type === 'video' ? (
                      <div
                        onContextMenu={(e) => e.preventDefault()}
                        className="ios-card relative overflow-hidden rounded-[20px] bg-black select-none"
                      >
                        {selectedItem.mediaUrl ? (
                          <video
                            key={selectedItem.id}
                            src={selectedItem.mediaUrl}
                            controls
                            controlsList="nodownload noplaybackrate"
                            disablePictureInPicture
                            playsInline
                            onContextMenu={(e) => e.preventDefault()}
                            className="aspect-video w-full object-contain"
                          />
                        ) : (
                          <div className="flex aspect-video flex-col items-center justify-center gap-2 text-white">
                            <button
                              type="button"
                              onClick={() => setSimPlaying((v) => !v)}
                              className="ios-orange-card relative z-20 grid h-11 w-11 place-items-center rounded-full transition-transform hover:scale-105 active:scale-95"
                            >
                              <Ico name={simPlaying ? 'pause' : 'play'} size={17} />
                            </button>
                            <span className="text-[11px] text-[var(--ios-ink-2)]">
                              {simPlaying ? '正在播放…' : selectedItem.durationOrPages}
                            </span>
                          </div>
                        )}
                        <WatermarkOverlay text={watermarkText} />
                      </div>
                    ) : selectedItem.type === 'pdf' && selectedItem.mediaUrl ? (
                      <div
                        onContextMenu={(e) => e.preventDefault()}
                        className="ios-card relative overflow-hidden rounded-[20px] select-none"
                      >
                        <iframe
                          key={selectedItem.id}
                          src={`${selectedItem.mediaUrl}#toolbar=0&navpanes=0`}
                          title={selectedItem.name}
                          className="h-[250px] w-full border-0"
                        />
                        <WatermarkOverlay text={watermarkText} lightSurface />
                      </div>
                    ) : (
                      <div
                        onContextMenu={(e) => e.preventDefault()}
                        className="ios-card relative overflow-hidden rounded-[20px] p-3.5 space-y-2 select-none"
                      >
                        <WatermarkOverlay text={watermarkText} />
                        <div className="relative z-20 flex items-center justify-between text-[11px] text-[var(--ios-ink-3)]">
                          <span>{TYPE_META[selectedItem.type].label}阅读</span>
                          <span>{simPage} / 6</span>
                        </div>
                        <p className="relative z-20 text-[12px] leading-relaxed text-[var(--ios-ink-2)]">
                          {selectedItem.course.summary}
                        </p>
                      </div>
                    )}

                    <div className="ios-card flex items-center justify-between gap-2 rounded-[16px] px-3.5 py-2.5">
                      <span className="truncate text-[12.5px] font-semibold text-[var(--ios-ink)]">
                        {selectedItem.name}
                      </span>
                      <span className="ios-lime-pill shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold">
                        {TYPE_META[selectedItem.type].label}
                      </span>
                    </div>
                  </div>
                ) : null}

                {/* 底下：格式筛选 + 相关资料列表（点击切换上方视频/PDF） */}
                <div className="ios-segment grid grid-cols-4 rounded-full p-1 text-[11px] font-semibold">
                  {(
                    [
                      { key: 'all', label: '全部' },
                      { key: 'video', label: '视频' },
                      { key: 'pdf', label: 'PDF' },
                      { key: 'doc', label: '文档' }
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.key}
                      type="button"
                      onClick={() => setTypeFilter(f.key)}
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
                  <div className="ios-card divide-y divide-[var(--ios-border)] rounded-[22px] px-3.5">
                    {visibleItems.map((item) => {
                      const isCurrent = selectedItem?.id === item.id
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setActiveFolderItemId(item.id)
                            setSimPlaying(false)
                            setSimPage(1)
                          }}
                          className="flex w-full items-center justify-between gap-2.5 py-3 text-left transition-opacity active:opacity-75"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span
                              className={`grid h-8 w-8 shrink-0 place-items-center rounded-xl ${
                                isCurrent
                                  ? 'ios-orange-card'
                                  : 'bg-white/8 text-[var(--ios-lime)]'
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
                              </p>
                            </div>
                          </div>
                          <span
                            className={`shrink-0 text-[11px] font-semibold ${
                              isCurrent ? 'text-[var(--ios-lime)]' : 'text-[var(--ios-ink-3)]'
                            }`}
                          >
                            {isCurrent ? '当前播放' : item.durationOrPages}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })()
        ) : dockTab === 'home' ? (
          /* ==================== Tab 1：首页（左打卡日历 + 右搜索 + 中间轮播 + 底下课程方块依次排开） ==================== */
          <>
            {/* 顶部：左边方块打卡日历 + 右边搜索 */}
            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setCalendarOpen((v) => !v)}
                aria-label="学习打卡日历"
                className={`relative grid h-10 w-10 shrink-0 place-items-center rounded-[13px] transition-all duration-200 active:scale-90 ${
                  calendarOpen ? 'ios-lime-pill' : 'ios-card text-[var(--ios-ink)]'
                }`}
              >
                <Ico name="calendar" size={17} />
                <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-[var(--ios-bg)] bg-[var(--ios-orange)]" />
              </button>

              <div className="ios-card flex h-10 flex-1 items-center gap-2 rounded-[14px] px-3.5">
                <Ico name="search" size={14} className="shrink-0 text-[var(--ios-ink-3)]" />
                <input
                  type="text"
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  placeholder="搜索课程或课件…"
                  className="w-full bg-transparent text-[12.5px] text-[var(--ios-ink)] outline-none placeholder:text-[var(--ios-ink-3)]"
                />
                {keyword ? (
                  <button
                    type="button"
                    onClick={() => setKeyword('')}
                    className="text-[12px] text-[var(--ios-ink-3)]"
                  >
                    ×
                  </button>
                ) : null}
              </div>
            </div>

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
                        ? 'bg-[var(--ios-lime-soft)] text-[var(--ios-lime)]'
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

            {/* 中间：精选课程轮播 */}
            {carouselSlides.length > 0 ? (
              (() => {
                const activeIdx = carouselIdx % carouselSlides.length
                const slide = carouselSlides[activeIdx]
                const catName = catMap.get(slide.categoryId)?.name ?? '门店课程'
                return (
                  <div className="ios-card relative overflow-hidden rounded-[22px] p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="rounded-full bg-[var(--ios-lime-soft)] px-2.5 py-0.5 text-[10px] font-bold text-[var(--ios-lime)]">
                        {catName} · {TYPE_META[slide.type].label}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            setCarouselIdx(
                              (i) => (i - 1 + carouselSlides.length) % carouselSlides.length
                            )
                          }
                          className="grid h-6 w-6 place-items-center rounded-full bg-white/8 text-[var(--ios-ink-2)] hover:text-white"
                          aria-label="上一张"
                        >
                          <Ico name="chevron-left" size={12} />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setCarouselIdx((i) => (i + 1) % carouselSlides.length)
                          }
                          className="grid h-6 w-6 place-items-center rounded-full bg-white/8 text-[var(--ios-ink-2)] hover:text-white"
                          aria-label="下一张"
                        >
                          <Ico name="chevron-right" size={12} />
                        </button>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => openCourse(slide)}
                      className="block w-full text-left"
                    >
                      <h3 className="line-clamp-1 text-[16px] font-bold text-[var(--ios-ink)]">
                        {slide.title}
                      </h3>
                      <p className="mt-1 line-clamp-2 text-[11.5px] leading-relaxed text-[var(--ios-ink-2)]">
                        {slide.summary}
                      </p>
                    </button>

                    <div className="flex items-center justify-between pt-0.5">
                      <div className="flex items-center gap-1.5">
                        {carouselSlides.map((s, idx) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => setCarouselIdx(idx)}
                            aria-label={`切换到第 ${idx + 1} 张`}
                            className={`h-1.5 rounded-full transition-all duration-300 ${
                              idx === activeIdx
                                ? 'w-5 bg-[var(--ios-orange)]'
                                : 'w-1.5 bg-white/25'
                            }`}
                          />
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => openCourse(slide)}
                        className="text-[11px] font-semibold text-[var(--ios-orange)]"
                      >
                        {slide.durationOrPages} · 立即学习 →
                      </button>
                    </div>
                  </div>
                )
              })()
            ) : null}

            {/* 底下：课件分类方块依次排开（有多少课件分类卡片就排多少，点开即看该分类下全部视频/PDF资料） */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between px-0.5">
                <span className="text-[11.5px] font-semibold text-[var(--ios-ink-2)]">
                  课件分类 ({courses.length})
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setTypeFilter('all')
                    setOpenedCatId('all')
                  }}
                  className="text-[11px] text-[var(--ios-ink-3)] hover:text-white"
                >
                  全部资料 →
                </button>
              </div>

              {(() => {
                const kw = keyword.trim().toLowerCase()
                const visibleCourseCards = kw
                  ? courses.filter(
                      (c) =>
                        c.title.toLowerCase().includes(kw) ||
                        (catMap.get(c.categoryId)?.name ?? '').toLowerCase().includes(kw) ||
                        c.summary.toLowerCase().includes(kw)
                    )
                  : courses

                if (visibleCourseCards.length === 0) {
                  return (
                    <div className="ios-card rounded-[22px] p-8 text-center text-[12px] text-[var(--ios-ink-3)]">
                      暂无匹配的课件分类
                    </div>
                  )
                }

                return (
                  <div
                    className={`grid gap-2.5 ${
                      mode === 'responsive' ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4' : 'grid-cols-2'
                    }`}
                  >
                    {visibleCourseCards.map((course, idx) => {
                      const catName = catMap.get(course.categoryId)?.name ?? '通用板块'
                      const fileCount =
                        course.attachments && course.attachments.length > 0
                          ? course.attachments.length
                          : course.fileSizeLabel === '待上传'
                            ? 0
                            : 1
                      const isOrange = Boolean(course.pinned) || idx === 0
                      return (
                        <button
                          key={course.id}
                          type="button"
                          onClick={() => {
                            setTypeFilter('all')
                            setOpenedCatId(course.id)
                          }}
                          className={`flex min-h-[124px] flex-col justify-between rounded-[22px] p-3.5 text-left transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] hover:-translate-y-0.5 active:scale-[0.97] ${
                            isOrange ? 'ios-orange-card' : 'ios-card'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span
                              className={`truncate text-[10px] font-semibold ${
                                isOrange ? 'opacity-80' : 'text-[var(--ios-ink-3)]'
                              }`}
                            >
                              {catName}
                            </span>
                            <span className={isOrange ? 'opacity-85' : 'text-[var(--ios-lime)]'}>
                              <Ico name={TYPE_META[course.type].icon} size={15} />
                            </span>
                          </div>

                          <div>
                            <div
                              className={`text-[24px] font-normal leading-none tracking-tight tabular-nums ${
                                isOrange ? '' : 'text-[var(--ios-ink)]'
                              }`}
                            >
                              {fileCount}
                              <span className="ml-0.5 text-[12px] opacity-70">份</span>
                            </div>
                            <p
                              className={`mt-1.5 line-clamp-2 text-[12px] font-semibold leading-snug ${
                                isOrange ? 'opacity-95' : 'text-[var(--ios-ink)]'
                              }`}
                            >
                              {course.title}
                            </p>
                          </div>
                        </button>
                      )
                    })}
                  </div>
                )
              })()}
            </div>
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
                        ? 'bg-[var(--ios-lime-soft)] text-[var(--ios-lime)]'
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
                { date: '食安合规 · S6', val: '96 分', color: 'text-[var(--ios-lime)]' },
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
          /* ==================== Tab 3：探索（预留空白页） ==================== */
          <div className="flex min-h-[460px] flex-col items-center justify-center pt-1 text-center">
            <div className="ios-card grid h-14 w-14 place-items-center rounded-2xl text-[var(--ios-ink-3)]">
              <Ico name="search" size={22} />
            </div>
            <h2 className="mt-4 text-[18px] font-bold text-[var(--ios-ink)]">探索</h2>
            <p className="mt-1 text-[12px] text-[var(--ios-ink-3)]">预留功能区</p>
          </div>
        ) : (
          /* ==================== Tab 4：设置 ==================== */
          <div className="space-y-4 pt-1">
            <h2 className="text-[24px] font-bold tracking-tight text-[var(--ios-ink)]">
              学习设置
            </h2>

            <div className="ios-card flex items-center gap-3 rounded-[22px] p-4">
              <div className="ios-orange-card grid h-11 w-11 shrink-0 place-items-center rounded-full text-[15px] font-bold">
                学
              </div>
              <div className="min-w-0">
                <p className="truncate text-[14px] font-semibold text-[var(--ios-ink)]">
                  {learnerBadge ?? '授权门店学员'}
                </p>
                <p className="text-[11px] text-[var(--ios-ink-3)]">仅限课程学习权限 · 已就绪</p>
              </div>
            </div>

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
                      item.active ? 'text-[var(--ios-lime)]' : 'text-[var(--ios-ink-3)]'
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

      {/* 底部高透悬浮导航栏（固定 4 项：首页 / 考试 / 探索 / 设置） */}
      <div
        className={`pointer-events-none inset-x-0 bottom-3.5 z-30 flex justify-center px-4 ${
          mode === 'responsive' ? 'fixed' : 'absolute'
        }`}
      >
        <nav
          aria-label="底部主导航"
          className="ios-dock pointer-events-auto grid w-full max-w-[340px] grid-cols-4 items-center rounded-[26px] p-1.5"
        >
          {(
            [
              { key: 'home', icon: 'home', label: '首页' },
              { key: 'exam', icon: 'clipboard', label: '考试' },
              { key: 'explore', icon: 'search', label: '探索' },
              { key: 'settings', icon: 'settings', label: '设置' }
            ] as const
          ).map((tab) => {
            const active = !openedCourse && dockTab === tab.key
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setOpenedCourseId(null)
                  setDockTab(tab.key)
                }}
                className={`flex flex-col items-center justify-center gap-0.5 rounded-[20px] py-1.5 transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] active:scale-90 ${
                  active
                    ? 'bg-white/12 text-[var(--ios-orange)]'
                    : 'text-[var(--ios-ink-2)] hover:text-[var(--ios-ink)]'
                }`}
              >
                <Ico name={tab.icon} size={16} />
                <span className="text-[10px] font-semibold leading-none">{tab.label}</span>
              </button>
            )
          })}
        </nav>
      </div>
    </div>
  )

  if (mode === 'responsive') {
    return screenBody
  }

  return <div className="ios-bezel mx-auto w-full max-w-[384px]">{screenBody}</div>
}
