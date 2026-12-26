/*
 * 组织 / 阶段 / 工序配置
 * ------------------------------------------------------------------
 * 部门：9 个真实部门，左侧导航按此顺序渲染。
 *       key 同时作为路由 slug（/dept/:dept），避免出现旧部门拼音残留。
 * 阶段：S1–S11，顶部阶段轴按此顺序渲染；S9–S11 名称与加盟商全周期 HTML 对齐。
 * 工序：每个阶段下的工序及其主责部门（owner）与协办部门（co）。
 *       S10 承接续约、转让与退出，S11 复盘沉淀暂无工序，待业务补齐。
 */
import type { Department, DepartmentKey, Process, Stage, StageKey } from '@/types/domain'
import { tasksOfDepartment } from '@/data/tasks'

export const departments: Department[] = [
  {
    key: 'zhaoshang',
    name: '招商中心',
    short: '招商',
    icon: 'handshake',
    duty: '线索招募 / 意向评级 / 资质准入 + 选址落位 → 签约授权移交、闭店解约、保证金退还与归档结项',
    handoff: '意向加盟商 → 招商中心 →（签约生效）→ 客服部建群对接'
  },
  {
    key: 'yingjian',
    name: '营建空间设计部',
    short: '营建',
    icon: 'blueprint-pen',
    duty: '围挡设计（与总部市场部共办）、平面 / 效果 / 施工图',
    handoff: '客服群登记 → 营建设计出图 → 区督平面图动线评估模拟 → 加盟商开始施工'
  },
  {
    key: 'shichang',
    name: '总部市场部',
    short: '市场',
    icon: 'megaphone',
    duty: '围挡设计共办、开业广告物料设计制作、品牌物料包、达人 / 自采画面、公司 / 区域活动下发执行、全国活动效果复盘',
    handoff: '品牌活动确认 / 督导物料申请 → 平面设计出稿 → 客服部上传微盘'
  },
  {
    key: 'kefu',
    name: '运营中心客服部',
    short: '客服',
    icon: 'headset',
    duty: '建群统筹、招聘 / 办证 / 证照、首批物料、收发、售后处理工单',
    handoff: '招商移交 → 客服建群（全周期衔接点）→ 筹建各节点 → 开业后售后工单'
  },
  {
    key: 'peixun',
    name: '运营中心培训部',
    short: '培训',
    icon: 'graduation',
    duty: '训前工服与培训易开通；学员接收、培训安排与结果、补训复训、培训任务下发追踪、经营中培训学习任务下发',
    handoff: '客服移交学员信息 → 培训部加盟商赋能培训规划 → 区督考核结果确认 → 经营中培训问题机会点抓取 → 补训闭环'
  },
  {
    key: 'quyu',
    name: '运营中心区域运营部',
    short: '区域',
    icon: 'region-map',
    duty: '开店督导指派、平面图审图、开业前审与开业报告、QSC 稽核、单店活动提报 / 执行复盘、经营诊断与续约',
    handoff: '建店后指派督导 → 区域运营 / 督导全程跟进 → 开业交接 → 经营期诊断 → 续约 / 闭店'
  },
  {
    key: 'yunnan-online',
    name: '云南线上运营部',
    short: '云线',
    icon: 'online-ops',
    duty: '平台建档与上线、投流预算接收与投放、品牌 / 单店活动线上执行、效果追踪',
    handoff: '门店建档 + 证照齐全 → 线上平台上线 → 投放执行 → 效果追踪'
  },
  {
    key: 'yunnan-sysops',
    name: '云南系统运维部',
    short: '运维',
    icon: 'server-ops',
    duty: '收银 / 订货账号开通、闭店全平台下线解绑',
    handoff: '客服三项核对 → 系统建档 → 账号开通 → 闭店账号清除'
  },
  {
    key: 'compliance',
    name: '运营中心合规管理部',
    short: '合规',
    icon: 'shield',
    duty: '稽核与巡店监控、食安与评价、订货异常监控、赋能动作复盘、亏损报警',
    handoff: '巡店任务下发 / 线上监控 → 差评提取 → 督导辅导追踪 → 合规率复盘与周排名 → 赋能动作沉淀'
  }
]

export const defaultDepartmentKey: DepartmentKey = 'zhaoshang'

export const stages: Stage[] = [
  { key: 's1', no: 'S1', name: '招募获客', hint: '线索获取与意向转化' },
  { key: 's2', no: 'S2', name: '资质评估', hint: '加盟商资质与资信评估' },
  { key: 's3', no: 'S3', name: '地址落位', hint: '商圈调研与点位落位' },
  { key: 's4', no: 'S4', name: '授权签约', hint: '合同签署与授权建档' },
  { key: 's5', no: 'S5', name: '筹建交付', hint: '设计施工与物料交付' },
  { key: 's6', no: 'S6', name: '加盟商赋能培训规划', hint: '课程培训与开业认证' },
  { key: 's7', no: 'S7', name: '开业首营', hint: '开业筹备与首日保障' },
  { key: 's8', no: 'S8', name: '运营管理诊断', hint: '经营诊断与巡检督导' },
  { key: 's9', no: 'S9', name: '经营赋能', hint: '经营诊断、策略下发与效果追踪' },
  { key: 's10', no: 'S10', name: '续约/转让/退出', hint: '续约、转让与闭店退出' },
  { key: 's11', no: 'S11', name: '复盘沉淀', hint: '全周期经营复盘与经验沉淀' }
]

