import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const projectRoot = resolve(process.cwd())

/* 模拟浏览器 localStorage / sessionStorage 与 window 事件，直接测试真实业务模块 */
const store = new Map<string, string>()
const eventTarget = new EventTarget()
;(globalThis as Record<string, unknown>).window = {
  localStorage: {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => {
      store.set(k, String(v))
    },
    removeItem: (k: string) => {
      store.delete(k)
    },
    clear: () => store.clear()
  },
  sessionStorage: {
    getItem: () => null,
    setItem: () => undefined,
    removeItem: () => undefined,
    clear: () => undefined
  },
  addEventListener: eventTarget.addEventListener.bind(eventTarget),
  removeEventListener: eventTarget.removeEventListener.bind(eventTarget),
  dispatchEvent: eventTarget.dispatchEvent.bind(eventTarget)
}
;(globalThis as Record<string, unknown>).localStorage = (
  globalThis as unknown as { window: { localStorage: Storage } }
).window.localStorage
;(globalThis as Record<string, unknown>).sessionStorage = (
  globalThis as unknown as { window: { sessionStorage: Storage } }
).window.sessionStorage

async function main() {
  const viteEntry = pathToFileURL(resolve(projectRoot, 'node_modules/vite/dist/node/index.js')).href
  const { createServer } = await import(viteEntry)
  const vite = await createServer({
    root: projectRoot,
    server: { middlewareMode: true },
    appType: 'custom',
    optimizeDeps: { noDiscovery: true }
  })

  try {
    const auth = await vite.ssrLoadModule('/src/utils/auth.ts')
    const notifications = await vite.ssrLoadModule('/src/data/notifications.ts')
    const locReviews = await vite.ssrLoadModule('/src/data/location-reviews.ts')
    const quyuAccess = await vite.ssrLoadModule('/src/lib/quyu-access.ts')
    const chinaRegions = await vite.ssrLoadModule('/src/data/china-regions.ts')
    const patrolReports = await vite.ssrLoadModule('/src/data/patrol-reports.ts')
    const patrolRectify = await vite.ssrLoadModule('/src/data/patrol-rectify.ts')

    await auth.ensureSeeded()
    const adminSession = await auth.login('admin', '123', true)

    // 1. 角色矩阵：7 常规部门（每部门 1 主管 1 员工）+ 运营部（1 主管 + A/B/C 三区各 1 主管 1 督导）+ 总管
    const normalDepts = [
      { key: 'zhaoshang', name: '招商' },
      { key: 'yingjian', name: '营建' },
      { key: 'shichang', name: '市场' },
      { key: 'kefu', name: '客服' },
      { key: 'peixun', name: '培训' },
      { key: 'yunnan-online', name: '云线' },
      { key: 'compliance', name: '合规' }
    ] as const

    const sessions: Record<string, ReturnType<typeof auth.getSession>> = { admin: adminSession }
    let phoneSeq = 13900001000

    async function createAndLogin(params: {
      displayName: string
      role: 'dept_admin' | 'region_admin' | 'staff'
      department: string
      quyuRole?: 'gm' | 'regional_manager' | 'supervisor'
      managerUsername?: string
      managedProvinces?: string[]
    }) {
      await auth.login('admin', '123', true)
      const phone = String(phoneSeq++)
      await auth.createMemberAccount({
        phone,
        name: params.displayName,
        password: '123456',
        role: params.role,
        department: params.department,
        departments: [params.department],
        quyuRole: params.quyuRole,
        managerUsername: params.managerUsername,
        managedProvinces: params.managedProvinces
      })
      const session = await auth.login(phone, '123456', true)
      return { phone, session }
    }

    for (const d of normalDepts) {
      sessions[`${d.key}_mgr`] = (
        await createAndLogin({ displayName: `${d.name}主管`, role: 'dept_admin', department: d.key })
      ).session
      sessions[`${d.key}_staff`] = (
        await createAndLogin({ displayName: `${d.name}员工`, role: 'staff', department: d.key })
      ).session
    }

    const quyuGm = await createAndLogin({
      displayName: '运营总主管',
      role: 'dept_admin',
      department: 'quyu',
      quyuRole: 'gm'
    })
    const regA = await createAndLogin({
      displayName: 'A区主管',
      role: 'region_admin',
      department: 'quyu',
      quyuRole: 'regional_manager',
      managedProvinces: ['上海市', '江苏省', '浙江省']
    })
    const supA = await createAndLogin({
      displayName: 'A区督导',
      role: 'staff',
      department: 'quyu',
      quyuRole: 'supervisor',
      managerUsername: regA.phone
    })
    const regB = await createAndLogin({
      displayName: 'B区主管',
      role: 'region_admin',
      department: 'quyu',
      quyuRole: 'regional_manager',
      managedProvinces: ['广东省', '湖南省']
    })
    const supB = await createAndLogin({
      displayName: 'B区督导',
      role: 'staff',
      department: 'quyu',
      quyuRole: 'supervisor',
      managerUsername: regB.phone
    })
    const regC = await createAndLogin({
      displayName: 'C区主管',
      role: 'region_admin',
      department: 'quyu',
      quyuRole: 'regional_manager',
      managedProvinces: ['云南省', '四川省']
    })
    const supC = await createAndLogin({
      displayName: 'C区督导',
      role: 'staff',
      department: 'quyu',
      quyuRole: 'supervisor',
      managerUsername: regC.phone
    })

    sessions.quyu_gm = quyuGm.session
    sessions.regA = regA.session
    sessions.supA = supA.session
    sessions.regB = regB.session
    sessions.supB = supB.session
    sessions.regC = regC.session
    sessions.supC = supC.session
    console.log('PASS [1] 22 个角色账号矩阵创建与登录校验通过')

    // 2. 首页 / 全周期总览 / 全门店管理按地区隔离
    for (const [key, sess] of Object.entries(sessions)) {
      assert.equal(auth.canAccessStores(sess), true, `${key} 应可访问全门店管理`)
      const expectOverview = sess.role === 'admin' || sess.role === 'dept_admin'
      assert.equal(auth.canAccessOverview(sess), expectOverview, `${key} 全周期总览权限不符`)
    }
    for (const d of normalDepts) {
      assert.deepEqual(auth.allowedDepartmentsOf(sessions[`${d.key}_mgr`]), [d.key])
      assert.deepEqual(auth.allowedDepartmentsOf(sessions[`${d.key}_staff`]), [d.key])
    }

    const testStores = [
      { id: 'st-a1', name: '上海七宝店', province: '上海市', city: '上海市', status: '筹备中', regionalManager: 'A区主管' },
      { id: 'st-a2', name: '杭州西湖店', province: '浙江省', city: '杭州市', status: '营业中', regionalManager: '' },
      { id: 'st-b1', name: '广州天河店', province: '广东省', city: '广州市', status: '筹备中', regionalManager: 'B区主管' },
      { id: 'st-b2', name: '长沙五一店', province: '湖南省', city: '长沙市', status: '营业中', regionalManager: '' },
      { id: 'st-c1', name: '昆明顺城店', province: '云南省', city: '昆明市', status: '筹备中', regionalManager: 'C区主管' }
    ]
    const visibleStoresOf = (sess: ReturnType<typeof auth.getSession>) => {
      const scopedProvs = auth.managedProvincesOfSession(sess)
      if (!scopedProvs) return testStores
      const set = new Set(scopedProvs)
      const myName = sess?.displayName?.trim() ?? ''
      return testStores.filter(
        (s) => set.has(chinaRegions.normalizeProvinceName(s.province)) || (myName && s.regionalManager === myName)
      )
    }

    assert.deepEqual(visibleStoresOf(regA.session).map((s) => s.id), ['st-a1', 'st-a2'])
    assert.deepEqual(visibleStoresOf(supA.session).map((s) => s.id), ['st-a1', 'st-a2'])
    assert.deepEqual(visibleStoresOf(regB.session).map((s) => s.id), ['st-b1', 'st-b2'])
    assert.deepEqual(visibleStoresOf(supB.session).map((s) => s.id), ['st-b1', 'st-b2'])
    assert.deepEqual(visibleStoresOf(regC.session).map((s) => s.id), ['st-c1'])
    assert.equal(visibleStoresOf(quyuGm.session).length, 5)
    console.log('PASS [2] 部门权限、首页/全周期总览分级、全门店管理 A/B/C 区域隔离通过')

    // 3. 选址双向对话 + 推送未处理/已处理/删除/30天清理 + 巡检/自检区域隔离
    const locA = locReviews.addLocationReview({
      mallName: '上海静安大悦城',
      address: '上海市静安区西藏北路166号',
      province: '上海市',
      city: '上海市',
      lng: 121.47,
      lat: 31.24,
      submitter: '招商员工',
      supervisor: 'A区主管'
    })
    notifications.pushLeadAssignNotification({
      recipientName: 'A区主管',
      kind: 'lead_assign',
      targetPath: `/dept/quyu?locationId=${encodeURIComponent(locA.id)}`,
      caseId: locA.id,
      customerTitle: locA.mallName,
      note: '招商员工推荐上海市点位「上海静安大悦城」，请查看位置并回复',
      assignedBy: '招商员工',
      dept: 'quyu'
    })

    const rawNtfs = JSON.parse(store.get('bonbon.notifications.v1') || '[]')
    assert.equal(notifications.notificationMatchesSession(rawNtfs[0], regA.session), true)
    assert.equal(notifications.notificationMatchesSession(rawNtfs[0], quyuGm.session), true)
    assert.equal(notifications.notificationMatchesSession(rawNtfs[0], sessions.zhaoshang_mgr), true)
    assert.equal(notifications.notificationMatchesSession(rawNtfs[0], regB.session), false)
    assert.equal(notifications.notificationMatchesSession(rawNtfs[0], supB.session), false)
    assert.equal(notifications.notificationMatchesSession(rawNtfs[0], regC.session), false)
    assert.equal(notifications.notificationMatchesSession(rawNtfs[0], sessions.yingjian_staff), false)

    notifications.markCaseNotificationsRead(locA.id)
    const afterRead = JSON.parse(store.get('bonbon.notifications.v1') || '[]')
    assert.equal(afterRead[0].read, true)
    assert.ok(afterRead[0].processedAt)

    // 模拟 31 天到期自动清理
    afterRead[0].processedAt = new Date(Date.now() - 31 * 24 * 60 * 60 * 1000).toISOString()
    store.set('bonbon.notifications.v1', JSON.stringify(afterRead))
    eventTarget.dispatchEvent(new Event('bonbon:cloud-state-hydrated'))
    notifications.markCaseNotificationsRead('__trigger_prune__')
    assert.equal(JSON.parse(store.get('bonbon.notifications.v1') || '[]').length, 0)

    // 巡检 / 自检预警已处理与手动删除
    notifications.markPatrolMailsProcessed(['patrol-alert-rep-a1', 'selfcheck-alert-sc-b1'])
    assert.ok(notifications.readPatrolMailState().processedAt['patrol-alert-rep-a1'])
    notifications.deletePatrolMails(['patrol-alert-rep-a1'])
    assert.equal(notifications.readPatrolMailState().deletedIds.includes('patrol-alert-rep-a1'), true)
    console.log('PASS [3] 推送未处理/已处理、手动删除、30 天到期清理与区域隔离通过')

    // 4. 运营区域排班隔离 & 成员下拉筛选
    const syncedLanes = quyuAccess.buildSyncedQuyuLanes([])
    const preparingStores = testStores.filter((s) => s.status === '筹备中')
    const laneA = syncedLanes.find((l: { name: string }) => l.name === 'A区督导')
    const laneB = syncedLanes.find((l: { name: string }) => l.name === 'B区督导')
    assert.ok(laneA && laneB)

    const ganttItems = [
      { id: 'it-a-open', trainingStoreId: laneA.id, storeId: 'st-a1', taskKind: 'opening', title: '上海七宝店开店' },
      { id: 'it-b-open', trainingStoreId: laneB.id, storeId: 'st-b1', taskKind: 'opening', title: '广州天河店开店' }
    ]

    const accessRegA = quyuAccess.resolveQuyuAccessContext({
      session: regA.session,
      preparingStores,
      allLanes: syncedLanes,
      allItems: ganttItems
    })
    assert.equal(accessRegA.visiblePreparingStores.every((s: { id: string }) => s.id.startsWith('st-a')), true)
    assert.equal(accessRegA.visibleLanes.some((l: { name: string }) => l.name.includes('B区') || l.name.includes('C区')), false)
    assert.equal(accessRegA.visibleItems.some((it: { id: string }) => it.id.startsWith('it-b')), false)

    const accessRegAFiltered = quyuAccess.resolveQuyuAccessContext({
      session: regA.session,
      preparingStores,
      allLanes: syncedLanes,
      allItems: ganttItems,
      options: { managerFilterLaneId: laneA.id }
    })
    assert.deepEqual(accessRegAFiltered.visibleLanes.map((l: { id: string }) => l.id), [laneA.id])

    const accessRegB = quyuAccess.resolveQuyuAccessContext({
      session: regB.session,
      preparingStores,
      allLanes: syncedLanes,
      allItems: ganttItems
    })
    assert.equal(accessRegB.visiblePreparingStores.every((s: { id: string }) => s.id.startsWith('st-b')), true)
    assert.equal(accessRegB.visibleLanes.some((l: { name: string }) => l.name.includes('A区') || l.name.includes('C区')), false)

    const accessSupA = quyuAccess.resolveQuyuAccessContext({
      session: supA.session,
      preparingStores,
      allLanes: syncedLanes,
      allItems: ganttItems
    })
    assert.equal(accessSupA.readOnly, true)
    assert.equal(accessSupA.visiblePreparingStores.every((s: { id: string }) => s.id.startsWith('st-a')), true)
    assert.equal(accessSupA.visibleLanes.some((l: { name: string }) => l.name.includes('B区')), false)

    const accessGm = quyuAccess.resolveQuyuAccessContext({
      session: quyuGm.session,
      preparingStores,
      allLanes: syncedLanes,
      allItems: ganttItems
    })
    assert.equal(accessGm.visiblePreparingStores.length, 3)
    console.log('PASS [4] 运营区域排班 A/B/C 严格隔离、下拉筛选、督导只读、部门主管全览通过')

    // 5. 巡检整改时效闭环：督导提交 -> 自动下发门店 -> 回传照片 -> 督导确认完成 / 超期由稽核确认转专项
    const report1 = patrolReports.submitPatrolReport({
      category: 'offline',
      storeId: 'st-a1',
      storeName: '上海七宝店',
      region: '上海市',
      inspectorName: 'A区督导',
      inspectorUsername: supA.phone,
      patrolDate: '2026-12-29',
      checkInType: 'gps',
      score: 76,
      summary: '存在2项扣分',
      issues: '台面未及时清理',
      checklist: [
        { id: 'c1', group: 'QSC管控 · 卫生', title: '台面清洁', passed: false, rectifyHours: 12, selectedScore: 0 },
        { id: 'c2', group: '台账', title: '晨检台账', passed: false, rectifyHours: 24, selectedScore: 0 }
      ]
    })
    const task1 = patrolRectify.getRectifyTaskByReportId(report1.id)
    assert.ok(task1, '督导提交问题报告后自动下发门店整改任务')
    assert.equal(task1.rectifyHours, 12, '自动取问题项中最严整改时效（12小时）')
    assert.equal(patrolRectify.getEffectiveRectifyStatus(task1), 'pending')

    // 门店在时效内回传照片 -> 待督导确认 -> 督导确认完成
    const submitted1 = patrolRectify.submitStoreRectifyPhotos(report1.id, {
      photos: ['data:image/png;base64,demo'],
      note: '已彻底清洁台面并补齐晨检台账',
      submittedBy: '上海七宝店长'
    })
    assert.equal(submitted1?.status, 'submitted', '门店回传照片后进入待督导确认')
    const approved1 = patrolRectify.approveRectifyTask(report1.id, 'A区督导')
    assert.equal(approved1?.status, 'approved', '督导确认无问题后变为整改完成')

    // 另一份报告超期未整改 -> 自动进入稽核待确认 -> 稽核确认转入专项应用
    const report2 = patrolReports.submitPatrolReport({
      category: 'offline',
      storeId: 'st-b1',
      storeName: '广州天河店',
      region: '广东省 · 广州市',
      inspectorName: 'B区督导',
      inspectorUsername: supB.phone,
      patrolDate: '2026-12-27',
      checkInType: 'gps',
      score: 68,
      summary: '食安风险扣分',
      issues: '冷藏温度超标',
      checklist: [
        { id: 'c3', group: '食安风险', title: '冷链温度', passed: false, rectifyHours: 2, selectedScore: 0 }
      ]
    })
    const task2 = patrolRectify.getRectifyTaskByReportId(report2.id)
    assert.ok(task2)
    const expiredNowMs = Date.parse(task2.deadlineAt) + 60_000
    assert.equal(
      patrolRectify.getEffectiveRectifyStatus(task2, expiredNowMs),
      'overdue_pending_audit',
      '超期未整改自动进入待稽核确认状态'
    )
    const escalated = patrolRectify.auditConfirmEscalateToSpecial(report2.id, '合规主管')
    assert.equal(escalated?.status, 'escalated_special', '稽核确认后正式转入专项应用')
    console.log('PASS [5] 整改时效下发 -> 门店回传照片 -> 督导确认完成 / 超期稽核转专项全闭环通过')
    console.log('\nALL PERMISSION & ISOLATION TESTS PASSED')
  } finally {
    await vite.close()
  }
}

void main()
