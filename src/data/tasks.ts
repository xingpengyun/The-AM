/*
 * 加盟商全周期标准任务库
 * ------------------------------------------------------------------
 * 来源：加盟商全周期管理系统-v3.html 的 DATA.departments[].tasks（共 108 项）。
 * 部门 key 已映射到本项目 org.ts：
 *   xianshang → yunnan-online，yunwei → yunnan-sysops，hegui → compliance。
 * 阶段映射：S1–S11 按序号直接对应（阶段名已与源文件对齐）。
 *   源文件的 S11「复盘沉淀」没有标准任务，因此 s11 为空，待业务补齐。
 * 父子任务：编码比父任务多一位小写字母（L2 → L2a/L2b/L2c/L2d），parent 记录父任务编码。
 */
import type { DepartmentKey, StageKey, StandardTask, TaskStatus } from '@/types/domain'

export const standardTasks: StandardTask[] = [
  {
    id: "zhaoshang:s3:L10",
    code: "L10",
    stage: "s3",
    dept: "zhaoshang",
    name: "点位推荐与联合踏勘",
    action: "推荐点位 → 联合踏勘 → 纪要 + 评分",
    iface: "招商部 ↔ 加盟商 + 区域运营",
    trigger: "T1 提交即触发｜形成踏勘纪要",
    deliverable: "候选点位、面积租金、人流与竞争、现场照片",
    partner: "区域运营部",
    note: "选址开发职能并入招商中心",
    parent: null
  },
  {
    id: "zhaoshang:s4:L9a",
    code: "L9a",
    stage: "s4",
    dept: "zhaoshang",
    name: "签约移交 · 客服建群",
    action: "全款到账 + 签约 → 移交单 → 触发建群",
    iface: "—",
    trigger: "T1 提交即触发｜移交完成 → 自动触发 S5 建服务群任务（f1），筹备工作正式启动",
    deliverable: "移交确认单",
    partner: "客服部",
    note: "签约移交→客服建群（重要交棒点）",
    parent: null
  },
  {
    id: "zhaoshang:s10:L20",
    code: "L20",
    stage: "s10",
    dept: "zhaoshang",
    name: "解约协议 · 闭店审批",
    action: "招商发解约协议 → 双方签署 → 招商走审批（运营部-云南运营-招商）→ 通过后抄送全体",
    iface: "",
    trigger: "T2 确认通过后触发",
    deliverable: "",
    partner: "",
    note: "",
    parent: null
  },
  {
    id: "zhaoshang:s10:L21",
    code: "L21",
    stage: "s10",
    dept: "zhaoshang",
    name: "退还保证金 · 财务上传截图",
    action: "财务退还保证金 → 必须上传退保证金截图（银行回单/转账凭证）→ 交归档",
    iface: "",
    trigger: "T2 确认通过后触发",
    deliverable: "",
    partner: "",
    note: "",
    parent: null
  },
  {
    id: "zhaoshang:s10:L22",
    code: "L22",
    stage: "s10",
    dept: "zhaoshang",
    name: "闭店归档 · 结项",
    action: "解约协议/退款截图/平台下线截图/闭店照片统一归档 → 保证金台账销账 → 项目结项",
    iface: "",
    trigger: "T2 确认通过后触发",
    deliverable: "",
    partner: "",
    note: "",
    parent: null
  },
  {
    id: "yingjian:s5:4",
    code: "4",
    stage: "s5",
    dept: "yingjian",
    name: "图纸抄送",
    action: "空间设计部出平面图 / 施工图 / 效果图 → 上传并抄送客服部",
    iface: "空间设计→客服部",
    trigger: "T1 提交即触发｜提交后抄送客服部建档对接",
    deliverable: "平面图、施工图、效果图与出图时间",
    partner: "客服部",
    note: "图纸抄送客服部",
    parent: null
  },
  {
    id: "kefu:s5:2",
    code: "一",
    stage: "s5",
    dept: "kefu",
    name: "设计阶段",
    action: "对接营建空间设计部，跟进平面图、施工图与效果图确认",
    iface: "客服 ↔ 加盟商 + 营建空间设计部",
    trigger: "移交进群后启动｜设计图纸定稿后进入下一阶段",
    deliverable: "平面布局图、施工图与效果图确认记录",
    partner: "营建空间设计部",
    note: "客服部 S5 任务管理第 1 项",
    parent: null
  },
  {
    id: "kefu:s5:shoupi",
    code: "二",
    stage: "s5",
    dept: "kefu",
    name: "首批阶段",
    action: "核对首批物料、设备与桌椅清单并确认下单",
    iface: "客服 ↔ 加盟商 + 供应链",
    trigger: "设计定稿后触发｜确认首批清单齐备",
    deliverable: "首批物料/设备确认清单与下单凭据",
    partner: "供应链",
    note: "客服部 S5 任务管理第 2 项",
    parent: null
  },
  {
    id: "kefu:s5:jiandang",
    code: "三",
    stage: "s5",
    dept: "kefu",
    name: "建档资料",
    action: "收齐营业执照、食品经营许可、收银与订货建档资料",
    iface: "客服 ↔ 加盟商 + 系统运维部",
    trigger: "建群后同步收集｜三项建档资料齐备方可放行订货",
    deliverable: "门店建档资料包（证照、收银、订货信息）",
    partner: "系统运维部",
    note: "客服部 S5 任务管理第 3 项",
    parent: null
  },
  {
    id: "kefu:s5:daohuo",
    code: "四",
    stage: "s5",
    dept: "kefu",
    name: "到货时间",
    action: "排定设备、家具及首批物料预计到店时间并与门店确认签收窗口",
    iface: "客服 ↔ 门店 + 供应链",
    trigger: "首批下单后触发｜明确各批次到货时间节点",
    deliverable: "分批次预计到货时间表与门店收货确认",
    partner: "供应链",
    note: "客服部 S5 任务管理第 4 项",
    parent: null
  },
  {
    id: "kefu:s5:fahuo",
    code: "五",
    stage: "s5",
    dept: "kefu",
    name: "发货阶段",
    action: "跟踪物流单号、件数与运输状态，处理到货异常与补发",
    iface: "供应链 ↔ 门店 + 客服",
    trigger: "按排期发货｜异常 24 小时内闭环处理",
    deliverable: "物流发货单号、在途跟踪与签收验收单",
    partner: "供应链",
    note: "客服部 S5 任务管理第 5 项",
    parent: null
  },
  {
    id: "kefu:s5:guanggao",
    code: "六",
    stage: "s5",
    dept: "kefu",
    name: "广告物料",
    action: "确认门头招牌、灯箱、海报、台卡等开业广告物料制作与到店",
    iface: "客服 ↔ 加盟商 + 总部市场部",
    trigger: "设计确认后推进｜开业前全部安装到位",
    deliverable: "广告物料清单、打样确认与到店验收照片",
    partner: "总部市场部",
    note: "客服部 S5 任务管理第 6 项",
    parent: null
  },
  {
    id: "kefu:s5:kaiye",
    code: "七",
    stage: "s5",
    dept: "kefu",
    name: "开业准备",
    action: "复核招聘到岗、设备调试、活动配置与试营业前全项检查",
    iface: "客服 ↔ 加盟商 + 区域运营部",
    trigger: "物料与证照齐备后触发｜通过检查即可正式开业",
    deliverable: "开业前全项核对表与试营业排期确认",
    partner: "区域运营部",
    note: "客服部 S5 任务管理第 7 项",
    parent: null
  },
  {
    id: "kefu:s10:N-15",
    code: "N-15",
    stage: "s10",
    dept: "kefu",
    name: "客户与会员承接",
    action: "闭店公告、会员退储值受理与名单核实",
    iface: "—",
    trigger: "T2 确认通过后触发｜完成 → 计入 G6；承接率纳入 S11 复盘指标",
    deliverable: "承接率报表",
    partner: "线上运营部",
    note: "闭店客户与会员承接",
    parent: null
  },
  {
    id: "kefu:s10:N-23",
    code: "N-23",
    stage: "s10",
    dept: "kefu",
    name: "闭店资料收集核验",
    action: "门头拆除照片、内部物料拆除照片、视频 → 客服登记并核对齐备",
    iface: "",
    trigger: "T1 提交即触发",
    deliverable: "",
    partner: "",
    note: "",
    parent: null
  },
  {
    id: "peixun:s6:7",
    code: "7",
    stage: "s6",
    dept: "peixun",
    name: "加盟商信息接收确认",
    action: "系统派单 → 确认接收 → 建培训档案",
    iface: "培训学院 ← 系统（自动派单）",
    trigger: "T1 提交即触发｜培训排期启动",
    deliverable: "加盟商姓名、电话、合作模式、多店与调价情况",
    partner: "客服部",
    note: "加盟商信息接收",
    parent: null
  },
  {
    id: "peixun:s6:D4-N9",
    code: "D4-N9",
    stage: "s6",
    dept: "peixun",
    name: "工服领取及培训易开通",
    action: "工服发放登记 → 培训易账号开通 → 学员名单同步培训档案",
    iface: "客服 ↔ 加盟商",
    trigger: "T4 条件触发｜异常：拦截",
    deliverable: "工服发放到位 + 培训易账号开通可用",
    partner: "系统运维部",
    note: "工服领取/企微开通",
    parent: null
  },
  {
    id: "peixun:s6:8",
    code: "8",
    stage: "s6",
    dept: "peixun",
    name: "培训安排与学员登记",
    action: "确定/开始/结束三动作，开业前 20 天预警",
    iface: "培训学院 ↔ 加盟商 + 带训督导",
    trigger: "T3 定时倒计时｜开业前 20 天未开始自动预警",
    deliverable: "培训门店、带训督导、起止时间、学员名单",
    partner: "区域运营部",
    note: "",
    parent: null
  },
  {
    id: "peixun:s6:9",
    code: "9",
    stage: "s6",
    dept: "peixun",
    name: "培训结果填写",
    action: "逐人两次成绩 + 截图 → 提交区督确认",
    iface: "培训学院 → 区域督导",
    trigger: "T1 提交即触发｜不合格 → 触发补训",
    deliverable: "逐人两次考核成绩、成绩截图、整体是否合格",
    partner: "区域运营部",
    note: "",
    parent: null
  },
  {
    id: "peixun:s6:N3",
    code: "N3",
    stage: "s6",
    dept: "peixun",
    name: "补训与复训闭环",
    action: "不合格名单 → 补训 → 复训 → 闭环判定",
    iface: "培训学院 ↔ 加盟商",
    trigger: "T4 条件触发｜异常：换人｜补训仍不通过 → 建议人员更换",
    deliverable: "补训安排、复训成绩、是否达到 80 分",
    partner: "区域运营部",
    note: "补训复训闭环",
    parent: null
  },
  {
    id: "peixun:s8:N-10",
    code: "N-10",
    stage: "s8",
    dept: "peixun",
    name: "人力与训练管理",
    action: "排班/训练/绩效/流失率，超阈值回连 S6",
    iface: "—",
    trigger: "T4 条件触发｜流失率超阈值 → 触发复训需求（回连 S6）",
    deliverable: "月度人力报表",
    partner: "区域运营部",
    note: "",
    parent: null
  },
  {
    id: "peixun:s8:N-12d",
    code: "N-12d",
    stage: "s8",
    dept: "peixun",
    name: "培训任务下发追踪",
    action: "产品/差评/食安合规/活动命中 → 派培训任务 → 追踪完成 → 回执归档",
    iface: "—",
    trigger: "T4 条件触发｜培训任务下发 → 培训完成回执闭环（回连 S6 复训机制）",
    deliverable: "培训下发记录",
    partner: "区域运营部",
    note: "产品问题→培训任务下发",
    parent: null
  },
  {
    id: "quyu:s5:1",
    code: "1",
    stage: "s5",
    dept: "quyu",
    name: "指派督导",
    action: "看板派单 → 通知本人 → 24h 接单",
    iface: "区域经理 → 区域督导 + 开店督导",
    trigger: "T1 提交即触发｜自动推送 → 区督、开店督导本人",
    deliverable: "指派区督与开店督导，明确带店责任",
    partner: "—",
    note: "",
    parent: null
  },
  {
    id: "quyu:s5:3",
    code: "3",
    stage: "s5",
    dept: "quyu",
    name: "群内自我介绍 · 首次沟通",
    action: "沟通记录提交即启动培训；3 日未交提醒",
    iface: "区域督导 ↔ 加盟商",
    trigger: "T1 提交即触发｜提交即触发培训流程启动（超时 3 日未提交 → 提醒区督并抄送区经）",
    deliverable: "自我介绍、建店节奏、门店诉求与遗留问题",
    partner: "—",
    note: "",
    parent: null
  },
  {
    id: "quyu:s5:5",
    code: "5",
    stage: "s5",
    dept: "quyu",
    name: "图纸审核",
    action: "通过放行施工；不通过填意见退回客服",
    iface: "区域督导 → 客服（退回）",
    trigger: "T2 确认通过后触发｜不通过 → 退回客服修改并重提",
    deliverable: "图纸审核结论与修改意见",
    partner: "营建空间设计部",
    note: "图纸审核",
    parent: null
  },
  {
    id: "quyu:s10:L19",
    code: "L19",
    stage: "s10",
    dept: "quyu",
    name: "续约意向征询",
    action: "到期前 90 天发起 → 登记续约/转让/退出",
    iface: "区域运营 + 招商 → 加盟商",
    trigger: "T4 条件触发｜意向回传后启动对应流程",
    deliverable: "续约意向（续约/转让/退出）与条件",
    partner: "招商中心",
    note: "续约意向征询",
    parent: null
  },
  {
    id: "quyu:s10:N-22",
    code: "N-22",
    stage: "s10",
    dept: "quyu",
    name: "闭店受理 · 时间确认",
    action: "门店提出闭店 → 运营部了解情况 → 确定闭店时间 → 客服群内告知全员",
    iface: "",
    trigger: "T1 提交即触发",
    deliverable: "",
    partner: "",
    note: "",
    parent: null
  },
  {
    id: "quyu:s10:N-24",
    code: "N-24",
    stage: "s10",
    dept: "quyu",
    name: "闭店资料汇总提交",
    action: "照片/视频/各平台截图汇总 → 运营部提交闭店审批",
    iface: "",
    trigger: "T2 确认通过后触发",
    deliverable: "",
    partner: "",
    note: "",
    parent: null
  },
  {
    id: "yunnan-online:s5:D7-N3",
    code: "D7-N3",
    stage: "s5",
    dept: "yunnan-online",
    name: "美团建档",
    action: "资料清单 → 代录 → 钱包与营业时间开通",
    iface: "客服 ↔ 加盟商 + 美团",
    trigger: "T4 条件触发｜开业前未完成自动升级",
    deliverable: "平台资料、钱包开通、营业时间",
    partner: "客服部",
    note: "美团建档",
    parent: null
  },
  {
    id: "yunnan-online:s5:D7-N1",
    code: "D7-N1",
    stage: "s5",
    dept: "yunnan-online",
    name: "线上平台开店配置",
    action: "外卖开店/菜品上架/营业时间/活动报名",
    iface: "—",
    trigger: "T2 确认通过后触发｜建档完成且证照齐全触发",
    deliverable: "开业日线上平台同步开业",
    partner: "客服部",
    note: "补充事项（用户明确要求）",
    parent: null
  },
  {
    id: "yunnan-online:s7:20",
    code: "20",
    stage: "s7",
    dept: "yunnan-online",
    name: "营运及推广预算接收",
    action: "接预算 → 落地计划 → 回传门店与区督",
    iface: "线上运营 ↔ 门店 + 区督",
    trigger: "T1 提交即触发｜营销落地终点；计划回传门店并进入效果追踪",
    deliverable: "预算接收、落地计划（排期/渠道/素材/目标）",
    partner: "区域运营部",
    note: "营运及推广预算接收",
    parent: null
  },
  {
    id: "yunnan-online:s7:D7-N2",
    code: "D7-N2",
    stage: "s7",
    dept: "yunnan-online",
    name: "开业期线上投放执行",
    action: "达人/信息流/流量卡 → 回收投放数据",
    iface: "—",
    trigger: "T2 确认通过后触发｜预算接收(f26)后触发",
    deliverable: "开业周投放计划 100% 执行",
    partner: "区域运营部",
    note: "补充事项",
    parent: null
  },
  {
    id: "yunnan-online:s8:D7-N5",
    code: "D7-N5",
    stage: "s8",
    dept: "yunnan-online",
    name: "活动线上执行（品牌/单店）",
    action: "接收品牌与单店活动 → 平台配置上线 → 回传执行与数据",
    iface: "",
    trigger: "T2 确认通过后触发",
    deliverable: "",
    partner: "",
    note: "",
    parent: null
  },
  {
    id: "yunnan-online:s9:N7",
    code: "N7",
    stage: "s9",
    dept: "yunnan-online",
    name: "营销投放效果追踪",
    action: "数据回流 → 算 ROI → 补结论归档",
    iface: "市场部 → 区域运营",
    trigger: "T3 定时倒计时｜对接节点 20 落地计划，形成投放闭环",
    deliverable: "投放金额、带来客流与营业额、ROI、复盘结论",
    partner: "区域运营部",
    note: "投放效果追踪",
    parent: null
  },
  {
    id: "yunnan-online:s10:D7-N4",
    code: "D7-N4",
    stage: "s10",
    dept: "yunnan-online",
    name: "储值退款 · 会员迁移执行",
    action: "接收客服退储值名单 → 执行储值退款与会员迁移 → 回传凭证归档",
    iface: "",
    trigger: "T2 确认通过后触发",
    deliverable: "",
    partner: "",
    note: "",
    parent: null
  },
  {
    id: "yunnan-sysops:s5:D8-N1",
    code: "D8-N1",
    stage: "s5",
    dept: "yunnan-sysops",
    name: "门店建档执行 · One-ID",
    action: "写主数据 → 生成门店编号 → 开通下游",
    iface: "—",
    trigger: "T2 确认通过后触发｜三项核对齐全+区督确认触发（缺项拦截）",
    deliverable: "One-ID 生成且订货/收银可开通",
    partner: "客服部",
    note: "补充事项（用户明确要求）",
    parent: null
  },
  {
    id: "yunnan-sysops:s5:D8-N2",
    code: "D8-N2",
    stage: "s5",
    dept: "yunnan-sysops",
    name: "收银/订货开通",
    action: "按建档信息开通收银与订货账号权限",
    iface: "—",
    trigger: "T2 确认通过后触发｜建档完成触发",
    deliverable: "开业前全部账号可用",
    partner: "客服部",
    note: "补充事项（用户明确要求）",
    parent: null
  },
  {
    id: "yunnan-sysops:s10:D8-N3",
    code: "D8-N3",
    stage: "s10",
    dept: "yunnan-sysops",
    name: "全平台下线解绑",
    action: "点评/抖音/外卖/三大地图 + 收银订货账号全部下线解绑 → 回传各平台截图",
    iface: "—",
    trigger: "T2 确认通过后触发",
    deliverable: "点评/抖音/外卖/三大地图 + 收银订货账号全部下线解绑，回传各平台截图",
    partner: "区域运营部（资料汇总）",
    note: "补充事项",
    parent: null
  },
  {
    id: "compliance:s8:D9-N1",
    code: "D9-N1",
    stage: "s8",
    dept: "compliance",
    name: "督导巡店任务下发",
    action: "月度/周度计划 → 下发 → 追踪完成率",
    iface: "—",
    trigger: "T3 定时倒计时｜每周定时下发巡店任务",
    deliverable: "巡店任务 100% 下发、完成率达标",
    partner: "区域运营部",
    note: "补充事项（稽核板块）",
    parent: null
  },
  {
    id: "compliance:s8:N-09d",
    code: "N-09d",
    stage: "s8",
    dept: "compliance",
    name: "线上监控稽核",
    action: "远程看出餐/卫生/设备状态，共用问题池",
    iface: "—",
    trigger: "T4 条件触发｜异常：建单｜线上命中问题 → 生成稽核工单，与线下问题同池闭环",
    deliverable: "线上稽核记录",
    partner: "—",
    note: "稽核职能并入合规管理部：督导到店线上监控",
    parent: "N-09"
  },
  {
    id: "compliance:s8:D9-N3",
    code: "D9-N3",
    stage: "s8",
    dept: "compliance",
    name: "线上监控问题指派",
    action: "线上问题自动指派督导，48h 内闭环",
    iface: "—",
    trigger: "T1 提交即触发｜异常：挂账｜线上发现问题即指派",
    deliverable: "指派后 48h 内闭环",
    partner: "区域运营部",
    note: "补充事项（稽核板块）",
    parent: null
  },
  {
    id: "compliance:s8:D9-N2",
    code: "D9-N2",
    stage: "s8",
    dept: "compliance",
    name: "巡店问题整改闭环追踪",
    action: "逐项追踪，48h 逾期自动督办",
    iface: "—",
    trigger: "T1 提交即触发｜异常：督办｜问题点登记即进入追踪",
    deliverable: "48h 内闭环、闭环率周报输出",
    partner: "区域运营部",
    note: "补充事项（稽核板块）",
    parent: null
  },
  {
    id: "compliance:s8:D9-N4",
    code: "D9-N4",
    stage: "s8",
    dept: "compliance",
    name: "门店食安预警",
    action: "健康证 30 天预警、临期物料追踪",
    iface: "—",
    trigger: "T4 条件触发｜到期/临期条件触发",
    deliverable: "预警 100% 推送、处置闭环",
    partner: "区域运营部",
    note: "补充事项（稽核板块）",
    parent: null
  },
  {
    id: "compliance:s8:N-09",
    code: "N-09",
    stage: "s8",
    dept: "compliance",
    name: "食安合规管理",
    action: "留样/温控/虫控/效期/明厨，一票否决",
    iface: "—",
    trigger: "T4 条件触发｜一票否决项命中 → 立即生成整改单并升级",
    deliverable: "食安检查表",
    partner: "区域运营部",
    note: "食安合规并入合规管理部（健康证/临期物料预警）",
    parent: null
  },
  {
    id: "compliance:s8:D9-N5",
    code: "D9-N5",
    stage: "s8",
    dept: "compliance",
    name: "到店评价管理（点评/抖音）",
    action: "差评自动提取 → 当日推送督导",
    iface: "—",
    trigger: "T4 条件触发｜差评出现即提取推送",
    deliverable: "差评 100% 提取、当日推送",
    partner: "—",
    note: "补充事项（线上评价管理）",
    parent: null
  },
  {
    id: "compliance:s8:D9-N6",
    code: "D9-N6",
    stage: "s8",
    dept: "compliance",
    name: "到家评价管理（美团/闪购）",
    action: "差评自动提取 → 当日推送督导",
    iface: "—",
    trigger: "T4 条件触发｜差评出现即提取推送",
    deliverable: "差评 100% 提取、当日推送",
    partner: "云南线上运营部",
    note: "补充事项（线上评价管理）",
    parent: null
  },
  {
    id: "compliance:s8:N-09e",
    code: "N-09e",
    stage: "s8",
    dept: "compliance",
    name: "线上评价监测与触发",
    action: "差评分类 → 同时派巡检 + 培训任务",
    iface: "—",
    trigger: "T4 条件触发｜异常：双派单｜差评/低分命中 → 同时触发两项任务：巡检任务（派督导）+ 培训任务（派培训部）",
    deliverable: "评价触发记录",
    partner: "客服部+线上运营部",
    note: "线上评价管理并入合规管理部",
    parent: "N-09"
  },
  {
    id: "compliance:s8:D9-N7",
    code: "D9-N7",
    stage: "s8",
    dept: "compliance",
    name: "差评辅导闭环",
    action: "推送 → 辅导 → 整改 → 销项",
    iface: "—",
    trigger: "T1 提交即触发｜差评推送即启动辅导",
    deliverable: "辅导有记录、整改有销项、全链闭环",
    partner: "区域运营部",
    note: "补充事项（线上评价管理）",
    parent: null
  },
  {
    id: "compliance:s9:N-12a",
    code: "N-12a",
    stage: "s9",
    dept: "compliance",
    name: "单店问题清单自动生成",
    action: "营业额/订单/单均价/人均 环比异动入清单",
    iface: "—",
    trigger: "T4 条件触发｜异常命中 → 生成单店问题清单条目并推送督导",
    deliverable: "问题清单",
    partner: "区域运营部",
    note: "单店问题清单自动生成并入合规管理部",
    parent: null
  },
  {
    id: "compliance:s9:D9-N10",
    code: "D9-N10",
    stage: "s9",
    dept: "compliance",
    name: "区域赋能动作有效复盘",
    action: "动作建档 → 有效性结论 → 有效入库",
    iface: "—",
    trigger: "T1 提交即触发｜动作包下发即建档",
    deliverable: "每动作有有效性结论、有效动作入库",
    partner: "区域运营部",
    note: "补充事项（区域赋能）",
    parent: null
  },
  {
    id: "compliance:s9:D9-N8",
    code: "D9-N8",
    stage: "s9",
    dept: "compliance",
    name: "差评辅导合规率复盘",
    action: "每周复盘及时性/质量/整改结果",
    iface: "—",
    trigger: "T3 定时倒计时｜每周定时复盘",
    deliverable: "合规率周报输出并通报",
    partner: "—",
    note: "补充事项（线上评价管理）",
    parent: null
  },
  {
    id: "compliance:s9:D9-N9",
    code: "D9-N9",
    stage: "s9",
    dept: "compliance",
    name: "差评问题点周排名",
    action: "按类型/门店/区域排名并通报",
    iface: "—",
    trigger: "T3 定时倒计时｜每周定时输出排名",
    deliverable: "每周排名通报至区域运营",
    partner: "区域运营部",
    note: "补充事项（线上评价管理）",
    parent: null
  },
  {
    id: "compliance:s9:N-12e",
    code: "N-12e",
    stage: "s9",
    dept: "compliance",
    name: "亏损闭店报警",
    action: "连续 2 月亏损 → 进入 G5 提前分流",
    iface: "—",
    trigger: "T4 条件触发｜报警触发 → 进入 G5 年度体检提前分流：连续 2 月亏损启动退出评估",
    deliverable: "报警记录",
    partner: "运营总监",
    note: "亏损闭店报警并入合规管理部（连续 2 月触发退出评估）",
    parent: null
  }
]

