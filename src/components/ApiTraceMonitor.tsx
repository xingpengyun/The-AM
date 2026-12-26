import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { apiUrl } from '@/api/client'
import Ico from '@/components/Ico'
import {
  clearApiTraceHistory,
  emitApiTrace,
  removeApiTrace,
  toggleApiTrace,
  useApiTraceState,
  type ApiTraceEntry
} from '@/lib/api-trace'
import { SPRING_PANEL } from '@/lib/motion'

interface EndpointTestDef {
  id: string
  group: string
  name: string
  method: 'GET'
  path: string
  table: string
  describeResponse: (json: unknown) => string
}

const ENDPOINT_TESTS: EndpointTestDef[] = [
  {
    id: 'health',
    group: '基础连通',
    name: '服务健康与数据库连接',
    method: 'GET',
    path: '/api/health',
    table: 'SQLite / Postgres',
    describeResponse: (json) => {
      const obj = json as { ok?: boolean; status?: string; db?: string } | null
      return obj?.status ? `状态 ${obj.status}` : '服务在线'
    }
  },
  {
    id: 'state-core',
    group: '业务同步',
    name: '核心业务状态拉取',
    method: 'GET',
    path: '/api/state?scope=core',
    table: 'app_kv_states',
    describeResponse: (json) => {
      const data = (json as { data?: Record<string, unknown> } | null)?.data
      const count = data && typeof data === 'object' ? Object.keys(data).length : 0
      return `返回 ${count} 个核心状态键`
    }
  },
  {
    id: 'state-full',
    group: '业务同步',
    name: '全量状态同步拉取',
    method: 'GET',
    path: '/api/state',
    table: 'app_kv_states',
    describeResponse: (json) => {
      const data = (json as { data?: Record<string, unknown> } | null)?.data
      const count = data && typeof data === 'object' ? Object.keys(data).length : 0
      return `返回 ${count} 个业务状态键`
    }
  },
  {
    id: 'stores',
    group: '核心台账',
    name: '全门店台账列表',
    method: 'GET',
    path: '/api/stores',
    table: 'stores',
    describeResponse: (json) => {
      const list = (json as { data?: unknown[]; items?: unknown[] } | null)?.data ??
        (json as { items?: unknown[] } | null)?.items
      return Array.isArray(list) ? `共 ${list.length} 家门店` : '查询成功'
    }
  },
  {
    id: 'users',
    group: '账号权限',
    name: '人员账号与权限列表',
    method: 'GET',
    path: '/api/users',
    table: 'sys_users',
    describeResponse: (json) => {
      const list = (json as { data?: unknown[]; users?: unknown[] } | null)?.data ??
        (json as { users?: unknown[] } | null)?.users
      return Array.isArray(list) ? `共 ${list.length} 个账号` : '查询成功'
    }
  },
  {
    id: 'overview',
    group: '系统统计',
    name: '数据库总览统计',
    method: 'GET',
    path: '/api/admin/overview',
    table: '全库聚合',
    describeResponse: () => '聚合指标正常返回'
  }
]

interface EndpointTestResult {
  status: 'idle' | 'running' | 'ok' | 'error'
  httpStatus?: number
  durationMs?: number
  summary?: string
  responsePreview?: string
  testedAt?: string
}

function compactPreview(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim()
}

