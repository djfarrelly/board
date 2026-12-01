import type { Appearance } from '../appearance-types.ts'

const EMPTY: Appearance = { profiles: {}, actors: {} }
const configured: Appearance = (() => {
  if (typeof document === 'undefined') return EMPTY
  try {
    return JSON.parse(document.querySelector<HTMLMetaElement>('meta[name="inspect-appearance"]')?.content ?? 'null') ?? EMPTY
  } catch {
    return EMPTY
  }
})()

/** Exact actors win over profile names; null leaves the Board's own picture in place. */
export function avatarImage(identity: string, original: string | null | undefined, appearance = configured): string | null | undefined {
  if (Object.hasOwn(appearance.actors, identity)) return appearance.actors[identity] ?? original
  const plus = identity.indexOf('+')
  const profile = plus === -1 ? null : identity.slice(plus + 1).toLowerCase()
  return profile !== null && Object.hasOwn(appearance.profiles, profile) ? appearance.profiles[profile] ?? original : original
}

/** Configured profiles stay available in the profile picker. */
export const appearanceProfiles = () => Object.keys(configured.profiles)
