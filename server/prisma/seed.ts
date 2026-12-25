import 'dotenv/config'
import crypto from 'node:crypto'
import bcrypt from 'bcryptjs'
import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

function makeFrontendPbkdf2(password: string): { salt: string; hash: string; iterations: number } {
  const iterations = 150_000
  const saltBuf = crypto.randomBytes(16)
  const hashBuf = crypto.pbkdf2Sync(password, saltBuf, iterations, 32, 'sha256')
  return {
    salt: saltBuf.toString('base64'),
    hash: hashBuf.toString('base64'),
    iterations
  }
}

async function upsertUserWithScopes(input: {
  username: string
  displayName: string
  password: string
  role: 'admin' | 'dept_admin' | 'region_admin' | 'member'
  department: string
  isRootAdmin: boolean
  departments: string[]
  modules: string[]
}) {
  const passwordHash = await bcrypt.hash(input.password, 10)
  const user = await prisma.sysUser.upsert({
    where: { username: input.username },
    update: {
      displayName: input.displayName,
      passwordHash,
      role: input.role,
      department: input.department,
      status: 'active',
      isRootAdmin: input.isRootAdmin,
      deletedAt: null
    },
    create: {
      username: input.username,
      displayName: input.displayName,
      passwordHash,
      role: input.role,
      department: input.department,
      status: 'active',
      isRootAdmin: input.isRootAdmin
    }
  })

  await prisma.sysUserScope.deleteMany({ where: { userId: user.id } })
  const scopes: Array<{ userId: string; scopeType: string; scopeKey: string }> = [
    ...input.departments.map((d) => ({ userId: user.id, scopeType: 'dept', scopeKey: d })),
    ...input.modules.map((m) => ({ userId: user.id, scopeType: 'module', scopeKey: m }))
  ]
  if (scopes.length > 0) {
    await prisma.sysUserScope.createMany({ data: scopes })
  }
  return user
}

