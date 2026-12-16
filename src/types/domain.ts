/*
 * 领域类型定义
 * ------------------------------------------------------------------
 * 覆盖组织（部门 / 阶段 / 工序）、省份 / 地图与 GeoJSON 等核心数据结构，
 * 供 data 模块、页面与组件共用。
 */
import type { IconName } from '@/data/icons'

/* ---------------- 部门 ---------------- */

export type DepartmentKey =
  | 'zhaoshang'
  | 'yingjian'
  | 'shichang'
  | 'kefu'
  | 'peixun'
  | 'quyu'
  | 'yunnan-online'
  | 'yunnan-sysops'
  | 'compliance'

export interface Department {
  key: DepartmentKey
  name: string
  short: string
  icon: IconName
  /* 部门职责（来源：加盟商全周期管理系统任务库） */
  duty: string
  /* 上下游交接链路 */
  handoff: string
}

/* ---------------- 阶段 S1–S11 ---------------- */

export type StageKey =
  | 's1'
  | 's2'
  | 's3'
  | 's4'
  | 's5'
  | 's6'
  | 's7'
  | 's8'
  | 's9'
  | 's10'
  | 's11'

export type StageNo =
  | 'S1'
  | 'S2'
  | 'S3'
  | 'S4'
  | 'S5'
  | 'S6'
  | 'S7'
  | 'S8'
  | 'S9'
  | 'S10'
  | 'S11'

export interface Stage {
  key: StageKey
  no: StageNo
  name: string
  hint: string
}

/* ---------------- 工序 ---------------- */

export interface Process {
  id: string
  stage: StageKey
  name: string
  /* 主责部门 */
  owner: DepartmentKey
  /* 协办部门（只读来源） */
  co: DepartmentKey[]
}

/* ---------------- 标准任务（加盟商全周期） ---------------- */

export type TaskStatus = 'todo' | 'doing' | 'review' | 'late' | 'done'

export type TaskResult = 'pass' | 'conditional' | 'rework' | 'reject'

export interface StandardTask {
  /* 稳定标识：dept:stage:code */
  id: string
  /* 原任务编码，如 L2a / D4-N1 */
  code: string
  stage: StageKey
  dept: DepartmentKey
  name: string
  /* 执行动作 */
  action: string
  /* 交接界面 */
  iface: string
  /* 触发与流转规则 */
  trigger: string
  /* 交付物 */
  deliverable: string
  /* 协同方（展示文案） */
  partner: string
  /* 备注 */
  note: string
  /* 父任务编码（L2a → L2）；顶层任务为 null */
  parent: string | null
}

/* ---------------- 省份 / 地图 ---------------- */

export interface ProvinceOrder {
  name: string
  orders: number
  amount: number
}

export interface ProvinceStoreInfo {
  name: string
  stores: number
  orders: number
  amount: number
  hasData: boolean
  share: number
  pct: number
}

export interface TopProvince {
  name: string
  orders: number
  amount: number
  pct: number
}

export type MapState = 'loading' | 'ready' | 'error'

/* ---------------- GeoJSON（最小声明，避免引入额外依赖） ---------------- */

/* 线性环：[[lng, lat], ...] */
export type LinearRing = number[][]

export interface GeoProperties {
  name?: string
  cp?: [number, number]
  [key: string]: unknown
}

export interface PolygonGeometry {
  type: 'Polygon'
  coordinates: LinearRing[]
}

export interface MultiPolygonGeometry {
  type: 'MultiPolygon'
  coordinates: LinearRing[][]
}

export type GeoGeometry = PolygonGeometry | MultiPolygonGeometry

export interface GeoFeature {
  type?: string
  properties?: GeoProperties
  geometry?: GeoGeometry
}

export interface GeoCollection {
  type?: string
  features: GeoFeature[]
}

/* ---------------- 独立业务模块（督导巡店 / 加盟商培训 / 培训管理） ---------------- */

export type AppModuleKey = 'inspection' | 'training' | 'course_manage'

export type CoursewareType = 'video' | 'pdf' | 'doc'
export type CourseTone = 'blue' | 'mint' | 'lavender' | 'coral' | 'lemon'

