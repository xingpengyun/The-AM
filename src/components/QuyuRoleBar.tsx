import { motion } from 'motion/react'
import Ico from '@/components/Ico'
import { SPRING_PILL } from '@/lib/motion'
import type { QuyuAccessContext, QuyuPerspective } from '@/lib/quyu-access'
import './QuyuRoleBar.css'

export interface QuyuRoleBarProps {
  access: QuyuAccessContext
  perspective: QuyuPerspective
  onPerspectiveChange: (next: QuyuPerspective) => void
  selectedManagerName: string
  onSelectManagerName: (name: string) => void
  selectedSupervisorLaneId: string
  onSelectSupervisorLaneId: (laneId: string) => void
  managerFilterLaneId: string
  onManagerFilterLaneIdChange: (laneId: string) => void
  allLanesForPicker: Array<{ id: string; name: string; managerName?: string }>
  scheduledStoreCount: number
}

const HIERARCHY_STEPS = [
  { key: 'gm', label: '部门管理员' },
  { key: 'regional_manager', label: '区域管理员' },
  { key: 'supervisor', label: '部门成员' }
] as const

export function QuyuRoleBar({
  access,
  perspective,
  onPerspectiveChange,
  selectedManagerName,
  onSelectManagerName,
  selectedSupervisorLaneId,
  onSelectSupervisorLaneId,
  managerFilterLaneId,
  onManagerFilterLaneIdChange,
  allLanesForPicker,
  scheduledStoreCount
}: QuyuRoleBarProps) {
  const totalStores = access.visiblePreparingStores.length
  const pendingCount = Math.max(0, totalStores - scheduledStoreCount)

  return (
    <div className="quyu-role-bar" role="region" aria-label="区域运营三级权限控制栏">
      <div className="quyu-role-left">
        <div className="quyu-tier-chain" aria-label="运营部三级权限层级">
          {HIERARCHY_STEPS.map((step, idx) => {
            const isCurrent = access.effectiveRole === step.key
            const isActual = access.actualRole === step.key
            return (
              <span key={step.key} className="quyu-tier-item">
                {idx > 0 ? (
                  <span className="quyu-tier-sep" aria-hidden="true">
                    &gt;
                  </span>
                ) : null}
                <span
                  className={`quyu-tier-pill${isCurrent ? ' is-active' : ''}${
                    isActual && !isCurrent ? ' is-origin' : ''
                  }`}
                >
                  {step.label}
                </span>
              </span>
            )
          })}
        </div>

        <div className="quyu-role-summary">
          <span className="quyu-role-badge">
            <Ico name={access.readOnly ? 'lock' : 'shield'} size={12} />
            <span>{access.activeLabel}</span>
          </span>
          <span className="quyu-role-desc" title={access.scopeDescription}>
            {access.scopeDescription}
          </span>
        </div>
      </div>

      <div className="quyu-role-right">
        <div className="quyu-role-metrics" aria-label="当前可见范围统计">
          <span className="quyu-metric-chip">
            门店 <b>{totalStores}</b>
          </span>
          <span className="quyu-metric-chip is-mint">
            已排 <b>{scheduledStoreCount}</b>
          </span>
          {!access.readOnly ? (
            <span className="quyu-metric-chip is-amber">
              待排 <b>{pendingCount}</b>
            </span>
          ) : null}
          <span className="quyu-metric-chip">
            成员 <b>{access.visibleLanes.length}</b>
          </span>
        </div>

        {/* 部门管理员专属：三级视角切换与具体人员筛选 */}
        {access.canSwitchPerspective ? (
          <div className="quyu-gm-controls">
            <div className="quyu-seg-switch" role="tablist" aria-label="部门管理员视角切换">
              {(
                [
                  { id: 'gm_all', label: '全部权限' },
                  { id: 'manager', label: '区域管理员' },
                  { id: 'supervisor', label: '部门成员' }
                ] as const
              ).map((tab) => {
                const active = perspective === tab.id
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    className={`quyu-seg-btn${active ? ' is-active' : ''}`}
                    onClick={() => onPerspectiveChange(tab.id)}
                  >
                    {active ? (
                      <motion.span
                        layoutId="quyu-role-perspective-pill"
                        className="quyu-seg-pill"
                        transition={SPRING_PILL}
                        aria-hidden="true"
                      />
                    ) : null}
                    <span className="quyu-seg-label">{tab.label}</span>
                  </button>
                )
              })}
            </div>

            {perspective === 'manager' && access.managerOptions.length > 0 ? (
              <select
                aria-label="选择要查看的区域管理员"
                className="quyu-role-select"
                value={selectedManagerName || access.managerOptions[0] || ''}
                onChange={(e) => onSelectManagerName(e.target.value)}
              >
                {access.managerOptions.map((name) => (
                  <option key={name} value={name}>
                    区域管理员 · {name}
                  </option>
                ))}
              </select>
            ) : null}

            {perspective === 'supervisor' && allLanesForPicker.length > 0 ? (
              <select
                aria-label="选择要查看的部门成员"
                className="quyu-role-select"
                value={selectedSupervisorLaneId || allLanesForPicker[0]?.id || ''}
                onChange={(e) => onSelectSupervisorLaneId(e.target.value)}
              >
                {allLanesForPicker.map((lane) => (
                  <option key={lane.id} value={lane.id}>
                    部门成员 · {lane.name}
                    {lane.managerName ? `（${lane.managerName}组）` : ''}
                  </option>
                ))}
              </select>
            ) : null}
          </div>
        ) : null}

        {/* 区域管理员专属：快速按自己名下成员筛选 */}
        {!access.canSwitchPerspective &&
        access.effectiveRole === 'regional_manager' &&
        access.supervisorLanes.length > 0 ? (
          <div className="quyu-sup-filter" role="group" aria-label="筛选下属部门成员">
            <button
              type="button"
              className={`quyu-sup-chip${managerFilterLaneId === '' ? ' is-active' : ''}`}
              onClick={() => onManagerFilterLaneIdChange('')}
            >
              全部成员
            </button>
            {access.supervisorLanes.map((lane) => (
              <button
                key={lane.id}
                type="button"
                className={`quyu-sup-chip${managerFilterLaneId === lane.id ? ' is-active' : ''}`}
                onClick={() =>
                  onManagerFilterLaneIdChange(managerFilterLaneId === lane.id ? '' : lane.id)
                }
              >
                {lane.name}
              </button>
            ))}
          </div>
        ) : null}

        {/* 区域督导只读标识 */}
        {access.effectiveRole === 'supervisor' ? (
          <span className="quyu-readonly-tag">
            <Ico name="lock" size={11} />
            <span>我的排期 · 只读</span>
          </span>
        ) : null}
      </div>
    </div>
  )
}
