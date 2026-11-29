import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import Ico from '@/components/Ico'
import ProvinceMap from '@/components/ProvinceMap'
import TaskFormModal from '@/components/TaskFormModal'
import TaskFormContent from '@/components/TaskFormContent'
import TaskStatusBadge from '@/components/TaskStatusBadge'
import { echarts, type EChartsCoreOption } from '@/lib/echarts'
import { useWorkspaceTheme, type Theme } from '@/lib/theme'
import { departmentOfParam, isStageKey, stageByKey, stages } from '@/data/org'
import { childTasksOf, taskTriggerLabels, tasksOf, tasksOfDepartment, triggerTypeOf } from '@/data/tasks'
import { getTaskRecord, type TaskRecord } from '@/data/task-records'
import type { StandardTask, TaskStatus } from '@/types/domain'
import {
  fmtNum,
  provinceByShort,
  provinceOrders,
  provinceStoreTotal,
  storesOfProvince,
  topProvinces
} from '@/data/business'
import './DeptOverview.css'

/* ------------------------------ 看板数据 ------------------------------ */

const totalStores = provinceStoreTotal
const provinceCount = provinceOrders.length
const monthAmountTotal = provinceOrders.reduce((s, p) => s + p.amount, 0)

const lastMonthNew = 26
const monthGrowth = +((lastMonthNew / totalStores) * 100).toFixed(1)

/* 直营 / 加盟拆分：项目暂无该字段，按演示口径占位 */
const directShare = 63.4
const directStores = Math.round((totalStores * directShare) / 100)
const franchiseStores = totalStores - directStores
const franchiseShare = +(100 - directShare).toFixed(1)

const months = ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月']

/* 月销售额：以现有省份订单金额合计为本月基准，向前按淡旺季系数回推 */
const MONTH_FACTORS = [0.71, 0.745, 0.78, 0.805, 0.83, 0.855, 0.88, 0.9, 0.925, 0.95, 0.975, 1]
const monthlySales = MONTH_FACTORS.map((f) => +((monthAmountTotal * f) / 10000).toFixed(1))
const salesNowText = `${fmtNum(monthlySales[11])} 万`

/* 会员：占位演示数据 */
const memberTotal = 2986140
const memberNew = 38420
const memberActive = 1126400
const memberSpark = [2180, 2240, 2310, 2285, 2405, 2468, 2522, 2604, 2640, 2705, 2782, 2861]

/* 门店增长：占位演示数据（新开 / 关闭） */
const openedSeries = [38, 42, 46, 44, 50, 52, 55, 58, 56, 60, 64, 68]
const closedSeries = [18, 20, 19, 22, 21, 23, 25, 24, 26, 27, 28, 30]
const netAdd = openedSeries.reduce((s, v) => s + v, 0) - closedSeries.reduce((s, v) => s + v, 0)
const thisMonthOpen = openedSeries[11]
const thisMonthClose = closedSeries[11]
const netRate = +(((thisMonthOpen - thisMonthClose) / totalStores) * 100).toFixed(1)

/* TOP 5 省份：沿用 business.ts 的订单排名，门店数按同一口径推导 */
const topMaxStores = Math.max(...topProvinces.map((p) => storesOfProvince(provinceByShort[p.name])))
const topRows = topProvinces.map((p) => {
  const stores = storesOfProvince(provinceByShort[p.name])
  return { name: p.name, stores, pct: Math.round((stores / topMaxStores) * 100) }
})
const topStoreTotal = topRows.reduce((s, p) => s + p.stores, 0)
const topShare = ((topStoreTotal / totalStores) * 100).toFixed(1)