export const standardTaskTotal: number = standardTasks.length

/* 某部门在某阶段的标准任务（保持源文件的执行先后顺序） */
export function tasksOf(dept: DepartmentKey, stage: StageKey): StandardTask[] {
  return standardTasks.filter((task) => task.dept === dept && task.stage === stage)
}

/* 某部门的全部标准任务 */
export function tasksOfDepartment(dept: DepartmentKey): StandardTask[] {
  return standardTasks.filter((task) => task.dept === dept)
}

/* 路由参数 → 标准任务：不存在返回 null */
export function taskOf(dept: DepartmentKey, stage: StageKey, code: string): StandardTask | null {
  return standardTasks.find((task) => task.dept === dept && task.stage === stage && task.code === code) ?? null
}

/* 父任务下的子任务 */
export function childTasksOf(task: StandardTask): StandardTask[] {
  return standardTasks.filter(
    (item) => item.dept === task.dept && item.stage === task.stage && item.parent === task.code
  )
}

/* ---------------- 状态 / 触发 / 结果枚举 ---------------- */

export const taskStatusLabels: Record<TaskStatus, string> = {
  todo: '未开始',
  doing: '进行中',
  review: '待审核',
  late: '已逾期',
  done: '已完成'
}

export type TaskTriggerType = 'T1' | 'T2' | 'T3' | 'T4'

