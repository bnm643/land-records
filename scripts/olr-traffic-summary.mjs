#!/usr/bin/env node
/** Print a privacy-safe map traffic digest from the admin summary endpoint. */

const args = process.argv.slice(2)

function flag(name, fallback = '') {
  const index = args.indexOf(name)
  if (index < 0) return fallback
  return args[index + 1] || fallback
}

const days = Math.min(30, Math.max(1, Number(flag('--days', '1')) || 1))
const endpoint = (flag('--endpoint', process.env.OLR_EVENTS_SUMMARY_URL || 'https://api.openlandrecords.org/events/summary')).replace(/\/$/, '')
const token = process.env.EVENTS_ADMIN_TOKEN || flag('--token')
const asJson = args.includes('--json')

if (!token) {
  console.error('Set EVENTS_ADMIN_TOKEN or pass --token. The summary endpoint is admin-only.')
  process.exit(1)
}

const url = `${endpoint}?days=${days}`
const response = await fetch(url, {
  headers: {
    Authorization: `Bearer ${token}`,
    Accept: asJson ? 'application/json' : 'text/plain',
  },
})

const text = await response.text()
if (!response.ok) {
  console.error(`Summary request failed (${response.status}): ${text}`)
  process.exit(1)
}

if (asJson) {
  process.stdout.write(text.endsWith('\n') ? text : `${text}\n`)
} else {
  process.stdout.write(text.endsWith('\n') ? text : `${text}\n`)
}
