import type { IconName } from '@/data/icons'
import type { SolarNodeId } from '@/components/overview/solar-lifecycle-data'

export const VIEW_W = 1360
export const VIEW_H = 720
export const HUB_X = 398
export const HUB_Y = 360

export type BranchToneKey =
  | 'zhaoshang'
  | 'yingjian'
  | 'kefu'
  | 'peixun'
  | 'quyu'
  | 'yunnan'
  | 'compliance'
  | 'rectify'

export interface BranchPalette {
  line: string
  glow: string
  subline: string
  particle: string
  pillBg: string
  pillBgActive: string
  pillBorder: string
  pillBorderActive: string
  pillShadow: string
  pillShadowActive: string
  iconBg: string
  iconColor: string
  badgeBg: string
  badgeText: string
  labelColor: string
}

export const BRANCH_PALETTES: Record<BranchToneKey, BranchPalette> = {
  zhaoshang: {
    line: '#818CF8',
    glow: 'rgba(129, 140, 248, 0.32)',
    subline: 'rgba(165, 180, 252, 0.25)',
    particle: '#C7D2FE',
    pillBg: 'rgba(17, 23, 38, 0.82)',
    pillBgActive: 'rgba(30, 39, 68, 0.94)',
    pillBorder: 'rgba(148, 163, 184, 0.14)',
    pillBorderActive: 'rgba(165, 180, 252, 0.75)',
    pillShadow: '0 6px 18px -10px rgba(0, 0, 0, 0.65)',
    pillShadowActive: '0 8px 24px -6px rgba(129, 140, 248, 0.42)',
    iconBg: 'rgba(129, 140, 248, 0.14)',
    iconColor: '#A5B4FC',
    badgeBg: 'rgba(255, 255, 255, 0.07)',
    badgeText: '#CBD5E1',
    labelColor: '#7C8BA8'
  },
  yingjian: {
    line: '#38BDF8',
    glow: 'rgba(56, 189, 248, 0.3)',
    subline: 'rgba(125, 211, 252, 0.25)',
    particle: '#BAE6FD',
    pillBg: 'rgba(17, 23, 38, 0.82)',
    pillBgActive: 'rgba(19, 43, 66, 0.94)',
    pillBorder: 'rgba(148, 163, 184, 0.14)',
    pillBorderActive: 'rgba(125, 211, 252, 0.75)',
    pillShadow: '0 6px 18px -10px rgba(0, 0, 0, 0.65)',
    pillShadowActive: '0 8px 24px -6px rgba(56, 189, 248, 0.4)',
    iconBg: 'rgba(56, 189, 248, 0.14)',
    iconColor: '#7DD3FC',
    badgeBg: 'rgba(255, 255, 255, 0.07)',
    badgeText: '#CBD5E1',
    labelColor: '#7C96B2'
  },
  kefu: {
    line: '#22D3EE',
    glow: 'rgba(34, 211, 238, 0.3)',
    subline: 'rgba(103, 232, 249, 0.25)',
    particle: '#A5F3FC',
    pillBg: 'rgba(17, 23, 38, 0.82)',
    pillBgActive: 'rgba(16, 48, 62, 0.94)',
    pillBorder: 'rgba(148, 163, 184, 0.14)',
    pillBorderActive: 'rgba(103, 232, 249, 0.78)',
    pillShadow: '0 6px 18px -10px rgba(0, 0, 0, 0.65)',
    pillShadowActive: '0 8px 24px -6px rgba(34, 211, 238, 0.42)',
    iconBg: 'rgba(34, 211, 238, 0.14)',
    iconColor: '#67E8F9',
    badgeBg: 'rgba(255, 255, 255, 0.07)',
    badgeText: '#CBD5E1',
    labelColor: '#6E9FAD'
  },
  peixun: {
    line: '#A855F7',
    glow: 'rgba(168, 85, 247, 0.3)',
    subline: 'rgba(192, 132, 252, 0.25)',
    particle: '#E9D5FF',
    pillBg: 'rgba(17, 23, 38, 0.82)',
    pillBgActive: 'rgba(42, 26, 68, 0.94)',
    pillBorder: 'rgba(148, 163, 184, 0.14)',
    pillBorderActive: 'rgba(192, 132, 252, 0.78)',
    pillShadow: '0 6px 18px -10px rgba(0, 0, 0, 0.65)',
    pillShadowActive: '0 8px 24px -6px rgba(168, 85, 247, 0.42)',
    iconBg: 'rgba(168, 85, 247, 0.14)',
    iconColor: '#D8B4FE',
    badgeBg: 'rgba(255, 255, 255, 0.07)',
    badgeText: '#CBD5E1',
    labelColor: '#9582B5'
  },
  quyu: {
    line: '#34D399',
    glow: 'rgba(52, 211, 153, 0.3)',
    subline: 'rgba(110, 231, 183, 0.25)',
    particle: '#A7F3D0',
    pillBg: 'rgba(17, 23, 38, 0.82)',
    pillBgActive: 'rgba(16, 48, 44, 0.94)',
    pillBorder: 'rgba(148, 163, 184, 0.14)',
    pillBorderActive: 'rgba(110, 231, 183, 0.76)',
    pillShadow: '0 6px 18px -10px rgba(0, 0, 0, 0.65)',
    pillShadowActive: '0 8px 24px -6px rgba(52, 211, 153, 0.38)',
    iconBg: 'rgba(52, 211, 153, 0.14)',
    iconColor: '#6EE7B7',
    badgeBg: 'rgba(255, 255, 255, 0.07)',
    badgeText: '#CBD5E1',
    labelColor: '#6B9F8E'
  },
  yunnan: {
    line: '#FB923C',
    glow: 'rgba(251, 146, 60, 0.3)',
    subline: 'rgba(253, 186, 116, 0.25)',
    particle: '#FED7AA',
    pillBg: 'rgba(17, 23, 38, 0.82)',
    pillBgActive: 'rgba(58, 32, 24, 0.94)',
    pillBorder: 'rgba(148, 163, 184, 0.14)',
    pillBorderActive: 'rgba(253, 186, 116, 0.76)',
    pillShadow: '0 6px 18px -10px rgba(0, 0, 0, 0.65)',
    pillShadowActive: '0 8px 24px -6px rgba(251, 146, 60, 0.4)',
    iconBg: 'rgba(251, 146, 60, 0.14)',
    iconColor: '#FDBA74',
    badgeBg: 'rgba(255, 255, 255, 0.07)',
    badgeText: '#CBD5E1',
    labelColor: '#B5846B'
  },
  compliance: {
    line: '#38BDF8',
    glow: 'rgba(56, 189, 248, 0.28)',
    subline: 'rgba(125, 211, 252, 0.22)',
    particle: '#BAE6FD',
    pillBg: 'rgba(17, 23, 38, 0.84)',
    pillBgActive: 'rgba(22, 46, 70, 0.94)',
    pillBorder: 'rgba(148, 163, 184, 0.15)',
    pillBorderActive: 'rgba(125, 211, 252, 0.76)',
    pillShadow: '0 6px 18px -10px rgba(0, 0, 0, 0.65)',
    pillShadowActive: '0 8px 24px -6px rgba(56, 189, 248, 0.38)',
    iconBg: 'rgba(148, 197, 238, 0.12)',
    iconColor: '#93C5FD',
    badgeBg: 'rgba(255, 255, 255, 0.07)',
    badgeText: '#CBD5E1',
    labelColor: '#7C8DA4'
  },
  rectify: {
    line: '#F59E0B',
    glow: 'rgba(245, 158, 11, 0.32)',
    subline: 'rgba(252, 211, 77, 0.24)',
    particle: '#FDE68A',
    pillBg: 'rgba(38, 28, 18, 0.84)',
    pillBgActive: 'rgba(66, 42, 18, 0.94)',
    pillBorder: 'rgba(245, 158, 11, 0.28)',
    pillBorderActive: 'rgba(252, 211, 77, 0.8)',
    pillShadow: '0 6px 18px -10px rgba(0, 0, 0, 0.65)',
    pillShadowActive: '0 8px 24px -6px rgba(245, 158, 11, 0.44)',
    iconBg: 'rgba(245, 158, 11, 0.16)',
    iconColor: '#FCD34D',
    badgeBg: 'rgba(245, 158, 11, 0.18)',
    badgeText: '#FDE68A',
    labelColor: '#D4A14E'
  }
}

