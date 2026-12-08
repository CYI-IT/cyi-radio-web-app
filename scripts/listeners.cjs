const { readConfig } = require('../server/config.cjs')
const { connectDatabase } = require('../server/database.cjs')
const { createStreamStatus } = require('../server/stream.cjs')
const { recordListenerSample } = require('../server/listeners.cjs')

async function main() {
  const config = readConfig()
  if (!config.databaseUrl) {
    console.error('Set DATABASE_URL for the CYI Radio database.')
    process.exitCode = 1
    return
  }

  const getStreamStatus = createStreamStatus(config)
  const stats = await getStreamStatus()
  if (stats.listeners === null) {
    console.error('Listener count unavailable from Icecast.')
    process.exitCode = 1
    return
  }

  const { db, pool } = connectDatabase(config.databaseUrl)
  try {
    await recordListenerSample(db, config.stationTimezone, stats)
  } finally {
    await pool.end()
  }
}

main().catch(error => {
  console.error('Listener sampling failed', error.cause?.code ?? error.code ?? 'unknown')
  process.exitCode = 1
})
