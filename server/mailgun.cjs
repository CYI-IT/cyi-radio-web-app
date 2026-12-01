async function sendPasswordReset(mailgun, email, url, lifetimeMinutes) {
  const body = new FormData()
  body.set('from', 'CYI Radio <no-reply@connectcyi.org>')
  body.set('to', email)
  body.set('subject', 'Reset your CYI Radio admin password')
  body.set('text', [
    'Open this link to reset your CYI Radio administrator password:',
    url,
    `This link expires in ${lifetimeMinutes} minutes and can be used once.`,
    'If you did not request a password reset, you can ignore this email.',
  ].join('\n\n'))
  body.set('o:tracking', 'no')
  body.set('o:tracking-clicks', 'no')
  body.set('o:tracking-opens', 'no')

  const response = await fetch(mailgun.messagesUrl, {
    method: 'POST',
    headers: { Authorization: `Basic ${Buffer.from(`api:${mailgun.apiKey}`).toString('base64')}` },
    body,
    redirect: 'error',
    signal: AbortSignal.timeout(8_000),
  })
  await response.body?.cancel()
  if (!response.ok) throw new Error('Mailgun rejected the message', { cause: { code: response.status } })
}

module.exports = { sendPasswordReset }