const today = new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit' })
  .format(new Date())
  .replace(/\//g, '-')

/* ------------------------------ 小图表 ------------------------------ */

const axisPointerLabel = { backgroundColor: '#14151E', borderRadius: 4, fontSize: 10 }

/* 子任务分支连线：每个子任务一条线，颜色逐一对应 */
const BRANCH_LINE_COLORS = [
  'var(--min-lavender)',
  'var(--min-blue)',
  'var(--min-mint)',
  'var(--min-amber)',
  'var(--min-coral)'
]

/* 图表里的浮层与空槽色：跟随主题，避免深色下白底/浅灰条刺眼 */
function chartInk(theme: Theme) {
  const dark = theme === 'dark'
  return {
    tooltipBg: dark ? 'rgba(13,14,23,.98)' : 'rgba(255,255,255,.98)',
    tooltipBorder: dark ? 'rgba(255,255,255,.1)' : '#E7E8EE',
    tooltipShadow: dark ? 'rgba(0,0,0,.7)' : 'rgba(36,36,41,.14)',
    tooltipInk: dark ? '#F2F0F5' : '#17181C',
    tooltipMuted: dark ? '#B7B3BE' : '#5B5F6B',
    barIdle: dark ? '#25252F' : '#ECEDF2',
    accent: dark ? '#8FA6FF' : '#3E63DD',
    accentSoft: dark ? '#B79BFF' : '#7C4EE0',
    warm: dark ? '#E8C06A' : '#B7791F',
    grid: dark ? '#25252F' : '#F0F0F3'
  }
}

function salesOption(theme: Theme): EChartsCoreOption {
  const ink = chartInk(theme)
  const max = Math.max(...monthlySales) * 1.12
  const activeBar = new echarts.graphic.LinearGradient(0, 0, 0, 1, [
    { offset: 0, color: theme === 'dark' ? '#C4B5FD' : '#867BF7' },
    { offset: 1, color: theme === 'dark' ? '#8B5CF6' : '#5A4ECF' }
  ])
  return {
    backgroundColor: 'transparent',
    animationDuration: 700,
    grid: { left: 2, right: 2, top: 8, bottom: 2 },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow', shadowStyle: { color: theme === 'dark' ? 'rgba(255,255,255,.04)' : 'rgba(36,36,41,.05)' } },
      backgroundColor: ink.tooltipBg,
      borderColor: ink.tooltipBorder,
      borderWidth: 1,
      padding: [7, 10],
      extraCssText: `border-radius:8px;box-shadow:0 12px 26px -20px ${ink.tooltipShadow};`,
      textStyle: { color: ink.tooltipInk, fontSize: 10.5 },
      formatter: (params: unknown) => {
        const list = params as { axisValue: string; value: number }[]
        return `${list[0].axisValue} · ¥${fmtNum(list[0].value)} 万`
      }
    },
    xAxis: { type: 'category', data: months, show: false },
    yAxis: {
      type: 'value',
      max,
      show: true,
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { show: false },
      splitLine: { show: true, lineStyle: { color: ink.grid, type: 'dashed' } }
    },
    series: [
      {
        type: 'bar',
        barWidth: '56%',
        data: monthlySales.map((v, i) => ({
          value: v,
          itemStyle: {
            color: i === monthlySales.length - 1 ? activeBar : ink.barIdle,
            borderRadius: [4, 4, 4, 4]
          }
        }))
      }
    ]
  }
}

function memberOption(theme: Theme): EChartsCoreOption {
  const dark = theme === 'dark'
  const areaTop = dark ? 'rgba(125,211,232,.24)' : 'rgba(0,184,217,.2)'
  const areaEnd = dark ? 'rgba(125,211,232,0)' : 'rgba(0,184,217,0)'
  return {
    backgroundColor: 'transparent',
    animationDuration: 800,
    grid: { left: 0, right: 0, top: 4, bottom: 0 },
    xAxis: { type: 'category', data: memberSpark.map((_, i) => String(i + 1)), show: false, boundaryGap: false },
    yAxis: { type: 'value', show: false, min: Math.min(...memberSpark) * 0.9 },
    series: [
      {
        type: 'line',
        smooth: true,
        symbol: 'none',
        data: memberSpark,
        lineStyle: {
          width: 2,
          color: dark ? '#B79BFF' : '#7C4EE0',
          shadowColor: dark ? 'rgba(125,211,232,.28)' : 'rgba(0,184,217,.12)',
          shadowBlur: dark ? 8 : 4
        },
        areaStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: areaTop },
            { offset: 1, color: areaEnd }
          ])
        }
      }
    ]
  }
}

function trendOption(theme: Theme): EChartsCoreOption {
  const ink = chartInk(theme)
  return {
    backgroundColor: 'transparent',
    animationDuration: 800,
    grid: { left: 2, right: 2, top: 6, bottom: 4 },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'line', lineStyle: { color: theme === 'dark' ? 'rgba(183,166,248,.4)' : 'rgba(36,36,41,.18)' }, label: axisPointerLabel },
      backgroundColor: ink.tooltipBg,
      borderColor: ink.tooltipBorder,
      borderWidth: 1,
      padding: [7, 10],
      extraCssText: `border-radius:8px;box-shadow:0 12px 26px -20px ${ink.tooltipShadow};`,
      textStyle: { color: ink.tooltipInk, fontSize: 10.5 },
      formatter: (params: unknown) => {
        const list = params as { axisValue: string; seriesName: string; value: number }[]
        const head = `<div style="font-weight:700;margin-bottom:3px;">${list[0].axisValue}</div>`
        return (
          head +
          list
            .map(
              (p) =>
                `<div style="display:flex;justify-content:space-between;gap:14px;">` +
                `<span style="color:${ink.tooltipMuted};">${p.seriesName}</span><b>${p.value}</b></div>`
            )
            .join('')
        )
      }
    },
    xAxis: { type: 'category', data: months, show: false, boundaryGap: false },
    yAxis: {
      type: 'value',
      show: true,
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { show: false },
      splitLine: { show: true, lineStyle: { color: ink.grid, type: 'dashed' } }
    },
    series: [
      {
        name: '新开',
        type: 'line',
        smooth: true,
        symbol: 'none',
        data: openedSeries,
        lineStyle: {
          width: 2.2,
          color: ink.accent,
          shadowColor: theme === 'dark' ? 'rgba(183,166,248,.3)' : 'rgba(99,91,255,.12)',
          shadowBlur: theme === 'dark' ? 9 : 4
        },
        areaStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: theme === 'dark' ? 'rgba(183,166,248,.2)' : 'rgba(99,91,255,.16)' },
            { offset: 1, color: 'rgba(99,91,255,0)' }
          ])
        }
      },
      {
        name: '关闭',
        type: 'line',
        smooth: true,
        symbol: 'none',
        data: closedSeries,
        lineStyle: { width: 1.6, color: ink.warm }
      }
    ]
  }
}

