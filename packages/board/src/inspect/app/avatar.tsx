import { useState } from 'react'
import type { Appearance } from '../appearance-types.ts'
import { avatarImage } from './appearance.ts'

const COLORS = ['iris', 'teal', 'rose', 'amber', 'sky', 'plum', 'fern', 'clay'] as const

/** An actor keeps its color when its display name or picture changes. */
function colorOf(identity: string) {
  let hash = 2166136261
  for (const character of identity) hash = Math.imul(hash ^ character.codePointAt(0)!, 16777619)
  return COLORS[((hash ^ (hash >>> 16)) >>> 0) % COLORS.length]
}

export function Avatar({ name, identity, url, size = 34, appearance }: { name: string; identity: string; url: string | null | undefined; size?: number; appearance?: Appearance }) {
  const [broken, setBroken] = useState<string | null>(null)
  const image = avatarImage(identity, url, appearance)
  const words = name.split(' via ')[0]!.trim().split(/\s+/).filter(Boolean)
  const initials = (words.length > 1 ? `${Array.from(words[0]!)[0]}${Array.from(words.at(-1)!)[0]}` : Array.from(words[0] ?? '?').slice(0, 2).join('')).toUpperCase()
  return (
    <span className="avatar" data-avatar-color={colorOf(identity)} role="img" aria-label={name} title={name} style={{ width: size, height: size, fontSize: size * 0.36 }}>
      {image && broken !== image ? <img src={image} alt="" referrerPolicy="no-referrer" onError={() => setBroken(image)} /> : initials}
    </span>
  )
}

/** The profile stays prominent, with the person or project behind it alongside. */
export function SenderName({ name, via }: { name: string; via?: { name: string; environment: string | null } | undefined }) {
  return <>{name}{via && <span className="author-via"> via {via.name}{via.environment !== null && via.environment !== 'production' ? ` (${via.environment})` : ''}</span>}</>
}
