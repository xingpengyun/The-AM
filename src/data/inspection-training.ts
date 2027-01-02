/*
 * 督导巡店 & 加盟商培训（微未培训易）演示数据与本地持久化 Store
 * ------------------------------------------------------------------
 * 所有数据保存在 localStorage，方便前端全链路交互演示，后续可直接替换为后端 API。
 */

import { useSyncExternalStore } from 'react'
import { CLOUD_STATE_HYDRATED_EVENT } from '@/api/cloud-sync'
import { getStoreRecordsSnapshot } from '@/data/stores'
import type {
  InspectionRecord,
  QscCategory,
  QscTemplateItem,
  RectificationOrder,
  StoreSpot,
  StoreStaffAccount,
  TrainingAssignment,
  TrainingCourse
} from '@/types/domain'

const STORAGE_KEY = 'bonbon.inspection-training.v1'

export const qscCategoryMeta: Record<QscCategory, { label: string; badge: string }> = {
  Q: { label: 'Q 品质标准', badge: '品质 Q' },
  S: { label: 'S 门店服务', badge: '服务 S' },
  C: { label: 'C 清洁卫生', badge: '清洁 C' },
  F: { label: 'F 食安合规', badge: '食安 F' }
}

export const initialStores: StoreSpot[] = [
  {
    id: 'st-km-01',
    name: '昆明南屏街旗舰店',
    province: '云南省',
    city: '昆明市',
    address: '昆明市五华区南屏街88号1层',
    lat: 25.0389,
    lng: 102.7146,
    supervisor: '陈思远',
    managerName: '林晓雯',
    status: 'normal',
    lastScore: 96,
    lastInspectedAt: '2026-11-29 14:20',
    certifiedCount: 6,
    staffCount: 6
  },
  {
    id: 'st-km-02',
    name: '昆明同德广场店',
    province: '云南省',
    city: '昆明市',
    address: '昆明市盘龙区北京路928号B1层',
    lat: 25.0635,
    lng: 102.7248,
    supervisor: '陈思远',
    managerName: '周子豪',
    status: 'rectifying',
    lastScore: 78,
    lastInspectedAt: '2026-12-01 10:45',
    certifiedCount: 4,
    staffCount: 6
  },
  {
    id: 'st-dl-01',
    name: '大理古城复兴路店',
    province: '云南省',
    city: '大理市',
    address: '大理市复兴路162号',
    lat: 25.6952,
    lng: 100.1636,
    supervisor: '李明哲',
    managerName: '杨雪梅',
    status: 'normal',
    lastScore: 92,
    lastInspectedAt: '2026-11-26 16:10',
    certifiedCount: 5,
    staffCount: 5
  },
  {
    id: 'st-cd-01',
    name: '成都春熙路概念店',
    province: '四川省',
    city: '成都市',
    address: '成都市锦江区春熙路东段41号',
    lat: 30.6562,
    lng: 104.0815,
    supervisor: '王若琳',
    managerName: '张宇航',
    status: 'alert',
    lastScore: 69,
    lastInspectedAt: '2026-12-02 09:30',
    certifiedCount: 3,
    staffCount: 7
  },
  {
    id: 'st-gz-01',
    name: '广州天河正佳店',
    province: '广东省',
    city: '广州市',
    address: '广州市天河区天河路228号2楼',
    lat: 23.1322,
    lng: 113.3267,
    supervisor: '王若琳',
    managerName: '陈嘉敏',
    status: 'normal',
    lastScore: 94,
    lastInspectedAt: '2026-11-28 11:15',
    certifiedCount: 6,
    staffCount: 6
  },
  {
    id: 'st-hz-01',
    name: '杭州湖滨银泰店',
    province: '浙江省',
    city: '杭州市',
    address: '杭州市上城区延安路258号',
    lat: 30.2557,
    lng: 120.1634,
    supervisor: '李明哲',
    managerName: '赵一鸣',
    status: 'rectifying',
    lastScore: 81,
    lastInspectedAt: '2026-11-30 15:50',
    certifiedCount: 4,
    staffCount: 5
  }
]

export const qscTemplateItems: QscTemplateItem[] = [
  {
    id: 'qsc-q1',
    category: 'Q',
    title: '现制茶底温度与效期管理',
    standard: '茶汤保温 65℃±3℃，效期标签精确到分钟，超时 4 小时必须废弃。',
    weight: 20,
    linkedCourseId: 'crs-sop-tea'
  },
  {
    id: 'qsc-q2',
    category: 'Q',
    title: '小料熬煮克重与糖度复测',
    standard: '珍珠/芋圆糖度误差 ≤ ±1°Brix，出锅记录完整。',
    weight: 15,
    linkedCourseId: 'crs-sop-tea'
  },
  {
    id: 'qsc-s1',
    category: 'S',
    title: '迎宾开口率与点单推荐话术',
    standard: '顾客进店 3 秒内微笑迎宾，主动推荐当季主推品。',
    weight: 15,
    linkedCourseId: 'crs-service-std'
  },
  {
    id: 'qsc-s2',
    category: 'S',
    title: '高峰期出杯时效与客诉响应',
    standard: '单杯制作 ≤ 120 秒，错单/洒漏 1 分钟内无条件重做。',
    weight: 15,
    linkedCourseId: 'crs-service-std'
  },
  {
    id: 'qsc-c1',
    category: 'C',
    title: '吧台操作区与制冰机清洁',
    standard: '操作台无积水糖渍，制冰机内壁每日消毒并留存记录。',
    weight: 15,
    linkedCourseId: 'crs-qsc-clean'
  },
  {
    id: 'qsc-f1',
    category: 'F',
    title: '效期标签与生熟食材分区存放',
    standard: '开封原料 100% 贴二次效期签，冷藏柜生熟分层不混放。',
    weight: 20,
    linkedCourseId: 'crs-food-safety'
  }
]

