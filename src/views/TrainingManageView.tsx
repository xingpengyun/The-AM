import { useEffect, useMemo, useRef, useState, type DragEvent, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import Ico from '@/components/Ico'
import MobileCoursePreview from '@/components/MobileCoursePreview'
import { Button } from '@/components/ui/button'
import {
  courseToneOrder,
  formatFileSizeLabel,
  inferCourseTypeFromFile,
  registerSessionMediaUrl,
  saveCourseManageLayout,
  useCourseManageStore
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

const TYPE_LABEL: Record<CoursewareType, string> = {
  video: '视频',
  pdf: 'PDF',
  doc: '文档'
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
  const [filterCourseId, setFilterCourseId] = useState<string>('all')
  const [newCatName, setNewCatName] = useState('')
  const [newCatTone, setNewCatTone] = useState<CourseTone>('blue')
  const [expandedId, setExpandedId] = useState<string | null>(saved.courses[0]?.id ?? null)
  const [fileDropActive, setFileDropActive] = useState(false)

  /* 弹性卡片拖拽排序状态 */
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const [dragOverId, setDragOverId] = useState<string | null>(null)

  const uploadInputRef = useRef<HTMLInputElement | null>(null)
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

  const visibleDraftCourses = useMemo(() => {
    if (filterCourseId === 'all') return draftCourses
    return draftCourses.filter((c) => c.id === filterCourseId)
  }, [draftCourses, filterCourseId])

  /* ---------------- 外部员工，或移动端访问时：所有人统一呈现 100% 全屏移动端学习界面 ---------------- */
  if (isExternal || isMobileViewport) {
    const badge = isExternal
      ? `${session?.storeName ?? '授权门店'} · ${session?.displayName ?? '门店学员'}（${session?.externalRole ?? '门店员工'}）`
      : `${session?.displayName ?? '管理员'} · 门店学习中心`
    return (
      <div className="ios-screen flex min-h-[100dvh] w-full flex-col">
        <MobileCoursePreview
          categories={saved.categories}
          courses={saved.courses}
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

  function handleAddCategoryCard(e: FormEvent<HTMLFormElement>): void {
    e.preventDefault()
    const clean = newCatName.trim()
    if (!clean) {
      toast('请输入课件分类名称', 'warning')
      return
    }
    if (draftCourses.some((c) => c.title === clean)) {
      toast('该课件分类已存在', 'warning')
      return
    }
    const id = `cw-${Date.now()}`
    const created: CoursewareItem = {
      id,
      title: clean,
      categoryId: `cat-${Date.now()}`,
      type: 'video',
      fileName: '待上传课件',
      fileSizeLabel: '待上传',
      durationOrPages: '10:00',
      summary: `${clean}相关学习资料与视频。`,
      tone: newCatTone,
      pinned: draftCourses.length === 0,
      updatedAt: formatNow()
    }
    const nextCourses = [...draftCourses, created]
    setDraftCourses(nextCourses)
    saveCourseManageLayout(buildCategoriesFromCourses(nextCourses), nextCourses)
    setDirty(false)
    setExpandedId(id)
    setNewCatName('')
    setNewCatTone(courseToneOrder[(nextCourses.length + 1) % courseToneOrder.length])
    toast(`已新建课件分类「${clean}」`, 'success')
  }

  function ingestFiles(files: FileList | null): void {
    if (!files || files.length === 0) return

    /* 若当前筛选选中了某个课件分类，直接把文件追加到该分类下 */
    if (filterCourseId !== 'all') {
      handleAddAttachments(filterCourseId, files)
      return
    }

    const createdList: CoursewareItem[] = Array.from(files).map((file, idx) => {
      const id = `cw-${Date.now()}-${idx}`
      const attId = `att-${Date.now()}-${idx}`
      const type = inferCourseTypeFromFile(file.name, file.type)
      const objectUrl = URL.createObjectURL(file)
      registerSessionMediaUrl(id, objectUrl)
      registerSessionMediaUrl(attId, objectUrl)
      const baseTitle = file.name.replace(/\.[^.]+$/, '') || '未命名分类'
      const sizeLabel = formatFileSizeLabel(file.size)
      const durationOrPages = type === 'video' ? '08:00' : '12 页'
      return {
        id,
        title: baseTitle,
        categoryId: `cat-${Date.now()}-${idx}`,
        type,
        fileName: file.name,
        fileSizeLabel: sizeLabel,
        durationOrPages,
        summary: `${baseTitle}学习资料与视频。`,
        mediaUrl: objectUrl,
        attachments: [
          {
            id: attId,
            name: baseTitle,
            type,
            sizeLabel,
            durationOrPages,
            mediaUrl: objectUrl
          }
        ],
        tone: courseToneOrder[(draftCourses.length + idx) % courseToneOrder.length],
        pinned: false,
        updatedAt: formatNow()
      }
    })

    const nextCourses = [...createdList, ...draftCourses]
    setDraftCourses(nextCourses)
    saveCourseManageLayout(buildCategoriesFromCourses(nextCourses), nextCourses)
    setExpandedId(createdList[0]?.id ?? null)
    setDirty(false)
    setJustSynced(true)
    window.setTimeout(() => setJustSynced(false), 900)
    toast(`已上传 ${createdList.length} 份课件并同步到左侧预览`, 'success')
  }

  function handleAddAttachments(courseId: string, files: FileList | null): void {
    if (!files || files.length === 0) return
    const added: CourseAttachment[] = Array.from(files).map((file, idx) => {
      const attId = `att-${Date.now()}-${idx}`
      const type = inferCourseTypeFromFile(file.name, file.type)
      const objectUrl = URL.createObjectURL(file)
      registerSessionMediaUrl(attId, objectUrl)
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
    toast(`已上传 ${added.length} 份学习资料并同步到左侧预览`, 'success')
  }

  function handleRemoveAttachment(courseId: string, attId: string): void {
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

  function updateCourse(courseId: string, patch: Partial<CoursewareItem>): void {
    setDraftCourses((prev) =>
      prev.map((item) => (item.id === courseId ? { ...item, ...patch, updatedAt: formatNow() } : item))
    )
    setDirty(true)
  }

  function deleteCourse(courseId: string): void {
    setDraftCourses((prev) => prev.filter((item) => item.id !== courseId))
    if (expandedId === courseId) setExpandedId(null)
    if (filterCourseId === courseId) setFilterCourseId('all')
    setDirty(true)
    toast('已移除该课件分类', 'info')
  }

  function moveCourseByOffset(courseId: string, offset: -1 | 1): void {
    setDraftCourses((prev) => {
      const idx = prev.findIndex((c) => c.id === courseId)
      if (idx < 0) return prev
      const target = idx + offset
      if (target < 0 || target >= prev.length) return prev
      const next = [...prev]
      const [moved] = next.splice(idx, 1)
      next.splice(target, 0, moved)
      return next
    })
    setDirty(true)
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
            categories={saved.categories}
            courses={saved.courses}
            mode={previewMode}
            justSynced={justSynced}
          />
        </section>

        {/* ==================== 右侧：课程设置（合并为单层：新建课件分类卡片 → 卡片内传资料） ==================== */}
        <section className="min-frosted-card space-y-5 p-5 sm:p-6 xl:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[15.5px] font-bold text-[var(--min-ink)]">课程设置</h2>
            <span className="rounded-full bg-[var(--min-blue-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--min-blue-ink)]">
              共 {draftCourses.length} 个课件分类
            </span>
          </div>

          {/* 1. 新建课件分类 & 快速定位标签 */}
          <div className="min-pod space-y-3 p-4">
            <form onSubmit={handleAddCategoryCard} className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                placeholder="输入课件分类名称（如：小吃岗位、门店技巧管理）"
                className="min-w-[200px] flex-1 rounded-lg border border-[var(--line-soft)] bg-[var(--min-flow-surface,var(--surface))] px-3 py-1.5 text-[12px] text-[var(--min-ink)] outline-none focus:border-[var(--min-blue)]"
              />
              <div className="flex items-center gap-1">
                {courseToneOrder.map((tone) => (
                  <button
                    key={tone}
                    type="button"
                    aria-label={`选择色系 ${tone}`}
                    onClick={() => setNewCatTone(tone)}
                    className={`h-6 w-6 rounded-full border transition-transform ${TONE_PILL[tone]} ${
                      newCatTone === tone
                        ? 'scale-110 border-[var(--min-ink)] ring-2 ring-[var(--min-blue)]/30'
                        : 'border-transparent opacity-75 hover:opacity-100'
                    }`}
                  />
                ))}
              </div>
              <Button type="submit" size="sm">
                <Ico name="plus" size={13} />
                新建课件分类
              </Button>
            </form>

            {draftCourses.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => setFilterCourseId('all')}
                  className={`rounded-full px-3 py-1 text-[11.5px] font-semibold transition-all duration-200 active:scale-95 ${
                    filterCourseId === 'all'
                      ? 'bg-[var(--min-black)] text-[var(--min-black-ink)]'
                      : 'border border-[var(--line-soft)] bg-[var(--min-flow-surface,var(--surface))] text-[var(--min-ink-2)] hover:text-[var(--min-ink)]'
                  }`}
                >
                  全部 ({draftCourses.length})
                </button>
                {draftCourses.map((course) => {
                  const active = filterCourseId === course.id
                  const fileCount =
                    course.attachments && course.attachments.length > 0
                      ? course.attachments.length
                      : course.fileSizeLabel === '待上传'
                        ? 0
                        : 1
                  return (
                    <button
                      key={`pill-${course.id}`}
                      type="button"
                      onClick={() => {
                        setFilterCourseId(active ? 'all' : course.id)
                        setExpandedId(course.id)
                      }}
                      className={`rounded-full px-3 py-1 text-[11.5px] font-semibold transition-all duration-200 active:scale-95 ${
                        active
                          ? 'bg-[var(--min-black)] text-[var(--min-black-ink)]'
                          : TONE_PILL[course.tone]
                      }`}
                    >
                      {course.title} ({fileCount})
                    </button>
                  )
                })}
              </div>
            ) : null}
          </div>

          {/* 2. 快捷拖拽上传区 */}
          <div
            onDragOver={(e) => {
              e.preventDefault()
              setFileDropActive(true)
            }}
            onDragLeave={() => setFileDropActive(false)}
            onDrop={(e) => {
              e.preventDefault()
              setFileDropActive(false)
              ingestFiles(e.dataTransfer.files)
            }}
            onClick={() => uploadInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                uploadInputRef.current?.click()
              }
            }}
            className={`cursor-pointer rounded-2xl border-2 border-dashed p-4 text-center transition-all duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${
              fileDropActive
                ? 'scale-[1.01] border-[var(--min-blue)] bg-[var(--min-blue-soft)]/50'
                : 'border-[var(--line-soft)] bg-[var(--min-pod)] hover:border-[var(--min-blue)]/60 hover:-translate-y-0.5'
            }`}
          >
            <input
              ref={uploadInputRef}
              type="file"
              multiple
              accept="video/*,.pdf,.ppt,.pptx,.doc,.docx"
              className="hidden"
              onChange={(e) => {
                ingestFiles(e.target.files)
                e.target.value = ''
              }}
            />
            <div className="mx-auto flex max-w-md flex-col items-center gap-1">
              <div className="grid h-9 w-9 place-items-center rounded-xl bg-[var(--min-blue-soft)] text-[var(--min-blue-ink)]">
                <Ico name="upload" size={16} />
              </div>
              <p className="text-[12.5px] font-bold text-[var(--min-ink)]">
                {filterCourseId !== 'all'
                  ? `上传视频 / PDF 到「${draftCourses.find((c) => c.id === filterCourseId)?.title ?? ''}」`
                  : '点击或拖拽上传视频 / PDF（自动生成对应课件分类）'}
              </p>
              <p className="text-[11px] text-[var(--min-ink-3)]">
                MP4 / WebM · PDF · PPT / Word
              </p>
            </div>
          </div>

          {/* 3. 弹性可拖拽「课件分类」卡片列表 */}
          <div className="space-y-3">
            {visibleDraftCourses.length === 0 ? (
              <div className="min-pod p-8 text-center text-[12.5px] text-[var(--min-ink-3)]">
                暂无课件分类，请在上方输入名称新建，或直接拖拽视频/PDF 上传
              </div>
            ) : (
              visibleDraftCourses.map((course) => {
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
                          : 'border-[var(--line-soft)] hover:-translate-y-0.5 hover:shadow-sm'
                    }`}
                  >
                    {/* 卡片头部摘要行 */}
                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                      <div className="flex min-w-0 flex-1 items-center gap-2.5">
                        <span
                          className="grid h-8 w-6 shrink-0 cursor-grab place-items-center rounded-lg text-[var(--min-ink-3)] hover:bg-[var(--min-pod)] hover:text-[var(--min-ink)] active:cursor-grabbing"
                          title="按住拖动排序"
                        >
                          <Ico name="grip" size={14} />
                        </span>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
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
                          onClick={() => moveCourseByOffset(course.id, -1)}
                          title="上移"
                          className="grid h-7 w-7 place-items-center rounded-lg text-[var(--min-ink-3)] transition-transform active:scale-90 hover:bg-[var(--min-pod)] hover:text-[var(--min-ink)]"
                        >
                          <Ico name="arrow-up" size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveCourseByOffset(course.id, 1)}
                          title="下移"
                          className="grid h-7 w-7 place-items-center rounded-lg text-[var(--min-ink-3)] transition-transform active:scale-90 hover:bg-[var(--min-pod)] hover:text-[var(--min-ink)]"
                        >
                          <Ico name="arrow-down" size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setExpandedId(isExpanded ? null : course.id)}
                          className="rounded-lg bg-[var(--min-pod)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--min-ink)] transition-transform active:scale-95 hover:bg-[var(--min-blue-soft)] hover:text-[var(--min-blue-ink)]"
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

                          {/* 本课件分类下的学习资料与视频 */}
                          <div className="space-y-2 rounded-lg border border-[var(--line-soft)] bg-[var(--min-flow-surface,var(--surface))] p-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-[11px] font-semibold text-[var(--min-ink-2)]">
                                本分类下学习资料与视频（{fileCount} 份）
                              </span>
                              <label className="cursor-pointer rounded-lg bg-[var(--min-blue-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--min-blue-ink)] transition-opacity hover:opacity-85">
                                + 上传视频 / PDF / 文档
                                <input
                                  type="file"
                                  multiple
                                  accept="video/*,.pdf,.ppt,.pptx,.doc,.docx"
                                  className="hidden"
                                  onChange={(e) => {
                                    handleAddAttachments(course.id, e.target.files)
                                    e.target.value = ''
                                  }}
                                />
                              </label>
                            </div>

                            {(course.attachments ?? []).length > 0 ? (
                              <div className="space-y-1.5 pt-1">
                                {(course.attachments ?? []).map((att) => (
                                  <div
                                    key={att.id}
                                    className="flex items-center justify-between gap-2 rounded-lg bg-[var(--min-pod)] px-2.5 py-1.5 text-[11.5px]"
                                  >
                                    <div className="flex min-w-0 items-center gap-2">
                                      <span className="rounded bg-[var(--min-blue-soft)] px-1.5 py-0.5 text-[9.5px] font-semibold text-[var(--min-blue-ink)]">
                                        {TYPE_LABEL[att.type]}
                                      </span>
                                      <span className="truncate font-medium text-[var(--min-ink)]">
                                        {att.name}
                                      </span>
                                      <span className="shrink-0 text-[10.5px] text-[var(--min-ink-3)]">
                                        {att.sizeLabel}
                                      </span>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveAttachment(course.id, att.id)}
                                      className="text-[11px] text-[var(--min-ink-3)] hover:text-[var(--min-coral-ink)]"
                                    >
                                      移除
                                    </button>
                                  </div>
                                ))}
                              </div>
                            ) : fileCount > 0 ? (
                              <p className="text-[11px] text-[var(--min-ink-3)]">
                                已绑定：{course.fileName}（可继续点击右侧按钮添加更多视频或 PDF）
                              </p>
                            ) : (
                              <p className="text-[11px] text-[var(--min-ink-3)]">
                                暂未上传文件，后续点击右侧按钮即可上传视频或 PDF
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
    </div>
  )
}
