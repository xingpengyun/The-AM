import { useMemo, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import Ico from '@/components/Ico'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  assignTrainingTask,
  completeCourseChapter,
  submitCourseExam,
  trainingCourses,
  useInspectionTrainingStore
} from '@/data/inspection-training'
import { toast } from '@/lib/toast'
import type { TrainingAssignment } from '@/types/domain'

type TrainingTab = 'tasks' | 'courses' | 'learn'
type TrainingMode = 'hq' | 'learner'

function taskStatusBadge(status: TrainingAssignment['status']): {
  label: string
  variant: 'default' | 'sky' | 'mint' | 'sakura'
} {
  if (status === 'passed') return { label: '已考核认证', variant: 'mint' }
  if (status === 'learning') return { label: '学习中', variant: 'sky' }
  if (status === 'failed') return { label: '未及格待补考', variant: 'sakura' }
  return { label: '未开始', variant: 'default' }
}

export default function TrainingView() {
  const navigate = useNavigate()
  const { stores, assignments } = useInspectionTrainingStore()

  const [tab, setTab] = useState<TrainingTab>('tasks')
  const [mode, setMode] = useState<TrainingMode>('hq')
  const [sourceFilter, setSourceFilter] = useState<'all' | 'plan' | 'inspection_retrain'>('all')

  const [newStoreId, setNewStoreId] = useState(stores[0]?.id ?? 'st-km-01')
  const [newTrainee, setNewTrainee] = useState('')
  const [newRole, setNewRole] = useState<TrainingAssignment['traineeRole']>('店员')
  const [newCourseId, setNewCourseId] = useState(trainingCourses[0]?.id ?? 'crs-food-safety')
  const [newDueDate, setNewDueDate] = useState('2026-12-10')

  const [activeTaskId, setActiveTaskId] = useState<string>(assignments[0]?.id ?? '')
  const [activeChapterId, setActiveChapterId] = useState<string>('')
  const [quizOpen, setQuizOpen] = useState(false)
  const [answers, setAnswers] = useState<Record<string, number>>({})
  const [lastExamResult, setLastExamResult] = useState<{
    taskId: string
    score: number
    passed: boolean
  } | null>(null)

  const activeTask = useMemo(
    () => assignments.find((a) => a.id === activeTaskId) ?? assignments[0],
    [assignments, activeTaskId]
  )

  const activeCourse = useMemo(
    () => trainingCourses.find((c) => c.id === activeTask?.courseId) ?? trainingCourses[0],
    [activeTask]
  )

  const currentChapter = useMemo(() => {
    if (!activeCourse) return null
    return (
      activeCourse.chapters.find((c) => c.id === activeChapterId) ?? activeCourse.chapters[0] ?? null
    )
  }, [activeCourse, activeChapterId])

  const filteredAssignments = useMemo(() => {
    if (sourceFilter === 'all') return assignments
    return assignments.filter((a) => a.source === sourceFilter)
  }, [assignments, sourceFilter])

  const stats = useMemo(() => {
    const passed = assignments.filter((a) => a.status === 'passed').length
    const retrain = assignments.filter((a) => a.source === 'inspection_retrain').length
    const pending = assignments.filter((a) => a.status !== 'passed').length
    const passRate = assignments.length > 0 ? Math.round((passed / assignments.length) * 100) : 0
    return {
      totalTasks: assignments.length,
      passed,
      retrain,
      pending,
      passRate,
      courseCount: trainingCourses.length
    }
  }, [assignments])

  function handleAssignTask(e: FormEvent<HTMLFormElement>): void {
    e.preventDefault()
    try {
      const created = assignTrainingTask({
        storeId: newStoreId,
        traineeName: newTrainee,
        traineeRole: newRole,
        courseId: newCourseId,
        dueDate: newDueDate
      })
      toast(`已下发培训任务给「${created.storeName} · ${created.traineeName}」`, 'success')
      setNewTrainee('')
    } catch (err) {
      toast(err instanceof Error ? err.message : '任务下发失败', 'warning')
    }
  }

  function openTaskInLearner(task: TrainingAssignment): void {
    const course = trainingCourses.find((c) => c.id === task.courseId)
    setActiveTaskId(task.id)
    setActiveChapterId(course?.chapters[0]?.id ?? '')
    setQuizOpen(false)
    setAnswers({})
    setLastExamResult(null)
    setTab('learn')
  }

  function handleCompleteChapter(): void {
    if (!activeTask || !currentChapter) return
    completeCourseChapter(activeTask.id, currentChapter.id)
    toast(`已完成「${currentChapter.title}」学习打卡`, 'success')
  }

  function handleSubmitQuiz(): void {
    if (!activeTask || !activeCourse) return
    const unanswered = activeCourse.questions.some((q) => answers[q.id] === undefined)
    if (unanswered) {
      toast('请先完成全部题目再交卷', 'warning')
      return
    }
    const result = submitCourseExam(activeTask.id, answers)
    setLastExamResult({ taskId: activeTask.id, ...result })
    toast(
      result.passed
        ? `恭喜通过认证！得分 ${result.score} 分`
        : `本次得分 ${result.score} 分（未达 ${activeCourse.passScore} 分），请复习后补考`,
      result.passed ? 'success' : 'warning'
    )
  }

  return (
    <div className="space-y-5">
      {/* 与全周期总览对齐的页头与视角切换 */}
      <header className="flex flex-col items-start gap-3 px-1 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between sm:gap-4">
        <div>
          <h1 className="text-[28px] font-bold tracking-[-0.03em] text-[var(--min-ink)]">
            加盟商培训中心（微未培训易）
          </h1>
          <p className="mt-1 text-[12.5px] text-[var(--min-ink-2)]">
            {trainingCourses.length} 门标准 SOP 课程 · S6 开业前认证 · 线上学习打卡与题库考核 · 巡店定向补训
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-1 rounded-[8px] border border-[var(--min-frosted-border)] bg-[var(--min-frosted)] p-1">
            <button
              type="button"
              onClick={() => setMode('hq')}
              className={`rounded-[6px] px-3.5 py-1.5 text-[12px] font-semibold transition-all ${
                mode === 'hq'
                  ? 'bg-[var(--min-black)] text-[var(--min-black-ink)]'
                  : 'text-[var(--min-ink-2)] hover:text-[var(--min-ink)]'
              }`}
            >
              总部培训管理视角
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('learner')
                setTab('learn')
              }}
              className={`rounded-[6px] px-3.5 py-1.5 text-[12px] font-semibold transition-all ${
                mode === 'learner'
                  ? 'bg-[var(--min-black)] text-[var(--min-black-ink)]'
                  : 'text-[var(--min-ink-2)] hover:text-[var(--min-ink)]'
              }`}
            >
              加盟商 / 学员端体验
            </button>
          </div>

          <button
            type="button"
            className="min-pill-btn inline-flex items-center gap-1.5"
            onClick={() => navigate('/inspection')}
          >
            <Ico name="clipboard" size={13} />
            前往督导巡店
          </button>
        </div>
      </header>

      {/* 核心悬浮磨砂指标卡 + Tab 导航 */}
      <section className="min-frosted-card p-6">
        <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
          <div className="min-pod p-4">
            <span className="text-[11px] font-semibold text-[var(--min-ink-3)]">累计培训任务</span>
            <div className="mt-2 flex items-baseline gap-2">
              <b className="text-[28px] font-bold tracking-tight tabular-nums text-[var(--min-ink)]">
                {stats.totalTasks}
              </b>
              <span className="rounded-full bg-[var(--min-blue-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--min-blue-ink)]">
                门店指派
              </span>
            </div>
          </div>

          <div className="min-pod p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-[var(--min-ink-3)]">已考核拿证</span>
              <span className="text-[12px] font-bold tabular-nums text-[var(--min-mint-ink)]">
                {stats.passRate}%
              </span>
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <b className="text-[28px] font-bold tracking-tight tabular-nums text-[var(--min-ink)]">
                {stats.passed}
              </b>
              <span className="text-[12px] text-[var(--min-ink-3)]">/ {stats.totalTasks} 人次</span>
            </div>
            <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--min-pod-soft)]">
              <div
                className="h-full rounded-full bg-[var(--min-mint)] transition-all duration-300"
                style={{ width: `${stats.passRate}%` }}
              />
            </div>
          </div>

          <div className="min-pod p-4">
            <span className="text-[11px] font-semibold text-[var(--min-ink-3)]">巡店触发补训</span>
            <div className="mt-2 flex items-baseline gap-2">
              <b className="text-[28px] font-bold tracking-tight tabular-nums text-[var(--min-ink)]">
                {stats.retrain}
              </b>
              <span className="rounded-full bg-[var(--min-coral-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--min-coral-ink)]">
                以考代训
              </span>
            </div>
          </div>

          <div className="min-pod p-4">
            <span className="text-[11px] font-semibold text-[var(--min-ink-3)]">标准 SOP 课程库</span>
            <div className="mt-2 flex items-baseline gap-2">
              <b className="text-[28px] font-bold tracking-tight tabular-nums text-[var(--min-ink)]">
                {stats.courseCount}
              </b>
              <span className="rounded-full bg-[var(--min-lavender-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--min-lavender-ink)]">
                含配套题库
              </span>
            </div>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-1.5 border-t border-[var(--min-frosted-border)] pt-4">
          {(
            [
              { key: 'tasks', label: `培训任务与认证追踪 (${stats.pending} 待完成)`, icon: 'users' },
              { key: 'courses', label: 'SOP 课程与题库目录', icon: 'book' },
              { key: 'learn', label: '在线学习与考试端', icon: 'play' }
            ] as const
          ).map((item) => {
            const active = tab === item.key
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={`inline-flex items-center gap-1.5 rounded-[8px] px-3.5 py-2 text-[12px] font-semibold transition-all ${
                  active
                    ? 'bg-[var(--min-black)] text-[var(--min-black-ink)]'
                    : 'bg-[var(--min-pod)] text-[var(--min-ink-2)] hover:text-[var(--min-ink)]'
                }`}
              >
                <Ico name={item.icon} size={14} />
                {item.label}
              </button>
            )
          })}
        </div>
      </section>

      {/* Tab 1: 培训任务与认证追踪 */}
      {tab === 'tasks' ? (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
          <section className="min-frosted-card p-6 xl:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[15.5px] font-bold text-[var(--min-ink)]">门店学习与认证进度</h2>
                <p className="mt-0.5 text-[11.5px] text-[var(--min-ink-3)]">
                  点击右侧「进入学习 / 考试」可直接以学员身份体验 SOP 打卡与答题
                </p>
              </div>
              <div className="inline-flex items-center gap-1 rounded-[8px] border border-[var(--min-frosted-border)] bg-[var(--min-frosted)] p-1">
                {(
                  [
                    { key: 'all', label: '全部任务' },
                    { key: 'plan', label: '常规培训' },
                    { key: 'inspection_retrain', label: '巡店补训' }
                  ] as const
                ).map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => setSourceFilter(f.key)}
                    className={`rounded-[6px] px-3 py-1 text-[11.5px] font-semibold transition-all ${
                      sourceFilter === f.key
                        ? 'bg-[var(--min-black)] text-[var(--min-black-ink)]'
                        : 'text-[var(--min-ink-2)] hover:text-[var(--min-ink)]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4 space-y-3">
              {filteredAssignments.map((task) => {
                const stBadge = taskStatusBadge(task.status)
                return (
                  <div key={task.id} className="min-pod p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant={stBadge.variant}>{stBadge.label}</Badge>
                          {task.source === 'inspection_retrain' ? (
                            <Badge variant="lemon">巡店联动补训</Badge>
                          ) : (
                            <Badge variant="default">计划指派</Badge>
                          )}
                          <span className="text-[13.5px] font-semibold text-[var(--min-ink)]">
                            {task.courseTitle}
                          </span>
                        </div>
                        <div className="text-[11.5px] text-[var(--min-ink-2)]">
                          门店：{task.storeName} · 学员：{task.traineeName}（{task.traineeRole}） ·
                          截止：{task.dueDate}
                        </div>
                      </div>

                      <button
                        type="button"
                        className="min-pill-btn inline-flex items-center gap-1.5"
                        onClick={() => openTaskInLearner(task)}
                      >
                        <Ico name="play" size={12} />
                        进入学习 / 考试
                      </button>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-4 text-[11.5px]">
                      <div className="flex flex-1 items-center gap-2">
                        <span className="text-[var(--min-ink-3)]">学习进度</span>
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--min-pod-soft)]">
                          <div
                            className="h-full rounded-full bg-[var(--min-black)] transition-all"
                            style={{ width: `${task.progressPct}%` }}
                          />
                        </div>
                        <span className="font-semibold tabular-nums text-[var(--min-ink)]">
                          {task.progressPct}%
                        </span>
                      </div>
                      {task.examScore !== undefined ? (
                        <span className="font-semibold text-[var(--min-ink)]">
                          考核成绩：{task.examScore} 分
                          {task.certifiedAt ? `（${task.certifiedAt} 取证）` : ''}
                        </span>
                      ) : null}
                    </div>
                  </div>
                )
              })}
            </div>
          </section>

          <section className="min-frosted-card p-6">
            <h2 className="text-[15.5px] font-bold text-[var(--min-ink)]">下发新培训任务</h2>
            <p className="mt-0.5 text-[11.5px] text-[var(--min-ink-3)]">
              为指定门店店长、店员或加盟商指派 SOP 课程与考核期限
            </p>
            <form onSubmit={handleAssignTask} className="mt-4 space-y-3 text-[13px]">
              <label className="block space-y-1">
                <span className="text-[11.5px] font-semibold text-[var(--min-ink-2)]">目标门店</span>
                <select
                  value={newStoreId}
                  onChange={(e) => setNewStoreId(e.target.value)}
                  className="w-full rounded-lg border border-[var(--min-frosted-border)] bg-[var(--min-pod)] px-3 py-2 text-[12.5px] text-[var(--min-ink)]"
                >
                  {stores.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}（店长：{s.managerName}）
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="block space-y-1">
                  <span className="text-[11.5px] font-semibold text-[var(--min-ink-2)]">学员姓名</span>
                  <input
                    type="text"
                    value={newTrainee}
                    onChange={(e) => setNewTrainee(e.target.value)}
                    placeholder="默认门店店长"
                    className="w-full rounded-lg border border-[var(--min-frosted-border)] bg-[var(--min-pod)] px-3 py-2 text-[12.5px] text-[var(--min-ink)]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11.5px] font-semibold text-[var(--min-ink-2)]">岗位角色</span>
                  <select
                    value={newRole}
                    onChange={(e) =>
                      setNewRole(e.target.value as TrainingAssignment['traineeRole'])
                    }
                    className="w-full rounded-lg border border-[var(--min-frosted-border)] bg-[var(--min-pod)] px-3 py-2 text-[12.5px] text-[var(--min-ink)]"
                  >
                    <option value="店长">店长</option>
                    <option value="店员">店员</option>
                    <option value="加盟商">加盟商</option>
                  </select>
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-[11.5px] font-semibold text-[var(--min-ink-2)]">指派课程</span>
                <select
                  value={newCourseId}
                  onChange={(e) => setNewCourseId(e.target.value)}
                  className="w-full rounded-lg border border-[var(--min-frosted-border)] bg-[var(--min-pod)] px-3 py-2 text-[12.5px] text-[var(--min-ink)]"
                >
                  {trainingCourses.map((c) => (
                    <option key={c.id} value={c.id}>
                      [{c.stageTag}] {c.title}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="text-[11.5px] font-semibold text-[var(--min-ink-2)]">要求完成日期</span>
                <input
                  type="date"
                  value={newDueDate}
                  onChange={(e) => setNewDueDate(e.target.value)}
                  className="w-full rounded-lg border border-[var(--min-frosted-border)] bg-[var(--min-pod)] px-3 py-2 text-[12.5px] text-[var(--min-ink)]"
                />
              </label>

              <Button type="submit" className="w-full">
                确认下发培训任务
              </Button>
            </form>
          </section>
        </div>
      ) : null}

      {/* Tab 2: SOP 课程与题库目录 */}
      {tab === 'courses' ? (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {trainingCourses.map((course) => (
            <section key={course.id} className="min-frosted-card flex flex-col justify-between p-6">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge variant="sky">{course.category}</Badge>
                    <Badge variant="default">{course.stageTag} 阶段</Badge>
                    <Badge variant={course.format === 'video' ? 'lavender' : 'mint'}>
                      {course.format === 'video' ? '视频课' : '图文 SOP'}
                    </Badge>
                  </div>
                  <span className="text-[11.5px] text-[var(--min-ink-3)]">{course.durationMin} 分钟</span>
                </div>

                <h3 className="mt-3 text-[15.5px] font-bold text-[var(--min-ink)]">{course.title}</h3>
                <p className="mt-1 text-[12px] text-[var(--min-ink-2)]">{course.summary}</p>

                <div className="min-pod mt-3.5 space-y-1.5 p-3.5 text-[12px]">
                  <div className="font-semibold text-[var(--min-ink)]">
                    课程章节（{course.chapters.length} 节）：
                  </div>
                  {course.chapters.map((ch) => (
                    <div
                      key={ch.id}
                      className="flex items-center justify-between text-[11.5px] text-[var(--min-ink-2)]"
                    >
                      <span>{ch.title}</span>
                      <span className="tabular-nums text-[var(--min-ink-3)]">{ch.durationMin} min</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-[var(--min-frosted-border)] pt-3.5 text-[12px]">
                <span className="text-[var(--min-ink-3)]">
                  配套考题 {course.questions.length} 道 · 及格线 {course.passScore} 分
                </span>
                <button
                  type="button"
                  className="min-pill-btn"
                  onClick={() => {
                    const matched = assignments.find((a) => a.courseId === course.id)
                    if (matched) {
                      openTaskInLearner(matched)
                    } else {
                      setNewCourseId(course.id)
                      setTab('tasks')
                      toast('请在右侧表单选择门店后下发该课程', 'info')
                    }
                  }}
                >
                  学习 / 指派
                </button>
              </div>
            </section>
          ))}
        </div>
      ) : null}

      {/* Tab 3: 在线学习与考试端 */}
      {tab === 'learn' ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <section className="min-frosted-card p-6">
            <div className="space-y-2.5">
              <label className="block space-y-1">
                <span className="text-[11.5px] font-semibold text-[var(--min-ink-3)]">当前学习任务</span>
                <select
                  value={activeTask?.id ?? ''}
                  onChange={(e) => {
                    const found = assignments.find((a) => a.id === e.target.value)
                    if (found) openTaskInLearner(found)
                  }}
                  className="w-full rounded-lg border border-[var(--min-frosted-border)] bg-[var(--min-pod)] px-3 py-2 text-[12px] font-semibold text-[var(--min-ink)]"
                >
                  {assignments.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.storeName} · {a.traineeName} - {a.courseTitle}
                    </option>
                  ))}
                </select>
              </label>

              {activeTask ? (
                <div className="min-pod p-3 text-[12px]">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[var(--min-ink)]">
                      完成度：{activeTask.progressPct}%
                    </span>
                    <Badge variant={taskStatusBadge(activeTask.status).variant}>
                      {taskStatusBadge(activeTask.status).label}
                    </Badge>
                  </div>
                </div>
              ) : null}
            </div>

            <div className="mt-4 space-y-2">
              <div className="text-[11.5px] font-semibold text-[var(--min-ink-3)]">SOP 章节目录</div>
              {activeCourse?.chapters.map((ch) => {
                const done = activeTask?.completedChapterIds.includes(ch.id)
                const isCurrent = !quizOpen && currentChapter?.id === ch.id
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => {
                      setQuizOpen(false)
                      setActiveChapterId(ch.id)
                    }}
                    className={`min-pod flex w-full items-center justify-between p-3 text-left text-[12px] transition-all ${
                      isCurrent ? 'font-semibold ring-2 ring-[var(--min-black)]' : 'hover:opacity-90'
                    }`}
                  >
                    <span className="pr-2 text-[var(--min-ink)]">{ch.title}</span>
                    {done ? (
                      <Badge variant="mint">已打卡</Badge>
                    ) : (
                      <span className="shrink-0 text-[var(--min-ink-3)]">{ch.durationMin}m</span>
                    )}
                  </button>
                )
              })}

              <Button
                className="mt-3 w-full"
                variant={quizOpen ? 'default' : 'outline'}
                onClick={() => setQuizOpen(true)}
              >
                <Ico name="trophy" size={14} />
                进入在线认证考试（{activeCourse?.questions.length ?? 0} 题）
              </Button>
            </div>
          </section>

          <section className="min-frosted-card p-6 lg:col-span-2">
            {!quizOpen && currentChapter && activeCourse ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--min-frosted-border)] pb-3">
                  <div>
                    <div className="text-[11.5px] text-[var(--min-ink-3)]">{activeCourse.title}</div>
                    <h2 className="text-[16px] font-bold text-[var(--min-ink)]">{currentChapter.title}</h2>
                  </div>
                  <Badge variant={activeCourse.format === 'video' ? 'lavender' : 'mint'}>
                    {activeCourse.format === 'video' ? '视频实操课' : '标准图文 SOP'}
                  </Badge>
                </div>

                {activeCourse.format === 'video' ? (
                  <div className="min-pod flex h-48 flex-col items-center justify-center text-center">
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--min-black)] text-[var(--min-black-ink)]">
                      <Ico name="play" size={20} />
                    </div>
                    <div className="mt-2.5 text-[13.5px] font-semibold text-[var(--min-ink)]">
                      {currentChapter.title}
                    </div>
                    <div className="mt-1 text-[11.5px] text-[var(--min-ink-3)]">
                      标准实操演示视频播放器占位（{currentChapter.durationMin} 分钟）
                    </div>
                  </div>
                ) : null}

                <div className="min-pod p-4 text-[13.5px] leading-relaxed text-[var(--min-ink)]">
                  {currentChapter.content}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--min-frosted-border)] pt-4">
                  <span className="text-[11.5px] text-[var(--min-ink-3)]">
                    学习完毕请点击右侧打卡，全部章节完成后即可参加认证考试
                  </span>
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" onClick={handleCompleteChapter}>
                      <Ico name="check" size={14} />
                      打卡完成本节
                    </Button>
                    <Button size="sm" onClick={() => setQuizOpen(true)}>
                      立即参加考试
                    </Button>
                  </div>
                </div>
              </div>
            ) : activeCourse ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--min-frosted-border)] pb-3">
                  <div>
                    <div className="text-[11.5px] text-[var(--min-ink-3)]">在线认证考核</div>
                    <h2 className="text-[16px] font-bold text-[var(--min-ink)]">{activeCourse.title}</h2>
                  </div>
                  <Badge variant="sky">及格线：{activeCourse.passScore} 分</Badge>
                </div>

                {lastExamResult && lastExamResult.taskId === activeTask?.id ? (
                  <div className="min-pod p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-[15px] font-bold text-[var(--min-ink)]">
                        本次考试得分：{lastExamResult.score} 分
                      </span>
                      <Badge variant={lastExamResult.passed ? 'mint' : 'sakura'}>
                        {lastExamResult.passed ? '认证通过' : '未达及格线'}
                      </Badge>
                    </div>
                  </div>
                ) : null}

                <div className="space-y-3">
                  {activeCourse.questions.map((q, qIdx) => {
                    const picked = answers[q.id]
                    const showExplain =
                      lastExamResult && lastExamResult.taskId === activeTask?.id
                    return (
                      <div key={q.id} className="min-pod p-4">
                        <div className="text-[13.5px] font-semibold text-[var(--min-ink)]">
                          {qIdx + 1}. {q.prompt}
                        </div>
                        <div className="mt-3 space-y-2">
                          {q.options.map((opt, optIdx) => {
                            const selected = picked === optIdx
                            return (
                              <label
                                key={opt}
                                className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-[12px] transition-colors ${
                                  selected
                                    ? 'border-[var(--min-black)] bg-[var(--min-pod-soft)] font-semibold text-[var(--min-ink)]'
                                    : 'border-[var(--line)] text-[var(--min-ink-2)] hover:bg-[var(--min-pod-soft)]'
                                }`}
                              >
                                <input
                                  type="radio"
                                  name={q.id}
                                  checked={selected}
                                  onChange={() =>
                                    setAnswers((prev) => ({ ...prev, [q.id]: optIdx }))
                                  }
                                />
                                <span>{opt}</span>
                              </label>
                            )
                          })}
                        </div>
                        {showExplain ? (
                          <div className="mt-2.5 text-[11.5px] text-[var(--min-ink-2)]">
                            解析：{q.explanation}
                          </div>
                        ) : null}
                      </div>
                    )
                  })}
                </div>

                <div className="flex justify-end gap-2 border-t border-[var(--min-frosted-border)] pt-4">
                  <Button variant="outline" onClick={() => setQuizOpen(false)}>
                    返回 SOP 学习
                  </Button>
                  <Button onClick={handleSubmitQuiz}>提交答卷并判分</Button>
                </div>
              </div>
            ) : null}
          </section>
        </div>
      ) : null}
    </div>
  )
}