async function main(): Promise<void> {
  /* 1. 账号与权限（3 个标准测试账号：超级管理员、招商部、客服部） */
  await upsertUserWithScopes({
    username: 'admin',
    displayName: '系统管理员',
    password: '123',
    role: 'admin',
    department: 'zhaoshang',
    isRootAdmin: true,
    departments: [
      'zhaoshang',
      'yingjian',
      'shichang',
      'kefu',
      'peixun',
      'yunnan-sysops',
      'quyu',
      'yunnan-online',
      'compliance'
    ],
    modules: ['training', 'course_manage']
  })

  await upsertUserWithScopes({
    username: 'zhaoshang01',
    displayName: '张招商',
    password: '123456',
    role: 'member',
    department: 'zhaoshang',
    isRootAdmin: false,
    departments: ['zhaoshang'],
    modules: []
  })

  await upsertUserWithScopes({
    username: 'kefu01',
    displayName: '李客服',
    password: '123456',
    role: 'member',
    department: 'kefu',
    isRootAdmin: false,
    departments: ['kefu'],
    modules: ['training']
  })

  /* 同步 3 个测试账号到 app_kv_states(bonbon.accounts.v1)，让前端登录页直接无缝使用 */
  const nowIso = new Date().toISOString()
  const adminSec = makeFrontendPbkdf2('123')
  const zsSec = makeFrontendPbkdf2('123456')
  const kfSec = makeFrontendPbkdf2('123456')
  const frontendAccounts = [
    {
      username: 'admin',
      displayName: '系统管理员',
      department: 'zhaoshang',
      departments: [
        'zhaoshang',
        'yingjian',
        'shichang',
        'kefu',
        'peixun',
        'yunnan-sysops',
        'quyu',
        'yunnan-online',
        'compliance'
      ],
      role: 'admin',
      permission: 'active',
      modules: ['training', 'course_manage'],
      salt: adminSec.salt,
      hash: adminSec.hash,
      iterations: adminSec.iterations,
      createdAt: nowIso,
      updatedAt: nowIso
    },
    {
      username: 'zhaoshang01',
      displayName: '张招商',
      department: 'zhaoshang',
      departments: ['zhaoshang'],
      role: 'member',
      permission: 'active',
      modules: [],
      salt: zsSec.salt,
      hash: zsSec.hash,
      iterations: zsSec.iterations,
      createdAt: nowIso,
      updatedAt: nowIso
    },
    {
      username: 'kefu01',
      displayName: '李客服',
      department: 'kefu',
      departments: ['kefu'],
      role: 'member',
      permission: 'active',
      modules: ['training'],
      salt: kfSec.salt,
      hash: kfSec.hash,
      iterations: kfSec.iterations,
      createdAt: nowIso,
      updatedAt: nowIso
    }
  ]

  await prisma.appKvState.upsert({
    where: { key: 'bonbon.accounts.v1' },
    create: { key: 'bonbon.accounts.v1', value: JSON.stringify(frontendAccounts) },
    update: { value: JSON.stringify(frontendAccounts) }
  })

  /* 2. 全门店主档 + 阶段任务记录 */
  const storeA = await prisma.store.upsert({
    where: { id: 'st-seed-001' },
    update: { deletedAt: null },
    create: {
      id: 'st-seed-001',
      code: 'MD-0001',
      name: '广州天河正佳店',
      status: '筹备中',
      dept: 'zhaoshang',
      currentStage: 's2',
      province: '广东省',
      city: '广州市',
      district: '天河区',
      address: '天河路 228 号正佳广场 B1-08',
      warehouse: '广州仓',
      regionalManager: '系统管理员',
      franchiseeName: '陈志远',
      phone: '13800138001',
      openedAt: '2027-01-18',
      pinned: true,
      pinnedAt: new Date(),
      extraJson: {
        cooperationMode: '单店',
        cityTier: '一线',
        menuPricing: '新一线',
        marketingActivity: '开业满 38 减 8',
        managementFee: '3%',
        remark: '种子测试门店（招商跟进）'
      }
    }
  })

  await prisma.store.upsert({
    where: { id: 'st-seed-002' },
    update: { deletedAt: null },
    create: {
      id: 'st-seed-002',
      code: 'MD-0002',
      name: '上海静安大悦城店',
      status: '筹备中',
      dept: 'kefu',
      currentStage: 's5',
      province: '上海市',
      city: '上海市',
      district: '静安区',
      address: '西藏北路 166 号大悦城北座 2F',
      warehouse: '上海仓',
      regionalManager: '系统管理员',
      franchiseeName: '林若曦',
      phone: '13800138002',
      openedAt: '2027-01-25',
      extraJson: {
        cooperationMode: '单店',
        cityTier: '一线',
        menuPricing: '新一线',
        marketingActivity: '收藏打卡赠饮',
        managementFee: '3%',
        remark: '种子测试门店（客服筹建）'
      }
    }
  })

  await prisma.store.upsert({
    where: { id: 'st-seed-003' },
    update: { deletedAt: null },
    create: {
      id: 'st-seed-003',
      code: 'MD-0003',
      name: '北京朝阳合生汇店',
      status: '营业中',
      dept: 'quyu',
      currentStage: 's11',
      province: '北京市',
      city: '北京市',
      district: '朝阳区',
      address: '西大望路 21 号合生汇 B1-21',
      warehouse: '北京仓',
      regionalManager: '系统管理员',
      franchiseeName: '周明轩',
      phone: '13800138003',
      openedAt: '2026-11-20',
      extraJson: {
        cooperationMode: '代理',
        cityTier: '一线',
        menuPricing: '旧一线',
        marketingActivity: '暂无活动',
        managementFee: '3%',
        remark: '种子测试门店（营业中）'
      }
    }
  })

  await prisma.storeTaskRecord.upsert({
    where: { storeId_taskId: { storeId: storeA.id, taskId: 'zhaoshang:s1:L1' } },
    update: {},
    create: {
      storeId: storeA.id,
      taskId: 'zhaoshang:s1:L1',
      result: 'pass',
      status: 'done',
      executor: '张招商',
      completedAt: '2026-12-20',
      note: '已完成首轮线索核验与意向登记',
      checked: true
    }
  })

  /* 3. 招商 & 客服客户流转 */
  await prisma.pipelineCase.upsert({
    where: { id: 'case-seed-zs-001' },
    update: { deletedAt: null },
    create: {
      id: 'case-seed-zs-001',
      dept: 'zhaoshang',
      title: '广州天河正佳意向客户',
      assignee: '张招商',
      handoffStatus: 'draft',
      currentTaskId: 'zhaoshang:s1:L1',
      stepsJson: { 'zhaoshang:s1:L1': { a: '陈志远', b: '13800138001', c: '广州', note: '意向高' } }
    }
  })

  await prisma.pipelineCase.upsert({
    where: { id: 'case-seed-kf-001' },
    update: { deletedAt: null },
    create: {
      id: 'case-seed-kf-001',
      dept: 'kefu',
      title: '上海静安大悦城筹建移交',
      assignee: '李客服',
      handoffStatus: 'handed_over_kefu',
      handoffFrom: 'zhaoshang',
      currentTaskId: 'kefu:s5:1',
      stepsJson: {}
    }
  })

  /* 4. 客服部筹建任务、逾期规则与建档 */
  await prisma.kefuMilestoneRule.upsert({
    where: { id: 'default' },
    update: {},
    create: {
      id: 'default',
      rulesJson: { design: 25, firstOrder: 18, filing: 15, shipping: 7, opening: 0 }
    }
  })

  await prisma.kefuStoreTask.upsert({
    where: { storeId: 'st-seed-002' },
    update: {},
    create: {
      storeId: 'st-seed-002',
      storeName: '上海静安大悦城店',
      tasksJson: { designDone: true, filingSubmitted: false },
      note: '首批物料排期确认中',
      updatedBy: '李客服'
    }
  })

  await prisma.kefuStoreFiling.upsert({
    where: { storeId: 'st-seed-002' },
    update: {},
    create: {
      storeId: 'st-seed-002',
      storeName: '上海静安大悦城店',
      status: 'draft',
      dataJson: { businessPhone: '13800138002', bankName: '招商银行上海静安支行' }
    }
  })

  /* 5. 培训排期泳道、排期条与巡检报告 */
  const lane = await prisma.ganttLane.upsert({
    where: { id: 'lane-seed-gz' },
    update: {},
    create: {
      id: 'lane-seed-gz',
      board: 'peixun',
      name: '广州带训中心店',
      capacity: 4,
      tone: 'violet',
      managerName: '系统管理员',
      sortOrder: 1
    }
  })

  await prisma.ganttSchedule.upsert({
    where: { id: 'sched-seed-001' },
    update: {},
    create: {
      id: 'sched-seed-001',
      board: 'peixun',
      laneId: lane.id,
      storeId: 'st-seed-002',
      storeName: '上海静安大悦城店',
      title: '上海静安大悦城店 · 开业前培训',
      startDate: '2027-01-05',
      endDate: '2027-01-13',
      tone: 'violet',
      taskKind: 'opening',
      assigneesJson: ['林若曦']
    }
  })

  await prisma.patrolReport.upsert({
    where: { id: 'patrol-seed-001' },
    update: {},
    create: {
      id: 'patrol-seed-001',
      category: 'offline',
      storeId: 'st-seed-003',
      storeName: '北京朝阳合生汇店',
      inspectorName: '系统管理员',
      inspectorUser: 'admin',
      score: 96,
      status: 'submitted',
      summary: 'QSC 检查整体达标，吧台清洁良好'
    }
  })

  /* 6. 加盟商员工账号、培训任务与课程库 */
  await prisma.storeStaffAccount.upsert({
    where: { phone: '13900139001' },
    update: {},
    create: {
      id: 'staff-seed-001',
      storeId: 'st-seed-003',
      storeName: '北京朝阳合生汇店',
      region: '北京市 · 朝阳区',
      name: '王店长',
      phone: '13900139001',
      role: '店长',
      status: 'active',
      canViewSop: true,
      createdBy: '李客服'
    }
  })

  await prisma.trainingAssignment.upsert({
    where: { id: 'assign-seed-001' },
    update: {},
    create: {
      id: 'assign-seed-001',
      storeId: 'st-seed-003',
      storeName: '北京朝阳合生汇店',
      title: '新店开业核心 SOP 必修',
      courseId: 'course-seed-001',
      assigneeName: '王店长',
      status: 'in_progress',
      progressPct: 60,
      dueDate: '2027-01-10'
    }
  })

  const cat = await prisma.courseCategory.upsert({
    where: { id: 'cat-seed-sop' },
    update: {},
    create: { id: 'cat-seed-sop', name: '门店运营标准 SOP', tone: 'blue', sortOrder: 1 }
  })

  await prisma.coursewareItem.upsert({
    where: { id: 'course-seed-001' },
    update: {},
    create: {
      id: 'course-seed-001',
      categoryId: cat.id,
      title: '前厅服务与出餐标准流程',
      type: 'video',
      durationSec: 600,
      sortOrder: 1
    }
  })

  /* 7. 选址评审与站内通知 */
  await prisma.locationReview.upsert({
    where: { id: 'loc-seed-001' },
    update: {},
    create: {
      id: 'loc-seed-001',
      mallName: '广州正佳广场 B1',
      address: '广州市天河区天河路 228 号',
      province: '广东省',
      city: '广州市',
      lng: 113.327,
      lat: 23.132,
      submitter: '张招商',
      supervisor: '系统管理员',
      status: 'pending'
    }
  })

  await prisma.appNotification.upsert({
    where: { id: 'notif-seed-001' },
    update: {},
    create: {
      id: 'notif-seed-001',
      recipientName: '张招商',
      kind: 'lead_assign',
      caseId: 'case-seed-zs-001',
      customerTitle: '广州天河正佳意向客户',
      note: '新招商线索已分配，请尽快跟进',
      assignedBy: '系统管理员',
      dept: 'zhaoshang',
      read: false
    }
  })

  await prisma.appNotification.upsert({
    where: { id: 'notif-seed-002' },
    update: {},
    create: {
      id: 'notif-seed-002',
      recipientName: '李客服',
      kind: 'kefu_handoff',
      caseId: 'case-seed-kf-001',
      customerTitle: '上海静安大悦城筹建移交',
      note: '招商已审核通过并移交客服，请安排建档与筹建',
      assignedBy: '系统管理员',
      dept: 'kefu',
      read: false
    }
  })

  console.log('[seed] All 8 backend modules and 3 test accounts seeded successfully.')
}

main()
  .catch((err) => {
    console.error('[seed] Failed:', err)
    process.exitCode = 1
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
