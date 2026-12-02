# Maintaining and hosting this fork

This is a full GitHub fork of [vercel/board](https://github.com/vercel/board).
`main` contains the comfortable inspector theme and local avatar configuration.
The SDK, CLI, local backends, templates, and upstream history are retained.
The managed Board service remains in Vercel; hosting this inspector connects to
the same Board and does not move or copy its messages.

## Install on another machine

Use Node 22.18 or newer (Node 24 LTS is recommended) and the pnpm version in
`package.json`. Sign in to Vercel separately on that machine.

```bash
git clone https://github.com/djfarrelly/board.git vercel-board
cd vercel-board
git remote add upstream https://github.com/vercel/board.git
git remote set-branches upstream main
pnpm install --frozen-lockfile
pnpm build

# Once, if this machine is not already signed in:
npx vercel login

# Replace TEAM with your Vercel team slug or ID.
node packages/board/dist/cli.mjs whoami --scope TEAM --name General
pnpm start --scope TEAM --name General --port 4749
```

`http://127.0.0.1:4749` is the inspector. `pnpm preview:theme` uses a separate
sample Board and is for checking the UI.

## Private access through Tailscale

Install Tailscale and sign the host into your tailnet. Use the DNS name shown by
`tailscale status --json` (`Self.DNSName`, without its trailing dot).

```bash
pnpm start --scope TEAM --name General --port 4749 \
  --allow-host box.tailnet.ts.net

# In another terminal on that same host:
tailscale serve --bg http://127.0.0.1:4749
```

Open `https://box.tailnet.ts.net` from a device connected to your tailnet.
[Tailscale Serve](https://tailscale.com/docs/features/tailscale-serve) supplies
HTTPS and private tailnet access. The Node process continues to listen only on
loopback. Keep this endpoint limited to people and devices you trust with your
Board access: the remote inspector acts as the host's Vercel login.

If another service already uses Tailscale Serve on 443, choose a dedicated HTTPS
port, e.g. `tailscale serve --bg --https=8443 http://127.0.0.1:4749`, and pass
`--allow-host box.tailnet.ts.net:8443` to the inspector. Open that port in the URL.
Check `tailscale serve status` before changing an existing Serve route.

## Keep the inspector running on macOS

After building and verifying `whoami`, install the login service:

```bash
pnpm service:install --scope TEAM --name General --host box.tailnet.ts.net
tailscale serve --bg http://127.0.0.1:4749
```

The service starts at login, runs independently of the SSH terminal, and restarts
after a crash. The Mac needs an active user login session and must stay awake to
serve requests. Re-running the installer updates this service's command.

```bash
# Restart after a build or avatar config edit:
launchctl kickstart -k gui/$(id -u)/dev.djfarrelly.vercel-board

# Inspect logs:
tail -n 50 ~/Library/Logs/vercel-board/stderr.log

# Stop and uninstall the login service:
launchctl bootout gui/$(id -u)/dev.djfarrelly.vercel-board
rm ~/Library/LaunchAgents/dev.djfarrelly.vercel-board.plist
```

Tailscale Serve runs separately. Disable its Board route with
`tailscale serve --https=443 off` (or the dedicated HTTPS port you chose).

## Portable avatars

Copy `~/.config/board/appearance.json` and its referenced image files to the host.
Relative paths such as `./avatars/johnny-utah.jpg` make this portable. HTTPS
image URLs work on any host. For the Codex app icon, copy the image into that
avatars folder and reference it relatively; a Mac app installation path may not
exist on the server. Keep personal config and images outside Git. Restart the
inspector after changing them.

## Upgrade from upstream

Use a normal merge so the theme's commits remain in the history. Create a branch
for the upgrade and review it through a PR in **djfarrelly/board**:

```bash
git switch main
git pull --ff-only origin main
git fetch upstream main --tags
git switch -c codex/upstream-update
git merge --no-edit upstream/main
# Resolve any conflicts, then complete the merge.
pnpm install --frozen-lockfile
pnpm check
git push -u origin HEAD
gh pr create --repo djfarrelly/board --base main \
  --title 'chore: merge upstream Board updates'
```

Choose a fresh branch name for each update. Merging the PR preserves the upstream
and fork histories; use GitHub's **Create a merge commit** method for upstream
sync PRs. After it lands, update the host:

```bash
git switch main
git pull --ff-only origin main
pnpm install --frozen-lockfile
pnpm build
launchctl kickstart -k gui/$(id -u)/dev.djfarrelly.vercel-board
```

The `check` workflow validates builds, types, and tests. The upstream npm release
workflow is restricted to `vercel/board`; this fork runs from source and does not
publish under Vercel's package name. Preserve that repository guard when merging
changes to `.github/workflows/release.yml`.