export const trainingCourses: TrainingCourse[] = [
  {
    id: 'crs-food-safety',
    title: '门店食品安全与效期红线 SOP',
    category: '食安合规',
    stageTag: 'S6',
    durationMin: 25,
    format: 'sop',
    summary: '涵盖开封原料二次效期标签、冷藏柜温度巡检、制冰机清洗与虫害防线要求。',
    passScore: 80,
    chapters: [
      {
        id: 'ch-fs-1',
        title: '一、二次效期标签规范（零容忍红线）',
        durationMin: 8,
        content:
          '所有开封乳制品、果酱、糖浆必须在瓶身/盒盖正面粘贴「开封时间 + 废弃时间」双栏效期签，严禁涂改或重复覆盖粘贴。常温奶开封后冷藏保存不超过 48 小时。'
      },
      {
        id: 'ch-fs-2',
        title: '二、冷藏与冷冻设备温控标准',
        durationMin: 9,
        content:
          '冷藏柜温度需稳定在 2℃–6℃，冷冻柜 ≤ -18℃。每日早晚班交接时须在巡检本或小程序端打卡记录实测温度，偏离阈值超过 30 分钟须报修并转移原料。'
      },
      {
        id: 'ch-fs-3',
        title: '三、生熟分区与工用具色标管理',
        durationMin: 8,
        content:
          '红色砧板/抹布专用于吧台台面，蓝色用于鲜果切配，绿色用于地面/外围清洁。抹布每 2 小时用有效氯 250mg/L 消毒液浸泡一次。'
      }
    ],
    questions: [
      {
        id: 'q-fs-1',
        prompt: '开封后的常温牛奶转入冷藏柜保存，最长效期不得超过多少小时？',
        options: ['12 小时', '24 小时', '48 小时', '72 小时'],
        correctIndex: 2,
        explanation: '开封乳制品冷藏保存效期红线为 48 小时，超时必须立即报废。'
      },
      {
        id: 'q-fs-2',
        prompt: '关于吧台与切配区抹布管理，以下哪项做法符合 SOP？',
        options: [
          '所有区域共用一块抹布方便擦拭',
          '按色标分区使用，每 2 小时消毒浸泡一次',
          '下班前集中清洗即可',
          '用清水冲洗后直接晾干'
        ],
        correctIndex: 1,
        explanation: '必须严格执行色标分区，并每 2 小时进行一次有效氯消毒浸泡。'
      },
      {
        id: 'q-fs-3',
        prompt: '冷藏柜的正常标准温控范围应保持在？',
        options: ['0℃–2℃', '2℃–6℃', '6℃–10℃', '-5℃–0℃'],
        correctIndex: 1,
        explanation: '冷藏柜标准温度为 2℃–6℃，低于 0℃ 易冻伤果蔬，高于 6℃ 易滋生细菌。'
      }
    ]
  },
  {
    id: 'crs-sop-tea',
    title: '现制茶底萃取与小料标准 SOP',
    category: 'QSC标准',
    stageTag: 'S6',
    durationMin: 30,
    format: 'video',
    summary: '讲解茶汤萃茶水温、时间、保温桶清洗周期以及珍珠/芋圆糖度检测标准。',
    passScore: 80,
    chapters: [
      {
        id: 'ch-tea-1',
        title: '一、四大基底茶萃取水温与闷泡时间',
        durationMin: 10,
        content:
          '滇红茶采用 92℃ 热水闷泡 12 分钟；高山乌龙采用 88℃ 热水闷泡 9 分钟。过滤时禁止用力挤压茶包，避免单宁酸过度析出导致苦涩。'
      },
      {
        id: 'ch-tea-2',
        title: '二、茶汤保温效期与糖度复测',
        durationMin: 10,
        content:
          '萃好的茶汤装入预热保温桶，保持 65℃±3℃，最长售卖效期 4 小时。每锅小料出锅须使用折光仪复测糖度，确保误差在 ±1°Brix 以内。'
      },
      {
        id: 'ch-tea-3',
        title: '三、高峰期备料预警线',
        durationMin: 10,
        content:
          '当保温桶液位低于 1/3 时触发补煮提醒，确保午高峰与晚高峰不断料、不降标。'
      }
    ],
    questions: [
      {
        id: 'q-tea-1',
        prompt: '萃好的茶汤在保温桶内的最长售卖效期是多少？',
        options: ['2 小时', '4 小时', '6 小时', '8 小时'],
        correctIndex: 1,
        explanation: '茶汤保温最长售卖效期为 4 小时，超时风味氧化必须废弃。'
      },
      {
        id: 'q-tea-2',
        prompt: '小料出锅后使用折光仪复测糖度，允许的误差范围是？',
        options: ['±0.5°Brix', '±1°Brix', '±3°Brix', '±5°Brix'],
        correctIndex: 1,
        explanation: '标准允许误差为 ±1°Brix，超出范围需按 SOP 调整糖浆配比。'
      }
    ]
  },
  {
    id: 'crs-service-std',
    title: '门店黄金 3 秒迎宾与客诉处理',
    category: '门店运营',
    stageTag: 'S8',
    durationMin: 20,
    format: 'video',
    summary: '提升门店服务评分（S 维度）与高峰期出杯动线配合，降低外卖与堂食差评率。',
    passScore: 75,
    chapters: [
      {
        id: 'ch-srv-1',
        title: '一、3 秒微笑迎宾与点单引导',
        durationMin: 10,
        content:
          '顾客踏入门店 3 秒内，收银岗位须抬头眼神接触并清晰问候「欢迎光临云阿蛮」，点单时顺带推荐 1 款当季新品或加料组合。'
      },
      {
        id: 'ch-srv-2',
        title: '二、客诉 1 分钟无条件重做机制',
        durationMin: 10,
        content:
          '遇到洒漏、做错冰度/甜度或外卖骑手反馈异常时，先致歉再在 1 分钟内优先重做补发，严禁与顾客争执。'
      }
    ],
    questions: [
      {
        id: 'q-srv-1',
        prompt: '遇到顾客反馈饮品甜度做错时，门店第一时间的标准动作是？',
        options: [
          '解释是点单系统问题',
          '要求顾客出示小票核对半天',
          '先致歉并在 1 分钟内无条件重做',
          '让顾客联系平台客服退款'
        ],
        correctIndex: 2,
        explanation: '黄金客诉准则：先致歉、1 分钟内无条件优先重做。'
      }
    ]
  },
  {
    id: 'crs-qsc-clean',
    title: '吧台 4D 清洁与制冰机每日维保',
    category: 'QSC标准',
    stageTag: 'S8',
    durationMin: 18,
    format: 'sop',
    summary: '针对巡店高频扣分项“制冰机清洁与吧台积水”的专项整改实操指南。',
    passScore: 80,
    chapters: [
      {
        id: 'ch-cln-1',
        title: '一、制冰机防霉与冰铲存放规范',
        durationMin: 9,
        content:
          '冰铲严禁直接插在冰块中，须存放在专用消毒盒内；每日闭店清空余冰并用食品级消毒液擦拭内壁与门封条。'
      },
      {
        id: 'ch-cln-2',
        title: '二、吧台地面干燥与封口机清理',
        durationMin: 9,
        content:
          '吧台内操作每 30 分钟顺手刮水一次，封口机加热片每日闭店前用湿润无纺布清理残留糖渍。'
      }
    ],
    questions: [
      {
        id: 'q-cln-1',
        prompt: '使用完冰铲后，正确的存放方式是？',
        options: ['直接插在冰槽冰块里', '放在操作台面上', '放入专用消毒存放盒', '挂在制冰机侧面'],
        correctIndex: 2,
        explanation: '冰铲把手与冰块接触会造成交叉污染，必须放入专用消毒盒。'
      }
    ]
  }
]

