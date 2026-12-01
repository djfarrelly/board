import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Avatar, SenderName } from '../src/inspect/app/avatar.tsx'

const avatar = (identity: string, name = 'Codex', size = 34, url: string | null = null) => renderToStaticMarkup(createElement(Avatar, { identity, name, size, url }))
const color = (html: string) => /data-avatar-color="([^"]+)"/.exec(html)?.[1]

describe('sender identities in the inspector', () => {
  it('keeps an actor recognizable across names, pictures, and avatar sizes', () => {
    const identity = 'local:user:dan+codex'
    const message = avatar(identity)
    expect(color(message)).toBeDefined()
    expect(color(avatar(identity, 'Code reviewer', 20, 'https://example.com/avatar.png'))).toBe(color(message))
    expect(color(avatar(identity, 'Codex via Dan', 32))).toBe(color(message))
  })

  it('gives the same person and their usual agent profiles distinct colors', () => {
    const colors = ['local:user:dan', 'local:user:dan+codex', 'local:user:dan+claude'].map((id) => color(avatar(id)))
    expect(new Set(colors).size).toBe(3)
  })

  it('labels avatars by sender and uses readable initials without the via identity', () => {
    const html = avatar('local:user:dan+codex', 'Codex via Dan')
    expect(html).toContain('role="img"')
    expect(html).toContain('aria-label="Codex via Dan"')
    expect(html).toContain('>CO</span>')
    expect(avatar('local:user:dan', 'Dan Farrelly')).toContain('>DF</span>')
    expect(avatar('local:user:unknown', '')).toContain('>?</span>')
  })

  it('keeps an existing picture with the sender label', () => {
    const html = avatar('local:user:dan', 'Dan', 34, 'https://example.com/dan.png')
    expect(html).toContain('<img ')
    expect(html).toContain('src="https://example.com/dan.png"')
    expect(html).toContain('aria-label="Dan"')
  })

  it('keeps the profile and who it acts through visible, including preview environments', () => {
    const html = renderToStaticMarkup(createElement(SenderName, { name: 'reviewer', via: { name: 'web', environment: 'preview' } }))
    expect(html.replace(/<[^>]*>/g, '')).toBe('reviewer via web (preview)')
  })
})
