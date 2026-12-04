/**
 * Dependency-free ZIP writer (stored, no compression).
 *
 * Used by the product page to ship "Download All Product Images (.ZIP)"
 * without adding a package: every file is already a JPEG or an SVG, so
 * storing them uncompressed is both correct and fast.
 */

const crcTable = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n += 1) {
    let c = n
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c >>> 0
  }
  return table
})()

function crc32(bytes: Uint8Array) {
  let c = 0xffffffff
  for (let i = 0; i < bytes.length; i += 1) c = crcTable[(c ^ bytes[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

type Entry = { name: string; data: Uint8Array; crc: number; offset: number }

function dosDateTime(date: Date) {
  const time = (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2)
  const day = ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate()
  return { time, day }
}

function buildZip(entries: Entry[]) {
  const chunks: Uint8Array[] = []
  let offset = 0
  const encoder = new TextEncoder()
  const { time, day } = dosDateTime(new Date())

  entries.forEach(entry => {
    entry.offset = offset
    const name = encoder.encode(entry.name)
    const header = new Uint8Array(30 + name.length)
    const view = new DataView(header.buffer)
    view.setUint32(0, 0x04034b50, true)
    view.setUint16(4, 20, true)
    view.setUint16(6, 0, true)
    view.setUint16(8, 0, true) // stored
    view.setUint16(10, time, true)
    view.setUint16(12, day, true)
    view.setUint32(14, entry.crc, true)
    view.setUint32(18, entry.data.length, true)
    view.setUint32(22, entry.data.length, true)
    view.setUint16(26, name.length, true)
    view.setUint16(28, 0, true)
    header.set(name, 30)
    chunks.push(header, entry.data)
    offset += header.length + entry.data.length
  })

  const centralStart = offset
  entries.forEach(entry => {
    const name = encoder.encode(entry.name)
    const record = new Uint8Array(46 + name.length)
    const view = new DataView(record.buffer)
    view.setUint32(0, 0x02014b50, true)
    view.setUint16(4, 20, true)
    view.setUint16(6, 20, true)
    view.setUint16(8, 0, true)
    view.setUint16(10, 0, true)
    view.setUint16(12, time, true)
    view.setUint16(14, day, true)
    view.setUint32(16, entry.crc, true)
    view.setUint32(20, entry.data.length, true)
    view.setUint32(24, entry.data.length, true)
    view.setUint16(28, name.length, true)
    view.setUint16(30, 0, true)
    view.setUint16(32, 0, true)
    view.setUint16(34, 0, true)
    view.setUint16(36, 0, true)
    view.setUint32(38, 0, true)
    view.setUint32(42, entry.offset, true)
    record.set(name, 46)
    chunks.push(record)
    offset += record.length
  })

  const end = new Uint8Array(22)
  const endView = new DataView(end.buffer)
  endView.setUint32(0, 0x06054b50, true)
  endView.setUint16(8, entries.length, true)
  endView.setUint16(10, entries.length, true)
  endView.setUint32(12, offset - centralStart, true)
  endView.setUint32(16, centralStart, true)
  chunks.push(end)

  return new Blob(chunks as BlobPart[], { type: 'application/zip' })
}

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 4000)
}

/** Fetches each file, zips it and triggers a single browser download. */
export async function downloadZip(files: { name: string; url: string }[], zipName: string) {
  const entries: Entry[] = []
  for (const file of files) {
    try {
      const response = await fetch(file.url)
      if (!response.ok) continue
      const data = new Uint8Array(await response.arrayBuffer())
      if (!data.length) continue
      entries.push({ name: file.name, data, crc: crc32(data), offset: 0 })
    } catch {
      /* a single unreadable file must not fail the whole archive */
    }
  }
  if (!entries.length) return 0
  saveBlob(buildZip(entries), zipName)
  return entries.length
}

export { saveBlob }

/** Zips in-memory text files (used for the downloadable Chrome extension). */
export function zipTextFiles(files: { name: string; content: string }[]): Blob {
  const encoder = new TextEncoder()
  const entries: Entry[] = files.map(file => {
    const data = encoder.encode(file.content)
    return { name: file.name, data, crc: crc32(data), offset: 0 }
  })
  return buildZip(entries)
}

/** Triggers a browser download for a generated archive. */
export function downloadBlob(blob: Blob, filename: string) {
  saveBlob(blob, filename)
}