export const initialInspections: InspectionRecord[] = [
  {
    id: 'ins-20261202-01',
    storeId: 'st-cd-01',
    storeName: '成都春熙路概念店',
    inspectorName: '王若琳',
    inspectedAt: '2026-12-02 09:30',
    checkInMode: 'gps',
    checkInLat: 30.6562,
    checkInLng: 104.0815,
    checkInAddress: '成都市锦江区春熙路东段41号（GPS 偏差 18m）',
    totalScore: 69,
    status: 'rectifying',
    summary: '发现2项红线问题：冷藏柜部分开封果酱未贴二次效期签、制冰机冰铲直接插在冰槽内，已生成整改单。',
    items: [
      {
        itemId: 'qsc-q1',
        category: 'Q',
        title: '现制茶底温度与效期管理',
        weight: 20,
        score: 18,
        passed: true,
        linkedCourseId: 'crs-sop-tea'
      },
      {
        itemId: 'qsc-q2',
        category: 'Q',
        title: '小料熬煮克重与糖度复测',
        weight: 15,
        score: 13,
        passed: true,
        linkedCourseId: 'crs-sop-tea'
      },
      {
        itemId: 'qsc-s1',
        category: 'S',
        title: '迎宾开口率与点单推荐话术',
        weight: 15,
        score: 12,
        passed: true,
        linkedCourseId: 'crs-service-std'
      },
      {
        itemId: 'qsc-s2',
        category: 'S',
        title: '高峰期出杯时效与客诉响应',
        weight: 15,
        score: 12,
        passed: true,
        linkedCourseId: 'crs-service-std'
      },
      {
        itemId: 'qsc-c1',
        category: 'C',
        title: '吧台操作区与制冰机清洁',
        weight: 15,
        score: 6,
        passed: false,
        note: '制冰机冰铲直接插在冰槽内，台面边缘有糖浆渍未及时清理',
        photoName: 'ice-machine-01.jpg',
        linkedCourseId: 'crs-qsc-clean'
      },
      {
        itemId: 'qsc-f1',
        category: 'F',
        title: '效期标签与生熟食材分区存放',
        weight: 20,
        score: 8,
        passed: false,
        note: '2罐开封百香果酱未贴二次效期标签',
        photoName: 'expiry-label-02.jpg',
        linkedCourseId: 'crs-food-safety'
      }
    ]
  },
  {
    id: 'ins-20261201-02',
    storeId: 'st-km-02',
    storeName: '昆明同德广场店',
    inspectorName: '陈思远',
    inspectedAt: '2026-12-01 10:45',
    checkInMode: 'gps',
    checkInLat: 25.0635,
    checkInLng: 102.7248,
    checkInAddress: '昆明市盘龙区北京路928号B1层（GPS 偏差 24m）',
    totalScore: 78,
    status: 'rectifying',
    summary: '高峰期出杯节奏略慢，茶汤效期记录有1处漏填，门店已提交部分整改待复核。',
    items: [
      {
        itemId: 'qsc-q1',
        category: 'Q',
        title: '现制茶底温度与效期管理',
        weight: 20,
        score: 10,
        passed: false,
        note: '早班滇红茶汤效期卡漏填起止时间',
        photoName: 'tea-tag-km02.jpg',
        linkedCourseId: 'crs-sop-tea'
      },
      {
        itemId: 'qsc-q2',
        category: 'Q',
        title: '小料熬煮克重与糖度复测',
        weight: 15,
        score: 14,
        passed: true,
        linkedCourseId: 'crs-sop-tea'
      },
      {
        itemId: 'qsc-s1',
        category: 'S',
        title: '迎宾开口率与点单推荐话术',
        weight: 15,
        score: 13,
        passed: true,
        linkedCourseId: 'crs-service-std'
      },
      {
        itemId: 'qsc-s2',
        category: 'S',
        title: '高峰期出杯时效与客诉响应',
        weight: 15,
        score: 12,
        passed: true,
        linkedCourseId: 'crs-service-std'
      },
      {
        itemId: 'qsc-c1',
        category: 'C',
        title: '吧台操作区与制冰机清洁',
        weight: 15,
        score: 13,
        passed: true,
        linkedCourseId: 'crs-qsc-clean'
      },
      {
        itemId: 'qsc-f1',
        category: 'F',
        title: '效期标签与生熟食材分区存放',
        weight: 20,
        score: 16,
        passed: true,
        linkedCourseId: 'crs-food-safety'
      }
    ]
  },
  {
    id: 'ins-20261129-03',
    storeId: 'st-km-01',
    storeName: '昆明南屏街旗舰店',
    inspectorName: '陈思远',
    inspectedAt: '2026-11-29 14:20',
    checkInMode: 'gps',
    checkInLat: 25.0389,
    checkInLng: 102.7146,
    checkInAddress: '昆明市五华区南屏街88号1层（GPS 偏差 12m）',
    totalScore: 96,
    status: 'completed',
    summary: '全项表现优异，效期管理与迎宾话术可作为区域标杆门店。',
    items: qscTemplateItems.map((t) => ({
      itemId: t.id,
      category: t.category,
      title: t.title,
      weight: t.weight,
      score: t.weight === 20 ? 19 : t.weight,
      passed: true,
      linkedCourseId: t.linkedCourseId
    }))
  }
]

