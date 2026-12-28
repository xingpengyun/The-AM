import { useEffect, useMemo, useState, type DragEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'motion/react'
import Ico from '@/components/Ico'
import MobileCoursePreview from '@/components/MobileCoursePreview'
import PdfPosterPickerModal, { type PdfDocOption } from '@/components/PdfPosterPickerModal'
import ExamBankManagePanel from '@/components/training/ExamBankManagePanel'
import VideoQuizEditorModal from '@/components/training/VideoQuizEditorModal'
import { Button } from '@/components/ui/button'
import {
  COURSE_EDITIONS,
  courseToneOrder,
  formatFileSizeLabel,
  getCourseMediaUploadStatus,
  registerSessionMediaUrl,
  removeSessionMediaUrl,
  resolveCourseEditionByMenuPricing,
  resolveCourseMediaUrl,
  saveCourseManageLayout,
  useCourseManageStore,
  type CourseEditionKey,
  type MediaUploadProgress
} from '@/data/course-manage'
import { useStoresStore } from '@/data/stores'
import { SPRING_PILL } from '@/lib/motion'
import { toast } from '@/lib/toast'
import { useIsMobileViewport } from '@/lib/viewport'
import { getSession, isExternalSession, logout } from '@/utils/auth'
import type { CourseAttachment, CourseCategory, CoursewareItem, CoursewareType } from '@/types/domain'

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

function readStudySeconds(): number {
  try {
    const raw = window.localStorage.getItem(STUDY_SECONDS_KEY)
    const n = raw ? Number(raw) : 180
    return Number.isFinite(n) && n >= 10 ? Math.round(n) : 180
  } catch {
    return 180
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

function hydrateEditionCourses(state: {
  categories: CourseCategory[]
  courses: CoursewareItem[]
}): { courses: CoursewareItem[]; hasOrphans: boolean } {
  const existingCatIds = new Set(state.courses.map((c) => c.categoryId))
  const orphanCats = state.categories.filter((cat) => !existingCatIds.has(cat.id))
  if (orphanCats.length === 0) return { courses: state.courses, hasOrphans: false }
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
    pinned: state.courses.length === 0 && idx === 0,
    updatedAt: now
  }))
  return { courses: [...state.courses, ...converted], hasOrphans: true }
}

