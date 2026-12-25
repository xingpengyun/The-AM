export type QscCategoryKey = 'redline' | 'Q' | 'S' | 'C' | 'other'
export type QscSeverity = '紧急' | '重要' | '一般'

export interface QscCheckItemDef {
  id: string
  category: QscCategoryKey
  categoryLabel: string
  title: string
  needPhoto?: boolean
  severity: QscSeverity
  deadline: string
  specialAction?: 'expiry' | 'self_purchase'
}

export const QSC_CATEGORIES: Array<{ key: QscCategoryKey; label: string }> = [
  { key: 'redline', label: '红线项' },
  { key: 'Q', label: 'Q 品质' },
  { key: 'S', label: 'S 服务' },
  { key: 'C', label: 'C 卫生' },
  { key: 'other', label: '其他项' }
]

export const QSC_CHECK_ITEMS: QscCheckItemDef[] = [
  /* 红线项（10项，严格对齐截图） */
  {
    id: 'qsc-r1',
    category: 'redline',
    categoryLabel: '企业红线',
    title: '健康证',
    needPhoto: true,
    severity: '紧急',
    deadline: '48小时内'
  },
  {
    id: 'qsc-r2',
    category: 'redline',
    categoryLabel: '企业红线',
    title: '物料储存、解冻',
    needPhoto: true,
    severity: '紧急',
    deadline: '现场立即整改'
  },
  {
    id: 'qsc-r3',
    category: 'redline',
    categoryLabel: '企业红线',
    title: '监控设备保持开启且正常工作',
    severity: '紧急',
    deadline: '现场立即整改'
  },
  {
    id: 'qsc-r4',
    category: 'redline',
    categoryLabel: '企业红线',
    title: '食材过期/变质/污染/三无原料',
    needPhoto: true,
    severity: '紧急',
    deadline: '现场立即整改',
    specialAction: 'expiry'
  },
  {
    id: 'qsc-r5',
    category: 'redline',
    categoryLabel: '企业红线',
    title: '储存、解冻、出品熟透',
    needPhoto: true,
    severity: '紧急',
    deadline: '现场立即整改'
  },
  {
    id: 'qsc-r6',
    category: 'redline',
    categoryLabel: '企业红线',
    title: '员工伤口与疾病',
    severity: '紧急',
    deadline: '48小时内'
  },
  {
    id: 'qsc-r7',
    category: 'redline',
    categoryLabel: '企业红线',
    title: '冷冻原料验收、储存不得化冻',
    needPhoto: true,
    severity: '紧急',
    deadline: '48小时内'
  },
  {
    id: 'qsc-r8',
    category: 'redline',
    categoryLabel: '企业红线',
    title: '生熟（荤素）分开存放',
    needPhoto: true,
    severity: '紧急',
    deadline: '现场立即整改'
  },
  {
    id: 'qsc-r9',
    category: 'redline',
    categoryLabel: '企业红线',
    title: '食材自采',
    needPhoto: true,
    severity: '紧急',
    deadline: '48小时内',
    specialAction: 'self_purchase'
  },
  {
    id: 'qsc-r10',
    category: 'redline',
    categoryLabel: '企业红线',
    title: '监控设备开启且正常工作',
    needPhoto: true,
    severity: '紧急',
    deadline: '现场立即整改'
  },

  /* Q 品质（6项） */
  {
    id: 'qsc-q1',
    category: 'Q',
    categoryLabel: 'Q 品质',
    title: '米线/汤底/核心出品温度与分量达标',
    needPhoto: true,
    severity: '重要',
    deadline: '现场立即整改'
  },
  {
    id: 'qsc-q2',
    category: 'Q',
    categoryLabel: 'Q 品质',
    title: '汤料与小料按标准配比执行',
    severity: '重要',
    deadline: '现场立即整改'
  },
  {
    id: 'qsc-q3',
    category: 'Q',
    categoryLabel: 'Q 品质',
    title: '食材先进先出与效期标签规范粘贴',
    needPhoto: true,
    severity: '重要',
    deadline: '48小时内'
  },
  {
    id: 'qsc-q4',
    category: 'Q',
    categoryLabel: 'Q 品质',
    title: '开档试味与留样记录完整',
    severity: '一般',
    deadline: '48小时内'
  },
  {
    id: 'qsc-q5',
    category: 'Q',
    categoryLabel: 'Q 品质',
    title: '出品餐具无破损、油渍与水渍',
    needPhoto: true,
    severity: '重要',
    deadline: '现场立即整改'
  },
  {
    id: 'qsc-q6',
    category: 'Q',
    categoryLabel: 'Q 品质',
    title: '高峰备货合理、无核心菜品断货沽清',
    severity: '一般',
    deadline: '48小时内'
  },

  /* S 服务（7项） */
  {
    id: 'qsc-s1',
    category: 'S',
    categoryLabel: 'S 服务',
    title: '员工工服整洁、佩戴头套口罩符合仪容规范',
    needPhoto: true,
    severity: '重要',
    deadline: '48小时内'
  },
  {
    id: 'qsc-s2',
    category: 'S',
    categoryLabel: 'S 服务',
    title: '门迎问候及时、主动引座与推荐',
    severity: '一般',
    deadline: '48小时内'
  },
  {
    id: 'qsc-s3',
    category: 'S',
    categoryLabel: 'S 服务',
    title: '收银与团购验券核销流程顺畅准确',
    severity: '重要',
    deadline: '现场立即整改'
  },
  {
    id: 'qsc-s4',
    category: 'S',
    categoryLabel: 'S 服务',
    title: '高峰出餐时长达标、叫号取餐有序',
    severity: '重要',
    deadline: '48小时内'
  },
  {
    id: 'qsc-s5',
    category: 'S',
    categoryLabel: 'S 服务',
    title: '餐后及时收台、桌面地面无残留',
    needPhoto: true,
    severity: '重要',
    deadline: '现场立即整改'
  },
  {
    id: 'qsc-s6',
    category: 'S',
    categoryLabel: 'S 服务',
    title: '背景音乐与前厅灯光温度舒适',
    severity: '一般',
    deadline: '现场立即整改'
  },
  {
    id: 'qsc-s7',
    category: 'S',
    categoryLabel: 'S 服务',
    title: '顾客客诉现场妥善处理并复盘',
    severity: '重要',
    deadline: '48小时内'
  },

  /* C 卫生（8项高频） */
  {
    id: 'qsc-c1',
    category: 'C',
    categoryLabel: 'C 卫生',
    title: '垃圾桶及时加盖、满 2/3 及时清运',
    needPhoto: true,
    severity: '紧急',
    deadline: '现场立即整改'
  },
  {
    id: 'qsc-c2',
    category: 'C',
    categoryLabel: 'C 卫生',
    title: '虫害防制达标、无苍蝇蟑螂痕迹',
    needPhoto: true,
    severity: '紧急',
    deadline: '48小时内'
  },
  {
    id: 'qsc-c3',
    category: 'C',
    categoryLabel: 'C 卫生',
    title: '冰箱冰柜温度达标、定期除霜无串味',
    needPhoto: true,
    severity: '重要',
    deadline: '48小时内'
  },
  {
    id: 'qsc-c4',
    category: 'C',
    categoryLabel: 'C 卫生',
    title: '抹布按颜色分区使用并消毒晾晒',
    needPhoto: true,
    severity: '重要',
    deadline: '现场立即整改'
  },
  {
    id: 'qsc-c5',
    category: 'C',
    categoryLabel: 'C 卫生',
    title: '后厨地面墙面排水沟无积水油垢',
    needPhoto: true,
    severity: '重要',
    deadline: '48小时内'
  },
  {
    id: 'qsc-c6',
    category: 'C',
    categoryLabel: 'C 卫生',
    title: '灶具油烟罩及排风表面清洁无滴油',
    needPhoto: true,
    severity: '重要',
    deadline: '48小时内'
  },
  {
    id: 'qsc-c7',
    category: 'C',
    categoryLabel: 'C 卫生',
    title: '前厅招牌、橱窗、墙面及海报干净完好',
    needPhoto: true,
    severity: '重要',
    deadline: '48小时内'
  },
  {
    id: 'qsc-c8',
    category: 'C',
    categoryLabel: 'C 卫生',
    title: '洗手消毒设施与洗消液配比达标',
    severity: '重要',
    deadline: '现场立即整改'
  },

  /* 其他项（5项高频） */
  {
    id: 'qsc-o1',
    category: 'other',
    categoryLabel: '其他项',
    title: '营业执照/食品证/健康证规范公示上墙',
    needPhoto: true,
    severity: '重要',
    deadline: '48小时内'
  },
  {
    id: 'qsc-o2',
    category: 'other',
    categoryLabel: '其他项',
    title: '4D 定位、日清表与库存盘点表落实到位',
    severity: '一般',
    deadline: '48小时内'
  },
  {
    id: 'qsc-o3',
    category: 'other',
    categoryLabel: '其他项',
    title: '灭火器、灭火毯等消防器材完好在有效期内',
    needPhoto: true,
    severity: '紧急',
    deadline: '48小时内'
  },
  {
    id: 'qsc-o4',
    category: 'other',
    categoryLabel: '其他项',
    title: '燃气阀门与大功率电路安全规范无隐患',
    severity: '紧急',
    deadline: '现场立即整改'
  },
  {
    id: 'qsc-o5',
    category: 'other',
    categoryLabel: '其他项',
    title: '门头营销海报及线上活动陈列同步最新档期',
    severity: '一般',
    deadline: '48小时内'
  }
]