export const initialRectifications: RectificationOrder[] = [
  {
    id: 'rec-1001',
    inspectionId: 'ins-20261202-01',
    storeId: 'st-cd-01',
    storeName: '成都春熙路概念店',
    itemTitle: '效期标签与生熟食材分区存放',
    category: 'F',
    issueDesc: '2罐开封百香果酱未贴二次效期标签，存在食安红线风险。',
    deadline: '2026-12-03',
    status: 'pending_store',
    linkedCourseId: 'crs-food-safety',
    linkedTrainingTaskId: 'trn-2003',
    createdAt: '2026-12-02 09:42'
  },
  {
    id: 'rec-1002',
    inspectionId: 'ins-20261202-01',
    storeId: 'st-cd-01',
    storeName: '成都春熙路概念店',
    itemTitle: '吧台操作区与制冰机清洁',
    category: 'C',
    issueDesc: '制冰机冰铲直接插在冰槽内，台面边缘有糖浆渍未及时清理。',
    deadline: '2026-12-03',
    status: 'pending_store',
    linkedCourseId: 'crs-qsc-clean',
    createdAt: '2026-12-02 09:42'
  },
  {
    id: 'rec-1003',
    inspectionId: 'ins-20261201-02',
    storeId: 'st-km-02',
    storeName: '昆明同德广场店',
    itemTitle: '现制茶底温度与效期管理',
    category: 'Q',
    issueDesc: '早班滇红茶汤效期卡漏填起止时间。',
    deadline: '2026-12-02',
    status: 'pending_review',
    storeReply: '已重新张贴带双栏时间的效期卡，并安排早班全员复核签字。',
    storeEvidenceName: 'rectify-km02-tag.jpg',
    linkedCourseId: 'crs-sop-tea',
    createdAt: '2026-12-01 11:00'
  }
]

export const initialAssignments: TrainingAssignment[] = [
  {
    id: 'trn-2001',
    storeId: 'st-km-01',
    storeName: '昆明南屏街旗舰店',
    traineeName: '林晓雯',
    traineeRole: '店长',
    courseId: 'crs-food-safety',
    courseTitle: '门店食品安全与效期红线 SOP',
    source: 'plan',
    dueDate: '2026-12-05',
    progressPct: 100,
    completedChapterIds: ['ch-fs-1', 'ch-fs-2', 'ch-fs-3'],
    status: 'passed',
    examScore: 100,
    certifiedAt: '2026-11-28 16:40'
  },
  {
    id: 'trn-2002',
    storeId: 'st-km-02',
    storeName: '昆明同德广场店',
    traineeName: '周子豪',
    traineeRole: '店长',
    courseId: 'crs-sop-tea',
    courseTitle: '现制茶底萃取与小料标准 SOP',
    source: 'plan',
    dueDate: '2026-12-04',
    progressPct: 67,
    completedChapterIds: ['ch-tea-1', 'ch-tea-2'],
    status: 'learning'
  },
  {
    id: 'trn-2003',
    storeId: 'st-cd-01',
    storeName: '成都春熙路概念店',
    traineeName: '张宇航',
    traineeRole: '店长',
    courseId: 'crs-food-safety',
    courseTitle: '门店食品安全与效期红线 SOP',
    source: 'inspection_retrain',
    sourceInspectionId: 'ins-20261202-01',
    dueDate: '2026-12-03',
    progressPct: 33,
    completedChapterIds: ['ch-fs-1'],
    status: 'learning'
  },
  {
    id: 'trn-2004',
    storeId: 'st-hz-01',
    storeName: '杭州湖滨银泰店',
    traineeName: '赵一鸣',
    traineeRole: '加盟商',
    courseId: 'crs-service-std',
    courseTitle: '门店黄金 3 秒迎宾与客诉处理',
    source: 'plan',
    dueDate: '2026-12-08',
    progressPct: 0,
    completedChapterIds: [],
    status: 'not_started'
  }
]