export interface CourseCategory {
  id: string
  name: string
  tone: CourseTone
}

export interface CourseAttachment {
  id: string
  name: string
  type: CoursewareType
  sizeLabel: string
  durationOrPages: string
  mediaUrl?: string
  /** 该文件绑定的实操视频（移动端点击文件时上方播放该视频） */
  videoName?: string
  videoUrl?: string
  videoSizeLabel?: string
  videoDuration?: string
}

export interface CoursewareItem {
  id: string
  title: string
  categoryId: string
  type: CoursewareType
  fileName: string
  fileSizeLabel: string
  durationOrPages: string
  summary: string
  mediaUrl?: string
  /** 主题封面海报图片地址 */
  posterUrl?: string
  attachments?: CourseAttachment[]
  tone: CourseTone
  pinned?: boolean
  updatedAt: string
}

export type QscCategory = 'Q' | 'S' | 'C' | 'F'

export interface StoreSpot {
  id: string
  name: string
  province: string
  city: string
  address: string
  lat: number
  lng: number
  supervisor: string
  managerName: string
  status: 'normal' | 'rectifying' | 'alert'
  lastScore: number
  lastInspectedAt: string
  certifiedCount: number
  staffCount: number
}

export interface QscTemplateItem {
  id: string
  category: QscCategory
  title: string
  standard: string
  weight: number
  linkedCourseId: string
}

export interface InspectionItemResult {
  itemId: string
  category: QscCategory
  title: string
  weight: number
  score: number
  passed: boolean
  note?: string
  photoName?: string
  linkedCourseId: string
}

export interface InspectionRecord {
  id: string
  storeId: string
  storeName: string
  inspectorName: string
  inspectedAt: string
  /** 进店签到时间（YYYY-MM-DD HH:mm） */
  checkInAt?: string
  /** 离店签离时间（YYYY-MM-DD HH:mm） */
  checkOutAt?: string
  checkInMode: 'gps' | 'manual'
  checkInLat: number
  checkInLng: number
  checkInAddress: string
  totalScore: number
  status: 'completed' | 'rectifying' | 'closed'
  items: InspectionItemResult[]
  summary: string
}

export interface RectificationOrder {
  id: string
  inspectionId: string
  storeId: string
  storeName: string
  itemTitle: string
  category: QscCategory
  issueDesc: string
  deadline: string
  status: 'pending_store' | 'pending_review' | 'approved' | 'rejected'
  storeReply?: string
  storeEvidenceName?: string
  reviewerNote?: string
  linkedCourseId: string
  linkedTrainingTaskId?: string
  createdAt: string
}

export interface CourseChapter {
  id: string
  title: string
  durationMin: number
  content: string
}

export interface QuizQuestion {
  id: string
  prompt: string
  options: string[]
  correctIndex: number
  explanation: string
}

export interface TrainingCourse {
  id: string
  title: string
  category: 'S6开业认证' | 'QSC标准' | '食安合规' | '门店运营' | '新品SOP'
  stageTag: 'S6' | 'S8' | 'S9'
  durationMin: number
  format: 'video' | 'sop'
  summary: string
  passScore: number
  chapters: CourseChapter[]
  questions: QuizQuestion[]
}

export interface TrainingAssignment {
  id: string
  storeId: string
  storeName: string
  traineeName: string
  traineeRole: '店长' | '店员' | '加盟商' | '公司员工'
  courseId: string
  courseTitle: string
  source: 'plan' | 'inspection_retrain'
  sourceInspectionId?: string
  dueDate: string
  progressPct: number
  completedChapterIds: string[]
  status: 'not_started' | 'learning' | 'passed' | 'failed'
  examScore?: number
  certifiedAt?: string
}

export interface StoreStaffAccount {
  id: string
  storeId: string
  storeName: string
  region: string
  name: string
  phone: string
  role: '加盟商' | '店长' | '店员' | '公司员工'
  accountType?: 'store' | 'company'
  department?: string
  companyUsername?: string
  password?: string
  status: 'active' | 'pending' | 'disabled'
  canViewSop: boolean
  createdBy: string
  createdAt: string
}
