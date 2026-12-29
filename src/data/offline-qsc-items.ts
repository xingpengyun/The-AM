export type QscCategoryKey = string
export type QscSeverity = '紧急' | '重要' | '一般'

export interface QscCategoryDef {
  key: QscCategoryKey
  label: string
}

export interface QscCheckItemDef {
  id: string
  category: QscCategoryKey
  categoryLabel: string
  title: string
  /** 检查标准/细则 */
  standard?: string
  needPhoto?: boolean
  requirePhoto?: boolean
  photoCount?: number
  scoreOptions?: number[]
  scoreMode?: 'score' | 'pass_fail'
  allowNotApplicable?: boolean
  /** 整改时效（小时），默认 48 小时 */
  rectifyHours?: number
  severity: QscSeverity
  deadline: string
  specialAction?: 'expiry' | 'self_purchase'
}

export const QSC_CATEGORIES: QscCategoryDef[] = [
  { key: 'brand', label: '品牌形象' },
  { key: 'Q', label: '菜品制作标准' },
  { key: 'S', label: '服务规范' },
  { key: 'C', label: '卫生' }
]

/** 标准 QSC 管控 42 项（品牌形象 / 菜品制作标准 / 服务规范 / 卫生），全部要求拍照并带分值 */
export const STANDARD_QSC_42_ITEMS: QscCheckItemDef[] = [
  /* 品牌形象（1–7） */
  { id: 'qsc-std-1', category: 'brand', categoryLabel: '品牌形象', title: '招牌、品牌LOGO（含牌匾灯、LOGO灯）', standard: '招牌、品牌LOGO清洁明亮，无污渍、无褪色', needPhoto: true, requirePhoto: true, photoCount: 1, scoreOptions: [1, 0], allowNotApplicable: true, severity: '一般', deadline: '48小时内' },
  { id: 'qsc-std-2', category: 'brand', categoryLabel: '品牌形象', title: '广告宣传物料（电子屏/海报）', standard: '电子屏（或海报）内容清晰、画面完整，宣传信息（如门店数量、主打产品）准确醒目', needPhoto: true, requirePhoto: true, photoCount: 1, scoreOptions: [1, 0], allowNotApplicable: true, severity: '一般', deadline: '48小时内' },
  { id: 'qsc-std-3', category: 'brand', categoryLabel: '品牌形象', title: '绿植', standard: '绿植状态良好、摆放整洁无枯萎', needPhoto: true, requirePhoto: true, photoCount: 1, scoreOptions: [1, 0], allowNotApplicable: true, severity: '一般', deadline: '48小时内' },
  { id: 'qsc-std-4', category: 'brand', categoryLabel: '品牌形象', title: '灯光（吊灯、射灯）', standard: '灯光（吊灯、射灯）开启正常，亮度均匀', needPhoto: true, requirePhoto: true, photoCount: 1, scoreOptions: [1, 0], allowNotApplicable: true, severity: '一般', deadline: '48小时内' },
  { id: 'qsc-std-5', category: 'brand', categoryLabel: '品牌形象', title: '店内背景音乐（若有）', standard: '店内背景音乐（若有）音量适中，风格契合品牌定位', needPhoto: true, requirePhoto: true, photoCount: 1, scoreOptions: [1, 0], allowNotApplicable: true, severity: '一般', deadline: '现场立即整改' },
  { id: 'qsc-std-6', category: 'brand', categoryLabel: '品牌形象', title: '桌椅摆放与餐桌整洁', standard: '桌椅摆放规整，餐桌整洁无残留', needPhoto: true, requirePhoto: true, photoCount: 1, scoreOptions: [1, 0], allowNotApplicable: true, severity: '一般', deadline: '现场立即整改' },
  { id: 'qsc-std-7', category: 'brand', categoryLabel: '品牌形象', title: '墙面天花', standard: '墙面天花保持干净整洁', needPhoto: true, requirePhoto: true, photoCount: 1, scoreOptions: [1, 0], allowNotApplicable: true, severity: '一般', deadline: '48小时内' },

  /* 菜品制作标准 → Q 品质（8–23） */
  { id: 'qsc-std-8', category: 'Q', categoryLabel: 'Q 品质', title: '小吃岗位食材备制与投放', standard: '小吃岗位食材备制调料，食材投放按SOP标准制作，使用食材新鲜未变质过期（重点薄荷洋芋，大炸烩，牛小串）', needPhoto: true, requirePhoto: true, photoCount: 1, scoreOptions: [2, 0], allowNotApplicable: true, severity: '重要', deadline: '现场立即整改' },
  { id: 'qsc-std-9', category: 'Q', categoryLabel: 'Q 品质', title: '炸炉油温与出品用具', standard: '炸炉在餐期油温适中，炸油无杂质，颜色正常，出品餐具/用具数量准备充足', needPhoto: true, requirePhoto: true, photoCount: 1, scoreOptions: [1, 0], allowNotApplicable: true, severity: '重要', deadline: '现场立即整改' },
  { id: 'qsc-std-10', category: 'Q', categoryLabel: 'Q 品质', title: '汤锅汤底调配', standard: '汤锅汤底调配标准（盐度1.38-1.43）', needPhoto: true, requirePhoto: true, photoCount: 1, scoreOptions: [1, 0], allowNotApplicable: true, severity: '重要', deadline: '现场立即整改' },
  { id: 'qsc-std-11', category: 'Q', categoryLabel: 'Q 品质', title: '牛肉切制规格', standard: '牛肉切制是否逆纹切制，重量是否达到40克', needPhoto: true, requirePhoto: true, photoCount: 1, scoreOptions: [1, 0], allowNotApplicable: true, severity: '重要', deadline: '现场立即整改' },
  { id: 'qsc-std-12', category: 'Q', categoryLabel: 'Q 品质', title: '米线岗位食材称重', standard: '米线岗位需提前称重食材是否达到标准克数（毛肚100克，卤牛肉50克，七彩菌40克，脆哨30克）', needPhoto: true, requirePhoto: true, photoCount: 1, scoreOptions: [1, 0], allowNotApplicable: true, severity: '重要', deadline: '现场立即整改' },
  { id: 'qsc-std-13', category: 'Q', categoryLabel: 'Q 品质', title: '小锅岗位酱料投放', standard: '小锅岗位菜品食材酱料投放按SOP标准制作（补油花菜品是否补油花）', needPhoto: true, requirePhoto: true, photoCount: 1, scoreOptions: [1, 0], allowNotApplicable: true, severity: '重要', deadline: '现场立即整改' },
  { id: 'qsc-std-14', category: 'Q', categoryLabel: 'Q 品质', title: '米线岗位食材新鲜度', standard: '使用食材新鲜未变质过期（薄荷叶，豌豆尖）', needPhoto: true, requirePhoto: true, photoCount: 1, scoreOptions: [2, 0], allowNotApplicable: true, severity: '重要', deadline: '现场立即整改' },
  { id: 'qsc-std-15', category: 'Q', categoryLabel: 'Q 品质', title: '酱料使用前搅拌', standard: '酱料使用前是否搅拌均匀', needPhoto: true, requirePhoto: true, photoCount: 1, scoreOptions: [1, 0], allowNotApplicable: true, severity: '一般', deadline: '现场立即整改' },
  { id: 'qsc-std-16', category: 'Q', categoryLabel: 'Q 品质', title: '饮品/糖水岗位食材备制与投放', standard: '饮品/糖水岗位食材备制，食材投放按SOP标准制作', needPhoto: true, requirePhoto: true, photoCount: 1, scoreOptions: [1, 0], allowNotApplicable: true, severity: '重要', deadline: '现场立即整改' },
  { id: 'qsc-std-17', category: 'Q', categoryLabel: 'Q 品质', title: '饮品/糖水岗位食材新鲜度', standard: '使用食材新鲜未变质过期（荔枝碗是否过期，米布是否糊底，泡鲁达水是否过期）', needPhoto: true, requirePhoto: true, photoCount: 1, scoreOptions: [2, 0], allowNotApplicable: true, severity: '重要', deadline: '现场立即整改' },
  { id: 'qsc-std-18', category: 'Q', categoryLabel: 'Q 品质', title: '米线泡发标准', standard: '米线泡发符合泡发标准（泡发水呈乳白色，米线表面光滑无白芯，有少许韧性不易断）', needPhoto: true, requirePhoto: true, photoCount: 1, scoreOptions: [1, 0], allowNotApplicable: true, severity: '重要', deadline: '现场立即整改' },
  { id: 'qsc-std-19', category: 'Q', categoryLabel: 'Q 品质', title: '饵丝换水标准', standard: '饵丝4小时换水一次，无发酵异味', needPhoto: true, requirePhoto: true, photoCount: 1, scoreOptions: [1, 0], allowNotApplicable: true, severity: '重要', deadline: '现场立即整改' },
  { id: 'qsc-std-20', category: 'Q', categoryLabel: 'Q 品质', title: '门店菜品沽清-前置备货', standard: '门店销售菜品不可因门店前置备货不充足进行菜品沽清', needPhoto: true, requirePhoto: true, photoCount: 1, scoreOptions: [1, 0], allowNotApplicable: true, severity: '重要', deadline: '48小时内' },
  { id: 'qsc-std-21', category: 'Q', categoryLabel: 'Q 品质', title: '门店菜品沽清-漏叫货/未叫货', standard: '门店在总部仓库未断货的情况下，不可出现因漏叫货、未叫货导致菜品缺少食材无法正常出品销售而产生菜品沽清', needPhoto: true, requirePhoto: true, photoCount: 1, scoreOptions: [1, 0], allowNotApplicable: true, severity: '重要', deadline: '48小时内' },
  { id: 'qsc-std-22', category: 'Q', categoryLabel: 'Q 品质', title: '牛肉解冻方式', standard: '到货牛肉冷藏冰箱化冻，严禁牛肉堆叠，常温、冷水、热水微波解冻', needPhoto: true, requirePhoto: true, photoCount: 1, scoreOptions: [2, 0], allowNotApplicable: true, severity: '紧急', deadline: '现场立即整改' },
  { id: 'qsc-std-23', category: 'Q', categoryLabel: 'Q 品质', title: '牛肉分装冷藏', standard: '分装牛肉覆盖保鲜膜放入冷藏备用（最长冷藏存放36小时）', needPhoto: true, requirePhoto: true, photoCount: 1, scoreOptions: [1, 0], allowNotApplicable: true, severity: '重要', deadline: '现场立即整改' },

  /* 服务规范 → S 服务（24–32） */
  { id: 'qsc-std-24', category: 'S', categoryLabel: 'S 服务', title: '用餐安全-桌椅边缘打磨', standard: '桌椅边缘、角落无毛刺、无倒刺，手摸光滑，打磨平整无凹凸', needPhoto: true, requirePhoto: true, photoCount: 1, scoreOptions: [1, 0], allowNotApplicable: true, severity: '重要', deadline: '48小时内' },
  { id: 'qsc-std-25', category: 'S', categoryLabel: 'S 服务', title: '用餐安全-桌椅缝隙检查', standard: '缝隙无毛刺、无钉子凸起', needPhoto: true, requirePhoto: true, photoCount: 1, scoreOptions: [1, 0], allowNotApplicable: true, severity: '重要', deadline: '48小时内' },
  { id: 'qsc-std-26', category: 'S', categoryLabel: 'S 服务', title: '礼貌迎客/入座3做-迎客话术', standard: '欢迎光临云阿蛮，空位随便座，扫码点餐，叫号取餐', needPhoto: true, requirePhoto: true, photoCount: 1, scoreOptions: [1, 0], allowNotApplicable: true, severity: '一般', deadline: '现场立即整改' },
  { id: 'qsc-std-27', category: 'S', categoryLabel: 'S 服务', title: '礼貌迎客/入座3做-门迎角色', standard: '无门迎待客，优先看到顾客的服务员切换门迎角色迎客（完成其中一项目即可得分）', needPhoto: true, requirePhoto: true, photoCount: 1, scoreOptions: [1, 0], allowNotApplicable: true, severity: '一般', deadline: '现场立即整改' },
  { id: 'qsc-std-28', category: 'S', categoryLabel: 'S 服务', title: '礼貌迎客/入座3做-手势指引扫码', standard: '手势指引扫码点单', needPhoto: true, requirePhoto: true, photoCount: 1, scoreOptions: [1, 0], allowNotApplicable: true, severity: '一般', deadline: '现场立即整改' },
  { id: 'qsc-std-29', category: 'S', categoryLabel: 'S 服务', title: '礼貌迎客/入座3做-介绍菜品优惠', standard: '介绍菜品和优惠活动', needPhoto: true, requirePhoto: true, photoCount: 1, scoreOptions: [1, 0], allowNotApplicable: true, severity: '一般', deadline: '现场立即整改' },
  { id: 'qsc-std-30', category: 'S', categoryLabel: 'S 服务', title: '礼貌迎客/入座3做-提示茶水自取', standard: '提示顾客茶水自取', needPhoto: true, requirePhoto: true, photoCount: 1, scoreOptions: [1, 0], allowNotApplicable: true, severity: '一般', deadline: '现场立即整改' },
  { id: 'qsc-std-31', category: 'S', categoryLabel: 'S 服务', title: '满意度追踪-用餐满意度询问', standard: '用心询问每一桌的顾客用餐满意度，如有不满意及时解决（退、赠、换、打折），感动服务好时机', needPhoto: true, requirePhoto: true, photoCount: 1, scoreOptions: [1, 0], allowNotApplicable: true, severity: '重要', deadline: '现场立即整改' },
  { id: 'qsc-std-32', category: 'S', categoryLabel: 'S 服务', title: '满意度追踪-美团点评回复', standard: '门店老板及管理人员开通美团经营宝，每日是否进行门店点评回复，针对顾客评价反应问题是否进行跟进处理', needPhoto: true, requirePhoto: true, photoCount: 1, scoreOptions: [1, 0], allowNotApplicable: true, severity: '重要', deadline: '48小时内' },

  /* 卫生 → C 卫生（33–42） */
  { id: 'qsc-std-33', category: 'C', categoryLabel: 'C 卫生', title: '环境卫生-门窗地面', standard: '玻璃门/橱窗无指纹、无灰尘，门框、墙面（如仿竹编/木质装饰）擦拭干净；地面（入口处）无杂物、无积水，地毯/地垫平整无褶皱', needPhoto: true, requirePhoto: true, photoCount: 1, scoreOptions: [1, 0], allowNotApplicable: true, severity: '重要', deadline: '现场立即整改' },
  { id: 'qsc-std-34', category: 'C', categoryLabel: 'C 卫生', title: '台面、层架、橱柜-定位存放', standard: '门店所有台面、层架物料按种类定位存放', needPhoto: true, requirePhoto: true, photoCount: 1, scoreOptions: [1, 0], allowNotApplicable: true, severity: '一般', deadline: '现场立即整改' },
  { id: 'qsc-std-35', category: 'C', categoryLabel: 'C 卫生', title: '台面、层架、橱柜-用后清洁归位', standard: '使用后立即清洁、放回指定位置，保持清洁', needPhoto: true, requirePhoto: true, photoCount: 1, scoreOptions: [1, 0], allowNotApplicable: true, severity: '一般', deadline: '现场立即整改' },
  { id: 'qsc-std-36', category: 'C', categoryLabel: 'C 卫生', title: '排风口保持干净，无积垢', standard: '排风不得出现明显油渍', needPhoto: true, requirePhoto: true, photoCount: 1, scoreOptions: [1, 0], allowNotApplicable: true, severity: '重要', deadline: '48小时内' },
  { id: 'qsc-std-37', category: 'C', categoryLabel: 'C 卫生', title: '食品接触类设备及工器具', standard: '开档前、收档后需清洗消毒，保持表面干净整洁，无食物残渣及灰尘', needPhoto: true, requirePhoto: true, photoCount: 1, scoreOptions: [1, 0], allowNotApplicable: true, severity: '重要', deadline: '现场立即整改' },
  { id: 'qsc-std-38', category: 'C', categoryLabel: 'C 卫生', title: '冰箱保持干净，无积垢', standard: '冰箱内外、封条、把手不得出现明显污渍、食物残渣', needPhoto: true, requirePhoto: true, photoCount: 1, scoreOptions: [1, 0], allowNotApplicable: true, severity: '重要', deadline: '48小时内' },
  { id: 'qsc-std-39', category: 'C', categoryLabel: 'C 卫生', title: '刨肉机表面清洁与内部维护', standard: '使用后随手清洁干净，每日进行内部清理（无明显异味）', needPhoto: true, requirePhoto: true, photoCount: 1, scoreOptions: [1, 0], allowNotApplicable: true, severity: '重要', deadline: '现场立即整改' },
  { id: 'qsc-std-40', category: 'C', categoryLabel: 'C 卫生', title: '隔油池清洁', standard: '隔油池每日清洗不得出现明显重污渍', needPhoto: true, requirePhoto: true, photoCount: 1, scoreOptions: [1, 0], allowNotApplicable: true, severity: '重要', deadline: '48小时内' },
  { id: 'qsc-std-41', category: 'C', categoryLabel: 'C 卫生', title: '排水沟清洁', standard: '排水沟每日进行清洗不得出现明显重污渍', needPhoto: true, requirePhoto: true, photoCount: 1, scoreOptions: [1, 0], allowNotApplicable: true, severity: '重要', deadline: '48小时内' },
  { id: 'qsc-std-42', category: 'C', categoryLabel: 'C 卫生', title: '地漏盖/地漏垫', standard: '地漏需配备地漏盖或地漏垫', needPhoto: true, requirePhoto: true, photoCount: 1, scoreOptions: [1, 0], allowNotApplicable: true, severity: '重要', deadline: '48小时内' }
]

export const QSC_CHECK_ITEMS: QscCheckItemDef[] = [...STANDARD_QSC_42_ITEMS]