function TraceCard({ item }: { item: ApiTraceEntry }) {
  const [hovered, setHovered] = useState(false)

  useEffect(() => {
    if (hovered) return
    const ms = item.ok ? 4500 : 7500
    const timer = window.setTimeout(() => {
      removeApiTrace(item.id)
    }, ms)
    return () => window.clearTimeout(timer)
  }, [hovered, item.id, item.ok])

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 12, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 8, scale: 0.96 }}
      transition={SPRING_PANEL}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="pointer-events-auto w-[360px] max-w-[calc(100vw-24px)] rounded-[14px] bg-white/88 p-3.5 ring-1 ring-inset ring-white/75 backdrop-blur-2xl backdrop-saturate-150 shadow-[0_14px_34px_-10px_rgba(15,23,42,0.22)] dark:bg-[#16161a]/90 dark:ring-white/10 dark:shadow-[0_16px_40px_-10px_rgba(0,0,0,0.72)]"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md ${
              item.ok
                ? 'bg-emerald-500/14 text-emerald-600 dark:bg-emerald-500/20 dark:text-emerald-400'
                : 'bg-rose-500/14 text-rose-600 dark:bg-rose-500/20 dark:text-rose-400'
            }`}
          >
            <Ico name={item.ok ? 'check' : 'shield'} size={12} />
          </span>
          <span className="truncate text-[12.5px] font-semibold text-[var(--neutral-12)]">
            {item.ok ? '后端接口已连通' : '接口调用异常'}
          </span>
          <span
            className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums ${
              item.ok
                ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                : 'bg-rose-500/12 text-rose-600 dark:text-rose-300'
            }`}
          >
            {item.status || 'ERR'}
          </span>
          <span className="shrink-0 font-mono text-[10.5px] tabular-nums text-[var(--neutral-11)]">
            {item.durationMs}ms
          </span>
        </div>
        <button
          type="button"
          aria-label="关闭提示"
          onClick={() => removeApiTrace(item.id)}
          className="inline-flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-md text-[12px] text-[var(--neutral-11)] transition-colors hover:bg-black/[0.06] hover:text-[var(--neutral-12)] dark:hover:bg-white/[0.1]"
        >
          ×
        </button>
      </div>

      <div className="mt-2 space-y-1 text-[11.5px] leading-snug">
        <div className="flex items-baseline justify-between gap-2">
          <div className="flex min-w-0 items-baseline gap-1.5 text-[var(--neutral-12)]">
            <span className="shrink-0 text-[10.5px] font-medium text-[var(--neutral-11)]">来自</span>
            <span className="truncate font-medium">{item.sourceLabel}</span>
          </div>
          <span className="shrink-0 font-mono text-[10px] tabular-nums text-[var(--neutral-11)]">
            {item.at}
          </span>
        </div>
        <div className="flex items-baseline gap-1.5 text-[var(--neutral-11)]">
          <span className="shrink-0 text-[10.5px] font-medium">接口</span>
          <span className="truncate font-mono text-[11px]">{item.targetLabel}</span>
        </div>
        {item.responsePreview ? (
          <div className="flex items-baseline gap-1.5 text-[var(--neutral-11)]">
            <span className="shrink-0 text-[10.5px] font-medium">返回</span>
            <span className="truncate font-mono text-[10.5px] text-[var(--neutral-12)]/85">
              {compactPreview(item.responsePreview)}
            </span>
          </div>
        ) : null}
        {item.detail ? (
          <div
            className={`truncate pt-0.5 text-[11px] ${
              item.ok
                ? 'text-emerald-700 dark:text-emerald-300'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {item.detail}
          </div>
        ) : null}
      </div>
    </motion.div>
  )
}

export default function ApiTraceMonitor() {
  const { enabled, entries, history } = useApiTraceState()
  const [panelOpen, setPanelOpen] = useState(false)
  const [panelTab, setPanelTab] = useState<'tests' | 'logs'>('tests')
  const [results, setResults] = useState<Record<string, EndpointTestResult>>({})
  const [expandedJsonIds, setExpandedJsonIds] = useState<Set<string>>(() => new Set())
  const [runningAll, setRunningAll] = useState(false)

  const toggleExpandJson = (id: string) => {
    setExpandedJsonIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const runSingleTest = async (def: EndpointTestDef) => {
    setResults((prev) => ({
      ...prev,
      [def.id]: { ...prev[def.id], status: 'running' }
    }))
    const started = performance.now()
    try {
      const res = await fetch(apiUrl(def.path), { method: def.method })
      const durationMs = Math.max(1, Math.round(performance.now() - started))
      let summary = res.ok ? '请求成功' : `HTTP ${res.status}`
      let parsedBody: unknown = undefined
      let responsePreview: string | undefined
      try {
        const text = await res.text()
        if (text.trim()) {
          try {
            parsedBody = JSON.parse(text)
            if (res.ok) summary = def.describeResponse(parsedBody)
            const pretty = JSON.stringify(parsedBody, null, 2)
            responsePreview =
              pretty.length > 1600 ? `${pretty.slice(0, 1600)}\n…（已截断）` : pretty
          } catch {
            parsedBody = text
            responsePreview = text.length > 600 ? `${text.slice(0, 600)}…` : text
          }
        }
      } catch {
        // ignore body read error
      }
      const testedAt = new Date().toLocaleTimeString('zh-CN', { hour12: false })
      setResults((prev) => ({
        ...prev,
        [def.id]: {
          status: res.ok ? 'ok' : 'error',
          httpStatus: res.status,
          durationMs,
          summary,
          responsePreview,
          testedAt
        }
      }))
      emitApiTrace({
        method: def.method,
        path: def.path,
        ok: res.ok,
        status: res.status,
        durationMs,
        detail: summary,
        responseBody: parsedBody
      })
    } catch (err) {
      const durationMs = Math.max(1, Math.round(performance.now() - started))
      const msg = err instanceof Error ? err.message : '网络连接失败'
      setResults((prev) => ({
        ...prev,
        [def.id]: {
          status: 'error',
          httpStatus: 0,
          durationMs,
          summary: msg,
          responsePreview: JSON.stringify({ error: msg }, null, 2),
          testedAt: new Date().toLocaleTimeString('zh-CN', { hour12: false })
        }
      }))
      emitApiTrace({
        method: def.method,
        path: def.path,
        ok: false,
        status: 0,
        durationMs,
        detail: msg,
        responseBody: { error: msg }
      })
    }
  }

  const runAllTests = async () => {
    if (runningAll) return
    setRunningAll(true)
    try {
      for (const def of ENDPOINT_TESTS) {
        await runSingleTest(def)
      }
    } finally {
      setRunningAll(false)
    }
  }

  const passedCount = ENDPOINT_TESTS.filter((d) => results[d.id]?.status === 'ok').length
  const failedCount = ENDPOINT_TESTS.filter((d) => results[d.id]?.status === 'error').length

  return (
    <div className="pointer-events-none fixed right-4 bottom-4 z-[95] hidden flex-col-reverse items-end gap-2 sm:flex">
      {/* 右下角常驻极简按钮条 */}
      <div className="pointer-events-auto flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setPanelOpen((v) => !v)}
          className={`inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full px-3 text-[11px] font-semibold backdrop-blur-xl transition-all active:scale-[0.985] ${
            panelOpen
              ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
              : 'bg-white/80 text-[var(--neutral-12)] ring-1 ring-inset ring-black/[0.06] hover:bg-white dark:bg-[#16161a]/82 dark:ring-white/10'
          }`}
        >
          <Ico name="clipboard" size={11} />
          <span>接口测试</span>
          {history.length > 0 ? (
            <span className="font-mono text-[10px] tabular-nums opacity-75">
              {history.length}
            </span>
          ) : null}
        </button>

        <button
          type="button"
          onClick={toggleApiTrace}
          className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full bg-white/80 px-3 text-[11px] font-medium text-[var(--neutral-11)] ring-1 ring-inset ring-black/[0.06] backdrop-blur-xl transition-all hover:text-[var(--neutral-12)] active:scale-[0.985] dark:bg-[#16161a]/82 dark:ring-white/10"
        >
          <Ico name="sliders" size={11} />
          <span>{enabled ? '接口追踪：开' : '接口追踪：关'}</span>
        </button>
      </div>

      {/* 展开的详细接口测试与日志面板 */}
      <AnimatePresence>
        {panelOpen ? (
          <motion.section
            key="api-test-drawer"
            initial={{ opacity: 0, y: 10, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.97 }}
            transition={SPRING_PANEL}
            className="pointer-events-auto flex max-h-[72vh] w-[460px] max-w-[calc(100vw-32px)] flex-col overflow-hidden rounded-[18px] bg-[var(--surface)] shadow-[0_22px_54px_-14px_rgba(15,23,42,0.28)] dark:bg-[#1a1a1d] dark:shadow-[0_22px_54px_-14px_rgba(0,0,0,0.78)]"
          >
            {/* 头部 + Tab */}
            <header className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--line-soft)] px-4 pt-3 pb-2.5">
              <div className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={() => setPanelTab('tests')}
                  className={`relative pb-1 text-[12.5px] font-semibold transition-colors ${
                    panelTab === 'tests'
                      ? 'text-[var(--primary)]'
                      : 'text-[var(--min-ink-3)] hover:text-[var(--min-ink)]'
                  }`}
                >
                  接口测试清单（{ENDPOINT_TESTS.length}）
                  {panelTab === 'tests' ? (
                    <span className="absolute inset-x-0 -bottom-[11px] h-[2px] rounded-full bg-[var(--primary)]" />
                  ) : null}
                </button>
                <button
                  type="button"
                  onClick={() => setPanelTab('logs')}
                  className={`relative pb-1 text-[12.5px] font-semibold transition-colors ${
                    panelTab === 'logs'
                      ? 'text-[var(--primary)]'
                      : 'text-[var(--min-ink-3)] hover:text-[var(--min-ink)]'
                  }`}
                >
                  实时调用日志（{history.length}）
                  {panelTab === 'logs' ? (
                    <span className="absolute inset-x-0 -bottom-[11px] h-[2px] rounded-full bg-[var(--primary)]" />
                  ) : null}
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                {panelTab === 'tests' ? (
                  <button
                    type="button"
                    disabled={runningAll}
                    onClick={() => void runAllTests()}
                    className="inline-flex h-7 items-center gap-1 rounded-full bg-[var(--primary)] px-3 text-[11px] font-semibold text-[var(--primary-foreground)] transition hover:opacity-95 active:scale-[0.98] disabled:opacity-50"
                  >
                    <Ico name="refresh" size={11} />
                    <span>{runningAll ? '测试中...' : '一键全测'}</span>
                  </button>
                ) : history.length > 0 ? (
                  <button
                    type="button"
                    onClick={clearApiTraceHistory}
                    className="inline-flex h-7 items-center rounded-full px-2.5 text-[11px] font-semibold text-[var(--min-ink-3)] transition hover:bg-[var(--neutral-3)] hover:text-[var(--min-ink)]"
                  >
                    清空
                  </button>
                ) : null}
                <button
                  type="button"
                  aria-label="收起面板"
                  onClick={() => setPanelOpen(false)}
                  className="grid h-7 w-7 place-items-center rounded-full text-[13px] text-[var(--min-ink-3)] transition hover:bg-[var(--neutral-3)] hover:text-[var(--min-ink)]"
                >
                  ×
                </button>
              </div>
            </header>

            {/* 内容区 */}
            {panelTab === 'tests' ? (
              <div className="min-h-0 flex-1 overflow-y-auto px-4 py-2">
                {passedCount > 0 || failedCount > 0 ? (
                  <div className="mb-1 flex items-center justify-between border-b border-[var(--line-soft)] py-1.5 text-[11px] tabular-nums">
                    <span className="text-[var(--min-ink-3)]">
                      后端地址：<code className="font-mono">{apiUrl('/api')}</code>
                    </span>
                    <span className="font-semibold">
                      <span className="text-emerald-600 dark:text-emerald-400">
                        通过 {passedCount}
                      </span>
                      {failedCount > 0 ? (
                        <span className="ml-2 text-rose-500">异常 {failedCount}</span>
                      ) : null}
                    </span>
                  </div>
                ) : null}

                <div className="divide-y divide-[var(--line-soft)]">
                  {ENDPOINT_TESTS.map((def) => {
                    const r = results[def.id]
                    const isRunning = r?.status === 'running'
                    const isOk = r?.status === 'ok'
                    const isErr = r?.status === 'error'
                    return (
                      <div key={def.id} className="flex items-start justify-between gap-3 py-2.5">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="rounded bg-[var(--primary)]/10 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[var(--primary)]">
                              {def.method}
                            </span>
                            <span className="truncate text-[12.5px] font-semibold text-[var(--min-ink)]">
                              {def.name}
                            </span>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] text-[var(--min-ink-3)]">
                            <span>{def.path}</span>
                            <span>→</span>
                            <span>{def.table}</span>
                          </div>
                          {r && r.status !== 'idle' ? (
                            <div
                              className={`mt-1 flex flex-wrap items-center gap-x-2 text-[11px] tabular-nums ${
                                isOk
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : isErr
                                    ? 'text-rose-500'
                                    : 'text-[var(--min-ink-3)]'
                              }`}
                            >
                              {isRunning ? (
                                <span>请求中...</span>
                              ) : (
                                <>
                                  <span className="font-mono font-semibold">
                                    HTTP {r.httpStatus || 'ERR'} · {r.durationMs}ms
                                  </span>
                                  <span>{r.summary}</span>
                                  {r.testedAt ? (
                                    <span className="font-mono text-[10px] text-[var(--min-ink-3)]">
                                      {r.testedAt}
                                    </span>
                                  ) : null}
                                  {r.responsePreview ? (
                                    <button
                                      type="button"
                                      onClick={() => toggleExpandJson(`test:${def.id}`)}
                                      className="font-medium text-[var(--primary)] hover:underline"
                                    >
                                      {expandedJsonIds.has(`test:${def.id}`)
                                        ? '收起返回'
                                        : '查看返回'}
                                    </button>
                                  ) : null}
                                </>
                              )}
                            </div>
                          ) : null}
                          {r?.responsePreview && expandedJsonIds.has(`test:${def.id}`) ? (
                            <pre className="mt-1.5 max-h-[160px] overflow-auto rounded-lg bg-[var(--neutral-1)] p-2 font-mono text-[10.5px] leading-relaxed text-[var(--min-ink-2)] dark:bg-[#121214]">
                              {r.responsePreview}
                            </pre>
                          ) : null}
                        </div>

                        <button
                          type="button"
                          disabled={isRunning}
                          onClick={() => void runSingleTest(def)}
                          className="mt-0.5 h-7 shrink-0 whitespace-nowrap rounded-[8px] border border-[var(--neutral-7)] px-2.5 text-[11px] font-semibold text-[var(--min-ink-2)] transition hover:border-[var(--primary)] hover:text-[var(--primary)] active:scale-[0.97] disabled:opacity-45"
                        >
                          {isRunning ? '测中' : '测试'}
                        </button>
                      </div>
                    )
                  })}
                </div>
              </div>
            ) : (
              <div className="min-h-0 flex-1 overflow-y-auto px-4 py-2">
                {history.length === 0 ? (
                  <div className="py-10 text-center text-[12px] text-[var(--min-ink-3)]">
                    暂无接口调用记录，可切换至「接口测试清单」一键测试
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--line-soft)]">
                    {history.map((item) => (
                      <div key={item.id} className="space-y-1 py-2.5 text-[11.5px]">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <span
                              className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                                item.ok
                                  ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-rose-500/12 text-rose-600 dark:text-rose-300'
                              }`}
                            >
                              {item.status || 'ERR'}
                            </span>
                            <span className="truncate font-semibold text-[var(--min-ink)]">
                              {item.sourceLabel}
                            </span>
                          </div>
                          <span className="shrink-0 font-mono text-[10.5px] tabular-nums text-[var(--min-ink-3)]">
                            {item.durationMs}ms · {item.at}
                          </span>
                        </div>
                        <div className="truncate font-mono text-[11px] text-[var(--min-ink-3)]">
                          {item.targetLabel}
                        </div>
                        {item.detail ? (
                          <div
                            className={`flex items-center justify-between gap-2 text-[11px] ${
                              item.ok
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-rose-500'
                            }`}
                          >
                            <span className="truncate">{item.detail}</span>
                            {item.responsePreview ? (
                              <button
                                type="button"
                                onClick={() => toggleExpandJson(`log:${item.id}`)}
                                className="shrink-0 font-medium text-[var(--primary)] hover:underline"
                              >
                                {expandedJsonIds.has(`log:${item.id}`) ? '收起返回' : '查看返回'}
                              </button>
                            ) : null}
                          </div>
                        ) : null}
                        {item.responsePreview ? (
                          expandedJsonIds.has(`log:${item.id}`) ? (
                            <pre className="max-h-[160px] overflow-auto rounded-lg bg-[var(--neutral-1)] p-2 font-mono text-[10.5px] leading-relaxed text-[var(--min-ink-2)] dark:bg-[#121214]">
                              {item.responsePreview}
                            </pre>
                          ) : (
                            <div className="truncate font-mono text-[10.5px] text-[var(--min-ink-3)]">
                              返回：{compactPreview(item.responsePreview)}
                            </div>
                          )
                        ) : null}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </motion.section>
        ) : null}
      </AnimatePresence>

      {/* 仅在测试面板未展开时显示实时追踪浮动卡片 */}
      <AnimatePresence initial={false}>
        {enabled && !panelOpen
          ? entries.map((item) => <TraceCard key={item.id} item={item} />)
          : null}
      </AnimatePresence>
    </div>
  )
}
