import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const outputDirectory = 'dist'
const htmlPath = join(outputDirectory, 'index.html')

if (!existsSync(htmlPath)) {
  throw new Error('Production build is missing dist/index.html')
}

const html = readFileSync(htmlPath, 'utf8')
if (html.includes('/src/main.tsx')) {
  throw new Error('Pages output references the unbuilt source entry /src/main.tsx')
}

const script = html.match(/src="\/testpoject\/assets\/([^"]+\.js)"/)
const stylesheet = html.match(/href="\/testpoject\/assets\/([^"]+\.css)"/)
if (!script || !stylesheet) {
  throw new Error('Pages output must reference built JavaScript and CSS under /testpoject/assets/')
}

for (const asset of [script[1], stylesheet[1]]) {
  if (!existsSync(join(outputDirectory, 'assets', asset))) {
    throw new Error(`Pages output references a missing asset: ${asset}`)
  }
}

if (!existsSync(join(outputDirectory, '404.html'))) {
  throw new Error('Pages output is missing the GitHub Pages fallback page')
}

if (!html.includes('http-equiv="Content-Security-Policy"')) {
  throw new Error('Pages output is missing the Content-Security-Policy meta tag')
}

if (!existsSync(join(outputDirectory, 'sw.js')) || !existsSync(join(outputDirectory, 'manifest.webmanifest'))) {
  throw new Error('Pages output is missing the service worker or web app manifest')
}

if (process.argv.includes('--require-snapshot')) {
  const snapshotPath = join(outputDirectory, 'alert-snapshot.json')
  if (!existsSync(snapshotPath)) throw new Error('Pages output is missing alert-snapshot.json')
  const snapshot = JSON.parse(readFileSync(snapshotPath, 'utf8'))
  if (snapshot.version !== 2 || !('fetchedAt' in snapshot) || !('records' in snapshot)) {
    throw new Error('alert-snapshot.json does not match the expected schema')
  }
  console.log(`Snapshot: fetchedAt=${snapshot.fetchedAt} records=${snapshot.records?.length ?? 'none'} error=${snapshot.error}`)
}

console.log('Pages output contains built assets, CSP, PWA files and the GitHub Pages fallback page.')
