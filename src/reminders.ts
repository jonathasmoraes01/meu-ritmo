import type { Activity, Habit } from "./model"

export type ReminderEvent = {
  id: string
  title: string
  time: string
  days?: number[]
  date?: string
  enabled?: boolean
}

export type QuietHours = { start: string; end: string }

const calendarDays = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA']
const encoder = new TextEncoder()

export function minutesOfDay(time: string): number {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return Number.NaN
  const [hour, minute] = time.split(':').map(Number)
  return hour * 60 + minute
}

export function localDay(date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join('-')
}

export function localTime(date = new Date()): string {
  return [date.getHours(), date.getMinutes()].map((value) => String(value).padStart(2, '0')).join(':')
}

export function isQuietTime(time: string, quiet?: QuietHours | null): boolean {
  if (!quiet) return false
  const minute = minutesOfDay(time)
  const start = minutesOfDay(quiet.start)
  const end = minutesOfDay(quiet.end)
  if (start === end) return false
  return start < end ? minute >= start && minute < end : minute >= start || minute < end
}

export function upcomingReminders(events: ReminderEvent[], date = new Date()): { event: ReminderEvent; at: Date }[] {
  return events.flatMap((event) => {
    const minute = minutesOfDay(event.time)
    if (event.enabled === false || !Number.isFinite(minute)) return []
    if (event.date) {
      const at = new Date(`${event.date}T${event.time}:00`)
      return at >= date ? [{ event, at }] : []
    }

    const days = event.days ?? [0, 1, 2, 3, 4, 5, 6]
    for (let offset = 0; offset <= 7; offset += 1) {
      const at = new Date(date.getFullYear(), date.getMonth(), date.getDate() + offset, Math.floor(minute / 60), minute % 60)
      if (at >= date && days.includes(at.getDay())) return [{ event, at }]
    }
    return []
  }).sort((first, second) => first.at.getTime() - second.at.getTime())
}

function escapeText(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/\r\n|\r|\n/g, '\\n').replace(/[,;]/g, '\\$&')
}

function foldLine(line: string): string {
  let length = 0
  let result = ''
  for (const character of line) {
    const bytes = encoder.encode(character).byteLength
    if (length + bytes > 75) {
      result += '\r\n '
      length = 1
    }
    result += character
    length += bytes
  }
  return result
}

