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

console.log('Pages output contains built assets and the GitHub Pages fallback page.')
