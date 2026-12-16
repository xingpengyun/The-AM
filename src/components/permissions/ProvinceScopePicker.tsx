import { useMemo, useState } from 'react'
import {
  CHINA_GEO_AREAS,
  normalizeProvinceName,
  shortProvinceName
} from '@/data/china-regions'

interface ProvinceScopePickerProps {
  value: string[]
  onChange: (next: string[]) => void
  label?: string
}

export function formatProvinceScopeSummary(provinces?: string[]): string {
  if (!provinces || provinces.length === 0) return ''
  const set = new Set(provinces.map(normalizeProvinceName))
  const parts: string[] = []
  const covered = new Set<string>()

  for (const area of CHINA_GEO_AREAS) {
    if (area.provinces.every((p) => set.has(p))) {
      parts.push(area.label)
      area.provinces.forEach((p) => covered.add(p))
    }
  }
  for (const p of set) {
    if (!covered.has(p)) {
      parts.push(shortProvinceName(p))
    }
  }
  return parts.join('、')
}

export function ProvinceScopePicker({
  value,
  onChange,
  label = '负责区域 / 省份'
}: ProvinceScopePickerProps) {
  const [expandedAreaKey, setExpandedAreaKey] = useState<string>('huanan')

  const selectedSet = useMemo(
    () => new Set(value.map(normalizeProvinceName).filter(Boolean)),
    [value]
  )

  function toggleGeoArea(areaProvinces: string[]): void {
    const allSelected = areaProvinces.every((p) => selectedSet.has(p))
    const next = new Set(selectedSet)
    if (allSelected) {
      areaProvinces.forEach((p) => next.delete(p))
    } else {
      areaProvinces.forEach((p) => next.add(p))
    }
    onChange(Array.from(next))
  }

  function toggleProvince(province: string): void {
    const next = new Set(selectedSet)
    if (next.has(province)) {
      next.delete(province)
    } else {
      next.add(province)
    }
    onChange(Array.from(next))
  }

  const activeArea =
    CHINA_GEO_AREAS.find((a) => a.key === expandedAreaKey) ?? CHINA_GEO_AREAS[0]

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12px] font-medium text-[var(--ink-2)]">{label}</span>
        <div className="flex items-center gap-2 text-[11px]">
          <span className="text-[var(--ink-3)]">已选 {selectedSet.size} 省</span>
          {selectedSet.size > 0 ? (
            <button
              type="button"
              onClick={() => onChange([])}
              className="font-medium text-[var(--primary)] hover:underline"
            >
              清空
            </button>
          ) : null}
        </div>
      </div>

      {/* 按七大区一键全选 / 取消，右键或点右侧小箭头切换展开具体省份 */}
      <div className="flex flex-wrap gap-1.5">
        {CHINA_GEO_AREAS.map((area) => {
          const hitCount = area.provinces.filter((p) => selectedSet.has(p)).length
          const isAll = hitCount === area.provinces.length
          const isPartial = hitCount > 0 && !isAll
          const isExpanded = activeArea.key === area.key

          return (
            <div
              key={area.key}
              className={`inline-flex items-center overflow-hidden rounded-[8px] border text-[12px] transition-colors ${
                isAll
                  ? 'border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-foreground)]'
                  : isPartial
                    ? 'border-[var(--primary)]/40 bg-[var(--min-blue-soft)] text-[var(--min-blue-ink)]'
                    : isExpanded
                      ? 'border-[var(--line-strong)] bg-[var(--neutral-3)] text-[var(--ink)]'
                      : 'border-[var(--line)] bg-[var(--neutral-2)] text-[var(--ink-2)] hover:text-[var(--ink)]'
              }`}
            >
              <button
                type="button"
                title={`点击${isAll ? '取消' : '全选'}${area.label}全部省份`}
                onClick={() => {
                  setExpandedAreaKey(area.key)
                  toggleGeoArea(area.provinces)
                }}
                className="px-2.5 py-1 font-medium"
              >
                {area.label}
                {isPartial ? ` (${hitCount}/${area.provinces.length})` : ''}
              </button>
              <button
                type="button"
                title={`查看/微调${area.label}具体省份`}
                onClick={() => setExpandedAreaKey(area.key)}
                className={`border-l px-1.5 py-1 text-[10px] opacity-75 hover:opacity-100 ${
                  isAll ? 'border-white/25' : 'border-[var(--line)]'
                }`}
              >
                {isExpanded ? '▾' : '▸'}
              </button>
            </div>
          )
        })}
      </div>

      {/* 当前展开大区的具体省份多选 */}
      <div className="rounded-[10px] bg-[var(--neutral-3)] p-2.5">
        <div className="mb-1.5 flex items-center justify-between text-[11px] text-[var(--ink-3)]">
          <span>{activeArea.label}具体省份（可单独勾选）</span>
          <button
            type="button"
            onClick={() => toggleGeoArea(activeArea.provinces)}
            className="font-medium text-[var(--primary)] hover:underline"
          >
            {activeArea.provinces.every((p) => selectedSet.has(p))
              ? `取消全选${activeArea.label}`
              : `全选${activeArea.label}`}
          </button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {activeArea.provinces.map((prov) => {
            const checked = selectedSet.has(prov)
            return (
              <button
                key={prov}
                type="button"
                onClick={() => toggleProvince(prov)}
                className={`rounded-[7px] border px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
                  checked
                    ? 'border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-foreground)]'
                    : 'border-[var(--line)] bg-[var(--neutral-2)] text-[var(--ink-2)] hover:text-[var(--ink)]'
                }`}
              >
                {shortProvinceName(prov)}
              </button>
            )
          })}
        </div>
      </div>

      {selectedSet.size > 0 ? (
        <p className="text-[11px] leading-relaxed text-[var(--ink-3)]">
          已覆盖：{formatProvinceScopeSummary(Array.from(selectedSet))}
        </p>
      ) : null}
    </div>
  )
}