export const processes: Process[] = [
  { id: 'p-s1-3', stage: 's1', name: '线上招商线索', owner: 'yunnan-online', co: [] },

  { id: 'p-s2-2', stage: 's2', name: '资信审核', owner: 'compliance', co: [] },
  { id: 'p-s2-3', stage: 's2', name: '评估结论出具', owner: 'compliance', co: [] },

  { id: 'p-s3-1', stage: 's3', name: '商圈调研', owner: 'quyu', co: ['zhaoshang'] },
  { id: 'p-s3-2', stage: 's3', name: '点位设计评估', owner: 'yingjian', co: [] },
  { id: 'p-s3-3', stage: 's3', name: '选址批复', owner: 'zhaoshang', co: ['quyu'] },

  { id: 'p-s4-1', stage: 's4', name: '合同拟制', owner: 'compliance', co: [] },
  { id: 'p-s4-2', stage: 's4', name: '授权审批', owner: 'zhaoshang', co: [] },
  { id: 'p-s4-3', stage: 's4', name: '系统建档', owner: 'quyu', co: [] },

  { id: 'p-s5-1', stage: 's5', name: '施工图审', owner: 'yingjian', co: [] },
  { id: 'p-s5-2', stage: 's5', name: '工程验收', owner: 'yingjian', co: ['quyu'] },
  { id: 'p-s5-3', stage: 's5', name: '物料交付', owner: 'yunnan-sysops', co: ['quyu'] },

  { id: 'p-s6-1', stage: 's6', name: '课程排期', owner: 'peixun', co: [] },
  { id: 'p-s6-2', stage: 's6', name: '店长认证', owner: 'peixun', co: ['quyu'] },
  { id: 'p-s6-3', stage: 's6', name: '开业考核', owner: 'peixun', co: ['quyu'] },

  { id: 'p-s7-1', stage: 's7', name: '开业筹备', owner: 'quyu', co: ['peixun'] },
  { id: 'p-s7-2', stage: 's7', name: '首日运营保障', owner: 'quyu', co: ['yunnan-sysops'] },
  { id: 'p-s7-3', stage: 's7', name: '客诉工单响应', owner: 'kefu', co: [] },

  { id: 'p-s8-1', stage: 's8', name: '经营诊断', owner: 'quyu', co: [] },
  { id: 'p-s8-2', stage: 's8', name: '巡检评分', owner: 'compliance', co: ['quyu'] },
  { id: 'p-s8-4', stage: 's8', name: '设备巡检', owner: 'yunnan-sysops', co: [] },

  { id: 'p-s9-1', stage: 's9', name: '活动策划', owner: 'shichang', co: [] },
  { id: 'p-s9-3', stage: 's9', name: '策略下发', owner: 'quyu', co: ['shichang'] },

  { id: 'p-s10-1', stage: 's10', name: '续约评估', owner: 'zhaoshang', co: ['quyu'] },
  { id: 'p-s10-2', stage: 's10', name: '合同续签', owner: 'compliance', co: [] },
  { id: 'p-s10-3', stage: 's10', name: '退出交接', owner: 'yunnan-sysops', co: ['quyu'] }
]

export const departmentByKey = Object.fromEntries(departments.map((d) => [d.key, d])) as Record<DepartmentKey, Department>
export const stageByKey = Object.fromEntries(stages.map((s) => [s.key, s])) as Record<StageKey, Stage>

export function isDepartmentKey(value: unknown): value is DepartmentKey {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(departmentByKey, value)
}

export function isStageKey(value: unknown): value is StageKey {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(stageByKey, value)
}

/* 路由参数 → 部门：非法参数回落到默认部门 */
export function departmentOfParam(value: string | string[] | undefined): Department {
  const key = typeof value === 'string' ? value : ''
  return isDepartmentKey(key) ? departmentByKey[key] : departmentByKey[defaultDepartmentKey]
}

/* 路由参数 → 阶段：非法参数返回 null */
export function stageOfParam(value: string | string[] | undefined): Stage | null {
  const key = typeof value === 'string' ? value : ''
  return isStageKey(key) ? stageByKey[key] : null
}

export function departmentName(key: string): string {
  return isDepartmentKey(key) ? departmentByKey[key].name : key
}

export function departmentShort(key: string): string {
  return isDepartmentKey(key) ? departmentByKey[key].short : key
}

export function stageName(key: string): string {
  return isStageKey(key) ? stageByKey[key].name : key
}

export function processesOfStage(stageKey: StageKey): Process[] {
  return processes.filter((p) => p.stage === stageKey)
}

/* 部门可见工序：主责 + 协办；其他部门的工序不呈现 */
export function processesOfDepartment(deptKey: DepartmentKey): Process[] {
  return processes.filter((p) => p.owner === deptKey || p.co.includes(deptKey))
}

