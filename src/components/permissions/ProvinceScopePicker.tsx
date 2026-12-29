import { useMemo, useState } from 'react'
import Ico from '@/components/Ico'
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
  const [activeAreaKey, setActiveAreaKey] = useState<string>(CHINA_GEO_AREAS[0]?.key ?? 'huadong')

  const selectedSet = useMemo(
    () => new Set(value.map(normalizeProvinceName).filter(Boolean)),
    [value]
  )

  const orderedSelected = useMemo(() => {
    const list: string[] = []
    const added = new Set<string>()
    for (const area of CHINA_GEO_AREAS) {
      for (const p of area.provinces) {
        if (selectedSet.has(p) && !added.has(p)) {
          added.add(p)
          list.push(p)
        }
      }
    }
    for (const p of selectedSet) {
      if (!added.has(p)) {
        added.add(p)
        list.push(p)
      }
    }
    return list
  }, [selectedSet])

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
    CHINA_GEO_AREAS.find((a) => a.key === activeAreaKey) ?? CHINA_GEO_AREAS[0]
  const activeAllSelected = activeArea.provinces.every((p) => selectedSet.has(p))

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12px] font-medium text-[var(--ink-2)]">{label}</span>
        <div className="flex items-center gap-2.5 text-[11.5px]">
          <span className="text-[var(--ink-3)]">
            {selectedSet.size > 0 ? `已选 ${selectedSet.size} 省` : '暂未选择'}
          </span>
          {selectedSet.size > 0 ? (
            <button
              type="button"
              onClick={() => onChange([])}
              className="cursor-pointer font-medium text-[var(--primary)] hover:underline"
            >
              清空
            </button>
          ) : null}
        </div>
      </div>

      {/* 全局已选省份一览，点击任意标签即可取消 */}
      {orderedSelected.length > 0 ? (
        <div className="flex flex-wrap gap-1.5 rounded-[10px] bg-[var(--neutral-2)] p-2 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          {orderedSelected.map((prov) => (
            <button
              key={prov}
              type="button"
              onClick={() => toggleProvince(prov)}
              title={`点击取消选择${prov}`}
              className="inline-flex cursor-pointer items-center gap-1 rounded-[7px] bg-[var(--min-blue-soft)] px-2 py-0.5 text-[11.5px] font-medium text-[var(--min-blue-ink)] transition active:scale-[0.985] hover:opacity-85"
            >
              <span>{shortProvinceName(prov)}</span>
              <span className="text-[12px] leading-none opacity-65" aria-hidden="true">
                ×
              </span>
            </button>
          ))}
        </div>
      ) : null}

      {/* 大区切换 Tab + 当前大区省份网格（点大区仅切换视图，不误触全选） */}
      <div className="rounded-[12px] bg-[var(--neutral-3)] p-2.5">
        <div className="flex flex-wrap gap-1">
          {CHINA_GEO_AREAS.map((area) => {
            const hitCount = area.provinces.filter((p) => selectedSet.has(p)).length
            const isAll = hitCount === area.provinces.length
            const isActive = activeArea.key === area.key

            return (
              <button
                key={area.key}
                type="button"
                onClick={() => setActiveAreaKey(area.key)}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-[8px] px-2.5 py-1.5 text-[12px] font-medium transition active:scale-[0.985] ${
                  isActive
                    ? 'bg-[var(--neutral-2)] text-[var(--ink)] shadow-[0_1px_3px_rgba(0,0,0,0.06)]'
                    : 'text-[var(--ink-2)] hover:bg-[var(--neutral-2)]/55 hover:text-[var(--ink)]'
                }`}
              >
                <span>{area.label}</span>
                {hitCount > 0 ? (
                  <span
                    className={`rounded-md px-1.5 py-[1px] text-[10.5px] font-semibold tabular-nums ${
                      isAll
                        ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                        : 'bg-[var(--min-blue-soft)] text-[var(--min-blue-ink)]'
                    }`}
                  >
                    {hitCount}/{area.provinces.length}
                  </span>
                ) : null}
              </button>
            )
          })}
        </div>

        <div className="mt-2.5 border-t border-[var(--line-soft)] pt-2.5">
          <div className="mb-2 flex items-center justify-between text-[11.5px]">
            <span className="font-medium text-[var(--ink-2)]">{activeArea.label}</span>
            <button
              type="button"
              onClick={() => toggleGeoArea(activeArea.provinces)}
              className="cursor-pointer font-medium text-[var(--primary)] hover:underline"
            >
              {activeAllSelected ? '取消全选' : '全选本区'}
            </button>
          </div>

          <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
            {activeArea.provinces.map((prov) => {
              const checked = selectedSet.has(prov)
              return (
                <button
                  key={prov}
                  type="button"
                  aria-pressed={checked}
                  onClick={() => toggleProvince(prov)}
                  className={`flex cursor-pointer items-center justify-center gap-1 rounded-[8px] px-2.5 py-1.5 text-[12px] font-medium transition active:scale-[0.985] ${
                    checked
                      ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                      : 'bg-[var(--neutral-2)] text-[var(--ink-2)] hover:text-[var(--ink)]'
                  }`}
                >
                  {checked ? <Ico name="check" size={12} className="shrink-0" /> : null}
                  <span className="truncate">{shortProvinceName(prov)}</span>
                </button>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}
