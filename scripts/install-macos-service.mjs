import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const help = `Install the inspector as a macOS login service.

  pnpm service:install --scope TEAM --name BOARD --host box.tailnet.ts.net [--port 4749]

The inspector uses this Mac's Vercel login and local avatar config.
Tailscale Serve is configured separately. Connections act as this Vercel login.
The service starts at login and restarts after a crash.
`
const args = process.argv.slice(2)
if (args.includes('--help')) { console.log(help); process.exit(0) }
if (process.platform !== 'darwin') throw new Error('This installer uses macOS launchd.')
const options = {}
for (let i = 0; i < args.length; i += 2) {
  const key = args[i]
  if (!['--scope', '--name', '--host', '--port'].includes(key) || !args[i + 1] || args[i + 1].startsWith('--')) throw new Error(help)
  options[key.slice(2)] = args[i + 1]
}
if (!options.scope || !options.name || !options.host) throw new Error(help)
if (!/^[a-z0-9.-]+\.ts\.net(?::\d+)?$/i.test(options.host)) throw new Error('--host must be the Tailscale hostname, without https:// or a path.')
const port = Number(options.port ?? 4749)
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('--port must be between 1024 and 65535.')

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const label = 'dev.djfarrelly.vercel-board'
const agents = join(homedir(), 'Library', 'LaunchAgents')
const logs = join(homedir(), 'Library', 'Logs', 'vercel-board')
mkdirSync(agents, { recursive: true })
mkdirSync(logs, { recursive: true })
const file = join(agents, `${label}.plist`)
const escape = (value) => String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c])
const arguments_ = [process.execPath, join(root, 'packages', 'board', 'dist', 'cli.mjs'), 'inspect', '--scope', options.scope, '--name', options.name, '--port', String(port), '--no-open', '--allow-host', options.host]
const domain = `gui/${process.getuid()}`
// Confirm the login session and the built CLI exist before changing the installed service.
execFileSync('launchctl', ['print', domain], { stdio: 'ignore' })
execFileSync(process.execPath, [arguments_[1], 'inspect', '--help'], { stdio: 'ignore' })
const plist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key><string>${label}</string>
<key>ProgramArguments</key><array>${arguments_.map((a) => `<string>${escape(a)}</string>`).join('')}</array>
<key>WorkingDirectory</key><string>${escape(root)}</string>
<key>EnvironmentVariables</key><dict><key>PATH</key><string>${escape(`${dirname(process.execPath)}:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin`)}</string></dict>
<key>RunAtLoad</key><true/><key>KeepAlive</key><true/>
<key>ThrottleInterval</key><integer>15</integer>
<key>StandardOutPath</key><string>${escape(join(logs, 'stdout.log'))}</string>
<key>StandardErrorPath</key><string>${escape(join(logs, 'stderr.log'))}</string>
</dict></plist>`
// An existing instance of this same service is replaced; other launch agents are untouched.
try { execFileSync('launchctl', ['bootout', `${domain}/${label}`], { stdio: 'ignore' }) } catch {}
writeFileSync(file, plist, { mode: 0o600 })
execFileSync('plutil', ['-lint', file], { stdio: 'inherit' })
execFileSync('launchctl', ['bootstrap', domain, file], { stdio: 'inherit' })
console.log(`Inspector service installed: ${file}\nLocal URL: http://127.0.0.1:${port}\nTailnet host: https://${options.host}\nLogs: ${logs}`)
