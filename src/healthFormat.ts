export function localDateTime(value = new Date()) {
  const local = new Date(value.valueOf() - value.getTimezoneOffset() * 60_000)
  return local.toISOString().slice(0, 16)
}

export function showDate(value: string) {
  const date = new Date(value.length === 10 ? value + 'T12:00' : value)
  if (!Number.isFinite(date.valueOf())) return value
  return date.toLocaleString('pt-BR', value.length === 10
    ? { dateStyle: 'short' }
    : { dateStyle: 'short', timeStyle: 'short' })
}

export function saveDownload(name: string, contents: string, type: string) {
  const url = URL.createObjectURL(new Blob([contents], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function csvCell(value: string | number) {
  const raw = String(value)
  const escaped = typeof value === 'string' && /^[\s\uFEFF]*[=+@-]/u.test(raw) ? "'" + raw : raw
  return '"' + escaped.replaceAll('"', '""') + '"'
}

export async function compressDiaryPhoto(file: File): Promise<string> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 15 * 1024 * 1024) {
    throw new Error('Escolha uma foto JPG, PNG ou WebP de até 15 MB.')
  }
  const bitmap = await createImageBitmap(file)
  try {
    const canvas = document.createElement('canvas')
    const scale = Math.min(1, 960 / Math.max(bitmap.width, bitmap.height))
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Não foi possível preparar a foto.')
    context.fillStyle = '#fff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    for (const quality of [0.76, 0.60, 0.45, 0.32]) {
      const photo = canvas.toDataURL('image/jpeg', quality)
      if (photo.length <= 350_000) return photo
    }
    throw new Error('A foto é muito grande. Selecione uma imagem menor.')
  } finally {
    bitmap.close()
  }
}
