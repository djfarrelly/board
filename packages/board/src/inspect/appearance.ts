import { readFile, stat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, extname, join, resolve } from 'node:path'
import { z } from 'zod'
import { configDir } from '../client/node.ts'
import { avatarSvg } from '../server/avatars.ts'
import type { Appearance } from './appearance-types.ts'

const source = z.string().min(1).nullable()
const config = z.strictObject({
  self: source.optional(),
  profiles: z.record(z.string().regex(/^[A-Za-z][A-Za-z0-9-]{0,31}$/), source).optional(),
  actors: z.record(z.string().min(1), source).optional(),
})

const TYPES: Record<string, string> = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml' }
const BUILTINS = new Set(['claude', 'codex', 'grok', 'pi', 'fx'])
const builtin = (name: string) => `data:image/svg+xml;base64,${Buffer.from(avatarSvg(name)).toString('base64')}`
const expanded = (path: string) => path.startsWith('~/') ? join(homedir(), path.slice(2)) : path

/** Reads only configured image files; remote URLs are left for the browser to load. */
async function image(value: string | null, directory: string): Promise<string | null> {
  if (value === null) return null
  if (value.startsWith('builtin:')) {
    const name = value.slice('builtin:'.length)
    if (!BUILTINS.has(name)) throw new Error(`Unknown built-in avatar ${value}. Choose claude, codex, grok, pi, or fx.`)
    return builtin(name)
  }
  if (/^https?:\/\//.test(value)) {
    const url = new URL(value)
    if ((url.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(url.hostname)) || url.username || url.password)
      throw new Error('Avatar URLs must use HTTPS, or HTTP on localhost, without embedded credentials.')
    return url.href
  }
  if (/^[a-z][a-z0-9+.-]*:/i.test(value)) throw new Error('Use an image path, HTTPS URL, or builtin:name for an avatar.')
  const file = resolve(directory, expanded(value))
  const type = TYPES[extname(file).toLowerCase()]
  if (!type) throw new Error(`Avatar ${file} must be PNG, JPEG, WebP, GIF, or SVG.`)
  const info = await stat(file)
  if (!info.isFile() || info.size > 2 * 1024 * 1024) throw new Error(`Avatar ${file} must be a file no larger than 2 MB.`)
  const bytes = await readFile(file)
  return `data:${type};base64,${bytes.toString('base64')}`
}

/** Local photos are embedded in this inspector's page, never sent as Board profile data. */
export async function loadAppearance(options: { file?: string; self: string }): Promise<Appearance> {
  const explicit = options.file ?? process.env.BOARD_APPEARANCE
  const file = resolve(expanded(explicit ?? join(configDir(), 'appearance.json')))
  const appearance: Appearance = { profiles: { claude: builtin('claude'), codex: builtin('codex') }, actors: {} }
  let text: string
  try {
    text = await readFile(file, 'utf8')
  } catch (error) {
    if (!explicit && (error as NodeJS.ErrnoException).code === 'ENOENT') return appearance
    throw new Error(`Couldn't read inspector appearance config ${file}: ${(error as Error).message}`)
  }
  try {
    const parsed = config.parse(JSON.parse(text))
    if (parsed.self !== undefined) appearance.actors[options.self] = await image(parsed.self, dirname(file))
    for (const [name, value] of Object.entries(parsed.profiles ?? {})) appearance.profiles[name.toLowerCase()] = await image(value, dirname(file))
    for (const [actor, value] of Object.entries(parsed.actors ?? {})) appearance.actors[actor] = await image(value, dirname(file))
    return appearance
  } catch (error) {
    throw new Error(`Couldn't load inspector appearance config ${file}: ${(error as Error).message}`)
  }
}
