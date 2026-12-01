function publicUrl(env, key, fallback, production) {
  try {
    const url = new URL(env[key] ?? fallback)
    const protocols = production ? ['https:'] : ['http:', 'https:']
    if (protocols.includes(url.protocol) && !url.username && !url.password) return url
  } catch {
    // Report the variable name without echoing its value.
  }
  throw new Error(`${key} must be a valid ${production ? 'HTTPS' : 'HTTP or HTTPS'} URL without credentials`)
}

const mailgunHosts = new Map([
  ['US', 'api.mailgun.net'],
  ['EU', 'api.eu.mailgun.net'],
  ['AU', 'api.au.mailgun.net'],
])

function readMailgun(env) {
  const apiKey = env.MAILGUN_API_KEY?.trim()
  if (!apiKey) return null

  const domain = (env.MAILGUN_DOMAIN ?? 'connectcyi.org').trim().toLowerCase()
  if (domain.length > 253 || !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(domain)) {
    throw new Error('MAILGUN_DOMAIN must be a sending domain such as connectcyi.org')
  }
  const host = mailgunHosts.get((env.MAILGUN_REGION ?? 'US').trim().toUpperCase())
  if (!host) throw new Error('MAILGUN_REGION must be US, EU or AU')
  return { apiKey, messagesUrl: `https://${host}/v3/${domain}/messages` }
}

function readConfig(env = process.env) {
  const nodeEnv = env.NODE_ENV ?? 'development'
  if (!['development', 'test', 'production'].includes(nodeEnv)) {
    throw new Error('NODE_ENV must be development, test or production')
  }
  const production = nodeEnv === 'production'
  const port = Number(env.PORT ?? 3000)
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be a TCP port number')

  const databaseUrl = env.DATABASE_URL || null
  if (production && !databaseUrl) throw new Error('DATABASE_URL is required in production')
  if (databaseUrl) {
    const protocol = URL.canParse(databaseUrl) ? new URL(databaseUrl).protocol : null
    if (protocol !== 'postgres:' && protocol !== 'postgresql:') {
      throw new Error('DATABASE_URL must be a PostgreSQL connection URL')
    }
  }

  const sessionSecret = env.SESSION_SECRET || null
  if ((production || sessionSecret) && (!sessionSecret || Buffer.byteLength(sessionSecret) < 32)) {
    throw new Error('SESSION_SECRET must be at least 32 bytes')
  }

  const defaultOrigin = production ? 'https://live.cyiradio.com' : `http://localhost:${port}`
  const appUrl = publicUrl(env, 'PUBLIC_APP_URL', defaultOrigin, production)
  if (appUrl.href !== `${appUrl.origin}/`) throw new Error('PUBLIC_APP_URL must be an origin')

  const stationTimezone = env.STATION_TIMEZONE ?? 'Africa/Accra'
  try {
    new Intl.DateTimeFormat('en', { timeZone: stationTimezone })
  } catch {
    throw new Error('STATION_TIMEZONE must be an IANA timezone')
  }

  const chatTransport = env.CHAT_TRANSPORT ?? (production ? 'polling' : 'socket.io')
  if (!['polling', 'socket.io'].includes(chatTransport)) {
    throw new Error('CHAT_TRANSPORT must be polling or socket.io')
  }
  const chatRetentionDays = Number(env.CHAT_RETENTION_DAYS ?? 30)
  if (!Number.isInteger(chatRetentionDays) || chatRetentionDays < 1 || chatRetentionDays > 3650) {
    throw new Error('CHAT_RETENTION_DAYS must be a whole number from 1 to 3650')
  }

  return {
    production,
    port,
    databaseUrl,
    sessionSecret,
    publicAppUrl: appUrl.origin,
    mailgun: readMailgun(env),
    icecastStreamUrl: publicUrl(env, 'ICECAST_STREAM_URL', 'https://radio.cyiradio.com/live', production).href,
    icecastStatusUrl: publicUrl(env, 'ICECAST_STATUS_URL', 'https://radio.cyiradio.com/status.xsl', production).href,
    stationTimezone,
    chatTransport,
    chatRetentionDays,
  }
}

module.exports = { readConfig }
