// Copie les icônes SVG dans dist/ (les .node.js référencent `file:xxx.svg`).
import { cpSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'

const files = [
  ['nodes/TiBillet/tibillet.svg', 'dist/nodes/TiBillet/tibillet.svg'],
  ['nodes/TiBilletTrigger/tibillet.svg', 'dist/nodes/TiBilletTrigger/tibillet.svg'],
]

for (const [from, to] of files) {
  mkdirSync(dirname(to), { recursive: true })
  cpSync(from, to)
}
console.log('icônes copiées')