export function exportCalendar(events: ReminderEvent[], now = new Date()): string {
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const timestamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z')
  const entries = upcomingReminders(events, midnight).flatMap(({ event, at }) => {
    const days = [...new Set(event.days ?? [0, 1, 2, 3, 4, 5, 6])].filter((day) => calendarDays[day])
    const recurrence = event.date ? [] : [days.length === 7 ? 'RRULE:FREQ=DAILY' : `RRULE:FREQ=WEEKLY;BYDAY=${days.map((day) => calendarDays[day]).join(',')}`]
    return [
      'BEGIN:VEVENT',
      `UID:${encodeURIComponent(event.id)}@meu-ritmo.local`,
      `DTSTAMP:${timestamp}`,
      `DTSTART:${localDay(at).replace(/-/g, '')}T${event.time.replace(':', '')}00`,
      ...recurrence,
      `SUMMARY:${escapeText(event.title)}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      'TRIGGER;RELATED=START:PT0S',
      `DESCRIPTION:${escapeText(event.title)}`,
      'END:VALARM',
      'END:VEVENT',
    ]
  })
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Meu Ritmo//Lembretes//PT-BR', 'CALSCALE:GREGORIAN', ...entries, 'END:VCALENDAR', ''].map(foldLine).join('\r\n')
}

export function googleCalendarUrl(event: ReminderEvent, now = new Date()): string | null {
  const next = upcomingReminders([event], now)[0]
  if (!next) return null
  const format = (date: Date) => date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z')
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const end = new Date(next.at.getTime() + 15 * 60_000)
  const query = new URLSearchParams({
    action: 'TEMPLATE',
    text: event.title,
    dates: `${format(next.at)}/${format(end)}`,
    ctz: timeZone,
  })
  if (!event.date) {
    const days = [...new Set(event.days ?? [0, 1, 2, 3, 4, 5, 6])].filter((day) => calendarDays[day])
    query.set('recur', days.length === 7 ? 'RRULE:FREQ=DAILY' : `RRULE:FREQ=WEEKLY;BYDAY=${days.map((day) => calendarDays[day]).join(',')}`)
  }
  return `https://calendar.google.com/calendar/render?${query}`
}

export async function sendNotification(title: string, body: string): Promise<void> {
  if (!('Notification' in window) || Notification.permission !== 'granted') {
    throw new Error('Autorize as notificações nas configurações do navegador.')
  }
  const registration = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : undefined
  if (registration?.active) {
    await registration.showNotification(title, { body })
    return
  }
  new Notification(title, { body })
}

const everyday = [0, 1, 2, 3, 4, 5, 6]

export const defaultActivities: Activity[] = [
  { id: 'wake', name: 'Acordar', time: '07:00', kind: 'sleep' },
  { id: 'breakfast', name: 'Café da manhã', time: '07:30', kind: 'meal' },
  { id: 'water-09', name: 'Lembrete de hidratação', time: '09:00', kind: 'water' },
  { id: 'snack-am', name: 'Lanche da manhã', time: '10:00', kind: 'meal', optional: true },
  { id: 'water-11', name: 'Lembrete de hidratação', time: '11:30', kind: 'water' },
  { id: 'lunch', name: 'Almoço', time: '12:30', kind: 'meal' },
  { id: 'water-14', name: 'Lembrete de hidratação', time: '14:00', kind: 'water' },
  { id: 'afternoon', name: 'Café da tarde', time: '15:30', kind: 'meal' },
  { id: 'water-17', name: 'Lembrete de hidratação', time: '17:00', kind: 'water' },
  { id: 'snack-pm', name: 'Lanche antes do jantar', time: '18:00', kind: 'meal', optional: true },
  { id: 'dinner', name: 'Jantar', time: '20:00', kind: 'meal' },
  { id: 'water-21', name: 'Lembrete de hidratação', time: '21:00', kind: 'water' },
  { id: 'supper', name: 'Ceia', time: '22:30', kind: 'meal', optional: true },
  { id: 'wind-down', name: 'Preparar para dormir', time: '23:45', kind: 'sleep' },
  { id: 'sleep', name: 'Dormir', time: '00:00', kind: 'sleep' },
].map((activity) => ({ ...activity, kind: activity.kind as Activity['kind'], days: [...everyday], enabled: true }))

export const defaultHabits: Habit[] = [
  { id: 'water', name: 'Beber água regularmente' },
  { id: 'fruit', name: 'Comer frutas' },
  { id: 'greens', name: 'Consumir verduras' },
  { id: 'home', name: 'Preparar refeições em casa' },
  { id: 'snack', name: 'Organizar o café da tarde' },
  { id: 'delivery', name: 'Reduzir pedidos de delivery' },
  { id: 'sleep', name: 'Dormir adequadamente' },
  { id: 'diary', name: 'Registrar alimentação' },
]

export const defaultNotificationPrefs = { enabled: false, quietEnabled: false, start: '23:00', end: '07:00' }

export type MedicationReminder = { id: string; label: string; at: string }

export function reminderEvents(activities: Activity[], medication: MedicationReminder[]): ReminderEvent[] {
  return [
    ...activities.map(({ id, name, time, days, enabled }) => ({ id, title: name, time, days, enabled })),
    ...medication.flatMap(({ id, at }) => {
      const date = new Date(at)
      return Number.isFinite(date.getTime()) ? [{ id, title: 'Lembrete pessoal', time: localTime(date), date: localDay(date) }] : []
    }),
  ]
}
