import { useMemo, useState } from 'react'
import Ico from '@/components/Ico'
import { Badge } from '@/components/ui/badge'
import { CHINA_GEO_AREAS, shortProvinceName } from '@/data/china-regions'
import {
  countProvincesByCycle,
  getProvinceInspectionCycle,
  setGeoAreaInspectionCycle,
  setProvinceInspectionCycle,
  setQuyuOpeningDays,
  setStoreLearningDays,
  useQuyuInspectionPolicy,
  type InspectionCycleMonths
} from '@/data/quyu-inspection-policy'
import { toast } from '@/lib/toast'

interface QuyuInspectionPolicyCardProps {
  canEdit: boolean
}

export function QuyuInspectionPolicyCard({ canEdit }: QuyuInspectionPolicyCardProps) {
  const policy = useQuyuInspectionPolicy()
  const [expandedAreaKey, setExpandedAreaKey] = useState<string>('huadong')

  const counts = useMemo(() => countProvincesByCycle(policy), [policy])
  const activeArea =
    CHINA_GEO_AREAS.find((a) => a.key === expandedAreaKey) ?? CHINA_GEO_AREAS[0]

  function handleSetArea(areaKey: string, areaLabel: string, cycle: InspectionCycleMonths): void {
    if (!canEdit) return
    setGeoAreaInspectionCycle(areaKey, cycle)
    setExpandedAreaKey(areaKey)
    toast(
      `已将「${areaLabel}」全部省份设为${cycle === 1 ? '每月巡检 1 次' : '每 2 个月巡检 1 次'}`,
      'success'
    )
  }

  function handleToggleProvince(province: string): void {
    if (!canEdit) return
    const current = getProvinceInspectionCycle(province, policy)
    const next: InspectionCycleMonths = current === 1 ? 2 : 1
    setProvinceInspectionCycle(province, next)
    toast(
      `已将「${shortProvinceName(province)}」设为${next === 1 ? '每月巡检 1 次' : '每 2 个月巡检 1 次'}`,
      'success'
    )
  }

  function handleUpdateOpeningDays(next: number): void {
    if (!canEdit) return
    const clamped = Math.max(1, Math.min(30, Math.round(next)))
    if (clamped === policy.openingDays) return
    setQuyuOpeningDays(clamped)
    toast(`已设定督导开业驻店天数为 ${clamped} 天`, 'success')
  }

  function handleUpdateLearningDays(next: number): void {
    if (!canEdit) return
    const clamped = Math.max(1, Math.min(30, Math.round(next)))
    if (clamped === policy.learningDays) return
    setStoreLearningDays(clamped)
    toast(`已设定门店学习天数为 ${clamped} 天`, 'success')
  }

  return (
    <section className="settings-card">
      <div className="settings-row-card" style={{ alignItems: 'flex-start' }}>
        <div className="settings-row-left">
          <span className="settings-icon-tile">
            <Ico name="store" size={18} />
          </span>
          <div className="settings-copy">
            <div className="settings-title-line">
              <h2>运营中心区域运营部 · 排班与巡检规则</h2>
              <Badge variant="default">开业驻店 {policy.openingDays} 天</Badge>
              <Badge variant="lavender">门店学习 {policy.learningDays} 天</Badge>
              <Badge variant="sky">每月 1 次 · {counts.monthly} 省</Badge>
              <Badge variant="mint">每 2 月 1 次 · {counts.bimonthly} 省</Badge>
            </div>
            <p>
              统一配置督导开业驻店天数与各省已开业门店巡检频次（支持大区批量设置与具体省份特例）。
            </p>
          </div>
        </div>
      </div>

      {/* 督导开业驻店天数设置 */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[12px] bg-[var(--neutral-1)] px-3.5 py-2.5">
        <div>
          <div className="text-[13px] font-semibold text-[var(--ink)]">
            督导开业驻店天数
          </div>
          <div className="text-[11.5px] text-[var(--ink-3)]">
            按门店在「全门店管理」设定的开业时间起算，分配督导后自动按此天数排入时间轴（默认 3 天）
          </div>
        </div>
        <div className="inline-flex items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--neutral-2)] px-2.5 py-1 text-[12.5px]">
          <button
            type="button"
            aria-label="减少开业天数"
            disabled={!canEdit || policy.openingDays <= 1}
            onClick={() => handleUpdateOpeningDays(policy.openingDays - 1)}
            className="grid h-6 w-6 place-items-center rounded-full bg-[var(--neutral-3)] text-[13px] font-semibold text-[var(--ink)] transition hover:bg-[var(--neutral-4)] disabled:opacity-40"
          >
            −
          </button>
          <input
            type="number"
            aria-label="督导开业天数"
            disabled={!canEdit}
            min={1}
            max={30}
            value={policy.openingDays}
            onChange={(e) => {
              const parsed = Number.parseInt(e.target.value, 10)
              if (Number.isFinite(parsed)) handleUpdateOpeningDays(parsed)
            }}
            className="w-10 bg-transparent text-center font-mono text-[13px] font-semibold text-[var(--ink)] outline-none disabled:opacity-70"
          />
          <button
            type="button"
            aria-label="增加开业天数"
            disabled={!canEdit || policy.openingDays >= 30}
            onClick={() => handleUpdateOpeningDays(policy.openingDays + 1)}
            className="grid h-6 w-6 place-items-center rounded-full bg-[var(--neutral-3)] text-[13px] font-semibold text-[var(--ink)] transition hover:bg-[var(--neutral-4)] disabled:opacity-40"
          >
            +
          </button>
          <span className="pr-1 text-[var(--ink-3)]">天</span>
        </div>
      </div>

      {/* 门店学习天数设置 */}
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3 rounded-[12px] bg-[var(--neutral-1)] px-3.5 py-2.5">
        <div>
          <div className="text-[13px] font-semibold text-[var(--ink)]">
            门店学习天数
          </div>
          <div className="text-[11.5px] text-[var(--ink-3)]">
            培训部新增或拖拽排期时的默认门店学习周期（默认 9 天）
          </div>
        </div>
        <div className="inline-flex items-center gap-1.5 rounded-full border border-[var(--line)] bg-[var(--neutral-2)] px-2.5 py-1 text-[12.5px]">
          <button
            type="button"
            aria-label="减少门店学习天数"
            disabled={!canEdit || policy.learningDays <= 1}
            onClick={() => handleUpdateLearningDays(policy.learningDays - 1)}
            className="grid h-6 w-6 place-items-center rounded-full bg-[var(--neutral-3)] text-[13px] font-semibold text-[var(--ink)] transition hover:bg-[var(--neutral-4)] disabled:opacity-40"
          >
            −
          </button>
          <input
            type="number"
            aria-label="门店学习天数"
            disabled={!canEdit}
            min={1}
            max={30}
            value={policy.learningDays}
            onChange={(e) => {
              const parsed = Number.parseInt(e.target.value, 10)
              if (Number.isFinite(parsed)) handleUpdateLearningDays(parsed)
            }}
            className="w-10 bg-transparent text-center font-mono text-[13px] font-semibold text-[var(--ink)] outline-none disabled:opacity-70"
          />
          <button
            type="button"
            aria-label="增加门店学习天数"
            disabled={!canEdit || policy.learningDays >= 30}
            onClick={() => handleUpdateLearningDays(policy.learningDays + 1)}
            className="grid h-6 w-6 place-items-center rounded-full bg-[var(--neutral-3)] text-[13px] font-semibold text-[var(--ink)] transition hover:bg-[var(--neutral-4)] disabled:opacity-40"
          >
            +
          </button>
          <span className="pr-1 text-[var(--ink-3)]">天</span>
        </div>
      </div>

      {/* 七大区快捷配置 */}
      <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {CHINA_GEO_AREAS.map((area) => {
          const cycles = area.provinces.map((p) => getProvinceInspectionCycle(p, policy))
          const monthlyCount = cycles.filter((c) => c === 1).length
          const bimonthlyCount = cycles.filter((c) => c === 2).length
          const isAllMonthly = bimonthlyCount === 0
          const isAllBimonthly = monthlyCount === 0
          const hasMixed = !isAllMonthly && !isAllBimonthly
          const isExpanded = activeArea.key === area.key

          return (
            <div
              key={area.key}
              className={`rounded-[12px] p-2.5 transition-colors ${
                isExpanded ? 'bg-[var(--neutral-3)]' : 'bg-[var(--neutral-1)]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setExpandedAreaKey(area.key)}
                  className="flex items-center gap-1.5 text-left"
                >
                  <span className="text-[13px] font-semibold text-[var(--ink)]">
                    {area.label}
                  </span>
                  {hasMixed ? (
                    <span className="rounded-md bg-[var(--min-amber-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--min-amber-ink)]">
                      含特例
                    </span>
                  ) : null}
                </button>

                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    disabled={!canEdit}
                    onClick={() => handleSetArea(area.key, area.label, 1)}
                    className={`rounded-[7px] border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                      isAllMonthly
                        ? 'border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-foreground)]'
                        : 'border-[var(--line)] bg-[var(--neutral-2)] text-[var(--ink-2)] hover:text-[var(--ink)]'
                    } disabled:cursor-not-allowed disabled:opacity-60`}
                  >
                    1月/次
                  </button>
                  <button
                    type="button"
                    disabled={!canEdit}
                    onClick={() => handleSetArea(area.key, area.label, 2)}
                    className={`rounded-[7px] border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                      isAllBimonthly
                        ? 'border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-foreground)]'
                        : 'border-[var(--line)] bg-[var(--neutral-2)] text-[var(--ink-2)] hover:text-[var(--ink)]'
                    } disabled:cursor-not-allowed disabled:opacity-60`}
                  >
                    2月/次
                  </button>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setExpandedAreaKey(area.key)}
                className="mt-1.5 flex w-full items-center justify-between text-[11px] text-[var(--ink-3)] hover:text-[var(--ink-2)]"
              >
                <span>
                  共 {area.provinces.length} 省（1月/次 {monthlyCount} · 2月/次 {bimonthlyCount}）
                </span>
                <span>{isExpanded ? '已展开 ▾' : '调整特例 ▸'}</span>
              </button>
            </div>
          )
        })}
      </div>

      {/* 展开的大区具体省份特例微调 */}
      <div className="mt-3 rounded-[12px] bg-[var(--neutral-3)] p-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[12px] font-semibold text-[var(--ink)]">
            {activeArea.label}具体省份特例设置
          </span>
          <span className="text-[11px] text-[var(--ink-3)]">
            {canEdit ? '点击单个省份在「每月 1 次」与「每 2 月 1 次」间切换' : '仅管理员或区域主管可调整'}
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {activeArea.provinces.map((prov) => {
            const cycle = getProvinceInspectionCycle(prov, policy)
            const isBimonthly = cycle === 2
            return (
              <button
                key={prov}
                type="button"
                disabled={!canEdit}
                onClick={() => handleToggleProvince(prov)}
                className={`inline-flex items-center gap-1.5 rounded-[8px] border px-2.5 py-1 text-[12px] font-medium transition-colors ${
                  isBimonthly
                    ? 'border-[var(--min-mint)]/40 bg-[var(--min-mint-soft)] text-[var(--min-mint-ink)]'
                    : 'border-[var(--line)] bg-[var(--neutral-2)] text-[var(--ink)] hover:border-[var(--primary)]/50'
                } disabled:cursor-not-allowed disabled:opacity-60`}
              >
                <span>{shortProvinceName(prov)}</span>
                <span className="text-[10.5px] opacity-80">
                  {isBimonthly ? '2月/次' : '1月/次'}
                </span>
              </button>
            )
          })}
        </div>
      </div>
    </section>
  )
}
