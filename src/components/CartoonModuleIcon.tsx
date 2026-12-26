export type CartoonIconKind =
  | 'zhaoshang'
  | 'yingjian'
  | 'shichang'
  | 'kefu'
  | 'peixun'
  | 'sysops'
  | 'quyu'
  | 'online'
  | 'compliance'
  | 'stores'
  | 'inspection'
  | 'training'
  | 'academy'
  | 'patrol-opening'
  | 'patrol-offline'
  | 'patrol-online'
  | 'patrol-rules'

interface CartoonModuleIconProps {
  kind: CartoonIconKind
  size?: number
  className?: string
}

const STROKE = '#1E293B'

export default function CartoonModuleIcon({
  kind,
  size = 34,
  className
}: CartoonModuleIconProps) {
  switch (kind) {
    /* 招商：握手合作 + 金色星芒 */
    case 'zhaoshang':
      return (
        <svg viewBox="0 0 40 40" width={size} height={size} className={className} aria-hidden="true">
          <path d="M5 16l6-5 6 4-4 8-8-3z" fill="#38BDF8" stroke={STROKE} strokeWidth="2" strokeLinejoin="round" />
          <path d="M35 16l-6-5-6 4 4 8 8-3z" fill="#818CF8" stroke={STROKE} strokeWidth="2" strokeLinejoin="round" />
          <path d="M13 18l5-4c2-1.2 4.5-1 6.2.5L29 19l-7 8.5c-1.4 1.6-3.8 1.8-5.4.4L11 23l2-5z" fill="#FDE68A" stroke={STROKE} strokeWidth="2" strokeLinejoin="round" />
          <path d="M17 24l2.5 2M20 21.5l2.5 2" stroke={STROKE} strokeWidth="2" strokeLinecap="round" />
          <path d="M20 6v3M14 8l1.5 2M26 8l-1.5 2" stroke="#F59E0B" strokeWidth="2" strokeLinecap="round" />
        </svg>
      )

    /* 营建：交叉扳手与工程锤（呼应参考图工具风） */
    case 'yingjian':
      return (
        <svg viewBox="0 0 40 40" width={size} height={size} className={className} aria-hidden="true">
          <path d="M11 29l15-15a5 5 0 0 1 6.5-6.5l-3.2 3.2 2 2 3.2-3.2A5 5 0 0 1 28 16L13 31a2.1 2.1 0 0 1-3-3z" fill="#CBD5E1" stroke={STROKE} strokeWidth="2" strokeLinejoin="round" />
          <path d="M26 29L13 16" stroke={STROKE} strokeWidth="4.5" strokeLinecap="round" />
          <path d="M26 29L13 16" stroke="#FBBF24" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M9 12l4-4 6 3-3 3-4-1-3-1z" fill="#60A5FA" stroke={STROKE} strokeWidth="2" strokeLinejoin="round" />
          <circle cx="29" cy="29" r="2.2" fill="#F59E0B" />
        </svg>
      )

    /* 市场：珊瑚红活力大喇叭 */
    case 'shichang':
      return (
        <svg viewBox="0 0 40 40" width={size} height={size} className={className} aria-hidden="true">
          <path d="M11 23l3 8h4.5l-2.5-8" fill="#FBBF24" stroke={STROKE} strokeWidth="2" strokeLinejoin="round" />
          <path d="M8 17h6l14-6v18l-14-6H8a2 2 0 0 1-2-2v-2a2 2 0 0 1 2-2z" fill="#FB7185" stroke={STROKE} strokeWidth="2" strokeLinejoin="round" />
          <rect x="7" y="17" width="6" height="6" rx="1.5" fill="#FDE68A" stroke={STROKE} strokeWidth="2" />
          <path d="M31 15l3-2M32 20h3.5M31 25l3 2" stroke="#F59E0B" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      )

    /* 客服：薄荷绿卡通耳麦 */
    case 'kefu':
      return (
        <svg viewBox="0 0 40 40" width={size} height={size} className={className} aria-hidden="true">
          <path d="M10 21v-2a10 10 0 0 1 20 0v2" fill="none" stroke={STROKE} strokeWidth="3" strokeLinecap="round" />
          <rect x="6" y="19" width="6" height="10" rx="3" fill="#34D399" stroke={STROKE} strokeWidth="2" />
          <rect x="28" y="19" width="6" height="10" rx="3" fill="#34D399" stroke={STROKE} strokeWidth="2" />
          <path d="M31 29c0 3-3 4.5-7 4.5h-2" fill="none" stroke={STROKE} strokeWidth="2" strokeLinecap="round" />
          <rect x="17" y="31.5" width="5" height="3.5" rx="1.75" fill="#FBBF24" stroke={STROKE} strokeWidth="1.8" />
          <circle cx="20" cy="18" r="5" fill="#ECFDF5" stroke={STROKE} strokeWidth="1.8" />
          <path d="M18 19c.6.8 1.3 1.2 2 1.2s1.4-.4 2-1.2" fill="none" stroke={STROKE} strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      )

    /* 培训：学士帽 + 金穗 */
    case 'peixun':
      return (
        <svg viewBox="0 0 40 40" width={size} height={size} className={className} aria-hidden="true">
          <path d="M11 20v7c0 2.8 4 4.5 9 4.5s9-1.7 9-4.5v-7" fill="#60A5FA" stroke={STROKE} strokeWidth="2" strokeLinejoin="round" />
          <path d="M20 9l15 7-15 7-15-7 15-7z" fill="#818CF8" stroke={STROKE} strokeWidth="2" strokeLinejoin="round" />
          <path d="M32 18v8" stroke="#F59E0B" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="32" cy="27.5" r="2.2" fill="#FBBF24" stroke={STROKE} strokeWidth="1.6" />
        </svg>
      )

    /* 运维：参考图同款呆萌小机器人 */
    case 'sysops':
      return (
        <svg viewBox="0 0 40 40" width={size} height={size} className={className} aria-hidden="true">
          <path d="M20 6v4" stroke={STROKE} strokeWidth="2" strokeLinecap="round" />
          <circle cx="20" cy="5.5" r="2" fill="#F43F5E" stroke={STROKE} strokeWidth="1.6" />
          <rect x="9" y="10" width="22" height="16" rx="4" fill="#94A3B8" stroke={STROKE} strokeWidth="2" />
          <rect x="12.5" y="13.5" width="15" height="9" rx="2" fill="#FBBF24" stroke={STROKE} strokeWidth="1.8" />
          <circle cx="16.5" cy="18" r="1.4" fill={STROKE} />
          <circle cx="23.5" cy="18" r="1.4" fill={STROKE} />
          <rect x="12" y="26" width="16" height="8" rx="2.5" fill="#64748B" stroke={STROKE} strokeWidth="2" />
          <circle cx="20" cy="30" r="2" fill="#38BDF8" stroke={STROKE} strokeWidth="1.5" />
        </svg>
      )

    /* 区域：折叠地图 + 定位钉 */
    case 'quyu':
      return (
        <svg viewBox="0 0 40 40" width={size} height={size} className={className} aria-hidden="true">
          <path d="M6 12l9-3 10 3 9-3v20l-9 3-10-3-9 3V12z" fill="#6EE7B7" stroke={STROKE} strokeWidth="2" strokeLinejoin="round" />
          <path d="M15 9v20M25 12v20" stroke={STROKE} strokeWidth="1.8" />
          <path d="M21 10a5 5 0 0 1 5 5c0 3.8-5 9-5 9s-5-5.2-5-9a5 5 0 0 1 5-5z" fill="#FB7185" stroke={STROKE} strokeWidth="2" strokeLinejoin="round" />
          <circle cx="21" cy="15" r="1.8" fill="#FFFFFF" />
        </svg>
      )

    /* 云线：卡通云朵 + 跃升折线 */
    case 'online':
      return (
        <svg viewBox="0 0 40 40" width={size} height={size} className={className} aria-hidden="true">
          <path d="M12 29h17a6 6 0 0 0 1-11.9A8.5 8.5 0 0 0 13.5 15 6.5 6.5 0 0 0 12 29z" fill="#7DD3FC" stroke={STROKE} strokeWidth="2" strokeLinejoin="round" />
          <path d="M12 24l5-4.5 4 3 6.5-6.5" fill="none" stroke="#F43F5E" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M24 16h3.5v3.5" fill="none" stroke="#F43F5E" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )

    /* 合规：翠绿金边安全盾牌 */
    case 'compliance':
      return (
        <svg viewBox="0 0 40 40" width={size} height={size} className={className} aria-hidden="true">
          <path d="M20 6l12 4.5v8.5c0 7.5-5 12.8-12 15-7-2.2-12-7.5-12-15v-8.5L20 6z" fill="#34D399" stroke={STROKE} strokeWidth="2" strokeLinejoin="round" />
          <path d="M20 9.5l8.5 3.2v6.3c0 5.5-3.5 9.5-8.5 11.2-5-1.7-8.5-5.7-8.5-11.2v-6.3L20 9.5z" fill="#A7F3D0" />
          <path d="M15.5 20l3 3 6-6.5" fill="none" stroke={STROKE} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )

    /* 全门店：条纹雨棚甜品小店 */
    case 'stores':
      return (
        <svg viewBox="0 0 40 40" width={size} height={size} className={className} aria-hidden="true">
          <rect x="8" y="16" width="24" height="17" rx="2" fill="#FEF3C7" stroke={STROKE} strokeWidth="2" />
          <path d="M6 16l2.5-7h23L34 16a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-4 0z" fill="#FB7185" stroke={STROKE} strokeWidth="2" strokeLinejoin="round" />
          <rect x="16" y="23" width="8" height="10" rx="1.5" fill="#60A5FA" stroke={STROKE} strokeWidth="2" />
        </svg>
      )

    /* 督导巡店：巡检夹板 + 勾选 */
    case 'inspection':
      return (
        <svg viewBox="0 0 40 40" width={size} height={size} className={className} aria-hidden="true">
          <rect x="9" y="8" width="22" height="26" rx="3.5" fill="#BAE6FD" stroke={STROKE} strokeWidth="2" />
          <rect x="15" y="5" width="10" height="5" rx="2" fill="#FBBF24" stroke={STROKE} strokeWidth="2" />
          <path d="M14 19l3 3 6-6" fill="none" stroke="#059669" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M14 27h11" stroke={STROKE} strokeWidth="2" strokeLinecap="round" />
        </svg>
      )

    /* 加盟商管理：翻开的手账书本 */
    case 'training':
      return (
        <svg viewBox="0 0 40 40" width={size} height={size} className={className} aria-hidden="true">
          <path d="M7 10c4-1.5 9-1 13 2 4-3 9-3.5 13-2v19c-4-1.5-9-1-13 2-4-3-9-3.5-13-2V10z" fill="#DDD6FE" stroke={STROKE} strokeWidth="2" strokeLinejoin="round" />
          <path d="M20 12v19" stroke={STROKE} strokeWidth="2" />
          <path d="M25 10v8l2.5-2 2.5 2v-8" fill="#F43F5E" stroke={STROKE} strokeWidth="1.6" strokeLinejoin="round" />
        </svg>
      )

    /* 巡店后台-开店巡检：Apple SF Symbols 扁平双色 storefront.fill */
    case 'patrol-opening':
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true">
          <path
            d="M4.5 11.2h15v7.3a2.5 2.5 0 0 1-2.5 2.5H7a2.5 2.5 0 0 1-2.5-2.5v-7.3Z"
            fill="currentColor"
            fillOpacity="0.22"
          />
          <path
            d="M5.2 4h13.6a1.6 1.6 0 0 1 1.5 1.05l1.15 3.2A2.6 2.6 0 0 1 19 11.7H5a2.6 2.6 0 0 1-2.45-3.45l1.15-3.2A1.6 1.6 0 0 1 5.2 4Z"
            fill="currentColor"
          />
          <rect x="9.6" y="14.2" width="4.8" height="6.8" rx="1.6" fill="currentColor" />
        </svg>
      )

    /* 巡店后台-线下巡检：Apple SF Symbols 扁平双色 list.clipboard.fill */
    case 'patrol-offline':
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true">
          <rect x="4.5" y="4.8" width="15" height="16.7" rx="3.2" fill="currentColor" fillOpacity="0.22" />
          <rect x="8.5" y="2.8" width="7" height="3.6" rx="1.6" fill="currentColor" />
          <path
            d="m8.2 12.1 1.35 1.35 2.75-2.9M14.2 12.2h2.2M8.2 16.5h8.2"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )

    /* 巡店后台-线上巡检：Apple SF Symbols 扁平双色 tv.and.mediabox / display */
    case 'patrol-online':
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true">
          <rect x="2.8" y="4.2" width="18.4" height="13.2" rx="3.2" fill="currentColor" fillOpacity="0.22" />
          <path
            d="M8.5 20h7"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <circle cx="12" cy="10.8" r="1.6" fill="currentColor" />
          <path
            d="M8.8 8.2a4.2 4.2 0 0 0 0 5.2M15.2 8.2a4.2 4.2 0 0 1 0 5.2"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      )

    /* 巡店后台-门店自检：Apple SF Symbols 扁平双色 checkmark.shield.fill */
    case 'patrol-rules':
      return (
        <svg viewBox="0 0 24 24" width={size} height={size} className={className} aria-hidden="true">
          <path
            d="M12 2.8 19.6 5.6v5.7c0 4.8-3.2 8.3-7.6 9.9-4.4-1.6-7.6-5.1-7.6-9.9V5.6L12 2.8Z"
            fill="currentColor"
            fillOpacity="0.22"
          />
          <path
            d="m9.1 12.1 2 2 4-4.2"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )

    /* 阿蛮学院：电影场记板 / 视频播放器 */
    case 'academy':
      return (
        <svg viewBox="0 0 40 40" width={size} height={size} className={className} aria-hidden="true">
          <rect x="6" y="10" width="28" height="21" rx="4" fill="#FDA4AF" stroke={STROKE} strokeWidth="2" />
          <path d="M17 16.5l8 4-8 4v-8z" fill="#FFFFFF" stroke={STROKE} strokeWidth="2" strokeLinejoin="round" />
          <circle cx="31" cy="10" r="3" fill="#FBBF24" stroke={STROKE} strokeWidth="1.8" />
        </svg>
      )
  }
}