export function stagesOfDepartment(deptKey: DepartmentKey): Stage[] {
  const used = new Set(processesOfDepartment(deptKey).map((p) => p.stage))
  return stages.filter((s) => used.has(s.key))
}

export function taskStagesOfDepartment(deptKey: DepartmentKey): Stage[] {
  const used = new Set(tasksOfDepartment(deptKey).map((t) => t.stage))
  return stages.filter((s) => used.has(s.key))
}

export interface DeptStageDisplay {
  routeKey: string
  legacyRouteKey?: StageKey
  no: string
  name: string
}

/* 各部门自定义阶段显示名与路由映射（单阶段用 index，多阶段用 tab1/tab2...，同时保留旧 s* 兼容） */
export const ZHAOSHANG_STAGE_DISPLAY: Partial<Record<StageKey, DeptStageDisplay>> = {
  s3: { routeKey: 'tab1', legacyRouteKey: 's1', no: '', name: '点位审核&推荐' },
  s4: { routeKey: 'tab2', legacyRouteKey: 's2', no: '', name: '签约移交' },
  s10: { routeKey: 'tab3', legacyRouteKey: 's3', no: '', name: '解约&闭店' }
}

const DEPT_STAGE_DISPLAY: Partial<Record<DepartmentKey, Partial<Record<StageKey, DeptStageDisplay>>>> = {
  zhaoshang: ZHAOSHANG_STAGE_DISPLAY,
  yingjian: {
    s5: { routeKey: 'index', legacyRouteKey: 's1', no: '', name: '图纸抄送' }
  },
  kefu: {
    s5: { routeKey: 'tab1', legacyRouteKey: 's1', no: '', name: '任务管理' },
    s10: { routeKey: 'tab2', legacyRouteKey: 's2', no: '', name: '续约/转让/退出' }
  },
  peixun: {
    s6: { routeKey: 'tab1', legacyRouteKey: 's6', no: '', name: '加盟商赋能培训规划' }
  },
  quyu: {
    s5: { routeKey: 'tab1', legacyRouteKey: 's5', no: '', name: '行程管理' },
    s10: { routeKey: 'tab2', legacyRouteKey: 's10', no: '', name: '其他' }
  },
  'yunnan-online': {
    s5: { routeKey: 'tab1', legacyRouteKey: 's5', no: '', name: '美团建档' },
    s7: { routeKey: 'tab2', legacyRouteKey: 's7', no: '', name: '营运推广前知' }
  },
  compliance: {
    s8: { routeKey: 'tab1', legacyRouteKey: 's8', no: '', name: '巡店后台' },
    s9: { routeKey: 'tab2', legacyRouteKey: 's9', no: '', name: '自检后台' }
  }
}

export function customStageDisplayOf(
  deptKey: string | undefined,
  stageKey: StageKey
): DeptStageDisplay | undefined {
  if (!deptKey || !isDepartmentKey(deptKey)) return undefined
  return DEPT_STAGE_DISPLAY[deptKey]?.[stageKey]
}

export function formatStageLabel(stage: { no: string; name: string }): string {
  return [stage.no, stage.name].filter(Boolean).join(' ')
}

export function routeStageKeyOf(
  deptKey: string | undefined,
  stageKey: StageKey,
  deptStages?: { key: StageKey }[]
): string {
  const list =
    deptStages ??
    (deptKey && isDepartmentKey(deptKey) ? taskStagesOfDepartment(deptKey) : [])
  if (list.length === 1 && list[0].key === stageKey) {
    return 'index'
  }
  const idx = list.findIndex((s) => s.key === stageKey)
  if (idx >= 0) {
    return `tab${idx + 1}`
  }
  return customStageDisplayOf(deptKey, stageKey)?.routeKey ?? stageKey
}

export function displayStageOf(deptKey: string | undefined, stageKey: StageKey): DeptStageDisplay {
  const custom = customStageDisplayOf(deptKey, stageKey)
  const routeKey = routeStageKeyOf(deptKey, stageKey)
  if (custom) return { ...custom, routeKey }
  const st = stageByKey[stageKey]
  return { routeKey, no: st.no, name: st.name }
}

export function resolveDeptStageKey(
  deptKey: string | undefined,
  queryStage: string | null,
  deptStages: { key: StageKey }[]
): StageKey | null {
  if (deptStages.length === 0) return null
  if (!queryStage) return deptStages[0].key
  const q = queryStage.trim().toLowerCase()
  if (q === 'index') return deptStages[0].key
  const tabMatch = /^tab(\d+)$/.exec(q)
  if (tabMatch) {
    const idx = Number.parseInt(tabMatch[1], 10) - 1
    if (idx >= 0 && idx < deptStages.length) {
      return deptStages[idx].key
    }
    return deptStages[0].key
  }
  if (isStageKey(q)) {
    const byLegacy = deptStages.find(
      (s) => customStageDisplayOf(deptKey, s.key)?.legacyRouteKey === q
    )
    if (byLegacy) return byLegacy.key
    const direct = deptStages.find((s) => s.key === q)
    if (direct) return direct.key
  }
  return deptStages[0].key
}