export interface SolarPillPlacement {
  id: SolarNodeId
  x: number
  y: number
  label: string
  icon: IconName
  tone: BranchToneKey
}

export const NODE_PLACEMENTS: SolarPillPlacement[] = [
  /* 入口主干：招商中心 */
  { id: 'zs-site', x: 102, y: 360, label: '点位踏勘', icon: 'pin', tone: 'zhaoshang' },
  { id: 'zs-handover', x: 262, y: 360, label: '签约移交', icon: 'briefcase', tone: 'zhaoshang' },

  /* 分支 1：营建设计（顶部，直连下方客服·设计确认） */
  { id: 'yj-draw', x: 590, y: 92, label: '图纸抄送', icon: 'ruler', tone: 'yingjian' },

  /* 分支 2：客服中心（真实顺序：设计确认 → 建档资料 → 首批下单 → 发货物料） */
  { id: 'kf-design', x: 590, y: 222, label: '设计确认', icon: 'layers', tone: 'kefu' },
  { id: 'kf-filing', x: 746, y: 222, label: '建档资料', icon: 'file', tone: 'kefu' },
  { id: 'kf-first', x: 902, y: 222, label: '首批下单', icon: 'box', tone: 'kefu' },
  { id: 'kf-ship', x: 1058, y: 222, label: '发货物料', icon: 'clipboard', tone: 'kefu' },

  /* 分支 3：云南线上（承接上方客服·建档资料 → 美团建档 → 开业投流） */
  { id: 'yn-meituan', x: 746, y: 360, label: '美团建档', icon: 'globe', tone: 'yunnan' },
  { id: 'yn-ads', x: 936, y: 360, label: '开业投流', icon: 'megaphone', tone: 'yunnan' },

  /* 分支 4：区域运营（指派督导 → 图纸审核 → 开业带教） */
  { id: 'qy-assign', x: 590, y: 496, label: '指派督导', icon: 'compass', tone: 'quyu' },
  { id: 'qy-review', x: 758, y: 496, label: '图纸审核', icon: 'search', tone: 'quyu' },
  { id: 'qy-open', x: 936, y: 496, label: '开业带教', icon: 'store', tone: 'quyu' },

  /* 分支 5：培训部（训前准备 → 排期培训 → 考核通关，对接上方开业带教） */
  { id: 'px-uni', x: 604, y: 628, label: '训前准备', icon: 'users', tone: 'peixun' },
  { id: 'px-sched', x: 770, y: 628, label: '排期培训', icon: 'book', tone: 'peixun' },
  { id: 'px-exam', x: 936, y: 628, label: '考核通关', icon: 'graduation', tone: 'peixun' },

  /* 右侧外环：营业中 · 合规常态巡检 */
  { id: 'cp-offline', x: 1244, y: 214, label: '线下巡检', icon: 'camera', tone: 'compliance' },
  { id: 'cp-rectify', x: 1266, y: 360, label: '待整改', icon: 'shield', tone: 'rectify' },
  { id: 'cp-online', x: 1244, y: 506, label: '线上复检', icon: 'pulse', tone: 'compliance' }
]

