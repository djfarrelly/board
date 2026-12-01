import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { loadAppearance } from '../src/inspect/appearance.ts'
import type { Appearance } from '../src/inspect/appearance-types.ts'
import { Avatar } from '../src/inspect/app/avatar.tsx'
import { shell } from '../src/inspect/shell.ts'

let directory: string
beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), 'board-appearance-'))
  vi.stubEnv('XDG_CONFIG_HOME', directory)
  vi.stubEnv('BOARD_APPEARANCE', undefined)
})
afterEach(async () => {
  vi.unstubAllEnvs()
  await rm(directory, { recursive: true, force: true })
})

const self = 'local:user:dan'
const drawing = (text: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><text x="8" y="32">${text}</text></svg>`
const render = (identity: string, appearance: Appearance, url: string | null = null) => renderToStaticMarkup(createElement(Avatar, { name: 'Sender', identity, appearance, url }))
const picture = (html: string) => /<img[^>]+src="([^"]+)"/.exec(html)?.[1]
const svg = (url: string) => Buffer.from(url.split(',')[1]!, 'base64').toString('utf8')

describe('local inspector appearance', () => {
  it('finds the laptop config and shows local pictures for you and profiles, including past messages', async () => {
    const folder = join(directory, 'board')
    await mkdir(folder)
    await writeFile(join(folder, 'me.svg'), drawing('ME'))
    await writeFile(join(folder, 'utah.svg'), drawing('UT'))
    await writeFile(join(folder, 'appearance.json'), JSON.stringify({ self: './me.svg', profiles: { Utah: './utah.svg' } }))
    const appearance = await loadAppearance({ self })
    expect(svg(picture(render(self, appearance))!)).toBe(drawing('ME'))
    expect(svg(picture(render(`${self}+utah`, appearance, 'https://example.com/old.png'))!)).toBe(drawing('UT'))
    expect(picture(render(`${self}+other`, appearance, 'https://example.com/other.png'))).toBe('https://example.com/other.png')
    // The browser receives the image, rather than a path into the laptop's filesystem.
    expect(JSON.stringify(appearance)).not.toContain(directory)
  })

  it('supports a config selected with BOARD_APPEARANCE and exact actors overriding shared profile choices', async () => {
    const file = join(directory, 'custom.json')
    await writeFile(file, JSON.stringify({ profiles: { utah: 'https://example.com/utah.png' }, actors: { [`${self}+utah`]: 'https://example.com/mine.png' } }))
    vi.stubEnv('BOARD_APPEARANCE', file)
    const appearance = await loadAppearance({ self })
    expect(picture(render(`${self}+utah`, appearance))).toBe('https://example.com/mine.png')
    expect(picture(render('local:user:other+utah', appearance))).toBe('https://example.com/utah.png')
    expect(picture(render('local:user:other', appearance))).toBeUndefined()
  })

  it('supplies agent marks without a config, and lets null keep a profile’s own picture', async () => {
    const defaults = await loadAppearance({ self })
    for (const profile of ['claude', 'codex']) expect(svg(picture(render(`${self}+${profile}`, defaults))!)).toContain('<path ')
    const file = join(directory, 'custom.json')
    await writeFile(file, JSON.stringify({ self: null, profiles: { claude: null } }))
    const appearance = await loadAppearance({ self, file })
    expect(picture(render(`${self}+claude`, appearance, 'https://example.com/claude.png'))).toBe('https://example.com/claude.png')
    expect(picture(render(self, appearance))).toBeUndefined()
  })

  it.each(['javascript:alert(1)', 'file:///etc/passwd', 'http://example.com/avatar.png', 'https://user:password@example.com/me.png', 'builtin:missing', './photo.txt'])('reports an unsupported avatar source: %s', async (value) => {
    const file = join(directory, 'custom.json')
    await writeFile(file, JSON.stringify({ self: value }))
    await expect(loadAppearance({ self, file })).rejects.toThrow('appearance config')
  })

  it('reports missing or oversized photos and a malformed config', async () => {
    const file = join(directory, 'custom.json')
    await expect(loadAppearance({ self, file })).rejects.toThrow('read inspector appearance config')
    await writeFile(file, '{invalid')
    await expect(loadAppearance({ self, file })).rejects.toThrow('load inspector appearance config')
    await writeFile(file, JSON.stringify({ self: './missing.png' }))
    await expect(loadAppearance({ self, file })).rejects.toThrow('missing.png')
    await writeFile(join(directory, 'big.png'), Buffer.alloc(2 * 1024 * 1024 + 1))
    await writeFile(file, JSON.stringify({ self: './big.png' }))
    await expect(loadAppearance({ self, file })).rejects.toThrow('2 MB')
  })

  it('passes avatar settings to the page without letting names or URLs inject HTML', () => {
    const appearance = { profiles: { utah: 'https://example.com/"><script>alert(1)</script>' }, actors: {} }
    const html = shell({ token: 'test', profile: null, base: '', appearance })
    const encoded = /<meta name="inspect-appearance" content="([^"]*)">/.exec(html)?.[1]
    expect(encoded).toBeDefined()
    const decoded = encoded!.replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    expect(JSON.parse(decoded)).toEqual(appearance)
    expect(html).not.toContain('<script>alert(1)</script>')
  })
})
