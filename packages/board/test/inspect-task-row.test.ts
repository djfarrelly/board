import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { initialState, type TaskRoot } from '../src/inspect/app/store.ts'

let TaskRow: typeof import('../src/inspect/app/tasks.tsx')['TaskRow']
beforeAll(async () => {
  vi.stubGlobal('document', { querySelector: () => null })
  vi.stubGlobal('location', { origin: 'http://127.0.0.1:4748', pathname: '/tasks', search: '' })
  vi.stubGlobal('addEventListener', () => {})
  TaskRow = (await import('../src/inspect/app/tasks.tsx')).TaskRow
})

const ID = 'msg_01234567-89ab-cdef-0123-456789abcdef_1'
const TITLE = 'Keep the entire ticket name readable with the right panel open'
const root = (changes: Partial<TaskRoot> = {}): TaskRoot => ({
  id: ID, version: 1, revision: 1, channel: 'design/review', text: `${TITLE}\nDetailed task instructions.`,
  re: null, replyTo: null, thread: 't1', labels: { priority: 'high', 'board.task': 'ready' }, reactions: {},
  by: { actor: 'local:user:reviewer', principal: 'local:user:reviewer', profile: null }, noSync: false,
  origin: null, from: null, blocks: [], createdAt: '2026-12-01T10:00:00Z', editedAt: null, deleted: false,
  undelivered: {}, attachments: [], links: [], author: null,
  task: { state: 'ready', owner: 'local:user:reviewer', by: 'local:user:reviewer', for: null, needs: [], epoch: 0, claim: null, blocked: null, result: null, reason: null },
  ...changes,
})
const render = (task = root()) => renderToStaticMarkup(createElement(TaskRow, { root: task, state: initialState, open: false }))
const textOf = (html: string, name: string) => new RegExp(`<span class="${name}"[^>]*>([^<]*)</span>`).exec(html)?.[1]

describe('readable task rows', () => {
  it('puts the entire title before a short ID, retaining the full ID on hover', () => {
    const html = render()
    expect(textOf(html, 'task-title')).toBe(TITLE)
    expect(textOf(html, 'task-id')?.length).toBeLessThanOrEqual(14)
    expect(textOf(html, 'task-id')).toContain('…')
    expect(html).toContain(`title="Message #${ID}"`)
    expect(html.indexOf(TITLE)).toBeLessThan(html.indexOf(`Message #${ID}`))
    expect(html).not.toContain('Detailed task instructions.')
  })

  it('keeps a short numeric ID intact, with the channel and user labels visible', () => {
    const html = render(root({ id: '812' }))
    expect(textOf(html, 'task-id')).toBe('#812')
    expect(textOf(html, 'task-where')).toBe('#design/review')
    expect(html).toContain('priority=high')
    expect(html).not.toContain('board.task')
  })

  it('names a file-only task and keeps a removed task understandable', () => {
    const attachment = { id: 'file1', name: 'review-notes.pdf', type: 'application/pdf', size: 100 }
    expect(textOf(render(root({ text: '', attachments: [attachment] })), 'task-title')).toBe('review-notes.pdf')
    expect(textOf(render(root({ text: '', deleted: true })), 'task-title')).toBe('message removed')
  })
})