export const POS_BY_ID: Record<SolarNodeId, { x: number; y: number }> = {
  hub: { x: HUB_X, y: HUB_Y },
  ...Object.fromEntries(NODE_PLACEMENTS.map((p) => [p.id, { x: p.x, y: p.y }]))
} as Record<SolarNodeId, { x: number; y: number }>

export interface GalaxyEdge {
  from: SolarNodeId
  to: SolarNodeId
  tone: BranchToneKey
  delay: number
  duration: number
  /** 是否为跨部门真实对接连线（以精致虚线区分） */
  crossDept?: boolean
}

export const BRANCH_EDGES: GalaxyEdge[] = [
  /* 入口主干：招商中心 → 筹备枢纽 */
  { from: 'zs-site', to: 'zs-handover', tone: 'zhaoshang', delay: 0.0, duration: 2.2 },
  { from: 'zs-handover', to: 'hub', tone: 'zhaoshang', delay: 0.4, duration: 2.0 },

  /* 筹备枢纽触发的 4 条核心筹建支路 */
  { from: 'hub', to: 'yj-draw', tone: 'yingjian', delay: 0.15, duration: 2.6 },

  { from: 'hub', to: 'kf-design', tone: 'kefu', delay: 0.35, duration: 2.4 },
  { from: 'kf-design', to: 'kf-filing', tone: 'kefu', delay: 0.7, duration: 2.0 },
  { from: 'kf-filing', to: 'kf-first', tone: 'kefu', delay: 1.0, duration: 2.0 },
  { from: 'kf-first', to: 'kf-ship', tone: 'kefu', delay: 1.3, duration: 2.0 },

  { from: 'yn-meituan', to: 'yn-ads', tone: 'yunnan', delay: 0.9, duration: 2.1 },

  { from: 'hub', to: 'qy-assign', tone: 'quyu', delay: 0.45, duration: 2.5 },
  { from: 'qy-assign', to: 'qy-review', tone: 'quyu', delay: 0.9, duration: 2.1 },
  { from: 'qy-review', to: 'qy-open', tone: 'quyu', delay: 1.35, duration: 2.1 },

  { from: 'hub', to: 'px-uni', tone: 'peixun', delay: 0.25, duration: 2.7 },
  { from: 'px-uni', to: 'px-sched', tone: 'peixun', delay: 0.75, duration: 2.1 },
  { from: 'px-sched', to: 'px-exam', tone: 'peixun', delay: 1.25, duration: 2.1 },

  /* 真实跨部门业务对接连线（严格对应项目数据流转） */
  /* 1) 营建出图抄送 → 客服设计确认 */
  { from: 'yj-draw', to: 'kf-design', tone: 'yingjian', delay: 0.5, duration: 2.2, crossDept: true },
  /* 2) 客服提交建档资料 → 云南线上美团建档 */
  { from: 'kf-filing', to: 'yn-meituan', tone: 'yunnan', delay: 0.8, duration: 2.2, crossDept: true },
  /* 3) 培训考核通关 → 区域运营开业带教 */
  { from: 'px-exam', to: 'qy-open', tone: 'peixun', delay: 1.0, duration: 2.2, crossDept: true },
  /* 4) 区域运营开业带教 → 云南线上开业投流 */
  { from: 'qy-open', to: 'yn-ads', tone: 'quyu', delay: 1.1, duration: 2.2, crossDept: true },
  /* 5) 区域运营完成开业带教 → 营业中合规常态巡检 */
  { from: 'qy-open', to: 'cp-offline', tone: 'compliance', delay: 0.6, duration: 2.8, crossDept: true }
]