export interface DeptOverviewProps {
  global?: boolean
}

export default function DeptOverview({ global = false }: DeptOverviewProps) {
  const location = useLocation()
  const navigate = useNavigate()
  const { dept: deptParam } = useParams()
  const theme = useWorkspaceTheme()

  /* 首页 = 跨部门全局视图；部门页只保留空壳，等待业务接入 */
  const isGlobal = global || location.pathname === '/home'
  const dept = isGlobal ? null : departmentOfParam(deptParam)

  /* 部门页：标准任务库决定的参与阶段与完成情况 */
  const deptTasks = dept ? tasksOfDepartment(dept.key) : []
  const deptStageKeys = new Set(deptTasks.map((task) => task.stage))
  const deptStages = stages.filter((stage) => deptStageKeys.has(stage.key))

  /* 部门页状态筛选、聚焦任务与弹窗填报 */
  const [searchParams, setSearchParams] = useSearchParams()
  const stageQuery = searchParams.get('stage')
  const defaultStageKey = deptStages[0]?.key ?? null

  const [taskQuery, setTaskQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'todo' | 'active' | 'done'>('all')
  const [focusedStageKey, setFocusedStageKey] = useState<string | null>(() =>
    stageQuery && isStageKey(stageQuery) && deptStages.some((s) => s.key === stageQuery)
      ? stageQuery
      : defaultStageKey
  )
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null)
  const [detailMode, setDetailMode] = useState<'list' | 'record'>('list')
  const [modalTask, setModalTask] = useState<StandardTask | null>(null)
  const [recordVersion, setRecordVersion] = useState(0)

  /*
   * 阶段选择写入 URL（?stage=s1），刷新后停在同一阶段。
   * 旧的 stage=all 或非法值不再恢复，统一回落到该部门的第一个阶段（S1）。
   */
  useEffect(() => {
    if (isGlobal) return
    const valid = Boolean(
      stageQuery && isStageKey(stageQuery) && deptStages.some((s) => s.key === stageQuery)
    )
    const next = valid ? stageQuery : defaultStageKey
    setFocusedStageKey(next)
    if (stageQuery !== next) {
      setSearchParams(next ? { stage: next } : {}, { replace: true })
    }
  }, [isGlobal, stageQuery, dept?.key])

  /* 切换部门时重置局域选中态 */
  useEffect(() => {
    setTaskQuery('')
    setStatusFilter('all')
    setSelectedTaskId(null)
    setDetailMode('list')
    setModalTask(null)
  }, [dept?.key])

  const selectTaskRecord = (task: StandardTask) => {
    setSelectedTaskId(task.id)
    setDetailMode('record')
  }

  const openTaskModal = (task: StandardTask) => {
    setSelectedTaskId(task.id)
    setModalTask(task)
  }

  const query = taskQuery.trim().toLowerCase()
  const taskRecordOf = (taskId: string) => {
    void recordVersion
    return getTaskRecord(taskId)
  }
  const taskStatusOf = (taskId: string): TaskStatus => taskRecordOf(taskId)?.status ?? 'todo'

  const statusCounts = deptTasks.reduce(
    (acc, task) => {
      const s = taskStatusOf(task.id)
      acc[s] += 1
      return acc
    },
    { todo: 0, doing: 0, review: 0, late: 0, done: 0 } as Record<TaskStatus, number>
  )
  const activeCount = statusCounts.doing + statusCounts.review + statusCounts.late

  const matchesSearch = (task: (typeof deptTasks)[number]): boolean => {
    if (!query) return true
    return (
      task.name.toLowerCase().includes(query) ||
      task.code.toLowerCase().includes(query) ||
      (task.partner ?? '').toLowerCase().includes(query)
    )
  }

  const matchesAll = (task: (typeof deptTasks)[number]): boolean => {
    if (!matchesSearch(task)) return false
    const s = taskStatusOf(task.id)
    if (statusFilter === 'todo') return s === 'todo'
    if (statusFilter === 'done') return s === 'done'
    if (statusFilter === 'active') return s === 'doing' || s === 'review' || s === 'late'
    return true
  }

  const visibleTasks = deptTasks.filter(matchesAll)
  const flowStages = focusedStageKey
    ? deptStages.filter((s) => s.key === focusedStageKey)
    : deptStages

  /* 将流转阶段展平为顺序卡片流：每个顶层任务一张卡片（如 L1、L2、L3），有子任务则紧跟分支卡片（如 L2a–L2d） */
  const flowSteps = flowStages.flatMap((stage) => {
    const stageTasksAll = dept ? tasksOf(dept.key, stage.key) : []
    const topTasks = stageTasksAll.filter((t) => !t.parent && matchesSearch(t))
    return topTasks.map((task) => ({
      stage,
      task,
      children: childTasksOf(task).filter(matchesSearch)
    }))
  })

  const selectedTask =
    deptTasks.find((t) => t.id === selectedTaskId) ?? visibleTasks[0] ?? deptTasks[0] ?? null
  const totalDone = statusCounts.done
  /*
   * 右侧记录流：普通填报按任务一条；L2 的每次沟通单独成条，
   * 保证「提交一次沟通 = 多一条记录」，并按时间倒序混排。
   */
  type RecordFeedItem =
    | { kind: 'record'; key: string; task: (typeof deptTasks)[number]; rec: TaskRecord; at: string }
    | {
        kind: 'comm'
        key: string
        task: (typeof deptTasks)[number]
        rec: TaskRecord
        comm: NonNullable<TaskRecord['communications']>[number]
        at: string
      }
  const deptRecordFeed: RecordFeedItem[] = deptTasks
    .flatMap<RecordFeedItem>((task) => {
      const rec = taskRecordOf(task.id)
      if (!rec) return []
      const comms = rec.communications ?? []
      const items: RecordFeedItem[] = comms.map((comm) => ({
        kind: 'comm',
        key: comm.id,
        task,
        rec,
        comm,
        at: comm.at
      }))
      if (comms.length === 0 || Boolean(rec.summary || rec.note)) {
        items.push({ kind: 'record', key: task.id, task, rec, at: rec.submittedAt })
      }
      return items
    })
    .sort((a, b) => b.at.localeCompare(a.at))

  const salesEl = useRef<HTMLDivElement | null>(null)
  const memberEl = useRef<HTMLDivElement | null>(null)
  const trendEl = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!isGlobal) return
    const charts: ReturnType<typeof echarts.init>[] = []

    const resizer = new ResizeObserver((entries) => {
      entries.forEach((entry) => {
        const instance = charts.find((c) => c.getDom() === entry.target)
        instance?.resize()
      })
    })

    const pending: ResizeObserver[] = []

    function mountChart(el: HTMLElement | null, option: EChartsCoreOption): void {
      if (!el) return
      const start = (): boolean => {
        /* 容器还没量出宽高时不要初始化，避免 ECharts 0 尺寸警告 */
        if (el.clientWidth === 0 || el.clientHeight === 0) return false
        const instance = echarts.init(el)
        instance.setOption(option)
        charts.push(instance)
        resizer.observe(el)
        return true
      }
      if (start()) return
      const waiter = new ResizeObserver(() => {
        if (!start()) return
        waiter.disconnect()
        const index = pending.indexOf(waiter)
        if (index >= 0) pending.splice(index, 1)
      })
      waiter.observe(el)
      pending.push(waiter)
    }

    /* 等两帧，确保卡片在路由过渡 / 布局完成后有真实宽高，避免 0 尺寸初始化警告 */
    let raf2 = 0
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        mountChart(salesEl.current, salesOption(theme))
        mountChart(memberEl.current, memberOption(theme))
        mountChart(trendEl.current, trendOption(theme))
      })
    })

    return () => {
      cancelAnimationFrame(raf1)
      cancelAnimationFrame(raf2)
      pending.forEach((waiter) => waiter.disconnect())
      pending.length = 0
      resizer.disconnect()
      charts.forEach((c) => c.dispose())
      charts.length = 0
    }
  }, [isGlobal, theme])

  return (
    <div className="page-dense home-page">
      {isGlobal ? (
        <>
          <header className="home-top">
            <div>
              <h1 className="home-title">全国门店分布看板</h1>
              <p className="home-meta">
                跨部门 · 全局视图 · 覆盖 {provinceCount} 个省级区域 · 更新于 {today}
              </p>
            </div>
          </header>

          <section className="dept-sec">
            <div className="dept-sec-head">
              <h2>规模总览</h2>
              <span>门店规模、结构，以及近 12 个月销售额与会员走势</span>
            </div>
            <div className="home-panel">
              <div className="home-cards home-cards-4">
                <article className="home-card home-kpi">
                  <div className="home-card-title">全国门店总数</div>
                  <div className="home-kpi-num">
                    {fmtNum(totalStores)}
                    <small>家</small>
                  </div>
                  <div className="home-kpi-meta">
                    <span className="home-delta">{monthGrowth}%</span>
                    <span>
                      较上月新增 {lastMonthNew} 家 · 覆盖 {provinceCount} 个省级区域
                    </span>
                  </div>
                </article>

                <article className="home-card">
                  <div className="home-card-title">门店结构</div>
                  <div className="home-split">
                    <div className="home-split-row">
                      <span className="home-split-name">直营门店</span>
                      <span className="home-split-val">
                        {fmtNum(directStores)}
                        <em>{directShare}%</em>
                      </span>
                    </div>
                    <div className="home-split-bar">
                      <i style={{ width: `${directShare}%` }}></i>
                    </div>
                    <div className="home-split-row">
                      <span className="home-split-name">加盟门店</span>
                      <span className="home-split-val">
                        {fmtNum(franchiseStores)}
                        <em>{franchiseShare}%</em>
                      </span>
                    </div>
                    <div className="home-split-bar">
                      <i className="soft" style={{ width: `${franchiseShare}%` }}></i>
                    </div>
                  </div>
                </article>

                <article className="home-card home-chart-card">
                  <div className="home-card-head">
                    <div>
                      <div className="home-card-title">月度销售额</div>
                      <div className="home-card-sub">近 12 个月 · 单位万元</div>
                    </div>
                    <span className="home-pill">+12.4%</span>
                  </div>
                  <div className="home-chart-value">
                    ¥{salesNowText}
                    <span>本月</span>
                  </div>
                  <div ref={salesEl} className="home-chart-box"></div>
                  <div className="home-axis">
                    <span>1月</span>
                    <span>6月</span>
                    <span>12月</span>
                  </div>
                </article>

                <article className="home-card home-chart-card">
                  <div className="home-card-head">
                    <div>
                      <div className="home-card-title">累计会员</div>
                      <div className="home-card-sub">本月新增 / 活跃会员</div>
                    </div>
                    <span className="home-pill">+8.2%</span>
                  </div>
                  <div className="home-chart-value">
                    {fmtNum(memberTotal)}
                    <span>人</span>
                  </div>
                  <div className="home-mem-sub">
                    <div>
                      本月新增<b>+{fmtNum(memberNew)}</b>
                    </div>
                    <div>
                      活跃会员<b>{fmtNum(memberActive)}</b>
                    </div>
                  </div>
                  <div ref={memberEl} className="home-chart-box"></div>
                </article>
              </div>
            </div>
          </section>

          <section className="dept-sec">
            <div className="dept-sec-head">
              <h2>区域分布</h2>
              <span>门店地理分布 · 供应链枢纽与 TOP 5 省份</span>
            </div>
            <div className="home-panel">
              <div className="home-region">
                <div className="home-map-wrap">
                  <ProvinceMap />
                </div>

                <div className="home-region-side">
                  <article className="home-card home-rank">
                    <div className="home-card-head">
                      <div>
                        <div className="home-card-title">门店 TOP 5 省份</div>
                        <div className="home-card-sub">占全国门店总量 {topShare}%</div>
                      </div>
                    </div>
                    <ul className="home-rank-list">
                      {topRows.map((p, i) => (
                        <li key={p.name}>
                          <span className="home-rank-idx">{i + 1}</span>
                          <div className="home-rank-main">
                            <div className="home-rank-line">
                              <b>{p.name}</b>
                              <span>{fmtNum(p.stores)} 家</span>
                            </div>
                            <div className="home-rank-bar">
                              <i style={{ width: `${p.pct}%` }}></i>
                            </div>
                          </div>
                        </li>
                      ))}
                    </ul>
                    <div className="home-rank-foot">
                      <span>口径：直营 + 加盟门店</span>
                    </div>
                  </article>

                  <article className="home-card home-rings">
                    <div className="home-ring">
                      <div className="home-ring-g">
                        <div
                          className="home-ring-dial"
                          style={
                            {
                              '--pct': `${directShare}%`,
                              '--ring-color': 'var(--brand)'
                            } as CSSProperties
                          }
                        ></div>
                        <b>{directShare}%</b>
                      </div>
                      <span>直营占比</span>
                    </div>
                    <div className="home-ring">
                      <div className="home-ring-g">
                        <div
                          className="home-ring-dial"
                          style={
                            {
                              '--pct': `${franchiseShare}%`,
                              '--ring-color': 'var(--tone-sky)'
                            } as CSSProperties
                          }
                        ></div>
                        <b>{franchiseShare}%</b>
                      </div>
                      <span>加盟占比</span>
                    </div>
                  </article>
                </div>
              </div>
            </div>
          </section>

          <section className="dept-sec">
            <div className="dept-sec-head">
              <h2>运营趋势</h2>
              <span>门店新开 / 关闭 · 近 12 个月</span>
            </div>
            <div className="home-panel">
              <article className="home-card home-trend">
                <div className="home-trend-copy">
                  <div className="home-card-title">门店增长趋势</div>
                  <div className="home-card-sub">新开 / 关闭 · 近 12 个月</div>
                  <div className="home-trend-num">
                    +{fmtNum(netAdd)}
                    <em>净增</em>
                  </div>
                  <div className="home-trend-stats">
                    <div>
                      <span>本月新开</span>
                      <b>{thisMonthOpen}</b>
                    </div>
                    <div>
                      <span>本月关闭</span>
                      <b>{thisMonthClose}</b>
                    </div>
                    <div>
                      <span>净增率</span>
                      <b>+{netRate}%</b>
                    </div>
                  </div>
                </div>
                <div className="home-trend-chart">
                  <div ref={trendEl} className="home-trend-canvas"></div>
                  <div className="home-legend">
                    <span>
                      <i className="open"></i>新开门店
                    </span>
                    <span>
                      <i className="close"></i>关闭门店
                    </span>
                  </div>
                </div>
              </article>
            </div>
          </section>
        </>
      ) : (
        <div className="min-dept-page">
          {/* 主视觉区域：顶部带“凹下去的梯形”缺口的悬浮磨砂大卡片 */}
          <section className="min-flow-shell">
            {/* 顶部三段式凹形梯形顶边：左磨砂翼 + 左凹斜坡 + 中间凹陷梯形坞(S1 S2...) + 右凹斜坡 + 右磨砂翼 */}
            <div className="min-flow-top-band">
              <div className="min-flow-wing is-left">
                <div className="min-flow-title">
                  <h2>全周期任务流</h2>
                  <span>
                    {deptStages.length} 个参与阶段 · {deptTasks.length} 项标准任务
                  </span>
                </div>
              </div>

              <svg
                className="min-notch-shoulder is-left"
                viewBox="0 0 42 50"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <path
                  d="M0,0 C25,0 17,50 42,50 L0,50 Z"
                  fill="var(--min-flow-surface)"
                />
              </svg>

              {/* 凹下去的梯形槽：放置 S1 / S2... */}
              <div className="min-notch-bay">
                <div className="min-stage-dock-inner" role="tablist" aria-label="阶段快速筛选">
                  {deptStages.map((st) => {
                    const count = dept ? tasksOf(dept.key, st.key).length : 0
                    const active = focusedStageKey === st.key
                    return (
                      <button
                        key={st.key}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        className={`min-dock-node${active ? ' is-on' : ''}`}
                        onClick={() => {
                          setFocusedStageKey(st.key)
                          setSearchParams({ stage: st.key }, { replace: true })
                        }}
                        title={`${st.no} ${st.name} · ${count} 项任务`}
                      >
                        <span className="min-dock-circle">{st.no}</span>
                      </button>
                    )
                  })}
                </div>
              </div>

              <svg
                className="min-notch-shoulder is-right"
                viewBox="0 0 42 50"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <path
                  d="M42,0 C17,0 25,50 0,50 L42,50 Z"
                  fill="var(--min-flow-surface)"
                />
              </svg>

              <div className="min-flow-wing is-right" />
            </div>

            {/* 下方大卡片主体：L1 -> L2 -> L2a~L2d 分支 -> L3 顺序流转 + 右侧 2×3 聚焦方格 */}
            <div className="min-flow-body">
              <div className="min-flow-canvas">
                <div className="min-flow-track">
                  {flowSteps.length === 0 ? (
                    <div className="min-stage-empty">当前筛选无匹配任务</div>
                  ) : (
                    flowSteps.map(({ task, children }, stepIdx) => {
                      const status = taskStatusOf(task.id)
                      const isSelected = selectedTask?.id === task.id
                      const isDone = status === 'done'
                      const hasBranch = children.length > 0
                      const showNextConnector = stepIdx < flowSteps.length - 1

                      return (
                        <div key={task.id} className="min-stage-group">
                          {/* 当前顶层任务独立卡片（如 L1、L2、L3） */}
                          <div className="min-stage-pod-wrap min-single-pod-wrap">
                            <div
                              className={`min-pod min-stage-pod min-single-pod${isSelected ? ' is-selected' : ''}`}
                              onClick={() => selectTaskRecord(task)}
                            >
                              <div className="min-single-head">
                                <span className={`min-node-medallion is-${status}`}>
                                  {task.code}
                                </span>
                                <div className="min-node-icons">
                                  {isDone ? (
                                    <span className="min-node-check" title="已完成">
                                      <Ico name="check" size={12} />
                                    </span>
                                  ) : null}
                                  <button
                                    type="button"
                                    className="min-node-go"
                                    title="弹窗填报"
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      openTaskModal(task)
                                    }}
                                  >
                                    <Ico name="calendar" size={12} />
                                  </button>
                                </div>
                              </div>

                              <div className="min-single-title">{task.name}</div>
                              {task.deliverable ? (
                                <div className="min-single-meta" title={task.deliverable}>
                                  交付 · {task.deliverable}
                                </div>
                              ) : null}
                              {task.partner && task.partner !== '—' ? (
                                <div className="min-single-partner">协同 · {task.partner}</div>
                              ) : null}
                            </div>
                          </div>

                          {/* 若当前任务有子任务（如 L2 → L2a/L2b/L2c/L2d），从卡片位置分叉指出 */}
                          {hasBranch ? (
                            <>
                              <div className="min-flow-connector is-branch" aria-hidden="true">
                                <svg viewBox="0 0 28 168" fill="none">
                                  <circle cx="2" cy="84" r="2.5" fill="var(--min-ink-3)" opacity="0.7" />
                                  {children.map((child, ci) => {
                                    const y = (168 / (children.length + 1)) * (ci + 1)
                                    const color = BRANCH_LINE_COLORS[ci % BRANCH_LINE_COLORS.length]
                                    return (
                                      <g key={child.id}>
                                        <path
                                          d={`M5 84 C14 84 12 ${y} 26 ${y}`}
                                          stroke={color}
                                          strokeWidth="1.3"
                                          opacity="0.8"
                                        />
                                        <circle cx="26" cy={y} r="2" fill={color} />
                                      </g>
                                    )
                                  })}
                                </svg>
                              </div>

                              <div className="min-stage-pod-wrap">
                                <div className="min-pod min-stage-pod min-child-pod">
                                  {/* 四个子任务 2×2 等宽等高排布；归属关系由左侧分支箭头表达 */}
                                  <div className="min-child-grid">
                                    {children.map((child) => {
                                      const cStatus = taskStatusOf(child.id)
                                      const cDone = cStatus === 'done'
                                      const hasPartner = !!child.partner && child.partner !== '—'
                                      return (
                                        <button
                                          key={child.id}
                                          type="button"
                                          className="min-task-cell"
                                          onClick={() => selectTaskRecord(child)}
                                        >
                                          <span className="min-task-cell-top">
                                            <span className={`min-task-code is-${cStatus}`}>
                                              {child.code}
                                            </span>
                                            <span className="min-task-cell-actions">
                                              {cDone ? (
                                                <span className="min-node-check" title="已完成">
                                                  <Ico name="check" size={11} />
                                                </span>
                                              ) : null}
                                              <span
                                                className="min-task-cal"
                                                title="弹窗填报"
                                                onClick={(e) => {
                                                  e.stopPropagation()
                                                  openTaskModal(child)
                                                }}
                                              >
                                                <Ico name="calendar" size={11} />
                                              </span>
                                            </span>
                                          </span>
                                          <span className="min-task-cell-name">{child.name}</span>
                                          {hasPartner ? (
                                            <span className="min-task-cell-partner" title={child.partner}>
                                              {child.partner}
                                            </span>
                                          ) : null}
                                        </button>
                                      )
                                    })}
                                  </div>
                                </div>
                              </div>
                            </>
                          ) : null}

                          {/* 通往下一卡片的流转箭头 */}
                          {showNextConnector ? (
                            <div className="min-flow-connector" aria-hidden="true">
                              <svg viewBox="0 0 28 24" fill="none">
                                <path
                                  d="M2 12 H20"
                                  stroke="var(--min-blue)"
                                  strokeWidth="1.4"
                                  strokeLinecap="round"
                                  opacity="0.72"
                                />
                                <path
                                  d="M16 7 L22 12 L16 17"
                                  stroke="var(--min-blue)"
                                  strokeWidth="1.4"
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  opacity="0.72"
                                />
                              </svg>
                            </div>
                          ) : null}
                        </div>
                      )
                    })
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* 底部双栏轻柔便当格：左极简清单表 + 右柔彩大圆环进度 */}
          <div className="min-bento-row">
            {/* 左卡：点击卡片时展示该卡片及已记录内容，否则展示标准任务清单 */}
            <section className="min-frosted-card min-bento-card">
              {detailMode === 'record' && selectedTask && dept ? (
                (() => {
                  const rec = taskRecordOf(selectedTask.id)
                  const st = stageByKey[selectedTask.stage]
                  return (
                    <>
                      <div className="min-bento-head">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className="rounded-full bg-[var(--min-black)] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[var(--min-black-ink)]">
                            {selectedTask.code}
                          </span>
                          <h2>{selectedTask.name}</h2>
                          <TaskStatusBadge status={rec?.status ?? 'todo'} />
                          <span className="w-full">
                            {st.no} {st.name}
                            {selectedTask.partner && selectedTask.partner !== '—'
                              ? ` · 协同 ${selectedTask.partner}`
                              : ''}
                          </span>
                        </div>
                        <div className="min-bento-actions">
                          <button
                            type="button"
                            className="min-pill-btn"
                            onClick={() => setDetailMode('list')}
                          >
                            全部清单
                          </button>
                        </div>
                      </div>

                      <TaskFormContent
                        key={selectedTask.id}
                        task={selectedTask}
                        stage={st}
                        dept={dept}
                        embedded
                        onSubmitted={() => setRecordVersion((v) => v + 1)}
                      />
                    </>
                  )
                })()
              ) : (
                <>
              <div className="min-bento-head">
                <div>
                  <h2>标准任务清单</h2>
                  <span>
                    {statusFilter !== 'all' || query
                      ? `已筛选 ${visibleTasks.length} / ${deptTasks.length} 项`
                      : `共 ${deptTasks.length} 项标准任务 · 点击直接办理`}
                  </span>
                </div>
                <div className="min-bento-actions">
                  {statusFilter !== 'all' || query ? (
                    <button
                      type="button"
                      className="min-pill-btn"
                      onClick={() => {
                        setStatusFilter('all')
                        setTaskQuery('')
                      }}
                    >
                      重置筛选
                    </button>
                  ) : null}
                  {dept && deptStages[0] ? (
                    <button
                      type="button"
                      className="min-circle-btn"
                      title="前往阶段看板"
                      onClick={() =>
                        navigate(`/dept/${dept.key}/stage/${focusedStageKey ?? deptStages[0].key}`)
                      }
                    >
                      <Ico name="file" size={14} />
                    </button>
                  ) : null}
                </div>
              </div>

              <div className="min-table-wrap">
                <table className="min-table">
                  <thead>
                    <tr>
                      <th>任务名称</th>
                      <th>状态</th>
                      <th>所属阶段</th>
                      <th>协同方</th>
                      <th>触发方式</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleTasks.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="min-table-empty">
                          暂无符合条件的任务
                        </td>
                      </tr>
                    ) : (
                      visibleTasks.map((task) => {
                        const taskStage = stageByKey[task.stage]
                        const rec = taskRecordOf(task.id)
                        const status = rec?.status ?? 'todo'
                        const trigger = triggerTypeOf(task)
                        const filledSummary = rec
                          ? rec.summary ||
                            rec.note ||
                            `执行人：${rec.executor || '—'}${rec.completedAt ? ` · ${rec.completedAt}` : ''}`
                          : ''
                        return (
                          <tr
                            key={task.id}
                            className={selectedTask?.id === task.id ? 'is-focused' : ''}
                            onClick={() => selectTaskRecord(task)}
                          >
                            <td>
                              <div className="min-td-task">
                                <span className="min-td-code">{task.code}</span>
                                <div className="min-w-0">
                                  <b>{task.name}</b>
                                  {filledSummary ? (
                                    <div className="mt-1 rounded-lg bg-[var(--min-pod-soft)] px-2 py-0.5 text-[11px] font-normal text-[var(--min-ink-2)]">
                                      {filledSummary}
                                    </div>
                                  ) : null}
                                </div>
                              </div>
                            </td>
                            <td>
                              <TaskStatusBadge status={status} />
                            </td>
                            <td className="min-td-muted">
                              {taskStage.no} {taskStage.name}
                            </td>
                            <td className="min-td-muted">
                              {task.partner && task.partner !== '—' ? task.partner : '—'}
                            </td>
                            <td className="min-td-muted">
                              {trigger ? taskTriggerLabels[trigger] : '—'}
                            </td>
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>
              </div>
                </>
              )}
            </section>

            {/* 右卡：已填写记录列表（点击可回到对应任务继续填写） */}
            <section className="min-frosted-card min-bento-card">
              <div className="min-bento-head">
                <div>
                  <h2>填报记录</h2>
                  <span>
                    已完成 {totalDone} · 待启动 {statusCounts.todo} · 推进中 {activeCount}
                  </span>
                </div>
                <span className="min-pct-pill">{deptRecordFeed.length} 条</span>
              </div>

              {deptRecordFeed.length > 0 ? (
                <div className="min-record-list">
                  {deptRecordFeed.map((item) => {
                    const active =
                      item.task.id === selectedTaskId && detailMode === 'record' ? ' is-active' : ''
                    if (item.kind === 'comm') {
                      return (
                        <button
                          key={item.key}
                          type="button"
                          className={`min-record-item${active}`}
                          onClick={() => selectTaskRecord(item.task)}
                        >
                          <div className="min-record-top">
                            <span className="min-record-code">{item.task.code}</span>
                            <b>{item.task.name}</b>
                            <span className={`min-record-channel is-${item.comm.channel}`}>
                              {item.comm.channel === 'phone' ? '电话沟通' : '微信沟通'}
                            </span>
                          </div>
                          <div className="min-record-meta">
                            {new Date(item.comm.at).toLocaleString('zh-CN')} ·{' '}
                            {item.rec.executor || '未指派'}
                          </div>
                          <p className="min-record-summary">
                            {item.comm.summary || '本次沟通已记录'}
                          </p>
                        </button>
                      )
                    }
                    const { task, rec } = item
                    const summary = rec.summary || rec.note || rec.leadData?.brief || ''
                    return (
                      <button
                        key={item.key}
                        type="button"
                        className={`min-record-item${active}`}
                        onClick={() => selectTaskRecord(task)}
                      >
                        <div className="min-record-top">
                          <span className="min-record-code">{task.code}</span>
                          <b>{task.name}</b>
                          <TaskStatusBadge status={rec.status} />
                        </div>
                        <div className="min-record-meta">
                          {rec.executor || '未指派'} · {rec.completedAt || '未填日期'} ·{' '}
                          {new Date(rec.submittedAt).toLocaleString('zh-CN')}
                        </div>
                        {summary ? <p className="min-record-summary">{summary}</p> : null}
                      </button>
                    )
                  })}
                </div>
              ) : (
                <div className="min-record-empty">
                  <div>还没有填写记录</div>
                  <p>点击左侧任务卡片，在表单里填写并提交后，记录会汇总到这里。</p>
                </div>
              )}

              {dept?.handoff ? (
                <div className="min-handoff-foot">
                  <span>交接链路</span>
                  <p>{dept.handoff}</p>
                </div>
              ) : null}
            </section>
          </div>
        </div>
      )}

      {dept ? (
        <TaskFormModal
          task={modalTask}
          stage={modalTask ? stageByKey[modalTask.stage] : null}
          dept={dept}
          onClose={() => setModalTask(null)}
          onSaved={() => setRecordVersion((v) => v + 1)}
        />
      ) : null}
    </div>
  )
}
