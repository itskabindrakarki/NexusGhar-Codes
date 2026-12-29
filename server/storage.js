import multer from 'multer'
import sharp from 'sharp'
import { randomUUID, randomBytes, createCipheriv, createDecipheriv } from 'node:crypto'
import { writeFile, readFile, mkdir } from 'node:fs/promises'
import path from 'node:path'
import { env } from './db.js'
import { need } from './core.js'
const folder = path.resolve(env.UPLOAD_DIR || 'storage'),
  key = Buffer.from(env.FILE_KEY, 'hex')
export const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 8, fieldSize: 10000 },
}).single('file')
export async function sealImage(file, size = 2000) {
  need(file, 400, 'Please attach an image.')
  let data
  try {
    const img = sharp(file.buffer, { limitInputPixels: 24000000, failOn: 'error' })
    const m = await img.metadata()
    if (!['png', 'jpeg', 'webp'].includes(m.format) || m.pages > 1) throw Error()
    data = await img
      .rotate()
      .resize({ width: size, height: size, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 88 })
      .toBuffer()
  } catch {
    need(false, 400, 'Use a valid JPG, PNG or WebP image under 24 megapixels.')
  }
  const iv = randomBytes(12),
    cipher = createCipheriv('aes-256-gcm', key, iv)
  const body = Buffer.concat([cipher.update(data), cipher.final()])
  return Buffer.concat([iv, cipher.getAuthTag(), body])
}
export async function storeImage(file, size = 2000) {
  const sealed = await sealImage(file, size)
  const name = randomUUID()
  await mkdir(folder, { recursive: true, mode: 0o700 })
  await writeFile(path.join(folder, name), sealed, {
    mode: 0o600,
    flag: 'wx',
  })
  return name
}
export async function openImage(name) {
  need(name, 404, 'File unavailable')
  const data = await readFile(path.join(folder, name))
  return revealImage(data)
}
export function revealImage(data) {
  const d = createDecipheriv('aes-256-gcm', key, data.subarray(0, 12))
  d.setAuthTag(data.subarray(12, 28))
  return { type: 'image/webp', binary: Buffer.concat([d.update(data.subarray(28)), d.final()]) }
}
