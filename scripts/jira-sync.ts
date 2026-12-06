import { readFile, readdir, mkdir, writeFile, rename } from 'node:fs/promises'
import { dirname, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseRecord, type RecordFile } from '../app/model.ts'
import { jiraConfigPath, jiraConfigSchema, jiraSnapshotPath, jiraSnapshotSchema, type JiraSnapshot } from '../app/jira.ts'
import { JiraClient } from './lib/jira-client.ts'
import { syncJira } from './lib/jira-sync.ts'

const args = process.argv.slice(2)
const dryRun = args.includes('--dry-run')
const directory = args.find(arg => !arg.startsWith('--'))
if (!directory) { console.error('Usage: npm run sync:jira -- /path/to/private-data-repo [--dry-run]'); process.exit(1) }
const root = resolve(directory)
const appRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
if (!relative(appRoot, root).startsWith('..')) {
  console.error('Sync data must live outside the public application repository.'); process.exit(1)
}

try {
  const config = jiraConfigSchema.parse(JSON.parse(await readFile(resolve(root, jiraConfigPath), 'utf8')))
  let previous: JiraSnapshot | undefined
  try { previous = jiraSnapshotSchema.parse(JSON.parse(await readFile(resolve(root, jiraSnapshotPath), 'utf8'))) }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw new Error('Existing Jira snapshot is invalid; refusing to overwrite it.') }
  const records: RecordFile[] = []
  for (const folder of ['data/tasks', 'data/imports']) {
    let files: string[]
    try { files = await readdir(resolve(root, folder)) }
    catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') continue; throw error }
    for (const file of files.filter(file => file.endsWith('.md'))) {
      const path = `${folder}/${file}`
      try { records.push(parseRecord(await readFile(resolve(root, path), 'utf8'), path)) }
      catch { throw new Error(`Invalid record at ${path}; sync stopped without replacing its previous snapshot.`) }
    }
  }
  const token = process.env.JIRA_API_TOKEN
  const client = token ? new JiraClient(config, token) : null
  const repository = process.env.GITHUB_REPOSITORY
  const run = process.env.GITHUB_RUN_ID
  const runUrl = repository && /^[\w.-]+\/[\w.-]+$/.test(repository) && run && /^\d+$/.test(run) ? `https://github.com/${repository}/actions/runs/${run}` : null
  const snapshot = await syncJira({ config, records, previous, fetchTicket: client ? key => client.ticket(key) : undefined, runUrl })
  const serialized = `${JSON.stringify(snapshot, null, 2)}\n`
  if (!dryRun) {
    const path = resolve(root, jiraSnapshotPath)
    await mkdir(dirname(path), { recursive: true })
    const temp = `${path}.${process.pid}.tmp`
    await writeFile(temp, serialized)
    await rename(temp, path)
  }
  const entries = Object.values(snapshot.issues)
  console.log(`Jira sync${dryRun ? ' (dry run)' : ''}: ${snapshot.state}; ${entries.length} selected tickets, ${entries.filter(entry => entry.error).length} failed.`)
  if (snapshot.state === 'not_configured') console.log('Setup required: add JIRA_API_TOKEN to private-repository Actions secrets.')
  if (snapshot.state === 'error' || snapshot.state === 'partial') process.exitCode = 1
} catch (error) {
  // Do not emit HTTP bodies, credentials, private titles, or full parser dumps into Actions logs.
  console.error(error instanceof Error && !error.message.includes('[') ? error.message : 'Jira sync configuration or data validation failed.')
  process.exitCode = 1
}
