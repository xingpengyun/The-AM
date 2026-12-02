export interface HandoverFieldDef {
  key: string
  label: string
  placeholder?: string
  required?: boolean
  kind?: 'text' | 'date' | 'daterange' | 'region' | 'select' | 'textarea'
  options?: string[]
  span2?: boolean
}

export interface HandoverSectionDef {
  title: string
  fields: HandoverFieldDef[]
}

/**
 * 招商中心 S4（L9a 签约移交 · 客服建群）合作客户信息交接表字段定义
 */
export const L9A_HANDOVER_SECTIONS: HandoverSectionDef[] = [
  {
    title: '基础签约信息',
    fields: [
      { key: 'customerName', label: '客户姓名', placeholder: '请输入客户姓名', required: true },
      { key: 'signDate', label: '签约时间', kind: 'date' },
      { key: 'contact', label: '联系方式', placeholder: '请输入手机号/电话', required: true },
      {
        key: 'signLevel',
        label: '签约级别',
        kind: 'select',
        options: ['单店', '代理']
      },
      { key: 'signRegion', label: '签约区域', kind: 'region', placeholder: '请选择签约省市地区' },
      { key: 'email', label: '邮箱', placeholder: '请输入邮箱地址' },
      { key: 'coopTerm', label: '合作期限', kind: 'daterange', placeholder: '选择合作起止日期范围', span2: true },
      { key: 'managementFee', label: '管理费', placeholder: '如：30元/天/店', span2: true },
      {
        key: 'rebate',
        label: '代理返利（酱料，冻品等）',
        placeholder: '没有可以不填写',
        span2: true
      },
      {
        key: 'quota',
        label: '代理开店名额',
        placeholder: '没有可以不填写',
        span2: true
      }
    ]
  },
  {
    title: '款项信息',
    fields: [
      { key: 'contractAmount', label: '签约金额', placeholder: '如：5万' },
      { key: 'paidAmount', label: '已付金额', placeholder: '如：5万' },
      { key: 'unpaidAmount', label: '未付金额', placeholder: '如：0' },
      { key: 'deposit', label: '保证金', placeholder: '如：1万' },
      { key: 'paidDeposit', label: '已付保证金', placeholder: '如：1万' },
      { key: 'unpaidDeposit', label: '未付保证金', placeholder: '如：0' },
      { key: 'trainingDeposit', label: '培训保证金', placeholder: '选填' },
      { key: 'paidTrainingDeposit', label: '已付培训保证金', placeholder: '选填' },
      { key: 'unpaidTrainingDeposit', label: '未付培训保证金', placeholder: '选填' }
    ]
  },
  {
    title: '店铺信息',
    fields: [
      {
        key: 'hasIntendedStore',
        label: '是否有意向店铺',
        kind: 'select',
        options: ['有', '无']
      },
      {
        key: 'designBy',
        label: '图纸设计',
        kind: 'select',
        options: ['总部', '自己']
      },
      { key: 'storeAddress', label: '店铺具体地址', placeholder: '请输入详细地址', span2: true },
      { key: 'storeArea', label: '店铺实用面积', placeholder: '如：89平' },
      { key: 'rent', label: '租金', placeholder: '如：1万' },
      {
        key: 'bizCircleLevel',
        label: '商圈级别',
        kind: 'select',
        options: ['A类商圈', 'B类商圈', 'C类商圈']
      },
      {
        key: 'bizCircleType',
        label: '商圈类型',
        kind: 'select',
        options: ['商场', '综合型', '商业区', '办公区', '住宅区', '旅游景区', '工业区']
      }
    ]
  },
  {
    title: '客户信息与交接',
    fields: [
      { key: 'experience', label: '从业经验', kind: 'select', options: ['有', '无'] },
      { key: 'budget', label: '投资预算', placeholder: '如：充足' },
      { key: 'partnerContact', label: '是否有合伙人及联系方式', placeholder: '如：否 / 姓名电话', span2: true },
      { key: 'storeManager', label: '后期店面主要负责人', placeholder: '选填' },
      { key: 'customerAge', label: '客户年龄', placeholder: '选填' },
      { key: 'customerConcerns', label: '客户顾虑点', placeholder: '选填', span2: true },
      { key: 'specialNotes', label: '特殊交代', placeholder: '如：拉设计师翠翠，武汉代理商8店', kind: 'textarea', span2: true },
      { key: 'remark', label: '备注', placeholder: '如：12月3号进场，设计图需要尽快出来', kind: 'textarea', span2: true },
      { key: 'deliveryInfo', label: '配送信息', placeholder: '选填', span2: true },
      { key: 'bizManager', label: '业务经理', placeholder: '请输入业务经理姓名', span2: true }
    ]
  }
]

export const L9A_HANDOVER_LABEL_MAP: Record<string, string> = Object.fromEntries(
  L9A_HANDOVER_SECTIONS.flatMap((sec) => sec.fields.map((f) => [f.key, f.label]))
)

export function createEmptyHandoverValues(): Record<string, string> {
  const obj: Record<string, string> = {}
  for (const sec of L9A_HANDOVER_SECTIONS) {
    for (const f of sec.fields) {
      obj[f.key] = ''
    }
  }
  return obj
}

/**
 * 营建空间设计部 S5（图纸抄送）表单字段定义
 */
export const YINGJIAN_DRAWING_FIELDS: HandoverFieldDef[] = [
  { key: 'storeName', label: '门店 / 客户名称', placeholder: '选填，如：昆明南亚风情店' },
  { key: 'constructionFile', label: '上传施工图', placeholder: '选择施工图文件' },
  { key: 'floorplanFile', label: '上传平面图', placeholder: '选择平面图文件' },
  { key: 'renderingFile', label: '上传效果图', placeholder: '选择效果图文件' },
  { key: 'renderingLink', label: '效果图链接', placeholder: '请粘贴效果图云盘 / 在线预览链接' },
  { key: 'drawingDate', label: '出图时间', placeholder: '选择出图日期' }
]

export const YINGJIAN_DRAWING_LABEL_MAP: Record<string, string> = Object.fromEntries(
  YINGJIAN_DRAWING_FIELDS.map((f) => [f.key, f.label])
)

