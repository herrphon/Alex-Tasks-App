import { execFileSync } from 'node:child_process'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve, dirname, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import { newRecord, pathFor, serializeRecord } from '../app/model.ts'

const [repository, destination] = process.argv.slice(2)
if (!repository || !/^[\w.-]+\/[\w.-]+$/.test(repository) || !destination) {
  console.error('Usage: npm run import-issues -- owner/repository /absolute/path/to/private-data-repo')
  process.exit(1)
}
const root = resolve(destination)
const appRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
if (!relative(appRoot, root).startsWith('..')) {
  console.error('Import destination must be outside this public application repository.')
  process.exit(1)
}
function api(path: string, paginate = false) {
  return JSON.parse(execFileSync('gh', ['api', path, ...(paginate ? ['--paginate', '--slurp'] : [])], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 }))
}
type Issue = {
  number: number; title: string; body: string | null; html_url: string; state: string;
  labels: { name: string }[]; assignees: { login: string }[]; pull_request?: unknown;
  created_at: string; updated_at: string; sub_issues_summary?: { total: number }
}
const issues = (api(`repos/${repository}/issues?state=all&per_page=100`, true) as Issue[][]).flat().filter(issue => !issue.pull_request)
const parents = new Map<number, number>()
for (const issue of issues) {
  if (issue.sub_issues_summary?.total || issue.labels.some(label => label.name.toLowerCase() === 'epic')) {
    for (const child of (api(`repos/${repository}/issues/${issue.number}/sub_issues?per_page=100`, true) as Issue[][]).flat()) parents.set(child.number, issue.number)
  }
}
const prefix = createHash('sha256').update(repository).digest('hex').slice(0, 8)
const idFor = (number: number) => `import-${prefix}-${number}`
let imported = 0
for (const issue of issues) {
  const record = newRecord('candidate', issue.title, issue.body || '')
  record.meta.id = idFor(issue.number)
  record.meta.source = { url: issue.html_url, number: issue.number, state: issue.state, parent: parents.get(issue.number) ?? null, labels: issue.labels.map(label => label.name) }
  record.meta.links = [issue.html_url]
  record.meta.source_assignees = issue.assignees.map(assignee => assignee.login)
  record.meta.source_created_at = issue.created_at
  record.meta.source_updated_at = issue.updated_at
  record.meta.related = [...parents.entries()].filter(([child, parent]) => child === issue.number || parent === issue.number).map(([child, parent]) => idFor(child === issue.number ? parent : child)).filter(id => issues.some(other => idFor(other.number) === id))
  record.path = pathFor(record.meta)
  const path = resolve(root, record.path)
  await mkdir(dirname(path), { recursive: true })
  try { await writeFile(path, serializeRecord(record), { flag: 'wx' }); imported++ }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error }
}
console.log(`${imported} new import candidates; ${issues.length - imported} existing files preserved. ${parents.size} parent relationships discovered.`)
