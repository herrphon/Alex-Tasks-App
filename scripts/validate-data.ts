import { readdir, readFile } from 'node:fs/promises'
import { resolve, relative } from 'node:path'
import { parseRecord, type RecordFile } from '../app/model.ts'
import { jiraConfigPath, jiraConfigSchema, jiraSnapshotPath, jiraSnapshotSchema } from '../app/jira.ts'

const root = resolve(process.argv[2] || '.')
const records: RecordFile[] = []
const errors: string[] = []
async function walk(directory: string) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = resolve(directory, entry.name)
    if (entry.isDirectory()) await walk(path)
    else if (entry.name.endsWith('.md')) {
      try { records.push(parseRecord(await readFile(path, 'utf8'), relative(root, path))) }
      catch (error) { errors.push(`${relative(root, path)}: ${error instanceof Error ? error.message : error}`) }
    }
  }
}
try { await walk(resolve(root, 'data')) }
catch (error) { console.error(`Cannot read data directory: ${error}`); process.exit(1) }
for (const [path, schema] of [[jiraConfigPath, jiraConfigSchema], [jiraSnapshotPath, jiraSnapshotSchema]] as const) {
  try { schema.parse(JSON.parse(await readFile(resolve(root, path), 'utf8'))) }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') errors.push(`${path}: invalid Jira configuration or snapshot`) }
}
const ids = new Set<string>()
for (const record of records) {
  if (ids.has(record.meta.id)) errors.push(`Duplicate ID: ${record.meta.id}`)
  ids.add(record.meta.id)
}
for (const record of records) {
  for (const field of ['people', 'teams', 'topics', 'roles', 'related'] as const) {
    for (const target of record.meta[field]) {
      if (!ids.has(target)) errors.push(`${record.path}: missing ${field} reference ${target}`)
    }
  }
}
if (errors.length) { console.error(errors.join('\n')); process.exit(1) }
console.log(`Validated ${records.length} records, unique IDs and all context references.`)
