import { cn } from '@/lib/utils'

export type MilestoneIconName =
  | 'blueprint'
  | 'first-batch'
  | 'profile'
  | 'arrival'
  | 'shipping'
  | 'other'
  | 'food'
  | 'ads'
  | 'opening'

/* 客服看板专用饱满实心图标（24x24 视图，配合彩色圆角底块使用，语义一对一不重复） */
const MILESTONE_ICONS: Record<MilestoneIconName, string> = {
  /* 图纸已出：实心三角尺 + 绘图笔 */
  blueprint:
    '<path fill-rule="evenodd" clip-rule="evenodd" d="M3 5.2a1.2 1.2 0 0 1 2.05-.85l14.6 14.6A1.2 1.2 0 0 1 18.8 21H4.5A1.5 1.5 0 0 1 3 19.5V5.2Zm3.5 5.8v6.5H13L6.5 11Z"/><path d="M13.3 3.3a1.5 1.5 0 0 1 2.12 0l5.28 5.28a1.5 1.5 0 0 1 0 2.12l-1.3 1.3-7.4-7.4 1.3-1.3Z"/>',

  /* 首批已做：实心订货袋 + 镂空完成对勾 */
  'first-batch':
    '<path d="M9 8V7a3 3 0 0 1 6 0v1h1.9V7a4.9 4.9 0 0 0-9.8 0v1H9Z"/><path fill-rule="evenodd" clip-rule="evenodd" d="M4.8 8h14.4a1.6 1.6 0 0 1 1.58 1.36l1.12 9.8A2.4 2.4 0 0 1 19.52 22H4.48a2.4 2.4 0 0 1-2.38-2.84l1.12-9.8A1.6 1.6 0 0 1 4.8 8Zm11.4 4.3a1 1 0 0 0-1.42 0l-3.84 3.85-1.59-1.6a1 1 0 1 0-1.42 1.42l2.3 2.3a1 1 0 0 0 1.42 0l4.55-4.55a1 1 0 0 0 0-1.42Z"/>',

  /* 建档资料：实心档案文件夹 + 资料条纹 */
  profile:
    '<path fill-rule="evenodd" clip-rule="evenodd" d="M3 5.5A2.5 2.5 0 0 1 5.5 3h3.9a2 2 0 0 1 1.5.68l1.2 1.32h6.4A2.5 2.5 0 0 1 21 7.5v11A2.5 2.5 0 0 1 18.5 21h-13A2.5 2.5 0 0 1 3 18.5v-13Zm5.4 4.8a.9.9 0 1 0 0 1.8h7.2a.9.9 0 1 0 0-1.8H8.4Zm0 3.8a.9.9 0 1 0 0 1.8h4.6a.9.9 0 1 0 0-1.8H8.4Z"/>',

  /* 到货时间给到：实心日历 + 时钟表盘 */
  arrival:
    '<path d="M7.5 2a1.1 1.1 0 0 1 1.1 1.1V4.8H6.4V3.1A1.1 1.1 0 0 1 7.5 2Zm9 0a1.1 1.1 0 0 1 1.1 1.1V4.8h-2.2V3.1A1.1 1.1 0 0 1 16.5 2Z"/><path d="M5 4.5h14a2.2 2.2 0 0 1 2.2 2.2v2H2.8v-2A2.2 2.2 0 0 1 5 4.5Z"/><path fill-rule="evenodd" clip-rule="evenodd" d="M2.8 10.2h18.4v8.8a2.2 2.2 0 0 1-2.2 2.2H5a2.2 2.2 0 0 1-2.2-2.2v-8.8Zm9.2 1.3a4.2 4.2 0 1 0 0 8.4 4.2 4.2 0 0 0 0-8.4Z"/><path d="M12 13a.85.85 0 0 1 .85.85v1.45l1.3.85a.85.85 0 1 1-.92 1.43l-1.7-1.1a.85.85 0 0 1-.38-.71v-1.92A.85.85 0 0 1 12 13Z"/>',

  /* 物料均已发出：实心物流货车 */
  shipping:
    '<path d="M2 6.4A1.6 1.6 0 0 1 3.6 4.8h9.8A1.6 1.6 0 0 1 15 6.4v8.2H3.4A1.4 1.4 0 0 1 2 13.2V6.4Z"/><path fill-rule="evenodd" clip-rule="evenodd" d="M16.2 7.6h2.4a1.6 1.6 0 0 1 1.36.75l1.75 2.65a1.6 1.6 0 0 1 .25.86v1.34a1.4 1.4 0 0 1-1.4 1.4h-4.36V7.6Zm1.4 1.5v2.3h2.5l-1.1-2.3h-1.4Z"/><path fill-rule="evenodd" clip-rule="evenodd" d="M7.2 15.6a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Zm0 1.6a.9.9 0 1 0 0 1.8.9.9 0 0 0 0-1.8Z"/><path fill-rule="evenodd" clip-rule="evenodd" d="M17.6 15.6a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Zm0 1.6a.9.9 0 1 0 0 1.8.9.9 0 0 0 0-1.8Z"/>',

  /* 其他物料分支：实心立体包裹箱（三面分缝，饱满厚实） */
  other:
    '<path d="M12 2.4 3.4 7.1 12 11.8l8.6-4.7L12 2.4Z"/><path d="M2.7 8.4v8.1a1.5 1.5 0 0 0 .78 1.32l7.82 4.28v-9.1L2.7 8.4Z"/><path d="M21.3 8.4l-8.6 4.6v9.1l7.82-4.28a1.5 1.5 0 0 0 .78-1.32V8.4Z"/>',

  /* 食材分支：实心热气餐碗 */
  food:
    '<path d="M8.2 4.5a1 1 0 0 1 1 1v2.6a1 1 0 1 1-2 0V5.5a1 1 0 0 1 1-1Zm3.8-1.5a1 1 0 0 1 1 1v4.2a1 1 0 1 1-2 0V4a1 1 0 0 1 1-1Zm3.8 1.5a1 1 0 0 1 1 1v2.6a1 1 0 1 1-2 0V5.5a1 1 0 0 1 1-1Z"/><path d="M3 11.5h18a.8.8 0 0 1 .8.8c0 4.5-3.3 7.8-7.8 8.3v.6a.8.8 0 0 1-.8.8h-2.4a.8.8 0 0 1-.8-.8v-.6c-4.5-.5-7.8-3.8-7.8-8.3a.8.8 0 0 1 .8-.8Z"/>',

  /* 广告物料已发：实心宣传大喇叭 + 音波 */
  ads:
    '<path d="M17.2 4.2a1.1 1.1 0 0 1 1.6.98v13.64a1.1 1.1 0 0 1-1.6.98L9.5 16H5.2A2.2 2.2 0 0 1 3 13.8v-3.6A2.2 2.2 0 0 1 5.2 8h4.3l7.7-3.8Z"/><path d="M6.2 16.8h2.6l1.1 3.7a1.1 1.1 0 0 1-1.05 1.4H7.7a1.1 1.1 0 0 1-1.05-.78l-.45-4.32Z"/><path d="M20.4 9.2a1 1 0 0 1 1.4.2 5.2 5.2 0 0 1 0 5.2 1 1 0 1 1-1.6-1.2 3.2 3.2 0 0 0 0-2.8 1 1 0 0 1 .2-1.4Z"/>',

  /* 是否开业：实心遮阳篷门头小店 */
  opening:
    '<path d="M4.5 3.5h15a1.5 1.5 0 0 1 1.4.96l1.1 2.84v1a2.5 2.5 0 0 1-5 0 2.5 2.5 0 0 1-5 0 2.5 2.5 0 0 1-5 0 2.5 2.5 0 0 1-5 0v-1l1.1-2.84a1.5 1.5 0 0 1 1.4-.96Z"/><path d="M4 11.4h16v8.1a1.5 1.5 0 0 1-1.5 1.5h-4.2v-5a1.2 1.2 0 0 0-1.2-1.2h-2.2a1.2 1.2 0 0 0-1.2 1.2v5H5.5A1.5 1.5 0 0 1 4 19.5v-8.1Z"/>'
}

export interface KefuMilestoneIconProps {
  name: MilestoneIconName
  size?: number | string
  className?: string
}

export function KefuMilestoneIcon({ name, size = 15, className }: KefuMilestoneIconProps) {
  return (
    <svg
      className={cn('shrink-0', className)}
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="currentColor"
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: MILESTONE_ICONS[name] }}
    />
  )
}
