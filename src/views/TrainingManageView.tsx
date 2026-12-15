import { useEffect, useMemo, useState, type DragEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import Ico from '@/components/Ico'
import MobileCoursePreview from '@/components/MobileCoursePreview'
import PdfPosterPickerModal, { type PdfDocOption } from '@/components/PdfPosterPickerModal'
import { Button } from '@/components/ui/button'
import {
  courseToneOrder,
  formatFileSizeLabel,
  getCourseMediaUploadStatus,
  registerSessionMediaUrl,
  removeSessionMediaUrl,
  resolveCourseMediaUrl,
  saveCourseManageLayout,
  useCourseManageStore,
  type MediaUploadProgress
} from '@/data/course-manage'
import { toast } from '@/lib/toast'
import { getSession, isExternalSession, logout } from '@/utils/auth'
import type { CourseAttachment, CourseCategory, CourseTone, CoursewareItem, CoursewareType } from '@/types/domain'

const TONE_PILL: Record<CourseTone, string> = {
  blue: 'bg-[var(--min-blue-soft)] text-[var(--min-blue-ink)]',
  mint: 'bg-[var(--min-mint-soft)] text-[var(--min-mint-ink)]',
  lavender: 'bg-[var(--min-lavender-soft)] text-[var(--min-lavender-ink)]',
  coral: 'bg-[var(--min-coral-soft)] text-[var(--min-coral-ink)]',
  lemon: 'bg-[var(--min-amber-soft)] text-[var(--min-amber-ink)]'
}

function renderCloudUploadBadge(progress: MediaUploadProgress | null, prefix: string) {
  if (!progress) return null
  if (progress.status === 'uploading') {
    const pctText = typeof progress.percent === 'number' ? ` ${progress.percent}%` : '…'
    return (
      <span className="shrink-0 animate-pulse rounded bg-[var(--min-blue-soft)] px-1.5 py-0.5 text-[9.5px] font-semibold text-[var(--min-blue-ink)]">
        {prefix}上传中{pctText}
      </span>
    )
  }
  if (progress.status === 'uploaded') {
    return (
      <span className="shrink-0 rounded bg-[var(--min-mint-soft)] px-1.5 py-0.5 text-[9.5px] font-semibold text-[var(--min-mint-ink)]">
        {prefix}已上传 ✓
      </span>
    )
  }
  return (
    <span
      title={progress.error || '上传失败'}
      className="shrink-0 rounded bg-[var(--min-coral-soft)] px-1.5 py-0.5 text-[9.5px] font-semibold text-[var(--min-coral-ink)]"
    >
      {prefix}上传失败{progress.error ? `（${progress.error}）` : ''}
    </span>
  )
}

const TYPE_LABEL: Record<CoursewareType, string> = {
  video: '视频',
  pdf: '文档',
  doc: '文档'
}

const STUDY_SECONDS_KEY = 'bonbon:course-study-seconds'
const ITEM_STUDY_SECONDS_KEY = 'bonbon:item-study-seconds'

function readStudySeconds(): number {
  try {
    const raw = window.localStorage.getItem(STUDY_SECONDS_KEY)
    const n = raw ? Number(raw) : 60
    return Number.isFinite(n) && n >= 10 ? Math.round(n) : 60
  } catch {
    return 60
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

function formatNow(): string {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

function buildCategoriesFromCourses(courses: CoursewareItem[]): CourseCategory[] {
  return courses.map((c) => ({
    id: c.categoryId || c.id,
    name: c.title,
    tone: c.tone
  }))
}

export default function TrainingManageView() {
  const navigate = useNavigate()
  const session = getSession()
  const isExternal = isExternalSession(session)

  const saved = useCourseManageStore()

  /* ---------------- 单层「课件分类」卡片草稿状态 ---------------- */
  const [draftCourses, setDraftCourses] = useState<CoursewareItem[]>(() => {
    /* 若之前在旧分类栏建过分类但还没生成卡片，自动合并保留为卡片 */
    const existingCatIds = new Set(saved.courses.map((c) => c.categoryId))
    const orphanCats = saved.categories.filter((cat) => !existingCatIds.has(cat.id))
    if (orphanCats.length === 0) return saved.courses
    const now = formatNow()
    const base = Date.now()
    const converted: CoursewareItem[] = orphanCats.map((cat, idx) => ({
      id: `cw-${base}-${idx}`,
      title: cat.name,
      categoryId: cat.id,
      type: 'video',
      fileName: '待上传课件',
      fileSizeLabel: '待上传',
      durationOrPages: '10:00',
      summary: `${cat.name}相关学习资料与视频。`,
      tone: cat.tone,
      pinned: saved.courses.length === 0 && idx === 0,
      updatedAt: now
    }))
    return [...saved.courses, ...converted]
  })
  const [dirty, setDirty] = useState(() => {
    const existingCatIds = new Set(saved.courses.map((c) => c.categoryId))
    return saved.categories.some((cat) => !existingCatIds.has(cat.id))
  })
  const [justSynced, setJustSynced] = useState(false)

  /* 预览模式：手机框 / 自适应宽屏 */
  const [previewMode, setPreviewMode] = useState<'phone' | 'responsive'>('phone')

  /* 右侧课程设置交互状态 */
  const [expandedId, setExpandedId] = useState<string | null>(saved.courses[0]?.id ?? null)
  const [posterPickerCourseId, setPosterPickerCourseId] = useState<string | null>(null)
  const [studySeconds, setStudySeconds] = useState<number>(readStudySeconds)
  const [itemStudySecondsMap, setItemStudySecondsMap] = useState<Record<string, number>>(
    readItemStudySecondsMap
  )
  const [studyTimeOpen, setStudyTimeOpen] = useState(false)

  const updateStudySeconds = (next: number) => {
    const clamped = Math.max(10, Math.min(3600, Math.round(next)))
    setStudySeconds(clamped)
    try {
      window.localStorage.setItem(STUDY_SECONDS_KEY, String(clamped))
    } catch {
      /* 忽略 */
    }
  }

  const updateItemStudySeconds = (itemId: string, next: number | null) => {
    setItemStudySecondsMap((prev) => {
      const updated = { ...prev }
      if (next === null) {
        delete updated[itemId]
      } else {
        updated[itemId] = Math.max(10, Math.min(3600, Math.round(next)))
      }
      try {
        window.localStorage.setItem(ITEM_STUDY_SECONDS_KEY, JSON.stringify(updated))
      } catch {
        /* 忽略 */
      }
      return updated
    })
  }

  /* 弹性卡片拖拽排序状态 */
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const [dragOverId, setDragOverId] = useState<string | null>(null)

  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 767px)').matches : false
  )

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)')
    const onChange = () => setIsMobileViewport(mq.matches)
    onChange()
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  useEffect(() => {
    if (!dirty) {
      setDraftCourses(saved.courses)
    }
  }, [saved, dirty])

  const draftCategories = useMemo(
    () => buildCategoriesFromCourses(draftCourses),
    [draftCourses]
  )

  /* ---------------- 外部员工，或移动端访问时：所有人统一呈现 100% 全屏移动端学习界面 ---------------- */
  if (isExternal || isMobileViewport) {
    const badge = isExternal
      ? `${session?.storeName ?? '授权门店'} · ${session?.displayName ?? '门店学员'}（${session?.externalRole ?? '门店员工'}）`
      : `${session?.displayName ?? '管理员'} · 门店学习中心`
    const mobileCourses = saved.courses.length > 0 ? saved.courses : draftCourses
    const mobileCategories = saved.courses.length > 0 ? saved.categories : draftCategories
    return (
      <div className="flex min-h-[100dvh] w-full flex-col">
        <MobileCoursePreview
          categories={mobileCategories}
          courses={mobileCourses}
          mode="responsive"
          learnerBadge={badge}
          onExitToAdmin={!isExternal ? () => navigate('/home') : undefined}
          onLogout={() => {
            logout()
            toast('已退出登录', 'info')
            navigate('/login', { replace: true })
          }}
        />
      </div>
    )
  }

  /* ---------------- 内部管理员：单层「课件分类」卡片 + 资料上传 ---------------- */

  function handleSaveAndSync(): void {
    saveCourseManageLayout(buildCategoriesFromCourses(draftCourses), draftCourses)
    setDirty(false)
    setJustSynced(true)
    window.setTimeout(() => setJustSynced(false), 900)
    toast('已保存并同步左侧移动端预览', 'success')
  }

  function handleDiscardDraft(): void {
    setDraftCourses(saved.courses)
    setDirty(false)
    toast('已还原为上次保存的布局', 'info')
  }

  function handleAddCategoryCard(): void {
    const baseTitle = '新课件分类'
    let idx = 1
    let title = baseTitle
    while (draftCourses.some((c) => c.title === title)) {
      idx += 1
      title = `${baseTitle} ${idx}`
    }
    const id = `cw-${Date.now()}`
    const created: CoursewareItem = {
      id,
      title,
      categoryId: `cat-${Date.now()}`,
      type: 'video',
      fileName: '待上传课件',
      fileSizeLabel: '待上传',
      durationOrPages: '10:00',
      summary: `${title}相关学习资料与视频。`,
      tone: courseToneOrder[draftCourses.length % courseToneOrder.length],
      pinned: draftCourses.length === 0,
      updatedAt: formatNow()
    }
    const nextCourses = [created, ...draftCourses]
    setDraftCourses(nextCourses)
    saveCourseManageLayout(buildCategoriesFromCourses(nextCourses), nextCourses)
    setDirty(false)
    setExpandedId(id)
    toast(`已新建「${title}」，可在卡片内直接修改名称与简介`, 'success')
  }

  function handleAddAttachments(
    courseId: string,
    files: FileList | null,
    uploadKind: 'video' | 'file'
  ): void {
    if (!files || files.length === 0) return
    const added: CourseAttachment[] = Array.from(files).map((file, idx) => {
      const attId = `att-${Date.now()}-${idx}`
      const type: CoursewareType =
        uploadKind === 'video'
          ? 'video'
          : file.name.toLowerCase().endsWith('.pdf')
            ? 'pdf'
            : 'doc'
      const objectUrl = URL.createObjectURL(file)
      registerSessionMediaUrl(attId, objectUrl, file)
      return {
        id: attId,
        name: file.name.replace(/\.[^.]+$/, '') || file.name,
        type,
        sizeLabel: formatFileSizeLabel(file.size),
        durationOrPages: type === 'video' ? '10:00' : '12 页',
        mediaUrl: objectUrl
      }
    })
    const nextCourses = draftCourses.map((c) => {
      if (c.id !== courseId) return c
      const nextAttachments = [...(c.attachments ?? []), ...added]
      const first = nextAttachments[0]
      return {
        ...c,
        type: first?.type ?? c.type,
        attachments: nextAttachments,
        fileName: c.fileSizeLabel === '待上传' && first ? first.name : c.fileName,
        fileSizeLabel:
          c.fileSizeLabel === '待上传' && first ? first.sizeLabel : c.fileSizeLabel,
        mediaUrl: c.mediaUrl ?? first?.mediaUrl,
        updatedAt: formatNow()
      }
    })
    setDraftCourses(nextCourses)
    saveCourseManageLayout(buildCategoriesFromCourses(nextCourses), nextCourses)
    setDirty(false)
    setJustSynced(true)
    window.setTimeout(() => setJustSynced(false), 900)
    toast(`已添加 ${added.length} 份学习资料，正在上传至云端…`, 'info')
  }

  function handleRemoveAttachment(courseId: string, attId: string): void {
    removeSessionMediaUrl(attId)
    removeSessionMediaUrl(`${attId}-video`)
    const nextCourses = draftCourses.map((c) => {
      if (c.id !== courseId) return c
      const nextAttachments = (c.attachments ?? []).filter((a) => a.id !== attId)
      return {
        ...c,
        attachments: nextAttachments,
        fileSizeLabel: nextAttachments.length === 0 ? '待上传' : c.fileSizeLabel,
        updatedAt: formatNow()
      }
    })
    setDraftCourses(nextCourses)
    saveCourseManageLayout(buildCategoriesFromCourses(nextCourses), nextCourses)
    setDirty(false)
  }

  function handleReplaceAttachment(
    courseId: string,
    attId: string,
    files: FileList | null,
    uploadKind: 'video' | 'file'
  ): void {
    const file = files?.[0]
    if (!file) return
    const type: CoursewareType =
      uploadKind === 'video'
        ? 'video'
        : file.name.toLowerCase().endsWith('.pdf')
          ? 'pdf'
          : 'doc'
    const objectUrl = URL.createObjectURL(file)
    registerSessionMediaUrl(attId, objectUrl, file)
    const nextName = file.name.replace(/\.[^.]+$/, '') || file.name
    const nextSize = formatFileSizeLabel(file.size)
    const nextCourses = draftCourses.map((c) => {
      if (c.id !== courseId) return c
      const nextAttachments = (c.attachments ?? []).map((att) =>
        att.id === attId
          ? {
              ...att,
              name: nextName,
              type,
              sizeLabel: nextSize,
              mediaUrl: objectUrl
            }
          : att
      )
      return {
        ...c,
        attachments: nextAttachments,
        updatedAt: formatNow()
      }
    })
    setDraftCourses(nextCourses)
    saveCourseManageLayout(buildCategoriesFromCourses(nextCourses), nextCourses)
    setDirty(false)
    setJustSynced(true)
    window.setTimeout(() => setJustSynced(false), 900)
    toast(`已原地替换${uploadKind === 'video' ? '视频' : '文档'}「${nextName}」，正在上传至云端…`, 'info')
  }

  function handleMoveAttachment(courseId: string, attIndex: number, direction: -1 | 1): void {
    const nextCourses = draftCourses.map((c) => {
      if (c.id !== courseId) return c
      const list = [...(c.attachments ?? [])]
      const targetIndex = attIndex + direction
      if (targetIndex < 0 || targetIndex >= list.length) return c
      const [moved] = list.splice(attIndex, 1)
      list.splice(targetIndex, 0, moved)
      return {
        ...c,
        attachments: list,
        updatedAt: formatNow()
      }
    })
    setDraftCourses(nextCourses)
    saveCourseManageLayout(buildCategoriesFromCourses(nextCourses), nextCourses)
    setDirty(false)
    setJustSynced(true)
    window.setTimeout(() => setJustSynced(false), 900)
  }

  function handleBindVideo(courseId: string, attId: string, files: FileList | null): void {
    const file = files?.[0]
    if (!file) return
    const objectUrl = URL.createObjectURL(file)
    registerSessionMediaUrl(`${attId}-video`, objectUrl, file)
    const videoName = file.name.replace(/\.[^.]+$/, '') || file.name
    const videoSizeLabel = formatFileSizeLabel(file.size)
    const nextCourses = draftCourses.map((c) => {
      if (c.id !== courseId) return c
      return {
        ...c,
        attachments: (c.attachments ?? []).map((att) =>
          att.id === attId
            ? {
                ...att,
                videoName,
                videoUrl: objectUrl,
                videoSizeLabel,
                videoDuration: '10:00'
              }
            : att
        ),
        updatedAt: formatNow()
      }
    })
    setDraftCourses(nextCourses)
    saveCourseManageLayout(buildCategoriesFromCourses(nextCourses), nextCourses)
    setDirty(false)
    setJustSynced(true)
    window.setTimeout(() => setJustSynced(false), 900)
    toast(`已选择视频「${videoName}」，正在上传至云端…`, 'info')
  }

  function handleUnbindVideo(courseId: string, attId: string): void {
    removeSessionMediaUrl(`${attId}-video`)
    const nextCourses = draftCourses.map((c) => {
      if (c.id !== courseId) return c
      return {
        ...c,
        attachments: (c.attachments ?? []).map((att) =>
          att.id === attId
            ? {
                ...att,
                videoName: undefined,
                videoUrl: undefined,
                videoSizeLabel: undefined,
                videoDuration: undefined
              }
            : att
        ),
        updatedAt: formatNow()
      }
    })
    setDraftCourses(nextCourses)
    saveCourseManageLayout(buildCategoriesFromCourses(nextCourses), nextCourses)
    setDirty(false)
    toast('已解除视频绑定', 'info')
  }

  function handleUploadPosterFile(courseId: string, file: File): void {
    const objectUrl = URL.createObjectURL(file)
    registerSessionMediaUrl(`${courseId}-poster`, objectUrl, file)
    const nextCourses = draftCourses.map((item) =>
      item.id === courseId ? { ...item, posterUrl: objectUrl, updatedAt: formatNow() } : item
    )
    setDraftCourses(nextCourses)
    saveCourseManageLayout(buildCategoriesFromCourses(nextCourses), nextCourses)
    setDirty(false)
    setJustSynced(true)
    window.setTimeout(() => setJustSynced(false), 900)
    toast('已选择主题海报，正在上传至云端…', 'info')
  }

  function handleUploadPoster(courseId: string, files: FileList | null): void {
    const file = files?.[0]
    if (!file) return
    handleUploadPosterFile(courseId, file)
  }

  function getCoursePdfDocs(course: CoursewareItem): PdfDocOption[] {
    const docs: PdfDocOption[] = []
    for (const att of course.attachments ?? []) {
      const url = resolveCourseMediaUrl({ id: att.id, mediaUrl: att.mediaUrl })
      if (url && (att.type === 'pdf' || /\.pdf(?:$|\?|#)/i.test(url))) {
        docs.push({ id: att.id, name: att.name, url })
      }
    }
    if (docs.length === 0) {
      const url = resolveCourseMediaUrl(course)
      if (url && (course.type === 'pdf' || /\.pdf(?:$|\?|#)/i.test(url))) {
        docs.push({ id: course.id, name: course.fileName || course.title, url })
      }
    }
    return docs
  }

  function handleRemovePoster(courseId: string): void {
    removeSessionMediaUrl(`${courseId}-poster`)
    updateCourse(courseId, { posterUrl: undefined })
    toast('已移除主题海报', 'info')
  }

  function updateCourse(courseId: string, patch: Partial<CoursewareItem>): void {
    setDraftCourses((prev) =>
      prev.map((item) => (item.id === courseId ? { ...item, ...patch, updatedAt: formatNow() } : item))
    )
    setDirty(true)
  }

  function deleteCourse(courseId: string): void {
    setDraftCourses((prev) => prev.filter((item) => item.id !== courseId))
    if (expandedId === courseId) setExpandedId(null)
    setDirty(true)
    toast('已移除该课件分类', 'info')
  }

  function handleCardDragStart(e: DragEvent<HTMLDivElement>, id: string): void {
    setDraggingId(id)
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', id)
  }

  function handleCardDragOver(e: DragEvent<HTMLDivElement>, targetId: string): void {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    if (dragOverId !== targetId) setDragOverId(targetId)
  }

  function handleCardDrop(e: DragEvent<HTMLDivElement>, targetId: string): void {
    e.preventDefault()
    const sourceId = draggingId || e.dataTransfer.getData('text/plain')
    setDraggingId(null)
    setDragOverId(null)
    if (!sourceId || sourceId === targetId) return

    setDraftCourses((prev) => {
      const fromIndex = prev.findIndex((c) => c.id === sourceId)
      const toIndex = prev.findIndex((c) => c.id === targetId)
      if (fromIndex < 0 || toIndex < 0) return prev
      const next = [...prev]
      const [moved] = next.splice(fromIndex, 1)
      next.splice(toIndex, 0, moved)
      return next
    })
    setDirty(true)
  }

  function handleCardDragEnd(): void {
    setDraggingId(null)
    setDragOverId(null)
  }

  return (
    <div className="space-y-5">
      {/* 页头 */}
      <header className="flex flex-col items-start gap-3 px-1 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between sm:gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-[28px] font-bold tracking-[-0.03em] text-[var(--min-ink)]">
              培训管理
            </h1>
            {dirty ? (
              <span className="rounded-full bg-[var(--min-amber-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--min-amber-ink)]">
                有未保存修改
              </span>
            ) : (
              <span className="rounded-full bg-[var(--min-mint-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--min-mint-ink)]">
                预览已同步 · {saved.lastSavedAt}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="min-pill-btn inline-flex items-center gap-1.5"
            onClick={() => navigate('/training')}
          >
            <Ico name="users" size={13} />
            前往加盟商管理开通权限
          </button>
          {dirty ? (
            <Button variant="outline" size="sm" onClick={handleDiscardDraft}>
              还原
            </Button>
          ) : null}
          <Button size="sm" onClick={handleSaveAndSync}>
            <Ico name="check" size={14} />
            保存并同步预览
          </Button>
        </div>
      </header>

      {/* 双栏主工作区：左课程预览 + 右课程设置 */}
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
        {/* ==================== 左侧：课程预览 ==================== */}
        <section className="min-frosted-card p-5 xl:sticky xl:top-4 xl:col-span-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[15.5px] font-bold text-[var(--min-ink)]">课程预览</h2>
            </div>

            <div className="inline-flex items-center gap-1 rounded-[8px] border border-[var(--min-frosted-border)] bg-[var(--min-frosted)] p-1">
              <button
                type="button"
                onClick={() => setPreviewMode('phone')}
                className={`inline-flex items-center gap-1 rounded-[6px] px-2.5 py-1 text-[11px] font-semibold transition-all ${
                  previewMode === 'phone'
                    ? 'bg-[var(--min-black)] text-[var(--min-black-ink)]'
                    : 'text-[var(--min-ink-2)] hover:text-[var(--min-ink)]'
                }`}
              >
                <Ico name="smartphone" size={12} />
                手机预览
              </button>
              <button
                type="button"
                onClick={() => setPreviewMode('responsive')}
                className={`inline-flex items-center gap-1 rounded-[6px] px-2.5 py-1 text-[11px] font-semibold transition-all ${
                  previewMode === 'responsive'
                    ? 'bg-[var(--min-black)] text-[var(--min-black-ink)]'
                    : 'text-[var(--min-ink-2)] hover:text-[var(--min-ink)]'
                }`}
              >
                <Ico name="grid" size={12} />
                自适应铺满
              </button>
            </div>
          </div>

          <MobileCoursePreview
            categories={draftCategories}
            courses={draftCourses}
            mode={previewMode}
            justSynced={justSynced}
            studySeconds={studySeconds}
            itemStudySecondsMap={itemStudySecondsMap}
          />
        </section>

        {/* ==================== 右侧：课程设置（直接在卡片内修改名称、简介与上传绑定） ==================== */}
        <section className="min-frosted-card space-y-4 p-5 sm:p-6 xl:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[15.5px] font-bold text-[var(--min-ink)]">课程设置</h2>
              <span className="rounded-full bg-[var(--min-blue-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--min-blue-ink)]">
                共 {draftCourses.length} 个课件分类
              </span>
              <button
                type="button"
                onClick={() => setStudyTimeOpen((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  studyTimeOpen
                    ? 'bg-[var(--min-black)] text-[var(--min-black-ink)]'
                    : 'bg-[var(--min-pod)] text-[var(--min-ink-2)] hover:text-[var(--min-ink)]'
                }`}
                title="设置纯文件课程达到 100% 进度所需的学习时长"
              >
                <Ico name="history" size={12} />
                学习时长：{studySeconds >= 60 && studySeconds % 60 === 0 ? `${studySeconds / 60} 分钟` : `${studySeconds} 秒`}
              </button>
            </div>
            <Button type="button" size="sm" onClick={handleAddCategoryCard}>
              <Ico name="plus" size={13} />
              新建课件分类
            </Button>
          </div>

          {studyTimeOpen ? (
            <div className="min-pod space-y-3 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <p className="text-[12px] font-semibold text-[var(--min-ink)]">
                    默认学习达标时长设置
                  </p>
                  <p className="text-[11px] text-[var(--min-ink-3)]">
                    仅在打开文件或播放视频时计时，关闭/暂停即停止；未单独设置时默认使用此时长
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { label: '30 秒', val: 30 },
                    { label: '1 分钟', val: 60 },
                    { label: '3 分钟', val: 180 },
                    { label: '5 分钟', val: 300 }
                  ].map((opt) => (
                    <button
                      key={opt.val}
                      type="button"
                      onClick={() => updateStudySeconds(opt.val)}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                        studySeconds === opt.val
                          ? 'bg-[var(--min-black)] text-[var(--min-black-ink)]'
                          : 'bg-[var(--min-flow-surface,var(--surface))] text-[var(--min-ink-2)] hover:text-[var(--min-ink)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                  <div className="flex items-center gap-1 pl-1">
                    <input
                      type="number"
                      min={10}
                      max={3600}
                      value={studySeconds}
                      onChange={(e) => {
                        const v = Number(e.target.value)
                        if (Number.isFinite(v) && v >= 10) updateStudySeconds(v)
                      }}
                      className="w-16 rounded-lg border border-[var(--line-soft)] bg-[var(--min-flow-surface,var(--surface))] px-2 py-1 text-center text-[11.5px] font-semibold tabular-nums text-[var(--min-ink)] outline-none focus:border-[var(--min-blue)]"
                    />
                    <span className="text-[11px] text-[var(--min-ink-3)]">秒</span>
                  </div>
                </div>
              </div>

              {(() => {
                const configurableItems = draftCourses.flatMap((c) => {
                  if (c.attachments && c.attachments.length > 0) {
                    return c.attachments.map((att) => ({
                      id: att.id,
                      courseTitle: c.title,
                      name: att.videoName ? `${att.name} · ${att.videoName}` : att.name,
                      isVideo: Boolean(att.videoName || att.videoUrl || att.type === 'video')
                    }))
                  }
                  if (c.fileSizeLabel !== '待上传') {
                    return [
                      {
                        id: c.id,
                        courseTitle: c.title,
                        name: c.title,
                        isVideo: c.type === 'video'
                      }
                    ]
                  }
                  return []
                })
                if (configurableItems.length === 0) return null
                return (
                  <div className="border-t border-[var(--line-soft)] pt-3 space-y-2">
                    <p className="text-[11.5px] font-semibold text-[var(--min-ink)]">
                      每一个视频 / 课件单独达标时长（秒）
                    </p>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {configurableItems.map((item) => {
                        const customSec = itemStudySecondsMap[item.id]
                        return (
                          <div
                            key={item.id}
                            className="flex items-center justify-between gap-2 rounded-xl border border-[var(--line-soft)] bg-[var(--min-flow-surface,var(--surface))] px-2.5 py-2"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className={`shrink-0 rounded px-1.5 py-0.5 text-[9.5px] font-bold ${
                                    item.isVideo
                                      ? 'bg-[var(--min-blue-soft)] text-[var(--min-blue-ink)]'
                                      : 'bg-[var(--min-pod)] text-[var(--min-ink-2)]'
                                  }`}
                                >
                                  {item.isVideo ? '视频' : '文件'}
                                </span>
                                <span className="truncate text-[11.5px] font-medium text-[var(--min-ink)]">
                                  {item.name}
                                </span>
                              </div>
                              <p className="mt-0.5 truncate text-[10px] text-[var(--min-ink-3)]">
                                {item.courseTitle}
                              </p>
                            </div>
                            <div className="flex shrink-0 items-center gap-1">
                              <input
                                type="number"
                                min={10}
                                max={3600}
                                placeholder={String(studySeconds)}
                                value={customSec ?? ''}
                                onChange={(e) => {
                                  const raw = e.target.value.trim()
                                  if (!raw) {
                                    updateItemStudySeconds(item.id, null)
                                    return
                                  }
                                  const v = Number(raw)
                                  if (Number.isFinite(v) && v >= 10) {
                                    updateItemStudySeconds(item.id, v)
                                  }
                                }}
                                className="w-14 rounded-lg border border-[var(--line-soft)] bg-[var(--surface)] px-1.5 py-1 text-center text-[11px] font-semibold tabular-nums text-[var(--min-ink)] outline-none focus:border-[var(--min-blue)]"
                              />
                              <span className="text-[10.5px] text-[var(--min-ink-3)]">秒</span>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )
              })()}
            </div>
          ) : null}

          {/* 弹性可拖拽「课件分类」卡片列表 */}
          <div className="space-y-3">
            {draftCourses.length === 0 ? (
              <div className="min-pod p-8 text-center text-[12.5px] text-[var(--min-ink-3)]">
                暂无课件分类，请点击右上角「+ 新建课件分类」
              </div>
            ) : (
              draftCourses.map((course) => {
                const isExpanded = expandedId === course.id
                const isDragging = draggingId === course.id
                const isDragOver = dragOverId === course.id && draggingId !== course.id
                const toneClass = TONE_PILL[course.tone]
                const fileCount =
                  course.attachments && course.attachments.length > 0
                    ? course.attachments.length
                    : course.fileSizeLabel === '待上传'
                      ? 0
                      : 1

                return (
                  <div
                    key={course.id}
                    draggable
                    onDragStart={(e) => handleCardDragStart(e, course.id)}
                    onDragOver={(e) => handleCardDragOver(e, course.id)}
                    onDrop={(e) => handleCardDrop(e, course.id)}
                    onDragEnd={handleCardDragEnd}
                    className={`rounded-2xl border bg-[var(--min-flow-surface,var(--surface))] p-4 transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${
                      isDragging
                        ? 'scale-[1.02] border-[var(--min-blue)] opacity-60 shadow-lg'
                        : isDragOver
                          ? '-translate-y-1 border-[var(--min-blue)] ring-2 ring-[var(--min-blue)]/25 shadow-md'
                          : isExpanded
                            ? 'relative z-10 border-[var(--min-blue)]/70 ring-2 ring-[var(--min-blue)]/35 shadow-[0_14px_36px_-12px_rgba(37,99,235,0.24),0_4px_14px_-4px_rgba(15,23,42,0.08)]'
                            : expandedId
                              ? 'border-[var(--line-soft)] opacity-75 hover:-translate-y-0.5 hover:opacity-100 hover:shadow-sm'
                              : 'border-[var(--line-soft)] hover:-translate-y-0.5 hover:shadow-sm'
                    }`}
                  >
                    {/* 卡片头部摘要行 */}
                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                      <div className="flex min-w-0 flex-1 items-center gap-2.5">
                        <div className="flex shrink-0 items-center gap-0.5">
                          <span
                            className="hidden h-8 w-6 cursor-grab place-items-center rounded-lg text-[var(--min-ink-3)] hover:bg-[var(--min-pod)] hover:text-[var(--min-ink)] active:cursor-grabbing lg:grid"
                            title="按住拖动排序"
                          >
                            <Ico name="grip" size={14} />
                          </span>
                          <button
                            type="button"
                            aria-label="上移一位"
                            title="上移一位"
                            disabled={draftCourses[0]?.id === course.id}
                            onClick={() => {
                              const idx = draftCourses.findIndex((c) => c.id === course.id)
                              if (idx <= 0) return
                              const next = [...draftCourses]
                              const [item] = next.splice(idx, 1)
                              next.splice(idx - 1, 0, item)
                              setDraftCourses(next)
                              setDirty(true)
                            }}
                            className="grid h-8 w-7 place-items-center rounded-lg text-[12px] font-bold text-[var(--min-ink-2)] transition hover:bg-[var(--min-pod)] disabled:opacity-30"
                          >
                            ↑
                          </button>
                          <button
                            type="button"
                            aria-label="下移一位"
                            title="下移一位"
                            disabled={draftCourses[draftCourses.length - 1]?.id === course.id}
                            onClick={() => {
                              const idx = draftCourses.findIndex((c) => c.id === course.id)
                              if (idx < 0 || idx >= draftCourses.length - 1) return
                              const next = [...draftCourses]
                              const [item] = next.splice(idx, 1)
                              next.splice(idx + 1, 0, item)
                              setDraftCourses(next)
                              setDirty(true)
                            }}
                            className="grid h-8 w-7 place-items-center rounded-lg text-[12px] font-bold text-[var(--min-ink-2)] transition hover:bg-[var(--min-pod)] disabled:opacity-30"
                          >
                            ↓
                          </button>
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {isExpanded ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--min-blue)] px-2 py-0.5 text-[10px] font-semibold text-white">
                                <span className="h-1.5 w-1.5 rounded-full bg-white" />
                                正在编辑
                              </span>
                            ) : null}
                            <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${toneClass}`}>
                              {fileCount} 份资料
                            </span>
                            {course.pinned ? (
                              <span className="rounded-full bg-[var(--min-amber-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--min-amber-ink)]">
                                置顶
                              </span>
                            ) : null}
                            {fileCount === 0 ? (
                              <span className="rounded-full bg-[var(--min-coral-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--min-coral-ink)]">
                                待上传文件
                              </span>
                            ) : null}
                          </div>
                          <h3 className="mt-1 truncate text-[13.5px] font-bold text-[var(--min-ink)]">
                            {course.title}
                          </h3>
                        </div>
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setExpandedId(isExpanded ? null : course.id)}
                          className={`rounded-lg px-2.5 py-1 text-[11.5px] font-semibold transition-all active:scale-95 ${
                            isExpanded
                              ? 'bg-[var(--min-blue)] text-white shadow-sm hover:opacity-90'
                              : 'bg-[var(--min-pod)] text-[var(--min-ink)] hover:bg-[var(--min-blue-soft)] hover:text-[var(--min-blue-ink)]'
                          }`}
                        >
                          {isExpanded ? '收起' : '上传与编辑'}
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteCourse(course.id)}
                          title="删除分类"
                          className="grid h-7 w-7 place-items-center rounded-lg text-[var(--min-ink-3)] transition-colors hover:bg-[var(--min-coral-soft)] hover:text-[var(--min-coral-ink)]"
                        >
                          <Ico name="trash" size={13} />
                        </button>
                      </div>
                    </div>

                    {/* 弹性展开编辑区 */}
                    <div
                      className={`grid transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${
                        isExpanded ? 'mt-3.5 grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                      }`}
                    >
                      <div className="overflow-hidden">
                        <div className="space-y-3 rounded-xl border border-[var(--line-soft)] bg-[var(--min-pod)] p-3.5">
                          <div className="flex flex-wrap items-end justify-between gap-3">
                            <label className="min-w-[200px] flex-1 space-y-1">
                              <span className="text-[11px] font-semibold text-[var(--min-ink-2)]">
                                课件分类名称
                              </span>
                              <input
                                type="text"
                                value={course.title}
                                onChange={(e) => updateCourse(course.id, { title: e.target.value })}
                                className="w-full rounded-lg border border-[var(--line-soft)] bg-[var(--min-flow-surface,var(--surface))] px-2.5 py-1.5 text-[12.5px] text-[var(--min-ink)] outline-none focus:border-[var(--min-blue)]"
                              />
                            </label>

                            <label className="inline-flex cursor-pointer items-center gap-2 pb-1.5 text-[12px] font-semibold text-[var(--min-ink)]">
                              <input
                                type="checkbox"
                                checked={Boolean(course.pinned)}
                                onChange={(e) =>
                                  updateCourse(course.id, { pinned: e.target.checked })
                                }
                                className="h-4 w-4 accent-[var(--min-blue)]"
                              />
                              设为置顶（亮橙高亮）
                            </label>
                          </div>

                          <label className="block space-y-1">
                            <span className="text-[11px] font-semibold text-[var(--min-ink-2)]">
                              分类简介
                            </span>
                            <textarea
                              rows={2}
                              value={course.summary}
                              onChange={(e) => updateCourse(course.id, { summary: e.target.value })}
                              className="w-full rounded-lg border border-[var(--line-soft)] bg-[var(--min-flow-surface,var(--surface))] px-2.5 py-1.5 text-[12px] text-[var(--min-ink)] outline-none focus:border-[var(--min-blue)]"
                            />
                          </label>

                          {/* 主题颜色 & 主题海报上传 */}
                          <div className="grid grid-cols-1 gap-3 rounded-lg border border-[var(--line-soft)] bg-[var(--min-flow-surface,var(--surface))] p-3 sm:grid-cols-2">
                            <div className="space-y-1.5">
                              <span className="block text-[11px] font-semibold text-[var(--min-ink-2)]">
                                主题颜色
                              </span>
                              <div className="flex flex-wrap items-center gap-1.5">
                                {courseToneOrder.map((tone) => (
                                  <button
                                    key={tone}
                                    type="button"
                                    aria-label={`选择主题色 ${tone}`}
                                    onClick={() => updateCourse(course.id, { tone })}
                                    className={`h-7 w-7 rounded-full border transition-transform ${TONE_PILL[tone]} ${
                                      course.tone === tone
                                        ? 'scale-110 border-[var(--min-ink)] ring-2 ring-[var(--min-blue)]/30'
                                        : 'border-transparent opacity-75 hover:opacity-100'
                                    }`}
                                  />
                                ))}
                              </div>
                            </div>

                            <div className="space-y-1.5">
                              <span className="block text-[11px] font-semibold text-[var(--min-ink-2)]">
                                主题海报
                              </span>
                              <div className="flex flex-wrap items-center gap-2">
                                {course.posterUrl ? (
                                  <img
                                    src={course.posterUrl}
                                    alt={`${course.title}海报`}
                                    className="h-9 w-14 rounded-md border border-[var(--line-soft)] object-cover"
                                  />
                                ) : null}
                                <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[var(--min-lavender-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--min-lavender-ink)] transition-opacity hover:opacity-85">
                                  <Ico name="camera" size={12} />
                                  {course.posterUrl ? '更换海报' : '上传主题海报'}
                                  <input
                                    type="file"
                                    accept="image/*"
                                    className="hidden"
                                    onChange={(e) => {
                                      handleUploadPoster(course.id, e.target.files)
                                      e.target.value = ''
                                    }}
                                  />
                                </label>
                                <button
                                  type="button"
                                  onClick={() => setPosterPickerCourseId(course.id)}
                                  className="inline-flex items-center gap-1 rounded-lg bg-[var(--min-blue-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--min-blue-ink)] transition-opacity hover:opacity-85 active:scale-95"
                                >
                                  <Ico name="file" size={12} />
                                  从文档选取
                                </button>
                                {course.posterUrl ? (
                                  <>
                                    {renderCloudUploadBadge(
                                      getCourseMediaUploadStatus(`${course.id}-poster`, course.posterUrl),
                                      '海报'
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => handleRemovePoster(course.id)}
                                      className="text-[11px] text-[var(--min-ink-3)] hover:text-[var(--min-coral-ink)]"
                                    >
                                      移除
                                    </button>
                                  </>
                                ) : null}
                              </div>
                            </div>
                          </div>

                          {/* 本课件分类下的多个视频与文档（支持独立批量上传，文档也可绑定对应实操视频） */}
                          <div className="space-y-2 rounded-lg border border-[var(--line-soft)] bg-[var(--min-flow-surface,var(--surface))] p-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-[11px] font-semibold text-[var(--min-ink-2)]">
                                本分类下资料列表（{fileCount} 份 · 支持上传多个视频与文档）
                              </span>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[var(--min-blue-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--min-blue-ink)] transition-opacity hover:opacity-85">
                                  <Ico name="video" size={12} />
                                  + 上传视频
                                  <input
                                    type="file"
                                    multiple
                                    accept="video/*,.mp4,.webm,.mov"
                                    className="hidden"
                                    onChange={(e) => {
                                      handleAddAttachments(course.id, e.target.files, 'video')
                                      e.target.value = ''
                                    }}
                                  />
                                </label>
                                <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-[var(--min-mint-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--min-mint-ink)] transition-opacity hover:opacity-85">
                                  <Ico name="file" size={12} />
                                  + 上传文档
                                  <input
                                    type="file"
                                    multiple
                                    accept=".pdf,.ppt,.pptx,.doc,.docx"
                                    className="hidden"
                                    onChange={(e) => {
                                      handleAddAttachments(course.id, e.target.files, 'file')
                                      e.target.value = ''
                                    }}
                                  />
                                </label>
                              </div>
                            </div>

                            {(course.attachments ?? []).length > 0 ? (
                              <div className="space-y-1.5 pt-1">
                                {(course.attachments ?? []).map((att, attIdx, attArr) => {
                                  const isVideoAtt = att.type === 'video'
                                  return (
                                  <div
                                    key={att.id}
                                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[var(--min-pod)] px-2.5 py-2 text-[11.5px]"
                                  >
                                    <div className="flex min-w-0 flex-1 items-center gap-2">
                                      <div className="flex shrink-0 items-center gap-0.5">
                                        <button
                                          type="button"
                                          aria-label="上移资料"
                                          title="上移一位"
                                          disabled={attIdx === 0}
                                          onClick={() => handleMoveAttachment(course.id, attIdx, -1)}
                                          className="grid h-5 w-5 place-items-center rounded text-[10.5px] font-bold text-[var(--min-ink-3)] transition hover:bg-[var(--min-flow-surface,var(--surface))] hover:text-[var(--min-ink)] disabled:opacity-25"
                                        >
                                          ↑
                                        </button>
                                        <button
                                          type="button"
                                          aria-label="下移资料"
                                          title="下移一位"
                                          disabled={attIdx === attArr.length - 1}
                                          onClick={() => handleMoveAttachment(course.id, attIdx, 1)}
                                          className="grid h-5 w-5 place-items-center rounded text-[10.5px] font-bold text-[var(--min-ink-3)] transition hover:bg-[var(--min-flow-surface,var(--surface))] hover:text-[var(--min-ink)] disabled:opacity-25"
                                        >
                                          ↓
                                        </button>
                                      </div>
                                      <span
                                        className={`shrink-0 rounded px-1.5 py-0.5 text-[9.5px] font-semibold ${
                                          isVideoAtt
                                            ? 'bg-[var(--min-blue-soft)] text-[var(--min-blue-ink)]'
                                            : att.type === 'pdf'
                                              ? 'bg-[var(--min-coral-soft)] text-[var(--min-coral-ink)]'
                                              : 'bg-[var(--min-mint-soft)] text-[var(--min-mint-ink)]'
                                        }`}
                                      >
                                        {TYPE_LABEL[att.type]}
                                      </span>
                                      <span className="truncate font-medium text-[var(--min-ink)]">
                                        {att.name}
                                      </span>
                                      <span className="shrink-0 text-[10.5px] text-[var(--min-ink-3)]">
                                        {att.sizeLabel}
                                      </span>
                                      {!resolveCourseMediaUrl({ id: att.id, mediaUrl: att.mediaUrl }) ? (
                                        <span className="shrink-0 rounded bg-[var(--min-amber-soft)] px-1.5 py-0.5 text-[9.5px] font-semibold text-[var(--min-amber-ink)]">
                                          {isVideoAtt ? '视频需重传' : '文档需重传'}
                                        </span>
                                      ) : (
                                        renderCloudUploadBadge(
                                          getCourseMediaUploadStatus(att.id, att.mediaUrl),
                                          isVideoAtt ? '视频' : '文档'
                                        )
                                      )}
                                      {!isVideoAtt && att.videoName ? (
                                        <span className="inline-flex max-w-[160px] items-center gap-1 truncate rounded bg-[var(--min-blue-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--min-blue-ink)]">
                                          <Ico name="video" size={10} />
                                          <span className="truncate">{att.videoName}</span>
                                        </span>
                                      ) : null}
                                      {!isVideoAtt &&
                                      att.videoName &&
                                      !resolveCourseMediaUrl({
                                        id: `${att.id}-video`,
                                        mediaUrl: att.videoUrl
                                      }) ? (
                                        <span className="shrink-0 rounded bg-[var(--min-amber-soft)] px-1.5 py-0.5 text-[9.5px] font-semibold text-[var(--min-amber-ink)]">
                                          视频需重传
                                        </span>
                                      ) : !isVideoAtt && att.videoName ? (
                                        renderCloudUploadBadge(
                                          getCourseMediaUploadStatus(`${att.id}-video`, att.videoUrl),
                                          '视频'
                                        )
                                      ) : null}
                                    </div>
                                    <div className="flex shrink-0 items-center gap-2">
                                      <label className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-[var(--min-mint-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--min-mint-ink)] hover:opacity-85">
                                        {isVideoAtt ? '替换视频' : '替换文档'}
                                        <input
                                          type="file"
                                          accept={
                                            isVideoAtt
                                              ? 'video/*,.mp4,.webm,.mov'
                                              : '.pdf,.ppt,.pptx,.doc,.docx'
                                          }
                                          className="hidden"
                                          onChange={(e) => {
                                            handleReplaceAttachment(
                                              course.id,
                                              att.id,
                                              e.target.files,
                                              isVideoAtt ? 'video' : 'file'
                                            )
                                            e.target.value = ''
                                          }}
                                        />
                                      </label>
                                      {!isVideoAtt ? (
                                        <>
                                          <label className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-[var(--min-blue-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--min-blue-ink)] hover:opacity-85">
                                            <Ico name="video" size={11} />
                                            {att.videoName ? '更换视频' : '绑定视频'}
                                            <input
                                              type="file"
                                              accept="video/*,.mp4,.webm,.mov"
                                              className="hidden"
                                              onChange={(e) => {
                                                handleBindVideo(course.id, att.id, e.target.files)
                                                e.target.value = ''
                                              }}
                                            />
                                          </label>
                                          {att.videoName ? (
                                            <button
                                              type="button"
                                              onClick={() => handleUnbindVideo(course.id, att.id)}
                                              className="text-[10.5px] text-[var(--min-ink-3)] hover:text-[var(--min-coral-ink)]"
                                            >
                                              解绑
                                            </button>
                                          ) : null}
                                        </>
                                      ) : null}
                                      <button
                                        type="button"
                                        onClick={() => handleRemoveAttachment(course.id, att.id)}
                                        className="text-[11px] text-[var(--min-ink-3)] hover:text-[var(--min-coral-ink)]"
                                      >
                                        移除
                                      </button>
                                    </div>
                                  </div>
                                  )
                                })}
                              </div>
                            ) : fileCount > 0 ? (
                              <p className="text-[11px] text-[var(--min-ink-3)]">
                                已绑定：{course.fileName}（可继续点击右侧按钮添加更多视频或文档）
                              </p>
                            ) : (
                              <p className="text-[11px] text-[var(--min-ink-3)]">
                                暂未上传资料，可点击「+ 上传视频」或「+ 上传文档」批量添加多个学习视频与 SOP 文档
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </section>
      </div>

      {(() => {
        const pickerCourse = posterPickerCourseId
          ? draftCourses.find((c) => c.id === posterPickerCourseId) ?? null
          : null
        return (
          <PdfPosterPickerModal
            open={Boolean(pickerCourse)}
            courseTitle={pickerCourse?.title ?? ''}
            pdfDocs={pickerCourse ? getCoursePdfDocs(pickerCourse) : []}
            onClose={() => setPosterPickerCourseId(null)}
            onSelectPoster={(file) => {
              if (pickerCourse) {
                handleUploadPosterFile(pickerCourse.id, file)
              }
            }}
          />
        )
      })()}
    </div>
  )
}
