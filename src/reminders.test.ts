import { describe, expect, it } from 'vitest'
import { exportCalendar, googleCalendarUrl, isQuietTime, reminderEvents, upcomingReminders } from './reminders'

describe('lembretes e calendário', () => {
  const monday = new Date(2026, 11, 7, 13, 0)
  const weekly = { id: 'meal', title: 'Café da tarde', time: '15:30', days: [1, 3] }

  it('identifica o próximo dia habilitado sem incluir eventos desativados ou datas passadas', () => {
    const at = new Date(2026, 11, 7, 16, 0)
    const upcoming = upcomingReminders([
      weekly,
      { id: 'off', title: 'Desativado', time: '17:00', enabled: false },
      { id: 'past', title: 'Passado', time: '19:00', date: '2026-12-06' },
      { id: 'future', title: 'Compras', time: '09:00', date: '2026-12-08' },
    ], at)
    expect(upcoming.map(({ event }) => event.id)).toEqual(['future', 'meal'])
    expect(upcoming[1].at).toEqual(new Date(2026, 11, 9, 15, 30))
  })

  it('respeita final de horário silencioso e janelas que cruzam meia-noite', () => {
    const quiet = { start: '23:30', end: '07:00' }
    expect(isQuietTime('23:30', quiet)).toBe(true)
    expect(isQuietTime('00:00', quiet)).toBe(true)
    expect(isQuietTime('07:00', quiet)).toBe(false)
    expect(isQuietTime('13:00', { start: '13:00', end: '13:00' })).toBe(false)
  })

  it('exporta dias recorrentes, alarmes e um UID por lembrete', () => {
    const calendar = exportCalendar([weekly, { id: 'one', title: 'Compras', time: '11:00', date: '2026-12-08' }], monday)
    expect(calendar).toContain('DTSTART:20261207T153000')
    expect(calendar).toContain('RRULE:FREQ=WEEKLY;BYDAY=MO,WE')
    expect(calendar).toContain('UID:one@meu-ritmo.local')
    expect(calendar).toContain('TRIGGER;RELATED=START:PT0S')
    expect(calendar.match(/RRULE:/g)).toHaveLength(1)
  })

  it('escapa títulos do ICS e dobra linhas usando o tamanho de cada caractere UTF-8', () => {
    const title = 'Á'.repeat(60) + ',;\nEND:VEVENT'
    const text = exportCalendar([{ ...weekly, title }], monday)
    for (const line of text.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75)
    expect(text.replaceAll('\r\n ', '')).toContain('\\,\\;\\nEND:VEVENT')
    expect(text.match(/\r\nEND:VEVENT\r\n/g)).toHaveLength(1)
  })

  it('mantém detalhes médicos fora do evento', () => {
    const events = reminderEvents([], [{ id: 'one', label: 'Rótulo privado', at: '2026-12-08T09:00' }])
    expect(events).toEqual([{ id: 'one', title: 'Lembrete pessoal', time: '09:00', date: '2026-12-08' }])
    expect(exportCalendar(events, monday)).not.toContain('Rótulo privado')
  })

  it('monta o link do Google Agenda com o horário e a regra de repetição', () => {
    const link = googleCalendarUrl(weekly, monday)
    expect(link).not.toBeNull()
    const url = new URL(link!)
    expect(url.origin).toBe('https://calendar.google.com')
    expect(url.searchParams.get('text')).toBe('Café da tarde')
    expect(url.searchParams.get('recur')).toBe('RRULE:FREQ=WEEKLY;BYDAY=MO,WE')
  })
})