export default function TrainingManageView() {
  const navigate = useNavigate()
  const session = getSession()
  const isExternal = isExternalSession(session)
  const stores = useStoresStore()

  /* 外部员工按所属门店的「菜单定价」自动分流到新版/旧版课程组 */
  const externalEdition = useMemo<CourseEditionKey>(() => {
    if (!session?.storeName) return 'new_tier'
    const matched = stores.find((s) => s.name === session.storeName)
    return resolveCourseEditionByMenuPricing(matched?.menuPricing)
  }, [stores, session?.storeName])

  const [selectedEdition, setSelectedEdition] = useState<CourseEditionKey>('new_tier')
  const activeEdition: CourseEditionKey = isExternal ? externalEdition : selectedEdition

  const saved = useCourseManageStore(activeEdition)

  /* ---------------- 单层「课件分类」卡片草稿状态 ---------------- */
  const [draftCourses, setDraftCourses] = useState<CoursewareItem[]>(
    () => hydrateEditionCourses(saved).courses
  )
  const [dirty, setDirty] = useState(() => hydrateEditionCourses(saved).hasOrphans)
  const [justSynced, setJustSynced] = useState(false)

  /* 右侧课程设置交互状态 */
  const [manageTab, setManageTab] = useState<'courses' | 'exam'>('courses')
  const [quizModalTarget, setQuizModalTarget] = useState<{ itemId: string; title: string } | null>(
    null
  )
  const [expandedId, setExpandedId] = useState<string | null>(saved.courses[0]?.id ?? null)
  const [posterPickerCourseId, setPosterPickerCourseId] = useState<string | null>(null)
  const [studySeconds, setStudySeconds] = useState<number>(readStudySeconds)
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

  /* 弹性卡片拖拽排序状态 */
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const [dragOverId, setDragOverId] = useState<string | null>(null)

  const isMobileViewport = useIsMobileViewport()

  useEffect(() => {
    if (!dirty) {
      const hydrated = hydrateEditionCourses(saved)
      setDraftCourses(hydrated.courses)
    }
  }, [saved, dirty])

  function handleSwitchEdition(nextEdition: CourseEditionKey): void {
    if (nextEdition === selectedEdition) return
    if (dirty) {
      saveCourseManageLayout(buildCategoriesFromCourses(draftCourses), draftCourses, selectedEdition)
    }
    setSelectedEdition(nextEdition)
    setDirty(false)
    setExpandedId(null)
  }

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
          onExitToAdmin={
            !isExternal ? () => navigate(isMobileViewport ? '/m-admin/workbench' : '/home') : undefined
          }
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
    saveCourseManageLayout(buildCategoriesFromCourses(draftCourses), draftCourses, activeEdition)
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
    saveCourseManageLayout(buildCategoriesFromCourses(nextCourses), nextCourses, activeEdition)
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
    saveCourseManageLayout(buildCategoriesFromCourses(nextCourses), nextCourses, activeEdition)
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
    saveCourseManageLayout(buildCategoriesFromCourses(nextCourses), nextCourses, activeEdition)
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
    saveCourseManageLayout(buildCategoriesFromCourses(nextCourses), nextCourses, activeEdition)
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
    saveCourseManageLayout(buildCategoriesFromCourses(nextCourses), nextCourses, activeEdition)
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
    saveCourseManageLayout(buildCategoriesFromCourses(nextCourses), nextCourses, activeEdition)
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
    saveCourseManageLayout(buildCategoriesFromCourses(nextCourses), nextCourses, activeEdition)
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
    saveCourseManageLayout(buildCategoriesFromCourses(nextCourses), nextCourses, activeEdition)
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
      <header className="flex flex-col items-start gap-3 px-1 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-[26px] font-bold tracking-[-0.03em] text-[var(--min-ink)]">
            阿蛮学院后台
          </h1>
          {dirty ? (
            <span className="rounded-full bg-[var(--min-amber-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--min-amber-ink)]">
              未保存
            </span>
          ) : (
            <span className="rounded-full bg-[var(--neutral-3)] px-2.5 py-0.5 text-[11px] font-medium tabular-nums text-[var(--min-ink-3)]">
              已同步 · {saved.lastSavedAt}
            </span>
          )}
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
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="text-[15.5px] font-bold text-[var(--min-ink)]">课程预览</h2>
          </div>

          <MobileCoursePreview
            categories={draftCategories}
            courses={draftCourses}
            mode="phone"
            justSynced={justSynced}
            studySeconds={studySeconds}
          />
        </section>

        {/* ==================== 右侧：课程设置 & 题库考试 ==================== */}
        <section className="min-frosted-card space-y-4 p-5 sm:p-6 xl:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="inline-flex rounded-full bg-[var(--neutral-3)]/70 p-1">
                {(
                  [
                    { key: 'courses', label: `课程设置 (${draftCourses.length})` },
                    { key: 'exam', label: '题库与下发考试' }
                  ] as const
                ).map((tab) => {
                  const active = manageTab === tab.key
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setManageTab(tab.key)}
                      className={`relative rounded-full px-3.5 py-1 text-[12.5px] font-semibold transition-colors ${
                        active
                          ? 'text-[var(--primary-foreground)]'
                          : 'text-[var(--min-ink-2)] hover:text-[var(--min-ink)]'
                      }`}
                    >
                      {active ? (
                        <motion.span
                          layoutId="training-manage-main-tab"
                          transition={SPRING_PILL}
                          className="absolute inset-0 rounded-full bg-[var(--primary)] shadow-xs"
                        />
                      ) : null}
                      <span className="relative z-10">{tab.label}</span>
                    </button>
                  )
                })}
              </div>
              {manageTab === 'courses' ? (
                <button
                  type="button"
                  onClick={() => setStudyTimeOpen((v) => !v)}
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold transition-colors ${
                    studyTimeOpen
                      ? 'bg-[var(--min-blue-soft)] text-[var(--min-blue-ink)]'
                      : 'bg-[var(--neutral-3)] text-[var(--min-ink-2)] hover:text-[var(--min-ink)]'
                  }`}
                  title="设置纯文件课程达到 100% 进度所需的学习时长"
                >
                  <Ico name="history" size={12} />
                  时长 {studySeconds >= 60 && studySeconds % 60 === 0 ? `${studySeconds / 60}m` : `${studySeconds}s`}
                </button>
              ) : null}
            </div>
            {manageTab === 'courses' ? (
              <Button type="button" size="sm" onClick={handleAddCategoryCard}>
                <Ico name="plus" size={13} />
                新建课件分类
              </Button>
            ) : null}
          </div>

          {manageTab === 'exam' ? (
            <ExamBankManagePanel />
          ) : (
            <>

          {/* 菜单定价版本课程组切换：新版（新一线/二/三线） vs 旧版（旧一线/二/三线） */}
          <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-[var(--neutral-3)]/55 p-1.5">
            {COURSE_EDITIONS.map((ed) => {
              const active = activeEdition === ed.key
              return (
                <button
                  key={ed.key}
                  type="button"
                  onClick={() => handleSwitchEdition(ed.key)}
                  className={`relative rounded-xl px-4 py-2.5 text-center transition-colors active:scale-[0.985] ${
                    active
                      ? 'text-[var(--primary-foreground)]'
                      : 'text-[var(--min-ink-2)] hover:text-[var(--min-ink)]'
                  }`}
                >
                  {active ? (
                    <motion.span
                      layoutId="training-course-edition-pill"
                      transition={SPRING_PILL}
                      className="absolute inset-0 rounded-xl bg-[var(--primary)] shadow-xs"
                    />
                  ) : null}
                  <span className="relative z-10 flex flex-col items-center">
                    <span className="text-[13px] font-semibold leading-tight">{ed.label}</span>
                    <span
                      className={`mt-0.5 text-[11px] leading-tight ${
                        active ? 'text-white/80' : 'text-[var(--min-ink-3)]'
                      }`}
                    >
                      {ed.tiersLabel}
                    </span>
                  </span>
                </button>
              )
            })}
          </div>

          {studyTimeOpen ? (
            <div className="min-pod space-y-3 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <p className="text-[12.5px] font-semibold text-[var(--min-ink)]">
                    文档达标浏览时长
                  </p>
                  <p className="text-[11px] text-[var(--min-ink-3)]">
                    首次浏览文件需满此时长方可返回关闭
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
                          ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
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
                      className="w-16 rounded-lg bg-[var(--min-flow-surface,var(--surface))] px-2 py-1 text-center text-[11.5px] font-semibold tabular-nums text-[var(--min-ink)] outline-none focus:ring-2 focus:ring-[var(--primary)]/25"
                    />
                    <span className="text-[11px] text-[var(--min-ink-3)]">秒</span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line-soft)] pt-3">
                <div className="space-y-0.5">
                  <p className="text-[12.5px] font-semibold text-[var(--min-ink)]">
                    视频达标规则
                  </p>
                  <p className="text-[11px] text-[var(--min-ink-3)]">
                    按视频实际时长完整播放，首次观看不可拖动进度条
                  </p>
                </div>
                <span className="rounded-full bg-[var(--min-flow-surface,var(--surface))] px-3 py-1 text-[11px] font-semibold text-[var(--min-ink-2)]">
                  自动按视频时长计算
                </span>
              </div>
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
                    className={`rounded-2xl p-4 transition-all duration-200 ${
                      isDragging
                        ? 'scale-[1.01] bg-[var(--min-flow-surface,var(--surface))] opacity-60 shadow-lg'
                        : isDragOver
                          ? '-translate-y-0.5 bg-[var(--min-blue-soft)]/50 shadow-sm'
                          : isExpanded
                            ? 'relative z-10 bg-[var(--min-flow-surface,var(--surface))] shadow-[0_10px_28px_-10px_rgba(15,23,42,0.12),0_2px_8px_-2px_rgba(15,23,42,0.05)]'
                            : expandedId
                              ? 'bg-[var(--neutral-3)]/55 opacity-75 hover:bg-[var(--neutral-3)]/85 hover:opacity-100'
                              : 'bg-[var(--neutral-3)]/55 hover:bg-[var(--neutral-3)]/90'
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
                          <h3 className="truncate text-[14px] font-semibold tracking-[-0.01em] text-[var(--min-ink)]">
                            {course.title}
                          </h3>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            <span className="text-[11px] tabular-nums text-[var(--min-ink-3)]">
                              {fileCount} 份资料
                            </span>
                            {course.pinned ? (
                              <span className="rounded-full bg-[var(--min-amber-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--min-amber-ink)]">
                                置顶
                              </span>
                            ) : null}
                            {fileCount === 0 ? (
                              <span className="rounded-full bg-[var(--min-coral-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--min-coral-ink)]">
                                待上传
                              </span>
                            ) : null}
                            {isExpanded ? (
                              <span className="rounded-full bg-[var(--min-blue-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--min-blue-ink)]">
                                编辑中
                              </span>
                            ) : null}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setExpandedId(isExpanded ? null : course.id)}
                          className={`rounded-full px-3 py-1.5 text-[11.5px] font-semibold transition-all active:scale-95 ${
                            isExpanded
                              ? 'bg-[var(--min-blue-soft)] text-[var(--min-blue-ink)]'
                              : 'bg-[var(--surface)] text-[var(--min-ink-2)] shadow-[0_1px_2px_rgba(15,23,42,0.05)] hover:text-[var(--min-ink)]'
                          }`}
                        >
                          {isExpanded ? '收起' : '编辑'}
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteCourse(course.id)}
                          title="删除分类"
                          className="grid h-7 w-7 place-items-center rounded-full text-[var(--min-ink-3)] transition-colors hover:bg-[var(--min-coral-soft)] hover:text-[var(--min-coral-ink)]"
                        >
                          <Ico name="trash" size={13} />
                        </button>
                      </div>
                    </div>

                    {/* 展开编辑区 */}
                    <div
                      className={`grid transition-all duration-200 ease-out ${
                        isExpanded ? 'mt-3.5 grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                      }`}
                    >
                      <div className="overflow-hidden">
                        {(() => {
                          const posterPreviewUrl = course.posterUrl
                            ? resolveCourseMediaUrl({
                                id: `${course.id}-poster`,
                                mediaUrl: course.posterUrl
                              })
                            : undefined
                          return (
                            <div className="space-y-4 rounded-2xl bg-[var(--neutral-3)]/55 p-4">
                              {/* 区块 1：左侧海报封面 + 右侧基础信息 */}
                              <div className="grid grid-cols-1 gap-4 lg:grid-cols-[232px_1fr]">
                                {/* 左栏：主题海报可视化槽 */}
                                <div className="flex flex-col justify-between gap-2.5 rounded-2xl bg-[var(--surface)] p-3">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-[11.5px] font-semibold text-[var(--min-ink)]">
                                      主题海报
                                    </span>
                                    {posterPreviewUrl ? (
                                      <div className="flex items-center gap-1.5">
                                        {renderCloudUploadBadge(
                                          getCourseMediaUploadStatus(`${course.id}-poster`, course.posterUrl),
                                          '海报'
                                        )}
                                        <button
                                          type="button"
                                          onClick={() => handleRemovePoster(course.id)}
                                          className="text-[11px] text-[var(--min-ink-3)] transition-colors hover:text-[var(--min-coral-ink)]"
                                        >
                                          移除
                                        </button>
                                      </div>
                                    ) : null}
                                  </div>

                                  <label className="group relative flex aspect-video w-full cursor-pointer items-center justify-center overflow-hidden rounded-xl bg-[var(--neutral-3)]/70 transition-colors hover:bg-[var(--neutral-3)]">
                                    {posterPreviewUrl ? (
                                      <>
                                        <img
                                          src={posterPreviewUrl}
                                          alt={`${course.title}海报`}
                                          className="h-full w-full object-cover"
                                        />
                                        <span className="absolute inset-0 flex items-center justify-center bg-black/0 text-[11.5px] font-semibold text-white opacity-0 transition-all group-hover:bg-black/45 group-hover:opacity-100">
                                          更换海报
                                        </span>
                                      </>
                                    ) : (
                                      <div className="flex flex-col items-center gap-1.5 text-[var(--min-ink-3)] group-hover:text-[var(--min-ink)]">
                                        <Ico name="camera" size={18} />
                                        <span className="text-[11.5px] font-medium">上传主题海报</span>
                                      </div>
                                    )}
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

                                  <div className="grid grid-cols-2 gap-1.5">
                                    <label className="inline-flex cursor-pointer items-center justify-center gap-1 rounded-lg bg-[var(--neutral-3)]/75 px-2 py-1.5 text-[11px] font-semibold text-[var(--min-ink)] transition-colors hover:bg-[var(--neutral-4)] active:scale-[0.985]">
                                      <Ico name="camera" size={11} />
                                      {posterPreviewUrl ? '更换' : '上传图片'}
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
                                      className="inline-flex items-center justify-center gap-1 rounded-lg bg-[var(--neutral-3)]/75 px-2 py-1.5 text-[11px] font-semibold text-[var(--min-ink)] transition-colors hover:bg-[var(--neutral-4)] active:scale-[0.985]"
                                    >
                                      <Ico name="file" size={11} />
                                      文档截取
                                    </button>
                                  </div>
                                </div>

                                {/* 右栏：基础信息 */}
                                <div className="flex flex-col justify-between gap-3 rounded-2xl bg-[var(--surface)] p-4">
                                  <div className="flex items-center justify-between gap-3">
                                    <span className="text-[11.5px] font-semibold text-[var(--min-ink)]">
                                      基础信息
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => updateCourse(course.id, { pinned: !course.pinned })}
                                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-semibold transition active:scale-[0.985] ${
                                        course.pinned
                                          ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                                          : 'bg-[var(--neutral-3)]/80 text-[var(--min-ink-2)] hover:text-[var(--min-ink)]'
                                      }`}
                                    >
                                      <span aria-hidden="true" className="text-[10px] leading-none">
                                        {course.pinned ? '✓' : '+'}
                                      </span>
                                      {course.pinned ? '已置顶' : '置顶'}
                                    </button>
                                  </div>

                                  <div className="space-y-3">
                                    <label className="block space-y-1.5">
                                      <span className="text-[11px] font-medium text-[var(--min-ink-3)]">
                                        课件分类名称
                                      </span>
                                      <input
                                        type="text"
                                        value={course.title}
                                        onChange={(e) => updateCourse(course.id, { title: e.target.value })}
                                        className="w-full rounded-xl bg-[var(--neutral-3)]/55 px-3 py-2 text-[13px] font-medium text-[var(--min-ink)] outline-none transition focus:bg-[var(--surface)] focus:ring-2 focus:ring-[var(--primary)]/25"
                                      />
                                    </label>

                                    <label className="block space-y-1.5">
                                      <span className="text-[11px] font-medium text-[var(--min-ink-3)]">
                                        分类简介
                                      </span>
                                      <textarea
                                        rows={3}
                                        value={course.summary}
                                        onChange={(e) => updateCourse(course.id, { summary: e.target.value })}
                                        className="w-full resize-none rounded-xl bg-[var(--neutral-3)]/55 px-3 py-2 text-[12.5px] leading-relaxed text-[var(--min-ink)] outline-none transition focus:bg-[var(--surface)] focus:ring-2 focus:ring-[var(--primary)]/25"
                                      />
                                    </label>
                                  </div>
                                </div>
                              </div>

                              {/* 区块 2：课件资料列表 */}
                              <div className="space-y-3 rounded-2xl bg-[var(--surface)] p-4">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex items-center gap-2">
                                    <span className="text-[12px] font-semibold text-[var(--min-ink)]">
                                      课件资料
                                    </span>
                                    <span className="rounded-full bg-[var(--neutral-3)] px-2 py-0.5 text-[10.5px] font-semibold tabular-nums text-[var(--min-ink-2)]">
                                      {fileCount}
                                    </span>
                                  </div>
                                  <div className="flex flex-wrap items-center gap-2">
                                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[var(--primary)] px-3 py-1.5 text-[11.5px] font-semibold text-[var(--primary-foreground)] transition-opacity hover:opacity-90 active:scale-[0.985]">
                                      <Ico name="video" size={12} />
                                      上传视频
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
                                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[var(--neutral-3)]/85 px-3 py-1.5 text-[11.5px] font-semibold text-[var(--min-ink)] transition-colors hover:bg-[var(--neutral-4)] active:scale-[0.985]">
                                      <Ico name="file" size={12} />
                                      上传文档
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
                                  <div className="space-y-1.5">
                                    {(course.attachments ?? []).map((att, attIdx, attArr) => {
                                      const isVideoAtt = att.type === 'video'
                                      return (
                                        <div
                                          key={att.id}
                                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[var(--neutral-3)]/55 px-3 py-2 text-[11.5px]"
                                        >
                                          <div className="flex min-w-0 flex-1 items-center gap-2">
                                            <div className="flex shrink-0 items-center gap-0.5">
                                              <button
                                                type="button"
                                                aria-label="上移资料"
                                                title="上移一位"
                                                disabled={attIdx === 0}
                                                onClick={() => handleMoveAttachment(course.id, attIdx, -1)}
                                                className="grid h-5 w-5 place-items-center rounded text-[10.5px] font-bold text-[var(--min-ink-3)] transition hover:bg-[var(--surface)] hover:text-[var(--min-ink)] disabled:opacity-25"
                                              >
                                                ↑
                                              </button>
                                              <button
                                                type="button"
                                                aria-label="下移资料"
                                                title="下移一位"
                                                disabled={attIdx === attArr.length - 1}
                                                onClick={() => handleMoveAttachment(course.id, attIdx, 1)}
                                                className="grid h-5 w-5 place-items-center rounded text-[10.5px] font-bold text-[var(--min-ink-3)] transition hover:bg-[var(--surface)] hover:text-[var(--min-ink)] disabled:opacity-25"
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
                                            <label className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-[var(--surface)] px-2 py-1 text-[10.5px] font-semibold text-[var(--min-ink-2)] transition-colors hover:text-[var(--min-ink)]">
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
                                                <label className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-[var(--surface)] px-2 py-1 text-[10.5px] font-semibold text-[var(--min-ink-2)] transition-colors hover:text-[var(--min-ink)]">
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
                                            {isVideoAtt || att.videoName ? (
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  setQuizModalTarget({
                                                    itemId: att.id,
                                                    title: att.videoName || att.name
                                                  })
                                                }
                                                className="inline-flex items-center gap-1 rounded-md bg-[var(--primary)]/10 px-2 py-1 text-[10.5px] font-semibold text-[var(--primary)] transition-colors hover:bg-[var(--primary)]/18"
                                              >
                                                随堂5题
                                              </button>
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
                                  <p className="rounded-xl bg-[var(--neutral-3)]/45 px-3 py-2.5 text-[11.5px] text-[var(--min-ink-2)]">
                                    已绑定：{course.fileName}
                                  </p>
                                ) : (
                                  <div className="flex items-center justify-center rounded-xl bg-[var(--neutral-3)]/40 py-6 text-[12px] text-[var(--min-ink-3)]">
                                    暂无课件资料
                                  </div>
                                )}
                              </div>
                            </div>
                          )
                        })()}
                      </div>
                    </div>
                  </div>
                )
              })
            )}
          </div>
            </>
          )}
        </section>
      </div>

      {quizModalTarget ? (
        <VideoQuizEditorModal
          key={quizModalTarget.itemId}
          open
          itemId={quizModalTarget.itemId}
          videoTitle={quizModalTarget.title}
          onClose={() => setQuizModalTarget(null)}
        />
      ) : null}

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
