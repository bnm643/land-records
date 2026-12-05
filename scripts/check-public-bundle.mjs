#!/usr/bin/env node
/** Fail the production build if the shipped site still carries the old personal tool. */
import fs from 'node:fs'
import path from 'node:path'

const root = process.cwd()
const dist = path.join(root, 'dist')
const forbidden = [
  'Walk the receipts',
  'Downstream seniors',
  'Basin 34',
  'bnm.farm',
  'water.bnm',
  'ticks.bnm',
  '34-13725',
  '34-00600',
  '34-00606',
  'Bruce',
  'McCray',
  'usually dry',
  'moved farther',
  'Ferris Slough',
  'home media',
]
const leaked = [
  'docs',
  'PLAN.md',
  'private',
  'data/wd34-pods.geojson',
  'data/landsat',
  'data/manifest.json',
  'data/gages.geojson',
]

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name)
    const stat = fs.statSync(full)
    if (stat.isDirectory()) walk(full, out)
    else out.push(full)
  }
  return out
}

const problems = []
for (const rel of leaked) {
  if (fs.existsSync(path.join(dist, rel))) problems.push(`shipped ${rel}`)
}
const textFiles = walk(dist).filter(file => /\.(html|js|css|svg)$/.test(file))
for (const file of textFiles) {
  const text = fs.readFileSync(file, 'utf8')
  for (const phrase of forbidden) {
    if (text.includes(phrase)) problems.push(`${path.relative(dist, file)} contains ${JSON.stringify(phrase)}`)
  }
}
if (!fs.existsSync(path.join(dist, 'data', 'layers.json'))) {
  problems.push('dist/data/layers.json is missing')
}
if (problems.length) {
  console.error(problems.join('\n'))
  process.exit(1)
}
console.log(`Public bundle ok (${textFiles.length} text files).`)
