const { between, desc, sql } = require('drizzle-orm')
const { dailyListeners } = require('./schema.cjs')

const sampleMinutes = 5
const sampleInterval = sampleMinutes * 60_000
const historyDays = 30

function listenerDay(timezone, instant) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(instant)
  const { year, month, day } = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
  return `${year}-${month}-${day}`
}

async function recordListenerSample(db, timezone, { listeners, checkedAt }) {
  if (listeners === null) return false

  const day = listenerDay(timezone, checkedAt)
  const lastSample = new Date(Math.floor(checkedAt.getTime() / sampleInterval) * sampleInterval)
  const rows = await db.insert(dailyListeners).values({
    day, peak: listeners, listenerSum: listeners, readings: 1, lastSample,
  }).onConflictDoUpdate({
    target: dailyListeners.day,
    set: {
      peak: sql`greatest(${dailyListeners.peak}, excluded.peak)`,
      listenerSum: sql`${dailyListeners.listenerSum} + excluded.listener_sum`,
      readings: sql`${dailyListeners.readings} + 1`,
      lastSample,
    },
    // App workers and cron can observe the same five-minute slot.
    setWhere: sql`${dailyListeners.lastSample} < excluded.last_sample`,
  }).returning({ day: dailyListeners.day })
  return rows.length > 0
}

function startListenerSampling(db, timezone, getStreamStatus) {
  let pending
  function collect() {
    pending ??= Promise.resolve(getStreamStatus())
      .then(stats => recordListenerSample(db, timezone, stats))
      .catch(error => console.error('Listener sampling failed', error.cause?.code ?? error.code ?? 'unknown'))
      .finally(() => { pending = undefined })
  }

  collect()
  const timer = setInterval(collect, sampleInterval)
  timer.unref()
  return () => {
    clearInterval(timer)
    return pending
  }
}

async function readListenerHistory(db, timezone, now = new Date()) {
  const today = listenerDay(timezone, now)
  const start = new Date(`${today}T00:00:00Z`)
  start.setUTCDate(start.getUTCDate() - (historyDays - 1))
  const from = start.toISOString().slice(0, 10)
  const rows = await db.select({
    day: dailyListeners.day,
    peak: dailyListeners.peak,
    listenerSum: dailyListeners.listenerSum,
    readings: dailyListeners.readings,
  }).from(dailyListeners).where(between(dailyListeners.day, from, today)).orderBy(desc(dailyListeners.day))

  return {
    today, timezone, sampleMinutes,
    days: rows.map(({ day, peak, listenerSum, readings }) => ({ day, peak, average: listenerSum / readings, readings })),
  }
}

module.exports = { recordListenerSample, startListenerSampling, readListenerHistory }
