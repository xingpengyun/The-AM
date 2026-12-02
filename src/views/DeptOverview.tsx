import { Fragment, useEffect, useRef, useState, type CSSProperties } from 'react'
import { motion, useScroll } from 'motion/react'
import { useLocation, useParams, useSearchParams } from 'react-router-dom'
import Ico from '@/components/Ico'
import DeptCustomerCalendar from '@/components/DeptCustomerCalendar'
import FlowTrackBeamOverlay from '@/components/FlowTrackBeamOverlay'
import ProvinceMap from '@/components/ProvinceMap'
import TaskFormModal from '@/components/TaskFormModal'
import YunamanLineBanner from '@/components/YunamanLineBanner'
import { DeptPipelineForm, DeptPipelineRecords } from '@/components/DeptPipelineWorkspace'
import { echarts, type EChartsCoreOption } from '@/lib/echarts'
import { toast } from '@/lib/toast'
import { useWorkspaceTheme, type Theme } from '@/lib/theme'
import { departmentOfParam, isStageKey, stageByKey, stages } from '@/data/org'
import { childTasksOf, tasksOf, tasksOfDepartment } from '@/data/tasks'
import {
  canViewCustomerCase,
  getCustomerCases,
  removeCustomerCase,
  upsertCustomerCase,
  type CustomerCase,
  type CustomerStepData
} from '@/data/customer-pipeline'
import { pushLeadAssignNotification } from '@/data/notifications'
import { getTaskRecord } from '@/data/task-records'
import { canAccessTask, getSession, isAdminOnlyTask, isAnyAdmin } from '@/utils/auth'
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

  const [focusedStageKey, setFocusedStageKey] = useState<string | null>(() =>
    stageQuery && isStageKey(stageQuery) && deptStages.some((s) => s.key === stageQuery)
      ? stageQuery
      : defaultStageKey
  )
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null)
  const [modalTask, setModalTask] = useState<StandardTask | null>(null)
  const [recordVersion, setRecordVersion] = useState(0)
  const [customerCases, setCustomerCases] = useState<CustomerCase[]>(() =>
    dept ? getCustomerCases(dept.key) : []
  )
  const [activeCaseId, setActiveCaseId] = useState<string | null>(null)

  /* 右侧任务流独立滚动 + Motion 圆形进度指示 */
  const flowCanvasRef = useRef<HTMLDivElement | null>(null)
  const [flowHasOverflow, setFlowHasOverflow] = useState(false)
  const { scrollYProgress } = useScroll({ container: flowCanvasRef })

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

  /* 切换部门时重置局域选中态并加载该部门客户记录 */
  useEffect(() => {
    setSelectedTaskId(null)
    setModalTask(null)
    setActiveCaseId(null)
    setCustomerCases(dept ? getCustomerCases(dept.key) : [])
  }, [dept?.key])

  const selectTaskRecord = (task: StandardTask) => {
    if (!canAccessTask(task.id, task.dept)) {
      return
    }
    if (task.dept === 'zhaoshang' && task.code === 'L1') {
      setActiveCaseId(null)
    }
    setSelectedTaskId(task.id)
  }

  const openTaskModal = (task: StandardTask) => {
    if (!canAccessTask(task.id, task.dept)) {
      return
    }
    setSelectedTaskId(task.id)
    setModalTask(task)
  }

  const taskRecordOf = (taskId: string) => {
    void recordVersion
    return getTaskRecord(taskId)
  }
  const taskStatusOf = (taskId: string): TaskStatus => taskRecordOf(taskId)?.status ?? 'todo'

  const focusedStage =
    focusedStageKey && isStageKey(focusedStageKey) ? stageByKey[focusedStageKey] : null
  const flowStages = focusedStageKey
    ? deptStages.filter((s) => s.key === focusedStageKey)
    : deptStages

  /* 将流转阶段展平为顺序卡片流：每个顶层任务一张卡片（如 L1、L2、L3），有子任务则紧跟分支卡片（如 L2a–L2d） */
  const flowSteps = flowStages.flatMap((stage) => {
    const stageTasksAll = dept ? tasksOf(dept.key, stage.key) : []
    const topTasks = stageTasksAll.filter((t) => !t.parent)
    return topTasks.map((task) => ({
      stage,
      task,
      children: childTasksOf(task)
    }))
  })

  /* 供三栏客户流转使用的有序节点清单（含 L1、L2、L2a~L2d、L3...） */
  const pipelineTasks = flowSteps.flatMap((step) => [step.task, ...step.children])
  const session = getSession()
  const visibleCases = customerCases.filter((c) => canViewCustomerCase(c, session))
  const activeCase = visibleCases.find((c) => c.id === activeCaseId) ?? null

  const handleSaveStep = (data: CustomerStepData, advanceToNext: boolean) => {
    if (!dept || !selectedTask) return
    if (!canAccessTask(selectedTask.id, dept.key)) {
      toast('当前账号无权操作该任务节点', 'warning')
      return
    }
    const now = new Date().toISOString()
    const isLeadL1 = selectedTask.dept === 'zhaoshang' && selectedTask.code === 'L1'
    const idx = pipelineTasks.findIndex((t) => t.id === selectedTask.id)
    const nextTask =
      advanceToNext && idx >= 0 && idx < pipelineTasks.length - 1 ? pipelineTasks[idx + 1] : null
    const nextAllowed = nextTask ? canAccessTask(nextTask.id, dept.key) : false

    /* L1 为初始线索登记：每次提交都新建独立客户并分配流转到 L2，绝不覆盖旧客户，也不在 L1 挂载当前客户 */
    if (!isLeadL1 && activeCase) {
      const updatedTitle =
        selectedTask.id === pipelineTasks[0]?.id && data.a
          ? data.a
          : activeCase.title || data.a || `客户 #${customerCases.length + 1}`
      const updated: CustomerCase = {
        ...activeCase,
        title: updatedTitle,
        assignee: data.assignee ?? activeCase.assignee,
        currentTaskId: nextTask ? nextTask.id : activeCase.currentTaskId,
        steps: {
          ...activeCase.steps,
          [selectedTask.id]: data
        },
        updatedAt: now
      }
      setCustomerCases(upsertCustomerCase(dept.key, updated))
      if (nextTask) {
        const assignPrefix = data.assignee ? `已分配给 ${data.assignee}，` : '已保存并'
        if (nextAllowed) {
          setSelectedTaskId(nextTask.id)
          toast(`${assignPrefix}推进至 ${nextTask.code} ${nextTask.name}`, 'success')
        } else {
          toast(`${assignPrefix}移交至 ${nextTask.code}（下一节点需由对应权限成员跟进）`, 'success')
        }
      } else {
        toast(`已保存 ${selectedTask.code} 记录`, 'success')
      }
      return
    }

    const newId = `case-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
    const created: CustomerCase = {
      id: newId,
      dept: dept.key,
      title: data.a || `客户 #${customerCases.length + 1}`,
      assignee: data.assignee,
      currentTaskId: nextTask ? nextTask.id : selectedTask.id,
      steps: {
        [selectedTask.id]: data
      },
      createdAt: now,
      updatedAt: now
    }
    setCustomerCases(upsertCustomerCase(dept.key, created))

    if (isLeadL1 && data.assignee) {
      pushLeadAssignNotification({
        recipientName: data.assignee,
        caseId: newId,
        customerTitle: created.title,
        note: data.note,
        assignedBy: session?.displayName ?? '管理员',
        dept: dept.key
      })
    }

    if (isLeadL1) {
      /* L1 提交后清空选中客户，流转至 L2 下方列表登记，随时可继续录下一位新客户 */
      setActiveCaseId(null)
      if (nextTask && nextAllowed) {
        setSelectedTaskId(nextTask.id)
        toast(`已分配给 ${data.assignee ?? '招商人员'}，客户已进入 ${nextTask.code} ${nextTask.name}`, 'success')
      } else {
        toast(`已登记并分配给 ${data.assignee ?? '招商人员'}`, 'success')
      }
      return
    }

    setActiveCaseId(newId)
    if (nextTask) {
      const assignPrefix = data.assignee ? `已分配给 ${data.assignee}，并` : '已登记并'
      if (nextAllowed) {
        setSelectedTaskId(nextTask.id)
        toast(`${assignPrefix}进入 ${nextTask.code} ${nextTask.name}`, 'success')
      } else {
        toast(`${assignPrefix}移交至 ${nextTask.code}（下一节点需由对应权限成员跟进）`, 'success')
      }
    } else {
      toast(`已登记新客户「${created.title}」`, 'success')
    }
  }

  const handleReturnCurrentStage = (item: CustomerCase) => {
    if (dept && !canAccessTask(item.currentTaskId, dept.key)) {
      return
    }
    setActiveCaseId(item.id)
    setSelectedTaskId(item.currentTaskId)
    const cur = pipelineTasks.find((t) => t.id === item.currentTaskId)
    toast(
      cur ? `已返回「${item.title}」当前阶段：${cur.code} ${cur.name}` : `已加载「${item.title}」`,
      'info'
    )
  }

  const handleAdvanceCase = (item: CustomerCase) => {
    if (!dept) return
    if (!canAccessTask(item.currentTaskId, dept.key)) {
      toast('当前节点不属于您的权限范围，不可推进', 'warning')
      return
    }
    const idx = pipelineTasks.findIndex((t) => t.id === item.currentTaskId)
    if (idx < 0 || idx >= pipelineTasks.length - 1) {
      toast('该客户已在当前阶段的最后一个节点', 'info')
      return
    }
    const nextTask = pipelineTasks[idx + 1]
    const nextAllowed = canAccessTask(nextTask.id, dept.key)
    const updated: CustomerCase = {
      ...item,
      currentTaskId: nextTask.id,
      updatedAt: new Date().toISOString()
    }
    setCustomerCases(upsertCustomerCase(dept.key, updated))
    setActiveCaseId(updated.id)
    if (nextAllowed) {
      setSelectedTaskId(nextTask.id)
      toast(`「${item.title}」已推进至 ${nextTask.code} ${nextTask.name}`, 'success')
    } else {
      toast(`「${item.title}」已移交至 ${nextTask.code} ${nextTask.name}`, 'success')
    }
  }

  const handleDeleteCase = (item: CustomerCase) => {
    if (!dept) return
    setCustomerCases(removeCustomerCase(dept.key, item.id))
    if (activeCaseId === item.id) setActiveCaseId(null)
    toast(`已移除记录「${item.title}」`, 'info')
  }

  /* 检测右侧任务流是否产生溢出滚动 */
  const syncFlowScroll = () => {
    const el = flowCanvasRef.current
    if (!el) return
    setFlowHasOverflow(el.scrollHeight - el.clientHeight > 6)
  }

  useEffect(() => {
    if (isGlobal) return
    const el = flowCanvasRef.current
    if (!el) return
    el.scrollTop = 0
    syncFlowScroll()
    const ro = new ResizeObserver(() => syncFlowScroll())
    ro.observe(el)
    if (el.firstElementChild) ro.observe(el.firstElementChild)
    return () => ro.disconnect()
  }, [isGlobal, dept?.key, focusedStageKey, flowSteps.length])

  const firstAccessibleTask =
    dept ? pipelineTasks.find((t) => canAccessTask(t.id, dept.key)) ?? null : null
  const selectedTask =
    (selectedTaskId
      ? pipelineTasks.find(
          (t) => t.id === selectedTaskId && (!dept || canAccessTask(t.id, dept.key))
        )
      : null) ??
    firstAccessibleTask ??
    pipelineTasks[0] ??
    null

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
          <YunamanLineBanner deptName={dept?.name} />

          {/* 主视觉区域：顶部带“凹下去的梯形”缺口的三段式悬浮大卡片 */}
          <section className="min-flow-shell">
            {/* 顶部三段式凹形梯形顶边：左翼 + 左凹斜坡 + 中间凹陷梯形坞(S1 S2...) + 右凹斜坡 + 右翼 */}
            <div className="min-flow-top-band">
              <div className="min-flow-wing is-left" />

              <svg
                className="min-notch-shoulder is-left"
                viewBox="0 0 44 50"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <path
                  d="M0,0 C12,0 22,10 22,22 L22,28 C22,40 32,50 44,50 L0,50 Z"
                  fill="var(--min-flow-surface)"
                />
              </svg>

              {/* 凹下去的梯形槽：放置 S1 / S2... */}
              <div className="min-notch-bay">
                <div className="min-stage-dock-inner" role="tablist" aria-label="阶段快速筛选">
                  {deptStages.length > 0 ? (() => {
                    const nodeW = 38
                    const gapW = 18
                    const totalW = deptStages.length * nodeW + Math.max(0, deptStages.length - 1) * gapW
                    const r = 6.25
                    const pad = 0.75
                    const topSegs: string[] = []
                    const bottomSegs: string[] = []
                    const dockLines: string[] = []
                    deptStages.forEach((_, idx) => {
                      const xStart = idx * (nodeW + gapW)
                      const xLeft = xStart + pad
                      const xRight = xStart + nodeW - pad
                      if (idx === 0) {
                        topSegs.push(`M ${xLeft} 19`)
                        bottomSegs.push(`M ${xLeft} 19`)
                      } else {
                        const prevRight = (idx - 1) * (nodeW + gapW) + nodeW - pad
                        dockLines.push(`M ${prevRight} 19 H ${xLeft}`)
                        topSegs.push(`H ${xLeft}`)
                        bottomSegs.push(`H ${xLeft}`)
                      }
                      topSegs.push(
                        `V ${pad + r} A ${r} ${r} 0 0 1 ${xLeft + r} ${pad} H ${xRight - r} A ${r} ${r} 0 0 1 ${xRight} ${pad + r} V 19`
                      )
                      bottomSegs.push(
                        `V ${38 - pad - r} A ${r} ${r} 0 0 0 ${xLeft + r} ${38 - pad} H ${xRight - r} A ${r} ${r} 0 0 0 ${xRight} ${38 - pad - r} V 19`
                      )
                    })
                    return (
                      <svg
                        className="min-dock-chain-svg"
                        viewBox={`0 0 ${totalW} 38`}
                        width={totalW}
                        height="38"
                        fill="none"
                        aria-hidden="true"
                      >
                        {dockLines.map((d, i) => (
                          <path key={i} className="min-dock-line-base" d={d} />
                        ))}
                        <path className="min-dock-chain-glow" d={topSegs.join(' ')} pathLength={1000} />
                        <path className="min-dock-chain-glow" d={bottomSegs.join(' ')} pathLength={1000} />
                      </svg>
                    )
                  })() : null}
                  {deptStages.map((st, idx) => {
                    const count = dept ? tasksOf(dept.key, st.key).length : 0
                    const active = focusedStageKey === st.key
                    return (
                      <Fragment key={st.key}>
                        {idx > 0 ? <span className="min-dock-connector" aria-hidden="true" /> : null}
                        <button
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
                          <span className="min-dock-circle">
                            <span className="min-dock-code">{st.no}</span>
                          </span>
                        </button>
                      </Fragment>
                    )
                  })}
                </div>
              </div>

              <svg
                className="min-notch-shoulder is-right"
                viewBox="0 0 44 50"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <path
                  d="M44,0 C32,0 22,10 22,22 L22,28 C22,40 12,50 0,50 L44,50 Z"
                  fill="var(--min-flow-surface)"
                />
              </svg>

              <div className="min-flow-wing is-right" />
            </div>

            {/* 下方大卡片主体：左时间线 | 中表单 | 右日历看板 | 下方全宽客户列表 */}
            <div key={focusedStageKey ?? 'all'} className="min-flow-body has-store-side">
              {/* 中栏：竖线分隔 + 当前节点表单（无权限节点自动呈现灰色锁定面板） */}
              <aside className="dept-stage-side">
                <section className="dept-stage-fill">
                  {selectedTask && dept ? (
                    <DeptPipelineForm
                      tasks={pipelineTasks}
                      allDeptTasks={deptTasks}
                      activeTask={selectedTask}
                      activeCase={activeCase}
                      onSelectTask={(id) => {
                        const target = deptTasks.find((t) => t.id === id)
                        if (target && !canAccessTask(target.id, target.dept)) return
                        if (target?.dept === 'zhaoshang' && target.code === 'L1') {
                          setActiveCaseId(null)
                        }
                        setSelectedTaskId(id)
                        if (target && target.stage !== focusedStageKey) {
                          setFocusedStageKey(target.stage)
                          setSearchParams({ stage: target.stage }, { replace: true })
                        }
                      }}
                      onSaveStep={handleSaveStep}
                    />
                  ) : (
                    <div className="task-locked-panel is-compact">
                      <div className="task-locked-emblem" aria-hidden="true">
                        <Ico name="inbox" size={20} />
                      </div>
                      <h3 className="task-locked-title">当前阶段暂无本部门任务</h3>
                      <p className="task-locked-desc">
                        {dept?.name ?? '本部门'}在所选阶段未配置标准任务节点，请点击上方其他阶段查看与填报。
                      </p>
                    </div>
                  )}
                </section>
              </aside>

              {/* 右栏：已记录客户信息列表（每条带「查看详情」「返回当前阶段」与「去往下一阶段」） */}
              {selectedTask && dept ? (
                <DeptPipelineRecords
                  tasks={pipelineTasks}
                  allDeptTasks={deptTasks}
                  activeTask={selectedTask}
                  cases={visibleCases}
                  activeCaseId={activeCaseId}
                  onReturnCurrentStage={handleReturnCurrentStage}
                  onAdvanceCase={handleAdvanceCase}
                  onDeleteCase={handleDeleteCase}
                />
              ) : null}

              <div className="min-flow-canvas-wrap">
                <div className="min-timeline-head">
                  <h2>{focusedStage ? focusedStage.name : '全周期任务流'}</h2>
                  <div className="min-timeline-head-right">
                    <span>
                      {focusedStage
                        ? `${focusedStage.no} 阶段 · 共 ${pipelineTasks.length} 项任务`
                        : `共 ${deptStages.length} 个阶段 · ${deptTasks.length} 项任务`}
                    </span>
                    {/* Motion 圆形滚动进度指示器：置于标题栏右侧，避免遮挡文字或卡片 */}
                    {flowHasOverflow ? (
                      <figure className="min-scroll-ring" aria-hidden="true">
                        <svg width="24" height="24" viewBox="0 0 100 100" className="min-scroll-ring-svg">
                          <circle
                            cx="50"
                            cy="50"
                            r="34"
                            pathLength={1}
                            className="min-scroll-ring-bg"
                          />
                          <motion.circle
                            cx="50"
                            cy="50"
                            r="34"
                            pathLength={1}
                            className="min-scroll-ring-indicator"
                            style={{ pathLength: scrollYProgress }}
                          />
                        </svg>
                      </figure>
                    ) : null}
                  </div>
                </div>
                <div
                  ref={flowCanvasRef}
                  className="min-flow-canvas"
                  onScroll={syncFlowScroll}
                >
                  <div className="min-flow-track">
                  {flowSteps.length > 0 ? (
                    <FlowTrackBeamOverlay
                      depsKey={`${dept?.key ?? ''}-${focusedStageKey ?? 'all'}-${flowSteps.length}`}
                    />
                  ) : null}
                  {flowSteps.length === 0 ? (
                    <div className="min-stage-empty">当前筛选无匹配任务</div>
                  ) : (
                    flowSteps.map(({ task, children }, stepIdx) => {
                      const status = taskStatusOf(task.id)
                      const isLocked = dept ? !canAccessTask(task.id, dept.key) : false
                      const isSelected = selectedTask?.id === task.id
                      const isDone = !isLocked && status === 'done'
                      const hasBranch = children.length > 0
                      const showNextConnector = stepIdx < flowSteps.length - 1
                      const cardCaseCount = isLocked
                        ? 0
                        : visibleCases.filter((c) => c.currentTaskId === task.id).length
                      const cardTone = (['sky', 'violet', 'emerald'] as const)[stepIdx % 3]

                      return (
                        <div key={task.id} className="min-stage-group">
                          {/* 当前顶层任务独立卡片（无权限时自动置灰锁定） */}
                          <div className="min-single-pod-wrap">
                            <div
                              className={`min-pod min-stage-pod min-single-pod is-tone-${cardTone}${isSelected ? ' is-selected' : ''}${isLocked ? ' is-locked' : ''}`}
                              aria-disabled={isLocked}
                              title={
                                isLocked
                                  ? isAdminOnlyTask(task.id)
                                    ? '仅管理员可操作'
                                    : '无该任务节点权限'
                                  : undefined
                              }
                              onClick={() => {
                                if (isLocked) return
                                selectTaskRecord(task)
                              }}
                            >
                              <div className="min-single-head">
                                <span className={`min-node-medallion is-${status}`}>
                                  {task.code}
                                </span>
                                <div className="min-node-icons">
                                  {isLocked ? (
                                    <span
                                      className="min-locked-pill"
                                      title={
                                        isAdminOnlyTask(task.id)
                                          ? '仅管理员可操作'
                                          : '无该任务节点权限'
                                      }
                                    >
                                      <Ico name="lock" size={11} />
                                      <span>{isAdminOnlyTask(task.id) ? '仅管理员' : '无权限'}</span>
                                    </span>
                                  ) : (
                                    <>
                                      {cardCaseCount > 0 ? (
                                        <span className="min-card-count-pill">
                                          {cardCaseCount} 位客户
                                        </span>
                                      ) : null}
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
                                    </>
                                  )}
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

                          {/* 子任务：纵向下缩进到父卡片右侧，用折线表达从属关系 */}
                          {hasBranch ? (
                            <div className="min-branch-wrap">
                              <svg
                                className="min-branch-elbow"
                                viewBox="0 0 27 58"
                                fill="none"
                                aria-hidden="true"
                              >
                                <path
                                  d="M1 0 V50 Q1 56 7 56 H27"
                                  stroke="var(--min-ink-3)"
                                  strokeWidth="1.5"
                                  strokeLinecap="round"
                                  opacity="0.32"
                                />
                                <path
                                  className="min-branch-flow-beam"
                                  d="M1 0 V50 Q1 56 7 56 H27"
                                  stroke="var(--min-blue)"
                                  strokeWidth="2"
                                  strokeLinecap="round"
                                  pathLength={100}
                                />
                              </svg>
                              <div className="min-pod min-stage-pod min-child-pod">
                                {/* 子任务保持 2×2 紧凑排布 */}
                                <div className="min-child-grid">
                                    {children.map((child, childIdx) => {
                                      const cStatus = taskStatusOf(child.id)
                                      const cLocked = dept ? !canAccessTask(child.id, dept.key) : false
                                      const cSelected = selectedTask?.id === child.id
                                      const cDone = !cLocked && cStatus === 'done'
                                      const cCount = cLocked
                                        ? 0
                                        : visibleCases.filter((c) => c.currentTaskId === child.id)
                                            .length
                                      const cTone = (['mint', 'amber', 'sky', 'coral'] as const)[
                                        childIdx % 4
                                      ]
                                      const hasPartner = !!child.partner && child.partner !== '—'
                                      return (
                                        <button
                                          key={child.id}
                                          type="button"
                                          disabled={cLocked}
                                          className={`min-task-cell is-ctone-${cTone}${cSelected ? ' is-selected' : ''}${cLocked ? ' is-locked' : ''}`}
                                          onClick={() => selectTaskRecord(child)}
                                        >
                                          <span className="min-task-cell-top">
                                            <span className={`min-task-code is-${cStatus}`}>
                                              {child.code}
                                            </span>
                                            <span className="min-task-cell-actions">
                                              {cLocked ? (
                                                <span className="min-locked-pill is-xs" title="无权限">
                                                  <Ico name="lock" size={10} />
                                                </span>
                                              ) : (
                                                <>
                                                  {cCount > 0 ? (
                                                    <span className="min-card-count-pill is-xs">
                                                      {cCount}
                                                    </span>
                                                  ) : null}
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
                                                </>
                                              )}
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
                          ) : null}

                          {/* 通往下一卡片的纵向连线占位（由下一张卡片的一体化流光 SVG 绘制灰线与连续光束） */}
                          {showNextConnector ? (
                            <div className="min-flow-connector is-down" aria-hidden="true" />
                          ) : null}
                        </div>
                      )
                    })
                  )}
                  </div>
                </div>
              </div>

              {dept ? (
                <DeptCustomerCalendar
                  cases={visibleCases}
                  allDeptTasks={deptTasks}
                  scopeLabel={
                    isAnyAdmin(session)
                      ? `${dept.name} · 全部人员`
                      : `${session?.displayName ?? '当前员工'} · 我的客户`
                  }
                />
              ) : null}
            </div>
          </section>

        </div>
      )}

      {dept ? (
        <TaskFormModal
          task={modalTask}
          stage={modalTask ? stageByKey[modalTask.stage] : null}
          dept={dept}
          onClose={() => setModalTask(null)}
          onSaved={() => {
            setRecordVersion((v) => v + 1)
            if (modalTask?.dept === 'zhaoshang' && modalTask.code === 'L1') {
              const l2 = pipelineTasks.find((t) => t.id === 'zhaoshang:s1:L2')
              if (l2 && canAccessTask(l2.id, l2.dept)) {
                setSelectedTaskId(l2.id)
              }
            }
          }}
        />
      ) : null}
    </div>
  )
}