export const BRANCH_LABELS: Array<{ x: number; y: number; text: string; tone: BranchToneKey }> = [
  { x: 102, y: 312, text: '招商中心', tone: 'zhaoshang' },
  { x: 590, y: 46, text: '营建设计', tone: 'yingjian' },
  { x: 590, y: 174, text: '客服中心', tone: 'kefu' },
  { x: 746, y: 312, text: '云南线上', tone: 'yunnan' },
  { x: 590, y: 448, text: '区域运营', tone: 'quyu' },
  { x: 604, y: 580, text: '培训部', tone: 'peixun' }
]

/** 筹备枢纽周围交织的量子星云光环（模拟参考图中心能量旋涡） */
export const VORTEX_RINGS: Array<{
  rx: number
  ry: number
  rotate: number
  stroke: string
  opacity: number
  width: number
  dur: string
  reverse?: boolean
}> = [
  { rx: 112, ry: 72, rotate: -18, stroke: '#38BDF8', opacity: 0.34, width: 1.4, dur: '34s' },
  { rx: 118, ry: 66, rotate: 24, stroke: '#818CF8', opacity: 0.3, width: 1.3, dur: '40s', reverse: true },
  { rx: 94, ry: 88, rotate: 48, stroke: '#22D3EE', opacity: 0.28, width: 1.2, dur: '28s' },
  { rx: 132, ry: 82, rotate: -42, stroke: '#60A5FA', opacity: 0.22, width: 1.1, dur: '48s', reverse: true },
  { rx: 82, ry: 64, rotate: 12, stroke: '#A5B4FC', opacity: 0.38, width: 1.15, dur: '24s' },
  { rx: 146, ry: 98, rotate: 8, stroke: '#38BDF8', opacity: 0.16, width: 0.9, dur: '58s' },
  { rx: 104, ry: 54, rotate: -62, stroke: '#C084FC', opacity: 0.22, width: 1.0, dur: '36s', reverse: true }
]