export const initialStaffAccounts: StoreStaffAccount[] = [
  {
    id: 'stf-001',
    storeId: 'st-km-01',
    storeName: '昆明南屏街旗舰店',
    region: '云南省 · 昆明市',
    name: '林晓雯',
    phone: '13888011001',
    role: '店长',
    status: 'active',
    canViewSop: true,
    createdBy: '总部管理员',
    createdAt: '2026-11-18 10:20'
  },
  {
    id: 'stf-002',
    storeId: 'st-km-01',
    storeName: '昆明南屏街旗舰店',
    region: '云南省 · 昆明市',
    name: '李婷',
    phone: '13888011002',
    role: '店员',
    status: 'active',
    canViewSop: true,
    createdBy: '总部管理员',
    createdAt: '2026-11-19 14:05'
  },
  {
    id: 'stf-003',
    storeId: 'st-km-02',
    storeName: '昆明同德广场店',
    region: '云南省 · 昆明市',
    name: '周子豪',
    phone: '13987122003',
    role: '店长',
    status: 'active',
    canViewSop: true,
    createdBy: '总部管理员',
    createdAt: '2026-11-22 09:40'
  },
  {
    id: 'stf-004',
    storeId: 'st-cd-01',
    storeName: '成都春熙路概念店',
    region: '四川省 · 成都市',
    name: '张宇航',
    phone: '13688033004',
    role: '店长',
    status: 'active',
    canViewSop: true,
    createdBy: '总部管理员',
    createdAt: '2026-11-25 16:15'
  },
  {
    id: 'stf-005',
    storeId: 'st-cd-01',
    storeName: '成都春熙路概念店',
    region: '四川省 · 成都市',
    name: '陈佳怡',
    phone: '13688033005',
    role: '店员',
    status: 'pending',
    canViewSop: false,
    createdBy: '成都门店提报',
    createdAt: '2026-12-02 11:30'
  },
  {
    id: 'stf-006',
    storeId: 'st-gz-01',
    storeName: '广州天河正佳店',
    region: '广东省 · 广州市',
    name: '陈嘉敏',
    phone: '13580144006',
    role: '加盟商',
    status: 'active',
    canViewSop: true,
    createdBy: '总部管理员',
    createdAt: '2026-11-28 15:10'
  },
  {
    id: 'stf-007',
    storeId: 'st-hz-01',
    storeName: '杭州湖滨银泰店',
    region: '浙江省 · 杭州市',
    name: '赵一鸣',
    phone: '13758155007',
    role: '店长',
    status: 'pending',
    canViewSop: false,
    createdBy: '杭州门店提报',
    createdAt: '2026-12-02 17:45'
  }
]

export interface InspectionTrainingState {
  stores: StoreSpot[]
  inspections: InspectionRecord[]
  rectifications: RectificationOrder[]
  assignments: TrainingAssignment[]
  staffAccounts: StoreStaffAccount[]
}

function defaultState(): InspectionTrainingState {
  return {
    stores: [],
    inspections: [],
    rectifications: [],
    assignments: [],
    staffAccounts: []
  }
}

let cachedRaw: string | null | undefined = undefined
let cachedState: InspectionTrainingState = defaultState()

function readState(): InspectionTrainingState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (cachedRaw !== undefined && raw === cachedRaw) return cachedState
    cachedRaw = raw
    if (!raw) {
      cachedState = defaultState()
      return cachedState
    }
    const parsed = JSON.parse(raw) as Partial<InspectionTrainingState>
    if (!parsed || !Array.isArray(parsed.stores) || !Array.isArray(parsed.inspections)) {
      cachedState = defaultState()
      return cachedState
    }
    cachedState = {
      stores: parsed.stores,
      inspections: parsed.inspections,
      rectifications: Array.isArray(parsed.rectifications) ? parsed.rectifications : [],
      assignments: Array.isArray(parsed.assignments) ? parsed.assignments : [],
      staffAccounts: Array.isArray(parsed.staffAccounts) ? parsed.staffAccounts : []
    }
    return cachedState
  } catch {
    return cachedState
  }
}

readState()
const listeners = new Set<() => void>()

if (typeof window !== 'undefined') {
  window.addEventListener(CLOUD_STATE_HYDRATED_EVENT, () => {
    cachedRaw = undefined
    readState()
    listeners.forEach((fn) => fn())
  })
}

function commitState(next: InspectionTrainingState): void {
  cachedState = next
  try {
    const raw = JSON.stringify(next)
    cachedRaw = raw
    window.localStorage.setItem(STORAGE_KEY, raw)
  } catch {
    /* 忽略本地存储空间限制 */
  }
  listeners.forEach((fn) => fn())
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function getSnapshot(): InspectionTrainingState {
  return cachedState
}

export function useInspectionTrainingStore(): InspectionTrainingState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}

