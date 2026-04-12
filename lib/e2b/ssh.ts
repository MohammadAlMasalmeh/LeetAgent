/**
 * E2B SSH uses WebSocket proxying; see https://e2b.dev/docs/sandbox/ssh-access
 * Requires a sandbox template with OpenSSH + websocat on port 8081 (e.g. template alias `ssh-ready`).
 */
export function buildSshCommand(sandboxId: string): string {
  return (
    `ssh -o 'ProxyCommand=websocat --binary -B 65536 - wss://8081-%h.e2b.app' ` +
    `user@${sandboxId}`
  )
}
