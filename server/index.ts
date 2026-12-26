import { randomUUID } from 'node:crypto'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { db, getDbFilePath } from './db.ts'
import { paginate, readJsonBody, sendFailure, sendSuccess } from './response.ts'

const PORT = Number.parseInt(process.env.PORT || '3001', 10) || 3001
const HOST = process.env.HOST || '127.0.0.1'
const STAGE_ORDER = ['s1', 's2', 's3', 's4', 's5', 's6', 's7', 's8', 's9', 's10', 's11'] as const

interface StoreRow {
  id: string
  code: string
  name: string
  city: string
  region: string
  dept: string
  current_stage: string
  created_at: string
  updated_at: string
}

interface TaskRecordRow {
  store_id: string
  task_id: string
  result: string
  status: string
  executor: string
  completed_at: string
  partner_confirm: string
  note: string
  checked: number
  attachments_json: string
  summary: string | null
  communications_json: string
  lead_data_json: string | null
  location_data_json: string | null
  survey_data_json: string | null
  submitted_at: string
}

function parseJsonSafe<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback
  try {
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function toStoreDto(row: StoreRow) {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    city: row.city,
    region: row.region,
    dept: row.dept,
    currentStage: row.current_stage,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

function toTaskRecordDto(row: TaskRecordRow) {
  return {
    storeId: row.store_id,
    id: row.task_id,
    result: row.result,
    status: row.status,
    executor: row.executor,
    completedAt: row.completed_at,
    partnerConfirm: row.partner_confirm,
    note: row.note,
    checked: Boolean(row.checked),
    attachments: parseJsonSafe<string[]>(row.attachments_json, []),
    ...(row.summary != null ? { summary: row.summary } : {}),
    communications: parseJsonSafe<unknown[]>(row.communications_json, []),
    ...(row.lead_data_json ? { leadData: parseJsonSafe(row.lead_data_json, undefined) } : {}),
    ...(row.location_data_json
      ? { locationData: parseJsonSafe(row.location_data_json, undefined) }
      : {}),
    ...(row.survey_data_json ? { surveyData: parseJsonSafe(row.survey_data_json, undefined) } : {}),
    submittedAt: row.submitted_at
  }
}

function setCorsHeaders(res: ServerResponse): void {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')
}

function nextStoreCode(): string {
  const row = db.prepare('SELECT COUNT(*) AS count FROM stores').get() as { count: number }
  const num = (row?.count ?? 0) + 1
  return `MD-${String(num).padStart(4, '0')}`
}

async function handleRequest(req: IncomingMessage, res: ServerResponse): Promise<void> {
  setCorsHeaders(res)
  if (req.method === 'OPTIONS') {
    res.statusCode = 204
    res.end()
    return
  }

  const method = req.method || 'GET'
  const url = new URL(req.url || '/', `http://${req.headers.host || `${HOST}:${PORT}`}`)
  const pathname = url.pathname

  /* 根路径：本地数据库可视化后台面板 */
  if (method === 'GET' && pathname === '/') {
    res.statusCode = 200
    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    res.end(`<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <title>The-AM 本地数据库后台</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: system-ui, -apple-system, sans-serif; margin: 0; padding: 28px; background: #f8fafc; color: #0f172a; }
    .wrap { max-width: 1120px; margin: 0 auto; }
    .head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 20px; }
    .title { margin: 0; font-size: 20px; }
    .sub { color: #64748b; font-size: 13px; margin-top: 4px; }
    .actions { display: flex; gap: 10px; align-items: center; }
    .btn { padding: 8px 14px; border-radius: 8px; border: 1px solid #cbd5e1; background: #fff; color: #0f172a; cursor: pointer; font-size: 13px; text-decoration: none; }
    .btn.primary { background: #0f172a; color: #fff; border-color: #0f172a; }
    .stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px; margin-bottom: 20px; }
    .card { background: #fff; border: 1px solid #e2e8f0; border-radius: 10px; padding: 14px 16px; }
    .card-label { font-size: 12px; color: #64748b; }
    .card-val { font-size: 24px; font-weight: 700; margin-top: 4px; }
    .panel { background: #fff; border: 1px solid #e2e8f0; border-radius: 10px; padding: 16px; margin-bottom: 18px; overflow-x: auto; }
    .panel h3 { margin: 0 0 12px; font-size: 15px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid #f1f5f9; white-space: nowrap; }
    th { color: #475569; font-weight: 600; background: #f8fafc; }
    .empty { color: #94a3b8; padding: 18px 0; text-align: center; font-size: 13px; }
    code { background: #f1f5f9; padding: 2px 6px; border-radius: 4px; font-size: 12px; }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="head">
      <div>
        <h1 class="title">The-AM 本地数据库后台（SQLite）</h1>
        <div class="sub">数据库文件：<code id="db-path">加载中...</code></div>
      </div>
      <div class="actions">
        <button class="btn" onclick="loadData()">刷新数据</button>
        <a class="btn primary" href="http://127.0.0.1:5173/" target="_blank">打开业务管理后台 (5173)</a>
      </div>
    </div>

    <div class="stats">
      <div class="card"><div class="card-label">门店 / 客户数 (stores)</div><div class="card-val" id="count-stores">-</div></div>
      <div class="card"><div class="card-label">任务填报记录 (task_records)</div><div class="card-val" id="count-records">-</div></div>
    </div>

    <div class="panel">
      <h3>门店 / 客户表（stores）</h3>
      <div id="stores-box">加载中...</div>
    </div>

    <div class="panel">
      <h3>任务档案表（task_records）</h3>
      <div id="records-box">加载中...</div>
    </div>
  </div>

  <script>
    function esc(v) {
      return String(v ?? '').replace(/[&<>"']/g, s => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[s]));
    }
    async function loadData() {
      const res = await fetch('/api/admin/overview');
      const json = await res.json();
      if (!json.ok) return;
      const { dbFile, stores, taskRecords } = json.data;
      document.getElementById('db-path').textContent = dbFile;
      document.getElementById('count-stores').textContent = stores.length;
      document.getElementById('count-records').textContent = taskRecords.length;

      document.getElementById('stores-box').innerHTML = stores.length
        ? '<table><thead><tr><th>ID</th><th>编号</th><th>名称</th><th>城市</th><th>区域</th><th>部门</th><th>当前阶段</th><th>更新时间</th></tr></thead><tbody>' +
          stores.map(s => '<tr><td><code>'+esc(s.id)+'</code></td><td>'+esc(s.code)+'</td><td>'+esc(s.name)+'</td><td>'+esc(s.city)+'</td><td>'+esc(s.region)+'</td><td>'+esc(s.dept)+'</td><td>'+esc(s.currentStage)+'</td><td>'+esc(s.updatedAt)+'</td></tr>').join('') +
          '</tbody></table>'
        : '<div class="empty">暂无门店数据（在 5173 前端新增门店后点“刷新数据”即可看到）</div>';

      document.getElementById('records-box').innerHTML = taskRecords.length
        ? '<table><thead><tr><th>门店ID</th><th>任务ID</th><th>状态</th><th>结果</th><th>执行人</th><th>备注</th><th>提交时间</th></tr></thead><tbody>' +
          taskRecords.map(r => '<tr><td><code>'+esc(r.storeId)+'</code></td><td><code>'+esc(r.id)+'</code></td><td>'+esc(r.status)+'</td><td>'+esc(r.result)+'</td><td>'+esc(r.executor)+'</td><td>'+esc(r.note)+'</td><td>'+esc(r.submittedAt)+'</td></tr>').join('') +
          '</tbody></table>'
        : '<div class="empty">暂无任务填报记录</div>';
    }
    loadData();
  </script>
</body>
</html>`)
    return
  }

  /* 数据库后台总览接口 */
  if (method === 'GET' && pathname === '/api/admin/overview') {
    const stores = (db.prepare('SELECT * FROM stores ORDER BY updated_at DESC').all() as unknown as StoreRow[]).map(
      toStoreDto
    )
    const taskRecords = (
      db.prepare('SELECT * FROM task_records ORDER BY submitted_at DESC').all() as unknown as TaskRecordRow[]
    ).map(toTaskRecordDto)
    sendSuccess(res, { dbFile: getDbFilePath(), stores, taskRecords })
    return
  }

  /* 健康检查 */
  if (method === 'GET' && pathname === '/api/health') {
    sendSuccess(res, { status: 'ok', db: 'sqlite', dbFile: getDbFilePath() }, '服务运行正常')
    return
  }

  /* 门店列表：GET /api/stores */
  if (method === 'GET' && pathname === '/api/stores') {
    const dept = url.searchParams.get('dept')?.trim()
    const stage = url.searchParams.get('stage')?.trim()
    const keyword = url.searchParams.get('keyword')?.trim().toLowerCase()

    const rows = db.prepare('SELECT * FROM stores ORDER BY updated_at DESC').all() as unknown as StoreRow[]
    const filtered = rows
      .filter((row) => (!dept ? true : row.dept === dept))
      .filter((row) => (!stage ? true : row.current_stage === stage))
      .filter((row) => {
        if (!keyword) return true
        return (
          row.code.toLowerCase().includes(keyword) ||
          row.name.toLowerCase().includes(keyword) ||
          row.city.toLowerCase().includes(keyword) ||
          row.region.toLowerCase().includes(keyword)
        )
      })
      .map(toStoreDto)

    sendSuccess(res, paginate(filtered, url.searchParams.get('page'), url.searchParams.get('pageSize')))
    return
  }

  /* 新建门店：POST /api/stores */
  if (method === 'POST' && pathname === '/api/stores') {
    const body = await readJsonBody<{
      name?: string
      city?: string
      region?: string
      dept?: string
      stage?: string
      code?: string
    }>(req)

    const name = body.name?.trim()
    const city = body.city?.trim()
    const dept = body.dept?.trim()
    if (!name || !city || !dept) {
      sendFailure(res, 'VALIDATION_ERROR', '门店名称、城市和归属部门不能为空', 400)
      return
    }

    const now = new Date().toISOString()
    const id = `store-${randomUUID().slice(0, 8)}`
    const code = body.code?.trim() || nextStoreCode()
    const rawStage = body.stage?.trim() || 's1'
    const stage = STAGE_ORDER.includes(rawStage as (typeof STAGE_ORDER)[number]) ? rawStage : 's1'

    db.prepare(
      `INSERT INTO stores (id, code, name, city, region, dept, current_stage, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, code, name, city, body.region?.trim() || '', dept, stage, now, now)

    const created = db.prepare('SELECT * FROM stores WHERE id = ?').get(id) as unknown as StoreRow
    sendSuccess(res, toStoreDto(created), '门店已创建', 201)
    return
  }

  /* 清空全部门店：DELETE /api/stores */
  if (method === 'DELETE' && pathname === '/api/stores') {
    const storeCount = (db.prepare('SELECT COUNT(*) AS count FROM stores').get() as { count: number }).count
    const recordCount = (
      db.prepare('SELECT COUNT(*) AS count FROM task_records').get() as { count: number }
    ).count
    db.exec('DELETE FROM task_records; DELETE FROM stores;')
    sendSuccess(res, { removedStores: storeCount, removedRecords: recordCount }, '已清空')
    return
  }

  /* 匹配 /api/stores/:id 及其子路由 */
  const storeMatch = pathname.match(/^\/api\/stores\/([^/]+)(?:\/(.*))?$/)
  if (!storeMatch) {
    sendFailure(res, 'NOT_FOUND', `未找到接口：${method} ${pathname}`, 404)
    return
  }

  const storeId = decodeURIComponent(storeMatch[1])
  const subPath = storeMatch[2] || ''

  /* 获取单个门店：GET /api/stores/:id */
  if (method === 'GET' && subPath === '') {
    const row = db.prepare('SELECT * FROM stores WHERE id = ?').get(storeId) as unknown as
      | StoreRow
      | undefined
    if (!row) {
      sendFailure(res, 'NOT_FOUND', `未找到门店：${storeId}`, 404)
      return
    }
    sendSuccess(res, toStoreDto(row))
    return
  }

  /* 删除单个门店：DELETE /api/stores/:id */
  if (method === 'DELETE' && subPath === '') {
    const existing = db.prepare('SELECT id FROM stores WHERE id = ?').get(storeId)
    if (!existing) {
      sendFailure(res, 'NOT_FOUND', `未找到门店：${storeId}`, 404)
      return
    }
    const removedRecords = (
      db.prepare('SELECT COUNT(*) AS count FROM task_records WHERE store_id = ?').get(storeId) as {
        count: number
      }
    ).count
    db.prepare('DELETE FROM stores WHERE id = ?').run(storeId)
    sendSuccess(res, { removedStores: 1, removedRecords }, '门店已删除')
    return
  }

  /* 推进门店阶段：POST /api/stores/:id/advance */
  if (method === 'POST' && subPath === 'advance') {
    const row = db.prepare('SELECT * FROM stores WHERE id = ?').get(storeId) as unknown as
      | StoreRow
      | undefined
    if (!row) {
      sendFailure(res, 'NOT_FOUND', `未找到门店：${storeId}`, 404)
      return
    }
    const body = await readJsonBody<{ stage?: string }>(req)
    const currentIdx = STAGE_ORDER.indexOf(row.current_stage as (typeof STAGE_ORDER)[number])
    const nextStage =
      body.stage && STAGE_ORDER.includes(body.stage as (typeof STAGE_ORDER)[number])
        ? body.stage
        : STAGE_ORDER[Math.min(STAGE_ORDER.length - 1, Math.max(0, currentIdx + 1))]
    const now = new Date().toISOString()
    db.prepare('UPDATE stores SET current_stage = ?, updated_at = ? WHERE id = ?').run(
      nextStage,
      now,
      storeId
    )
    const updated = db.prepare('SELECT * FROM stores WHERE id = ?').get(storeId) as unknown as StoreRow
    sendSuccess(res, toStoreDto(updated), '门店阶段已推进')
    return
  }

  /* 查询门店任务档案：GET /api/stores/:id/task-records */
  if (method === 'GET' && subPath === 'task-records') {
    const storeExists = db.prepare('SELECT id FROM stores WHERE id = ?').get(storeId)
    if (!storeExists) {
      sendFailure(res, 'NOT_FOUND', `未找到门店：${storeId}`, 404)
      return
    }
    const taskId = url.searchParams.get('taskId')?.trim()
    const keyword = url.searchParams.get('keyword')?.trim().toLowerCase()

    const rows = db
      .prepare('SELECT * FROM task_records WHERE store_id = ? ORDER BY submitted_at DESC')
      .all(storeId) as unknown as TaskRecordRow[]

    const filtered = rows
      .filter((row) => (!taskId ? true : row.task_id === taskId))
      .filter((row) => {
        if (!keyword) return true
        return (
          row.task_id.toLowerCase().includes(keyword) ||
          row.executor.toLowerCase().includes(keyword) ||
          row.note.toLowerCase().includes(keyword) ||
          (row.summary || '').toLowerCase().includes(keyword)
        )
      })
      .map(toTaskRecordDto)

    sendSuccess(res, paginate(filtered, url.searchParams.get('page'), url.searchParams.get('pageSize')))
    return
  }

  /* 保存任务档案：PUT /api/stores/:id/task-records/:taskId */
  const recordMatch = subPath.match(/^task-records\/([^/]+)$/)
  if (method === 'PUT' && recordMatch) {
    const storeExists = db.prepare('SELECT id FROM stores WHERE id = ?').get(storeId)
    if (!storeExists) {
      sendFailure(res, 'NOT_FOUND', `未找到门店：${storeId}`, 404)
      return
    }
    const taskId = decodeURIComponent(recordMatch[1])
    const body = await readJsonBody<{ record?: Record<string, unknown> }>(req)
    const record = body.record
    if (!record || typeof record !== 'object') {
      sendFailure(res, 'VALIDATION_ERROR', '缺少 record 数据', 400)
      return
    }

    const now = new Date().toISOString()
    const submittedAt = typeof record.submittedAt === 'string' && record.submittedAt ? record.submittedAt : now

    db.prepare(
      `INSERT INTO task_records (
        store_id, task_id, result, status, executor, completed_at, partner_confirm,
        note, checked, attachments_json, summary, communications_json,
        lead_data_json, location_data_json, survey_data_json, submitted_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(store_id, task_id) DO UPDATE SET
        result = excluded.result,
        status = excluded.status,
        executor = excluded.executor,
        completed_at = excluded.completed_at,
        partner_confirm = excluded.partner_confirm,
        note = excluded.note,
        checked = excluded.checked,
        attachments_json = excluded.attachments_json,
        summary = excluded.summary,
        communications_json = excluded.communications_json,
        lead_data_json = excluded.lead_data_json,
        location_data_json = excluded.location_data_json,
        survey_data_json = excluded.survey_data_json,
        submitted_at = excluded.submitted_at`
    ).run(
      storeId,
      taskId,
      String(record.result ?? 'pending'),
      String(record.status ?? 'pending'),
      String(record.executor ?? ''),
      String(record.completedAt ?? ''),
      String(record.partnerConfirm ?? ''),
      String(record.note ?? ''),
      record.checked ? 1 : 0,
      JSON.stringify(Array.isArray(record.attachments) ? record.attachments : []),
      typeof record.summary === 'string' ? record.summary : null,
      JSON.stringify(Array.isArray(record.communications) ? record.communications : []),
      record.leadData ? JSON.stringify(record.leadData) : null,
      record.locationData ? JSON.stringify(record.locationData) : null,
      record.surveyData ? JSON.stringify(record.surveyData) : null,
      submittedAt
    )

    db.prepare('UPDATE stores SET updated_at = ? WHERE id = ?').run(now, storeId)
    const saved = db
      .prepare('SELECT * FROM task_records WHERE store_id = ? AND task_id = ?')
      .get(storeId, taskId) as unknown as TaskRecordRow
    sendSuccess(res, toTaskRecordDto(saved), '任务档案已保存')
    return
  }

  /* 追加沟通记录：POST /api/stores/:id/task-records/:taskId/communications */
  const commMatch = subPath.match(/^task-records\/([^/]+)\/communications$/)
  if (method === 'POST' && commMatch) {
    const storeExists = db.prepare('SELECT id FROM stores WHERE id = ?').get(storeId)
    if (!storeExists) {
      sendFailure(res, 'NOT_FOUND', `未找到门店：${storeId}`, 404)
      return
    }
    const taskId = decodeURIComponent(commMatch[1])
    const body = await readJsonBody<{
      channel?: 'phone' | 'wechat'
      executor?: string
      summary?: string
    }>(req)

    const channel = body.channel === 'wechat' ? 'wechat' : 'phone'
    const now = new Date().toISOString()
    const existing = db
      .prepare('SELECT * FROM task_records WHERE store_id = ? AND task_id = ?')
      .get(storeId, taskId) as unknown as TaskRecordRow | undefined

    const prevComms = existing ? parseJsonSafe<unknown[]>(existing.communications_json, []) : []
    const nextComms = [
      ...prevComms,
      {
        id: `comm-${randomUUID().slice(0, 8)}`,
        channel,
        at: now,
        ...(body.summary?.trim() ? { summary: body.summary.trim() } : {})
      }
    ]

    if (existing) {
      db.prepare(
        `UPDATE task_records
         SET communications_json = ?, executor = ?, submitted_at = ?
         WHERE store_id = ? AND task_id = ?`
      ).run(
        JSON.stringify(nextComms),
        body.executor?.trim() || existing.executor,
        now,
        storeId,
        taskId
      )
    } else {
      db.prepare(
        `INSERT INTO task_records (
          store_id, task_id, result, status, executor, completed_at, partner_confirm,
          note, checked, attachments_json, summary, communications_json, submitted_at
        ) VALUES (?, ?, 'pending', 'in_progress', ?, '', '', '', 0, '[]', NULL, ?, ?)`
      ).run(storeId, taskId, body.executor?.trim() || '', JSON.stringify(nextComms), now)
    }

    db.prepare('UPDATE stores SET updated_at = ? WHERE id = ?').run(now, storeId)
    const saved = db
      .prepare('SELECT * FROM task_records WHERE store_id = ? AND task_id = ?')
      .get(storeId, taskId) as unknown as TaskRecordRow
    sendSuccess(res, toTaskRecordDto(saved), '沟通记录已追加')
    return
  }

  sendFailure(res, 'NOT_FOUND', `未找到接口：${method} ${pathname}`, 404)
}

const server = createServer((req, res) => {
  void handleRequest(req, res).catch((err) => {
    console.error('[server error]', err)
    if (!res.headersSent) {
      sendFailure(res, 'INTERNAL_ERROR', '服务内部错误', 500)
    }
  })
})

server.listen(PORT, HOST, () => {
  console.log(`The-AM local API server running at http://${HOST}:${PORT}`)
  console.log(`SQLite database: ${getDbFilePath()}`)
})