function formatNow(): string {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

function formatDateOffset(days: number): string {
  const d = new Date(Date.now() + days * 86400_000)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export interface SubmitInspectionInput {
  storeId: string
  inspectorName: string
  checkInAt?: string
  checkOutAt?: string
  checkInMode: 'gps' | 'manual'
  checkInLat: number
  checkInLng: number
  checkInAddress: string
  summary: string
  items: InspectionRecord['items']
}

export function submitInspection(input: SubmitInspectionInput): {
  inspection: InspectionRecord
  createdRectifications: number
} {
  const state = cachedState
  const store = state.stores.find((s) => s.id === input.storeId)
  if (!store) throw new Error('门店不存在')

  const totalScore = input.items.reduce((sum, it) => sum + it.score, 0)
  const failedItems = input.items.filter((it) => !it.passed)
  const nowStr = formatNow()
  const insId = `ins-${Date.now()}`

  const inspection: InspectionRecord = {
    id: insId,
    storeId: store.id,
    storeName: store.name,
    inspectorName: input.inspectorName,
    inspectedAt: nowStr,
    checkInAt: input.checkInAt || nowStr,
    checkOutAt: input.checkOutAt || nowStr,
    checkInMode: input.checkInMode,
    checkInLat: input.checkInLat,
    checkInLng: input.checkInLng,
    checkInAddress: input.checkInAddress,
    totalScore,
    status: failedItems.length > 0 ? 'rectifying' : 'completed',
    items: input.items,
    summary:
      input.summary.trim() ||
      (failedItems.length > 0
        ? `本次巡店发现 ${failedItems.length} 项不合格，已自动下发整改工单。`
        : '全项符合 QSC 运营标准，准予通过。')
  }

  const newRects: RectificationOrder[] = failedItems.map((it, idx) => ({
    id: `rec-${Date.now()}-${idx + 1}`,
    inspectionId: insId,
    storeId: store.id,
    storeName: store.name,
    itemTitle: it.title,
    category: it.category,
    issueDesc: it.note?.trim() || `${it.title}未达标（得分 ${it.score}/${it.weight}）`,
    deadline: formatDateOffset(2),
    status: 'pending_store',
    linkedCourseId: it.linkedCourseId,
    createdAt: nowStr
  }))

  const nextStoreStatus: StoreSpot['status'] =
    totalScore < 75 ? 'alert' : failedItems.length > 0 ? 'rectifying' : 'normal'

  commitState({
    ...state,
    stores: state.stores.map((s) =>
      s.id === store.id
        ? { ...s, lastScore: totalScore, lastInspectedAt: nowStr, status: nextStoreStatus }
        : s
    ),
    inspections: [inspection, ...state.inspections],
    rectifications: [...newRects, ...state.rectifications]
  })

  return { inspection, createdRectifications: newRects.length }
}

export function submitStoreRectification(
  orderId: string,
  storeReply: string,
  storeEvidenceName?: string
): void {
  const state = cachedState
  commitState({
    ...state,
    rectifications: state.rectifications.map((r) =>
      r.id === orderId
        ? {
            ...r,
            status: 'pending_review',
            storeReply: storeReply.trim(),
            storeEvidenceName: storeEvidenceName?.trim() || 'rectify-upload.jpg'
          }
        : r
    )
  })
}

export function reviewRectification(orderId: string, approved: boolean, reviewerNote: string): void {
  const state = cachedState
  const target = state.rectifications.find((r) => r.id === orderId)
  if (!target) return

  const nextRects = state.rectifications.map((r) =>
    r.id === orderId
      ? {
          ...r,
          status: approved ? ('approved' as const) : ('rejected' as const),
          reviewerNote: reviewerNote.trim() || (approved ? '整改验收通过' : '整改凭证不清晰，请重新提交')
        }
      : r
  )

  const storeStillOpen = nextRects.some(
    (r) => r.storeId === target.storeId && r.status !== 'approved'
  )
  const insStillOpen = nextRects.some(
    (r) => r.inspectionId === target.inspectionId && r.status !== 'approved'
  )

  commitState({
    ...state,
    rectifications: nextRects,
    inspections: state.inspections.map((ins) =>
      ins.id === target.inspectionId && !insStillOpen ? { ...ins, status: 'closed' } : ins
    ),
    stores: state.stores.map((s) =>
      s.id === target.storeId && !storeStillOpen ? { ...s, status: 'normal' } : s
    )
  })
}

export function dispatchRetrainFromOrder(orderId: string): TrainingAssignment | null {
  const state = cachedState
  const order = state.rectifications.find((r) => r.id === orderId)
  if (!order) return null
  if (order.linkedTrainingTaskId) {
    return state.assignments.find((a) => a.id === order.linkedTrainingTaskId) ?? null
  }
  const store = state.stores.find((s) => s.id === order.storeId)
  const course = trainingCourses.find((c) => c.id === order.linkedCourseId) ?? trainingCourses[0]
  const taskId = `trn-${Date.now()}`

  const assignment: TrainingAssignment = {
    id: taskId,
    storeId: order.storeId,
    storeName: order.storeName,
    traineeName: store?.managerName ?? '门店店长',
    traineeRole: '店长',
    courseId: course.id,
    courseTitle: course.title,
    source: 'inspection_retrain',
    sourceInspectionId: order.inspectionId,
    dueDate: formatDateOffset(3),
    progressPct: 0,
    completedChapterIds: [],
    status: 'not_started'
  }

  commitState({
    ...state,
    rectifications: state.rectifications.map((r) =>
      r.id === orderId ? { ...r, linkedTrainingTaskId: taskId } : r
    ),
    assignments: [assignment, ...state.assignments]
  })

  return assignment
}

export function assignTrainingTask(input: {
  storeId: string
  traineeName: string
  traineeRole: TrainingAssignment['traineeRole']
  courseId: string
  dueDate: string
}): TrainingAssignment {
  const state = cachedState
  const liveStore = getStoreRecordsSnapshot().find((s) => s.id === input.storeId)
  const fallbackStore = liveStore ? undefined : state.stores.find((s) => s.id === input.storeId)
  const storeName = liveStore?.name ?? fallbackStore?.name
  const defaultTrainee = liveStore?.franchiseeName?.trim() || fallbackStore?.managerName || '门店学员'
  const course = trainingCourses.find((c) => c.id === input.courseId) ?? trainingCourses[0]
  if (!storeName) throw new Error('门店不存在，请先在全门店管理中新增门店')

  const assignment: TrainingAssignment = {
    id: `trn-${Date.now()}`,
    storeId: input.storeId,
    storeName,
    traineeName: input.traineeName.trim() || defaultTrainee,
    traineeRole: input.traineeRole,
    courseId: course.id,
    courseTitle: course.title,
    source: 'plan',
    dueDate: input.dueDate || formatDateOffset(5),
    progressPct: 0,
    completedChapterIds: [],
    status: 'not_started'
  }

  commitState({
    ...state,
    assignments: [assignment, ...state.assignments]
  })
  return assignment
}

export function completeCourseChapter(assignmentId: string, chapterId: string): void {
  const state = cachedState
  const task = state.assignments.find((a) => a.id === assignmentId)
  if (!task) return
  const course = trainingCourses.find((c) => c.id === task.courseId)
  if (!course) return

  const nextCompleted = task.completedChapterIds.includes(chapterId)
    ? task.completedChapterIds
    : [...task.completedChapterIds, chapterId]
  const progressPct = Math.round((nextCompleted.length / Math.max(1, course.chapters.length)) * 100)

  commitState({
    ...state,
    assignments: state.assignments.map((a) =>
      a.id === assignmentId
        ? {
            ...a,
            completedChapterIds: nextCompleted,
            progressPct,
            status: a.status === 'passed' ? 'passed' : 'learning'
          }
        : a
    )
  })
}

export function submitCourseExam(
  assignmentId: string,
  selectedAnswers: Record<string, number>
): { score: number; passed: boolean } {
  const state = cachedState
  const task = state.assignments.find((a) => a.id === assignmentId)
  if (!task) throw new Error('培训任务不存在')
  const course = trainingCourses.find((c) => c.id === task.courseId)
  if (!course) throw new Error('课程不存在')

  const total = Math.max(1, course.questions.length)
  const correctCount = course.questions.filter(
    (q) => selectedAnswers[q.id] === q.correctIndex
  ).length
  const score = Math.round((correctCount / total) * 100)
  const passed = score >= course.passScore
  const wasPassed = task.status === 'passed'
  const nowStr = formatNow()

  commitState({
    ...state,
    assignments: state.assignments.map((a) =>
      a.id === assignmentId
        ? {
            ...a,
            progressPct: 100,
            completedChapterIds: course.chapters.map((c) => c.id),
            examScore: score,
            status: passed ? 'passed' : 'failed',
            certifiedAt: passed ? nowStr : a.certifiedAt
          }
        : a
    ),
    stores:
      passed && !wasPassed
        ? state.stores.map((s) =>
            s.id === task.storeId
              ? { ...s, certifiedCount: Math.min(s.staffCount, s.certifiedCount + 1) }
              : s
          )
        : state.stores
  })

  return { score, passed }
}

export const COMPANY_STAFF_STORE_ID = '__company_staff__'
export const COMPANY_STAFF_STORE_NAME = '公司员工'

export function getDefaultStaffPassword(phone: string): string {
  const digits = phone.trim()
  return digits.length >= 4 ? digits.slice(-4) : digits
}

export function getEffectiveStaffPassword(
  staff: Pick<StoreStaffAccount, 'phone' | 'password'>
): string {
  return staff.password?.trim() || getDefaultStaffPassword(staff.phone)
}

export function verifyStoreStaffPassword(
  staff: Pick<StoreStaffAccount, 'phone' | 'password'>,
  inputPassword: string
): boolean {
  const clean = inputPassword.trim()
  if (!clean) return false
  return clean === getEffectiveStaffPassword(staff)
}

export function updateStoreStaffPassword(
  phone: string,
  currentPassword: string,
  newPassword: string
): void {
  const cleanPhone = phone.trim()
  const state = cachedState
  const target = state.staffAccounts.find((a) => a.phone === cleanPhone)
  if (!target) {
    throw new Error('未找到对应的员工账号')
  }
  if (!verifyStoreStaffPassword(target, currentPassword)) {
    throw new Error('当前密码不正确（首次修改默认为手机号后 4 位）')
  }
  const cleanNew = newPassword.trim()
  if (cleanNew.length < 4 || cleanNew.length > 20) {
    throw new Error('新密码长度需为 4～20 位')
  }
  if (cleanNew === currentPassword.trim()) {
    throw new Error('新密码不能与当前密码相同')
  }
  commitState({
    ...state,
    staffAccounts: state.staffAccounts.map((a) =>
      a.id === target.id ? { ...a, password: cleanNew } : a
    )
  })
}

export function syncStoreStaffPasswordByPhone(phone: string, newPassword: string): void {
  const cleanPhone = phone.trim()
  const cleanNew = newPassword.trim()
  if (!cleanPhone || !cleanNew) return
  const state = cachedState
  if (!state.staffAccounts.some((a) => a.phone === cleanPhone)) return
  commitState({
    ...state,
    staffAccounts: state.staffAccounts.map((a) =>
      a.phone === cleanPhone ? { ...a, password: cleanNew } : a
    )
  })
}

export function openStoreStaffAccount(input: {
  storeId: string
  name: string
  phone: string
  role: StoreStaffAccount['role']
  canViewSop: boolean
  createdBy?: string
  department?: string
  companyUsername?: string
}): { account: StoreStaffAccount; updated: boolean } {
  const state = cachedState
  const isCompany = input.storeId === COMPANY_STAFF_STORE_ID
  let storeId: string | undefined
  let storeName: string | undefined
  let region: string

  if (isCompany) {
    storeId = COMPANY_STAFF_STORE_ID
    const deptLabel = input.department?.trim()
    storeName = deptLabel ? `${COMPANY_STAFF_STORE_NAME} · ${deptLabel}` : COMPANY_STAFF_STORE_NAME
    region = deptLabel ? `公司总部 · ${deptLabel}` : '公司总部'
  } else {
    const liveStore = getStoreRecordsSnapshot().find((s) => s.id === input.storeId)
    const fallbackStore = liveStore ? undefined : state.stores.find((s) => s.id === input.storeId)
    storeId = liveStore?.id ?? fallbackStore?.id
    storeName = liveStore?.name ?? fallbackStore?.name
    const province = liveStore?.province ?? fallbackStore?.province ?? ''
    const city = liveStore?.city ?? fallbackStore?.city ?? ''
    if (!storeId || !storeName) throw new Error('请选择所属门店或公司员工')
    region = [province, city].filter(Boolean).join(' · ') || '未填写地区'
  }

  const cleanPhone = input.phone.trim()
  if (!/^1[3-9]\d{9}$/.test(cleanPhone)) {
    throw new Error('请输入正确的 11 位员工手机号')
  }
  const cleanName = input.name.trim()
  if (!cleanName) {
    throw new Error('请输入员工姓名')
  }

  const nowStr = formatNow()
  const existing = state.staffAccounts.find((a) => a.phone === cleanPhone)

  if (existing) {
    const updatedAccount: StoreStaffAccount = {
      ...existing,
      storeId,
      storeName,
      region,
      name: cleanName,
      role: input.role,
      accountType: isCompany ? 'company' : 'store',
      department: isCompany ? input.department?.trim() || undefined : undefined,
      companyUsername: isCompany ? input.companyUsername?.trim() || undefined : undefined,
      status: 'active',
      canViewSop: input.canViewSop,
      createdBy: input.createdBy?.trim() || '总部管理员',
      createdAt: nowStr
    }
    commitState({
      ...state,
      staffAccounts: state.staffAccounts.map((a) => (a.id === existing.id ? updatedAccount : a))
    })
    return { account: updatedAccount, updated: true }
  }

  const account: StoreStaffAccount = {
    id: `stf-${Date.now()}`,
    storeId,
    storeName,
    region,
    name: cleanName,
    phone: cleanPhone,
    role: input.role,
    accountType: isCompany ? 'company' : 'store',
    department: isCompany ? input.department?.trim() || undefined : undefined,
    companyUsername: isCompany ? input.companyUsername?.trim() || undefined : undefined,
    status: 'active',
    canViewSop: input.canViewSop,
    createdBy: input.createdBy?.trim() || '总部管理员',
    createdAt: nowStr
  }

  commitState({
    ...state,
    staffAccounts: [account, ...state.staffAccounts]
  })
  return { account, updated: false }
}

export function setStoreStaffStatus(
  staffId: string,
  status: StoreStaffAccount['status'],
  operator = '总部管理员'
): void {
  const state = cachedState
  const nowStr = formatNow()
  commitState({
    ...state,
    staffAccounts: state.staffAccounts.map((a) =>
      a.id === staffId
        ? {
            ...a,
            status,
            canViewSop: status === 'active' ? true : a.canViewSop,
            createdBy: status === 'active' ? operator : a.createdBy,
            createdAt: status === 'active' ? nowStr : a.createdAt
          }
        : a
    )
  })
}

export function setStoreStaffSopAccess(staffId: string, canViewSop: boolean): void {
  const state = cachedState
  commitState({
    ...state,
    staffAccounts: state.staffAccounts.map((a) =>
      a.id === staffId ? { ...a, canViewSop } : a
    )
  })
}

export function setStoreStaffRole(
  staffId: string,
  role: StoreStaffAccount['role'],
  operator?: string
): void {
  const state = cachedState
  const nowStr = new Date().toISOString().slice(0, 16).replace('T', ' ')
  commitState({
    ...state,
    staffAccounts: state.staffAccounts.map((a) =>
      a.id === staffId
        ? {
            ...a,
            role,
            createdBy: operator || a.createdBy,
            createdAt: nowStr
          }
        : a
    )
  })
}

export function deleteStoreStaffAccount(staffId: string): boolean {
  const state = cachedState
  if (!state.staffAccounts.some((a) => a.id === staffId)) return false
  commitState({
    ...state,
    staffAccounts: state.staffAccounts.filter((a) => a.id !== staffId)
  })
  return true
}

export function findStoreStaffByPhone(phone: string): StoreStaffAccount | null {
  const clean = phone.trim()
  if (!clean) return null
  const state = readState()
  return state.staffAccounts.find((a) => a.phone === clean) ?? null
}

export function listActiveSopStaffAccounts(): StoreStaffAccount[] {
  const state = readState()
  return state.staffAccounts.filter((a) => a.status === 'active' && a.canViewSop)
}

export function resetInspectionTrainingDemo(): void {
  commitState(defaultState())
}
