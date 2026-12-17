import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'

const directory = process.argv[2] ?? 'dist'
const html = await readFile(join(directory, 'index.html'), 'utf8')
const entryPath = html.match(/<script\b[^>]*\bsrc="\/?(assets\/[^"?]+\.js)"/)?.[1]
assert.ok(entryPath, 'Build SeatRelay before checking its JavaScript budget.')

const entry = await readFile(join(directory, entryPath))
const assets = (await readdir(join(directory, 'assets'))).filter((file) => file.endsWith('.js'))
const renderedSizes = await Promise.all(assets.map(async (file) => ({
  file, bytes: (await readFile(join(directory, 'assets', file))).byteLength,
})))
const largest = renderedSizes.reduce((max, asset) => asset.bytes > max.bytes ? asset : max)
console.info(`Entry ${entry.byteLength} bytes, ${gzipSync(entry).byteLength} bytes gzip. Largest chunk ${largest.file} at ${largest.bytes} bytes.`)
assert.ok(entry.byteLength <= 475_000, 'The initial JavaScript entry exceeds 475 kB.')
assert.ok(largest.bytes <= 500_000, `The ${largest.file} chunk exceeds 500 kB.`)
