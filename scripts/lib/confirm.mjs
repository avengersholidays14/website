import { createInterface } from 'node:readline'

/**
 * Deletion guard for maintenance scripts.
 *
 * Returns true only when the caller passed --yes or interactively typed
 * "yes". Non-interactive runs without --yes are refused so a destructive
 * script can never delete data by accident. Callers handle --dry-run
 * themselves before asking.
 */
export async function confirmDestructive(args = [], summary = '') {
  if (args.includes('--yes')) return true

  if (!process.stdin.isTTY) {
    console.error('Refusing to delete without confirmation. Re-run with --yes, or use --dry-run.')
    return false
  }

  const rl = createInterface({ input: process.stdin, output: process.stdout })
  const answer = await new Promise((resolve) =>
    rl.question(`${summary}\nType "yes" to continue: `, resolve),
  )
  rl.close()
  return String(answer).trim().toLowerCase() === 'yes'
}
