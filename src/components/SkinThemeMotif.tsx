/* 10 套场景化意境主题全屏插画与横幅纹样（白丁 → 圣贤） */

export interface SkinThemeMotifProps {
  skinId: string
  variant?: 'banner' | 'screen'
}

export function SkinThemeMotif({ skinId, variant = 'banner' }: SkinThemeMotifProps) {
  if (skinId === 'skin-default') return null

  const isScreen = variant === 'screen'

  const renderScreenScene = () => {
    switch (skinId) {
      case 'skin-10': // 白丁 · 晨雾竹篱
        return (
          <svg
            viewBox="0 0 390 844"
            preserveAspectRatio="xMidYMid slice"
            className="h-full w-full opacity-55"
            fill="none"
          >
            {/* 晨雾暖日 */}
            <circle cx="305" cy="118" r="46" fill="#fef9c3" fillOpacity="0.55" />
            <circle cx="305" cy="118" r="78" fill="#dcfce7" fillOpacity="0.28" />
            {/* 远山雾影 */}
            <path d="M0 320Q95 250 190 295T390 270V460H0Z" fill="#86b899" fillOpacity="0.2" />
            <path d="M0 370Q120 315 240 355T390 330V520H0Z" fill="#4f8c68" fillOpacity="0.16" />
            {/* 左侧翠竹枝叶 */}
            <g stroke="#2f6f4e" strokeLinecap="round" opacity="0.45">
              <path d="M28 844C34 650 38 420 50 120" strokeWidth="4.5" />
              <path d="M54 844C58 680 62 490 70 210" strokeWidth="3" />
              <path d="M44 260C68 242 96 244 114 260C92 268 66 268 44 260Z" fill="#2f6f4e" fillOpacity="0.32" />
              <path d="M40 340C18 326 4 330 -6 346C14 352 28 350 40 340Z" fill="#2f6f4e" fillOpacity="0.28" />
              <path d="M62 420C90 402 120 406 136 424C112 432 84 430 62 420Z" fill="#2f6f4e" fillOpacity="0.28" />
              <path d="M52 540C84 522 114 528 128 546C102 552 74 550 52 540Z" fill="#2f6f4e" fillOpacity="0.25" />
            </g>
            {/* 右下竹篱与石灯 */}
            <g stroke="#3d7356" strokeWidth="1.6" opacity="0.34">
              <path d="M240 740H390M250 770H390M270 710V844M310 710V844M350 710V844" />
            </g>
            <path d="M0 640Q195 615 390 650V844H0Z" fill="#2f6f4e" fillOpacity="0.08" />
          </svg>
        )

      case 'skin-9': // 书生 · 雨窗青灯
        return (
          <svg
            viewBox="0 0 390 844"
            preserveAspectRatio="xMidYMid slice"
            className="h-full w-full opacity-60"
            fill="none"
          >
            {/* 窗棂冰裂格纹（上半屏） */}
            <g stroke="#60a5fa" strokeOpacity="0.16" strokeWidth="1.2">
              <rect x="24" y="48" width="342" height="310" rx="14" />
              <path d="M195 48V358M24 203H366M110 48L195 203L280 48M110 358L195 203L280 358" />
            </g>
            {/* 暖黄书灯光晕 */}
            <circle cx="308" cy="186" r="72" fill="#f4c675" fillOpacity="0.16" />
            <circle cx="308" cy="186" r="24" fill="#fde68a" fillOpacity="0.32" />
            <path d="M294 176H322L318 206H298Z" stroke="#f4c675" strokeWidth="1.6" fill="#f4c675" fillOpacity="0.22" />
            <path d="M308 148V176" stroke="#f4c675" strokeWidth="1.5" />
            {/* 细密斜雨丝 */}
            <g stroke="#93c5fd" strokeOpacity="0.24" strokeWidth="1.1" strokeLinecap="round">
              <path d="M60 110l-12 36M125 84l-14 42M210 120l-12 36M340 96l-14 42M84 420l-16 48M170 460l-14 44M276 410l-16 48M330 520l-14 44M62 630l-14 44M240 670l-16 48" />
            </g>
            {/* 底部青石檐影 */}
            <path d="M0 730Q180 700 390 738V844H0Z" fill="#1e3a5f" fillOpacity="0.45" />
          </svg>
        )

      case 'skin-8': // 俊才 · 曲水流觞
        return (
          <svg
            viewBox="0 0 390 844"
            preserveAspectRatio="xMidYMid slice"
            className="h-full w-full opacity-60"
            fill="none"
          >
            {/* 柔粉春日流云 */}
            <ellipse cx="95" cy="120" rx="88" ry="26" fill="#fbcfe8" fillOpacity="0.38" />
            <ellipse cx="310" cy="210" rx="96" ry="28" fill="#fecdd3" fillOpacity="0.32" />
            {/* 曲水溪流 S 形碧波 */}
            <path
              d="M-20 520C90 470 150 570 250 530C320 502 360 545 410 520V660C340 690 280 620 190 655C105 688 55 620 -20 650Z"
              fill="#99d5c9"
              fillOpacity="0.28"
            />
            <path
              d="M-10 565C95 530 165 605 265 568C325 546 365 575 405 560"
              stroke="#5ea89b"
              strokeOpacity="0.34"
              strokeWidth="1.5"
              strokeDasharray="8 6"
            />
            {/* 右上角垂樱枝与花瓣 */}
            <path d="M390 70C330 96 286 126 238 176" stroke="#9e4b5c" strokeWidth="2.4" strokeLinecap="round" opacity="0.45" />
            <g fill="#f47292" fillOpacity="0.48">
              <circle cx="318" cy="108" r="6.5" />
              <circle cx="294" cy="132" r="5" />
              <circle cx="264" cy="152" r="6" />
              <circle cx="348" cy="126" r="4.5" />
              {/* 飘落花瓣 */}
              <ellipse cx="145" cy="235" rx="5" ry="2.6" transform="rotate(-25 145 235)" />
              <ellipse cx="220" cy="310" rx="4.5" ry="2.4" transform="rotate(20 220 310)" />
              <ellipse cx="92" cy="430" rx="5" ry="2.5" transform="rotate(-35 92 430)" />
              <ellipse cx="305" cy="480" rx="4.5" ry="2.4" transform="rotate(15 305 480)" />
              <ellipse cx="176" cy="705" rx="5" ry="2.5" transform="rotate(-18 176 705)" />
            </g>
          </svg>
        )

      case 'skin-7': // 才子 · 枫桥夜泊
        return (
          <svg
            viewBox="0 0 390 844"
            preserveAspectRatio="xMidYMid slice"
            className="h-full w-full opacity-65"
            fill="none"
          >
            {/* 残月 */}
            <path
              d="M300 96A34 34 0 1 0 338 140A26 26 0 1 1 300 96Z"
              fill="#fde68a"
              fillOpacity="0.65"
            />
            {/* 远山与石拱桥剪影 */}
            <path d="M0 540Q110 475 215 520T390 495V620H0Z" fill="#3b1d36" fillOpacity="0.55" />
            <path
              d="M40 605Q195 510 350 605H318Q195 538 72 605Z"
              fill="#120916"
              fillOpacity="0.72"
            />
            {/* 江面渔火倒影 */}
            <circle cx="195" cy="635" r="8" fill="#fbbf24" fillOpacity="0.6" />
            <g stroke="#fb923c" strokeOpacity="0.38" strokeWidth="1.8" strokeLinecap="round">
              <path d="M175 655h40M162 672h66M180 690h30M95 720h48M258 740h54" />
            </g>
            {/* 飘落红枫叶 */}
            <g fill="#ea580c" fillOpacity="0.55">
              <path d="M62 150l6 10 10-4-6 10 8 8-12 2-4 10-6-10-12 2 8-8-6-10 10 4Z" />
              <path d="M245 250l4 7 7-3-4 7 6 6-8 1-3 7-4-7-8 1 6-6-4-7 7 3Z" />
              <path d="M330 380l5 8 8-3-5 8 7 7-10 1-3 8-5-8-10 1 7-7-5-8 8 3Z" />
            </g>
          </svg>
        )

      case 'skin-6': // 名士 · 松雪寒梅
        return (
          <svg
            viewBox="0 0 390 844"
            preserveAspectRatio="xMidYMid slice"
            className="h-full w-full opacity-60"
            fill="none"
          >
            {/* 银雪远峰 */}
            <path d="M0 360L95 255L185 335L295 230L390 320V470H0Z" fill="#b8d4ec" fillOpacity="0.32" />
            <path d="M0 430L120 355L240 420L355 340L390 375V540H0Z" fill="#95bad9" fillOpacity="0.24" />
            {/* 苍劲梅枝 + 朱砂红梅 */}
            <path
              d="M0 150C72 142 126 168 192 144C230 130 264 136 292 156"
              stroke="#475569"
              strokeWidth="2.8"
              strokeLinecap="round"
              opacity="0.48"
            />
            <path d="M120 156C144 180 164 196 196 206" stroke="#475569" strokeWidth="1.8" strokeLinecap="round" opacity="0.42" />
            <g fill="#c9384a" fillOpacity="0.62">
              <circle cx="88" cy="144" r="5.5" />
              <circle cx="152" cy="154" r="6" />
              <circle cx="198" cy="142" r="5" />
              <circle cx="248" cy="140" r="6.5" />
              <circle cx="182" cy="198" r="5" />
              <circle cx="278" cy="152" r="4.5" />
            </g>
            {/* 飘雪微尘 */}
            <g fill="#ffffff" fillOpacity="0.85">
              <circle cx="64" cy="240" r="2.6" />
              <circle cx="320" cy="190" r="3" />
              <circle cx="150" cy="390" r="2.2" />
              <circle cx="288" cy="460" r="2.8" />
              <circle cx="88" cy="590" r="2.4" />
              <circle cx="332" cy="640" r="3" />
              <circle cx="205" cy="720" r="2.2" />
            </g>
          </svg>
        )

      case 'skin-5': // 贤达 · 烟波画舫
        return (
          <svg
            viewBox="0 0 390 844"
            preserveAspectRatio="xMidYMid slice"
            className="h-full w-full opacity-60"
            fill="none"
          >
            {/* 宋画青绿叠嶂 */}
            <path d="M0 280Q85 180 175 240T390 200V420H0Z" fill="#2d9588" fillOpacity="0.22" />
            <path d="M0 345Q115 260 220 320T390 290V470H0Z" fill="#1d7a6e" fillOpacity="0.18" />
            <path d="M0 410Q130 355 255 400T390 370V520H0Z" fill="#c89b4b" fillOpacity="0.14" />
            {/* 飞雁三只 */}
            <g stroke="#2d5c56" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" opacity="0.52">
              <path d="M250 128c6-5 12-4 16 2 4-6 10-7 16-2" />
              <path d="M286 152c5-4 10-3 13 2 3-5 8-6 13-2" />
              <path d="M224 162c4-3 8-2 11 1 3-3 7-4 11-1" />
            </g>
            {/* 烟波孤舟 */}
            <g opacity="0.46">
              <path d="M220 676Q262 692 308 676L294 690H234Z" fill="#1d7a6e" />
              <path d="M248 676V652L284 676Z" fill="#c89b4b" fillOpacity="0.7" />
              <path d="M180 704Q265 696 348 706" stroke="#1d7a6e" strokeWidth="1.4" strokeDasharray="10 6" />
            </g>
          </svg>
        )

      case 'skin-4': // 鸿儒 · 绛帐藏书
        return (
          <svg
            viewBox="0 0 390 844"
            preserveAspectRatio="xMidYMid slice"
            className="h-full w-full opacity-55"
            fill="none"
          >
            {/* 宫墙雕花拱门轮廓 */}
            <path
              d="M42 844V220A153 153 0 0 1 348 220V844"
              stroke="#e6b86a"
              strokeOpacity="0.28"
              strokeWidth="2"
            />
            <path
              d="M58 844V226A137 137 0 0 1 332 226V844"
              stroke="#e6b86a"
              strokeOpacity="0.16"
              strokeWidth="1.2"
              strokeDasharray="6 6"
            />
            {/* 顶部金色回纹云盖 */}
            <circle cx="195" cy="140" r="46" stroke="#f2c97d" strokeOpacity="0.25" strokeWidth="1.4" />
            <circle cx="195" cy="140" r="32" stroke="#f2c97d" strokeOpacity="0.18" strokeWidth="1" />
            {/* 鎏金祥云带 */}
            <path
              d="M0 640Q80 612 160 638T390 622"
              stroke="#e6b86a"
              strokeOpacity="0.26"
              strokeWidth="1.6"
            />
            <path
              d="M0 676Q110 650 220 678T390 662"
              stroke="#e6b86a"
              strokeOpacity="0.18"
              strokeWidth="1.2"
            />
          </svg>
        )

      case 'skin-3': // 威震一方 · 长城烽云
        return (
          <svg
            viewBox="0 0 390 844"
            preserveAspectRatio="xMidYMid slice"
            className="h-full w-full opacity-75"
            fill="none"
          >
            {/* 苍穹闪烁星点 */}
            <g fill="#93c5fd">
              <circle cx="64" cy="96" r="2" className="ab-spark-1" />
              <circle cx="140" cy="68" r="1.6" className="ab-spark-2" />
              <circle cx="242" cy="110" r="2.2" className="ab-spark-3" />
              <circle cx="330" cy="84" r="1.8" className="ab-spark-1" />
              <circle cx="304" cy="168" r="1.6" className="ab-spark-2" />
            </g>
            {/* 翻涌云海 */}
            <path d="M0 490Q95 450 195 480T390 462V620H0Z" fill="#60a5fa" fillOpacity="0.16" />
            {/* 群山与长城烽火台剪影 */}
            <path
              d="M0 645L76 588L142 612L220 554L278 584L336 538L390 572V844H0Z"
              fill="#071528"
              fillOpacity="0.78"
            />
            <path
              d="M210 554V534H234V554M326 538V516H352V538"
              stroke="#93c5fd"
              strokeOpacity="0.52"
              strokeWidth="1.8"
            />
            {/* 烽台脉冲金光 */}
            <circle
              cx="339"
              cy="510"
              r="28"
              fill="#fbbf24"
              fillOpacity="0.28"
              style={{ transformOrigin: '339px 510px' }}
              className="ab-pulse-aura"
            />
            <circle cx="339" cy="510" r="5" fill="#fde68a" fillOpacity="0.95" />
          </svg>
        )

      case 'skin-2': // 盖世英雄 · 紫微星穹
        return (
          <svg
            viewBox="0 0 390 844"
            preserveAspectRatio="xMidYMid slice"
            className="h-full w-full opacity-85"
            fill="none"
          >
            {/* 紫金星云脉冲光晕 */}
            <circle
              cx="195"
              cy="240"
              r="150"
              fill="#a855f7"
              fillOpacity="0.14"
              style={{ transformOrigin: '195px 240px' }}
              className="ab-pulse-aura"
            />
            {/* 旋转浑天仪星轨 */}
            <g style={{ transformOrigin: '195px 240px' }} className="ab-spin-slow">
              <circle cx="195" cy="240" r="144" stroke="#c084fc" strokeOpacity="0.34" strokeWidth="1.3" strokeDasharray="8 6" />
              <ellipse cx="195" cy="240" rx="170" ry="52" transform="rotate(-22 195 240)" stroke="#a855f7" strokeOpacity="0.44" strokeWidth="1.5" />
            </g>
            <g style={{ transformOrigin: '195px 240px' }} className="ab-spin-rev">
              <circle cx="195" cy="240" r="108" stroke="#fde047" strokeOpacity="0.32" strokeWidth="1.2" strokeDasharray="4 6" />
              <ellipse cx="195" cy="240" rx="164" ry="50" transform="rotate(24 195 240)" stroke="#38bdf8" strokeOpacity="0.38" strokeWidth="1.3" />
            </g>
            {/* 北斗七星连线与跃动星芒 */}
            <path
              d="M72 560L124 548L172 574L216 592L232 634L288 640L302 594"
              stroke="#fde047"
              strokeOpacity="0.58"
              strokeWidth="1.4"
            />
            <g fill="#fef08a">
              <circle cx="72" cy="560" r="3" className="ab-spark-1" />
              <circle cx="124" cy="548" r="2.5" className="ab-spark-2" />
              <circle cx="172" cy="574" r="2.8" className="ab-spark-3" />
              <circle cx="216" cy="592" r="3.2" className="ab-spark-1" />
              <circle cx="232" cy="634" r="2.5" className="ab-spark-2" />
              <circle cx="288" cy="640" r="3" className="ab-spark-3" />
              <circle cx="302" cy="594" r="3.4" className="ab-spark-1" />
            </g>
          </svg>
        )

      case 'skin-1': // 登峰造极 · 昆仑曦光
        return (
          <svg
            viewBox="0 0 390 844"
            preserveAspectRatio="xMidYMid slice"
            className="h-full w-full opacity-95"
            fill="none"
          >
            {/* 昆仑破晓万丈旋转金光 */}
            <circle
              cx="195"
              cy="148"
              r="118"
              fill="#facc15"
              fillOpacity="0.22"
              style={{ transformOrigin: '195px 148px' }}
              className="ab-pulse-aura"
            />
            <g style={{ transformOrigin: '195px 148px' }} className="ab-spin-slow">
              {Array.from({ length: 12 }).map((_, idx) => {
                const deg = idx * 30
                return (
                  <path
                    key={deg}
                    d="M195 148L185 12H205Z"
                    fill="#fde047"
                    fillOpacity="0.14"
                    transform={`rotate(${deg} 195 148)`}
                  />
                )
              })}
              <circle cx="195" cy="148" r="82" stroke="#d4a348" strokeOpacity="0.45" strokeWidth="1.2" strokeDasharray="4 6" />
            </g>
            <circle cx="195" cy="148" r="54" stroke="#fde68a" strokeOpacity="0.6" strokeWidth="1.6" />
            <circle cx="195" cy="148" r="32" fill="#fef08a" fillOpacity="0.34" />
            {/* 升腾鎏金星尘粒子 */}
            <g fill="#fef08a">
              <circle cx="68" cy="240" r="2.4" className="ab-spark-1" />
              <circle cx="322" cy="210" r="2.6" className="ab-spark-2" />
              <circle cx="110" cy="430" r="2.2" className="ab-spark-3" />
              <circle cx="290" cy="410" r="2.4" className="ab-spark-1" />
              <circle cx="195" cy="472" r="2.8" className="ab-spark-2" />
            </g>
            {/* 圣峰剪影与鎏金祥云 */}
            <path d="M0 640L88 532L152 578L195 504L244 574L312 522L390 630V844H0Z" fill="#1a1207" fillOpacity="0.78" />
            <path d="M0 640L88 532L152 578L195 504L244 574L312 522L390 630" stroke="#fde68a" strokeOpacity="0.65" strokeWidth="1.8" />
            <path d="M18 712Q110 688 195 712T372 706" stroke="#facc15" strokeOpacity="0.45" strokeWidth="1.6" />
            <path d="M46 746Q140 726 230 748T360 740" stroke="#d4a348" strokeOpacity="0.34" strokeWidth="1.3" />
          </svg>
        )

      default:
        return null
    }
  }

  const renderBannerMotif = () => {
    switch (skinId) {
      case 'skin-10': // 白丁 · 晨雾竹篱
        return (
          <svg viewBox="0 0 120 48" className="h-11 w-28" fill="none">
            <path d="M22 44C26 30 32 16 38 4" stroke="#2f6f4e" strokeWidth="1.8" strokeLinecap="round" />
            <path d="M32 24c10-6 20-4 25 2-9 3-17 2-25-2Z" fill="#2f6f4e" fillOpacity="0.35" stroke="#2f6f4e" strokeWidth="1" />
            <path d="M64 38Q86 22 114 36" stroke="#4f8c68" strokeWidth="1.3" strokeOpacity="0.65" />
            <circle cx="94" cy="15" r="7" fill="#fef08a" fillOpacity="0.65" />
          </svg>
        )
      case 'skin-9': // 书生 · 雨窗青灯
        return (
          <svg viewBox="0 0 120 48" className="h-11 w-28" fill="none">
            <rect x="64" y="10" width="22" height="24" rx="4" stroke="#f4c675" strokeWidth="1.3" fill="#f4c675" fillOpacity="0.2" />
            <circle cx="75" cy="22" r="4" fill="#fde68a" />
            <path d="M24 10l-6 18M40 8l-6 20M54 14l-6 18M98 10l-6 20" stroke="#93c5fd" strokeWidth="1.1" strokeLinecap="round" />
          </svg>
        )
      case 'skin-8': // 俊才 · 曲水流觞
        return (
          <svg viewBox="0 0 120 48" className="h-11 w-28" fill="none">
            <path d="M10 34Q40 24 68 34T114 30" stroke="#5ea89b" strokeWidth="1.6" strokeLinecap="round" />
            <circle cx="38" cy="18" r="4" fill="#f47292" fillOpacity="0.7" />
            <circle cx="56" cy="13" r="3" fill="#fb7185" fillOpacity="0.6" />
            <circle cx="84" cy="20" r="3.5" fill="#f47292" fillOpacity="0.65" />
          </svg>
        )
      case 'skin-7': // 才子 · 枫桥夜泊
        return (
          <svg viewBox="0 0 120 48" className="h-11 w-28" fill="none">
            <path d="M24 38Q60 16 96 38" stroke="#fb923c" strokeWidth="1.8" strokeLinecap="round" />
            <circle cx="88" cy="14" r="6" fill="#fde68a" fillOpacity="0.75" />
            <path d="M48 42h24" stroke="#fbbf24" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
        )
      case 'skin-6': // 名士 · 松雪寒梅
        return (
          <svg viewBox="0 0 120 48" className="h-11 w-28" fill="none">
            <path d="M16 32C42 22 68 24 104 14" stroke="#475569" strokeWidth="1.5" strokeLinecap="round" />
            <circle cx="44" cy="24" r="3.5" fill="#c9384a" />
            <circle cx="72" cy="20" r="4" fill="#c9384a" />
            <circle cx="92" cy="16" r="3" fill="#c9384a" />
            <circle cx="28" cy="14" r="2" fill="#93c5fd" />
          </svg>
        )
      case 'skin-5': // 贤达 · 烟波画舫
        return (
          <svg viewBox="0 0 120 48" className="h-11 w-28" fill="none">
            <path d="M12 36Q38 14 66 28T114 22V42H12Z" fill="#1d7a6e" fillOpacity="0.28" />
            <path d="M74 14c4-3 8-2 10 2 3-4 7-5 10-2" stroke="#1d7a6e" strokeWidth="1.3" strokeLinecap="round" />
          </svg>
        )
      case 'skin-4': // 鸿儒 · 绛帐藏书
        return (
          <svg viewBox="0 0 120 48" className="h-11 w-28" fill="none">
            <path d="M30 42V22A30 20 0 0 1 90 22V42" stroke="#f2c97d" strokeWidth="1.5" />
            <circle cx="60" cy="24" r="8" stroke="#f2c97d" strokeWidth="1.2" />
          </svg>
        )
      case 'skin-3': // 国士 · 长城烽云
        return (
          <svg viewBox="0 0 120 48" className="h-11 w-28" fill="none">
            <path d="M10 40L38 22L64 32L90 16L114 34" stroke="#60a5fa" strokeWidth="1.6" strokeLinejoin="round" />
            <circle cx="90" cy="12" r="3.5" fill="#fde68a" />
          </svg>
        )
      case 'skin-2': // 盖世英雄 · 紫微星穹
        return (
          <svg viewBox="0 0 120 48" className="h-12 w-32" fill="none">
            <circle cx="62" cy="24" r="18" fill="#a855f7" fillOpacity="0.22" style={{ transformOrigin: '62px 24px' }} className="ab-pulse-aura" />
            <g style={{ transformOrigin: '62px 24px' }} className="ab-spin-slow">
              <ellipse cx="62" cy="24" rx="40" ry="12" transform="rotate(-14 62 24)" stroke="#c084fc" strokeWidth="1.4" />
            </g>
            <g style={{ transformOrigin: '62px 24px' }} className="ab-spin-rev">
              <ellipse cx="62" cy="24" rx="40" ry="12" transform="rotate(14 62 24)" stroke="#fde047" strokeWidth="1.2" />
            </g>
            <circle cx="62" cy="24" r="4" fill="#fef08a" />
            <circle cx="24" cy="14" r="1.8" fill="#fde047" className="ab-spark-1" />
            <circle cx="102" cy="34" r="1.8" fill="#FFFFFF" className="ab-spark-2" />
          </svg>
        )
      case 'skin-1': // 登峰造极 · 昆仑曦光
        return (
          <svg viewBox="0 0 120 48" className="h-12 w-32" fill="none">
            <circle cx="60" cy="20" r="16" fill="#facc15" fillOpacity="0.28" style={{ transformOrigin: '60px 20px' }} className="ab-pulse-aura" />
            <g style={{ transformOrigin: '60px 20px' }} className="ab-spin-slow">
              <path d="M60 2l2 14h-4zM60 38l2-14h-4zM42 20l14 2v-4zM78 20l-14 2v-4z" fill="#fde047" fillOpacity="0.55" />
            </g>
            <circle cx="60" cy="20" r="8" fill="#facc15" fillOpacity="0.45" stroke="#fde68a" strokeWidth="1.4" />
            <path d="M12 42L40 24L60 33L82 22L110 42" stroke="#fde68a" strokeWidth="1.8" strokeLinejoin="round" />
            <circle cx="26" cy="14" r="1.8" fill="#fef08a" className="ab-spark-1" />
            <circle cx="94" cy="12" r="2" fill="#FFFFFF" className="ab-spark-2" />
          </svg>
        )
      default:
        return null
    }
  }

  return (
    <div
      aria-hidden="true"
      className={
        isScreen
          ? 'pointer-events-none absolute inset-0 z-0 overflow-hidden select-none'
          : 'pointer-events-none absolute inset-y-0 right-10 flex items-center opacity-70 select-none'
      }
    >
      {isScreen ? renderScreenScene() : renderBannerMotif()}
    </div>
  )
}
