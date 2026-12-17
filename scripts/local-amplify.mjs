import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const run = promisify(execFile)

export async function amplifyLocal(args, signal) {
  const { stdout } = await run('aws', ['amplifygen3', 'local', ...args, '--output', 'json'], {
    env: { ...process.env, AWS_PAGER: '', AWS_AMPLIFY_TELEMETRY: '0' },
    signal,
    timeout: 20_000,
  })
  return JSON.parse(stdout)
}

export function loopbackUrl(value) {
  const url = URL.canParse(value) ? new URL(value) : null
  if (!url || url.protocol !== 'http:' || url.username || url.password
      || !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) return null
  return url
}
