import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const snapshotPath = resolve(__dirname, '../prisma/dev-snapshot.sql')
const container = process.env.PG_CONTAINER || 'bonbon-postgres'
const dbUser = process.env.PG_USER || 'bonbon'
const dbName = process.env.PG_DB || 'bonbon_admin'

const action = process.argv[2]

function resolveDockerBin() {
  const probe = spawnSync('docker', ['--version'], { stdio: 'ignore' })
  if (!probe.error && probe.status === 0) return 'docker'
  const winDefault = 'C:\\Program Files\\Docker\\Docker\\resources\\bin\\docker.exe'
  if (process.platform === 'win32' && existsSync(winDefault)) return winDefault
  return 'docker'
}

const dockerBin = resolveDockerBin()

function runDocker(args, input) {
  const result = spawnSync(dockerBin, args, {
    input,
    encoding: 'utf8',
    maxBuffer: 100 * 1024 * 1024
  })
  if (result.error) {
    console.error(`[db-snapshot] 无法执行 docker 命令: ${result.error.message}`)
    process.exit(1)
  }
  if (result.status !== 0) {
    if (result.stderr) console.error(result.stderr.trim())
    process.exit(result.status ?? 1)
  }
  return result.stdout ?? ''
}

if (action === 'export') {
  const sql = runDocker([
    'exec',
    container,
    'pg_dump',
    '-U',
    dbUser,
    '-d',
    dbName,
    '--clean',
    '--if-exists',
    '--no-owner',
    '--no-privileges'
  ])
  mkdirSync(dirname(snapshotPath), { recursive: true })
  writeFileSync(snapshotPath, sql, 'utf8')
  const kb = (Buffer.byteLength(sql, 'utf8') / 1024).toFixed(1)
  console.log(`[db-snapshot] 已导出数据库快照到 ${snapshotPath} (${kb} KB)`)
  console.log('[db-snapshot] 现在可以 git add server/prisma/dev-snapshot.sql 并 commit / push')
} else if (action === 'import') {
  if (!existsSync(snapshotPath)) {
    console.error(`[db-snapshot] 未找到快照文件: ${snapshotPath}`)
    console.error('[db-snapshot] 请先在有数据的电脑上运行 npm run db:export 并推送到 Git')
    process.exit(1)
  }
  const sql = readFileSync(snapshotPath, 'utf8')
  runDocker(
    ['exec', '-i', container, 'psql', '-v', 'ON_ERROR_STOP=1', '-U', dbUser, '-d', dbName],
    sql
  )
  console.log(`[db-snapshot] 已成功从 ${snapshotPath} 还原数据库`)
} else {
  console.error('用法: node scripts/db-snapshot.mjs <export|import>')
  process.exit(1)
}
