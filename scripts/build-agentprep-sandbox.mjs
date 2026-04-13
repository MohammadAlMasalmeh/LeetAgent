/**
 * Build the AgentPrep E2B template: SSH (websocat :8081) + tooling for git clone,
 * editable pip installs, and pytest. Run once after cloning the repo:
 *
 *   npm run e2b:template
 *
 * Requires E2B_API_KEY in .env.local (or env). Then set in .env.local:
 *   E2B_SANDBOX_TEMPLATE=agentprep-sandbox
 */
import { readFileSync, existsSync } from 'fs'
import { dirname, join } from 'path'
import { fileURLToPath } from 'url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const envPath = join(root, '.env.local')

function loadEnvLocal() {
  if (!existsSync(envPath)) return
  const raw = readFileSync(envPath, 'utf8')
  for (const line of raw.split('\n')) {
    const t = line.trim()
    if (!t || t.startsWith('#')) continue
    const eq = t.indexOf('=')
    if (eq === -1) continue
    const k = t.slice(0, eq).trim()
    let v = t.slice(eq + 1).trim()
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1)
    if (k && process.env[k] === undefined) process.env[k] = v
  }
}

loadEnvLocal()

if (!process.env.E2B_API_KEY?.trim()) {
  console.error('Missing E2B_API_KEY. Add it to .env.local or export it, then retry.')
  process.exit(1)
}

const TEMPLATE_NAME = (process.env.E2B_TEMPLATE_BUILD_NAME || 'agentprep-sandbox').trim()

const websocatInstall = `bash -lc 'set -euo pipefail
ARCH=$(uname -m)
case "$ARCH" in aarch64|arm64) W=websocat.aarch64-unknown-linux-musl ;; *) W=websocat.x86_64-unknown-linux-musl ;; esac
curl -fsSL -o /usr/local/bin/websocat "https://github.com/vi/websocat/releases/latest/download/$W"
chmod a+x /usr/local/bin/websocat'`

const { Template, waitForPort, defaultBuildLogger } = await import('e2b')

const template = Template()
  .fromUbuntuImage('24.04')
  .aptInstall([
    'ca-certificates',
    'curl',
    'git',
    'openssh-server',
    'python3',
    'python3-dev',
    'python3-pip',
    'python3-venv',
    'build-essential',
    'pkg-config',
    'libssl-dev',
    'libffi-dev',
    'zlib1g-dev',
    'libxml2-dev',
    'libxslt1-dev',
    'libjpeg-dev',
    'libpq-dev',
    'gettext',
    'sqlite3',
    'libsqlite3-dev',
  ])
  .runCmd(websocatInstall, { user: 'root' })
  .setStartCmd(
    'sudo websocat -b --exit-on-eof ws-l:0.0.0.0:8081 tcp:127.0.0.1:22',
    waitForPort(8081)
  )

console.log(`Building E2B template "${TEMPLATE_NAME}" (this can take several minutes)…`)

await Template.build(template, TEMPLATE_NAME, {
  cpuCount: 4,
  memoryMB: 4096,
  onBuildLogs: defaultBuildLogger(),
})

console.log(`Done. Set E2B_SANDBOX_TEMPLATE=${TEMPLATE_NAME} in .env.local and restart the Next.js server.`)
