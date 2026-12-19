import type { ComponentType } from 'react'
import {
  BookOpen,
  ChartLineUp,
  ClipboardText,
  GraduationCap,
  Handshake,
  HardDrives,
  Headset,
  LockSimple,
  MapTrifold,
  Megaphone,
  Ruler,
  ShieldCheck,
  SignOut,
  SquaresFour,
  Stack,
  Storefront,
  User,
  Users,
  VideoCamera,
  type IconProps as PhosphorIconProps
} from '@phosphor-icons/react'
import { icons, type IconName } from '@/data/icons'
import { cn } from '@/lib/utils'

export type IcoWeight = PhosphorIconProps['weight']

const PHOSPHOR_MAP: Partial<Record<IconName, ComponentType<PhosphorIconProps>>> = {
  grid: SquaresFour,
  layers: Stack,
  store: Storefront,
  handshake: Handshake,
  'blueprint-pen': Ruler,
  megaphone: Megaphone,
  headset: Headset,
  graduation: GraduationCap,
  'region-map': MapTrifold,
  'online-ops': ChartLineUp,
  'server-ops': HardDrives,
  shield: ShieldCheck,
  clipboard: ClipboardText,
  book: BookOpen,
  video: VideoCamera,
  lock: LockSimple,
  user: User,
  users: Users,
  logout: SignOut
}

export interface IcoProps {
  name: IconName
  size?: number | string
  strokeWidth?: number | string
  weight?: IcoWeight
  className?: string
}

export default function Ico({
  name,
  size = 18,
  strokeWidth = 1.75,
  weight = 'regular',
  className
}: IcoProps) {
  const PhosphorIcon = PHOSPHOR_MAP[name]
  if (PhosphorIcon) {
    return (
      <PhosphorIcon
        className={cn('ico', className)}
        size={size}
        weight={weight}
        aria-hidden="true"
      />
    )
  }

  return (
    <svg
      className={cn('ico', className)}
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      dangerouslySetInnerHTML={{
        __html: icons[name] || ''
      }}
    />
  )
}
