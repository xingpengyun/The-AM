import { CollectorThemeLayer, type CollectorThemeId } from '@/components/CollectorThemeLayer'

export interface SkinThemeMotifProps {
  skinId: string
  variant?: 'banner' | 'screen'
  layer?: 'bg' | 'fg' | 'both'
  contained?: boolean
}

const SKIN_TO_COLLECTOR_THEME: Record<string, CollectorThemeId> = {
  'skin-10': 'lv-1',
  'skin-9': 'lv-2',
  'skin-8': 'lv-3',
  'skin-7': 'lv-4',
  'skin-6': 'lv-5',
  'skin-5': 'lv-6',
  'skin-4': 'lv-7',
  'skin-3': 'lv-8',
  'skin-2': 'lv-9',
  'skin-1': 'lv-10'
}

export function SkinThemeMotif({
  skinId,
  variant = 'banner',
  layer = 'both',
  contained = true
}: SkinThemeMotifProps) {
  const collectorTheme = SKIN_TO_COLLECTOR_THEME[skinId]
  if (!collectorTheme) return null
  return (
    <CollectorThemeLayer
      theme={collectorTheme}
      variant={variant}
      layer={layer}
      contained={contained}
    />
  )
}