/** 宇宙微星空背景点（确定性伪随机，避免每次渲染闪烁重排） */
export const STAR_DUST: Array<{ x: number; y: number; r: number; o: number; color: string }> = [
  { x: 64, y: 88, r: 1.1, o: 0.45, color: '#BAE6FD' },
  { x: 148, y: 172, r: 0.9, o: 0.35, color: '#E0E7FF' },
  { x: 215, y: 94, r: 1.3, o: 0.4, color: '#7DD3FC' },
  { x: 312, y: 142, r: 1.0, o: 0.5, color: '#C7D2FE' },
  { x: 256, y: 248, r: 1.4, o: 0.65, color: '#93C5FD' },
  { x: 332, y: 234, r: 1.1, o: 0.6, color: '#67E8F9' },
  { x: 468, y: 244, r: 1.3, o: 0.65, color: '#7DD3FC' },
  { x: 492, y: 158, r: 1.2, o: 0.55, color: '#BAE6FD' },
  { x: 548, y: 112, r: 1.0, o: 0.5, color: '#E0F2FE' },
  { x: 484, y: 458, r: 1.2, o: 0.55, color: '#6EE7B7' },
  { x: 522, y: 548, r: 1.3, o: 0.55, color: '#FDBA74' },
  { x: 326, y: 472, r: 1.1, o: 0.55, color: '#93C5FD' },
  { x: 274, y: 438, r: 1.2, o: 0.5, color: '#A5B4FC' },
  { x: 176, y: 514, r: 1.0, o: 0.35, color: '#C7D2FE' },
  { x: 96, y: 612, r: 1.1, o: 0.32, color: '#7DD3FC' },
  { x: 382, y: 618, r: 0.9, o: 0.35, color: '#93C5FD' },
  { x: 842, y: 122, r: 1.1, o: 0.4, color: '#BAE6FD' },
  { x: 982, y: 108, r: 1.2, o: 0.42, color: '#67E8F9' },
  { x: 1128, y: 152, r: 1.3, o: 0.5, color: '#7DD3FC' },
  { x: 1148, y: 298, r: 1.1, o: 0.55, color: '#D8B4FE' },
  { x: 1142, y: 438, r: 1.2, o: 0.52, color: '#6EE7B7' },
  { x: 1074, y: 588, r: 1.0, o: 0.4, color: '#67E8F9' },
  { x: 1296, y: 94, r: 1.1, o: 0.36, color: '#E0F2FE' },
  { x: 1312, y: 626, r: 1.2, o: 0.38, color: '#BAE6FD' }
]

export function curveBetween(
  a: { x: number; y: number },
  b: { x: number; y: number },
  offsetY = 0
): string {
  const dx = (b.x - a.x) * 0.52
  if (Math.abs(a.y - b.y) < 4) {
    if (offsetY === 0) {
      return `M ${a.x} ${a.y} L ${b.x} ${b.y}`
    }
    const mx = (a.x + b.x) / 2
    return `M ${a.x} ${a.y} Q ${mx} ${a.y + offsetY}, ${b.x} ${b.y}`
  }
  return `M ${a.x} ${a.y} C ${a.x + dx} ${a.y + offsetY}, ${b.x - dx} ${b.y - offsetY * 0.6}, ${b.x} ${b.y}`
}