export const taskTriggerLabels: Record<TaskTriggerType, string> = {
  T1: '提交即触发',
  T2: '确认通过后触发',
  T3: '定时倒计时',
  T4: '条件触发'
}

/* 从 trigger 文案前缀识别触发方式（如「T2 确认通过后触发｜…」） */
export function triggerTypeOf(task: StandardTask): TaskTriggerType | null {
  const matched = /^(T[1-4])/.exec(task.trigger)
  return matched ? (matched[1] as TaskTriggerType) : null
}

export type TaskResult = 'pass' | 'conditional' | 'rework' | 'reject'

export interface TaskResultOption {
  value: TaskResult
  label: string
  status: TaskStatus
}

/* 表单执行结果 → 任务状态：
 *   通过 = 已完成；有条件通过 = 进行中（附条件推进）；
 *   需整改后复审 = 待审核；不通过 = 退回重做（进行中）。
 *   已逾期由截止时间单独判定，不在此映射内。 */
export const taskResultOptions: TaskResultOption[] = [
  { value: 'pass', label: '通过', status: 'done' },
  { value: 'conditional', label: '有条件通过', status: 'doing' },
  { value: 'rework', label: '需整改后复审', status: 'review' },
  { value: 'reject', label: '不通过', status: 'doing' }
]

export function statusOfResult(result: TaskResult): TaskStatus {
  return taskResultOptions.find((option) => option.value === result)?.status ?? 'todo'
}
