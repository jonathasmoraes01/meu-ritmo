import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { AlarmClock, CalendarDays, Check, ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import type { Activity, Habit, RoutineStatus } from './model'
import { useStored } from './store'
import {
  defaultActivities,
  defaultHabits,
  defaultNotificationPrefs,
  isQuietTime,
  localDay,
  localTime,
  reminderEvents,
  sendNotification,
} from './reminders'
import type { MedicationReminder } from './reminders'
import './routine.css'

const emptyStatuses: RoutineStatus[] = []
const emptyMedication: MedicationReminder[] = []

const shortDays = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
const fullDays = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado']
const kinds: Record<Activity['kind'], string> = { meal: 'Refeição', water: 'Hidratação', sleep: 'Sono', other: 'Personalizada / compras' }
const statusNames = { done: 'Concluída', ignored: 'Ignorada', snoozed: 'Adiada' }

const newActivity = (): Activity => ({
  id: crypto.randomUUID(), name: '', time: '12:00', days: [0, 1, 2, 3, 4, 5, 6], kind: 'other', enabled: true,
})

function updateStatus(
  entries: RoutineStatus[], date: string, activityId: string,
  status?: RoutineStatus['status'], until?: string,
) {
  const others = entries.filter((entry) => entry.date !== date || entry.activityId !== activityId)
  return status ? [...others, { id: `${date}/${activityId}`, date, activityId, status, ...(until ? { until } : {}) }] : others
}

function weekAt(offset: number): Date[] {
  const monday = new Date()
  const weekday = (monday.getDay() + 6) % 7
  monday.setDate(monday.getDate() - weekday + offset * 7)
  return Array.from({ length: 7 }, (_, index) => new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + index))
}

function dateLabel(value: string) {
  return new Date(`${value}T12:00:00`).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })
}

function shiftDay(value: string, offset: number) {
  const day = new Date(`${value}T12:00:00`)
  day.setDate(day.getDate() + offset)
  return localDay(day)
}

export function ReminderMonitor() {
  const [activities] = useStored('routine', defaultActivities)
  const [statuses, setStatuses] = useStored('routineStatus', emptyStatuses)
  const [prefs] = useStored('notificationPrefs', defaultNotificationPrefs)
  const [medication] = useStored('medication-reminders', emptyMedication)
  const [announcement, setAnnouncement] = useState<{ events: { title: string; id: string; date: string }[] } | null>(null)
  const sent = useRef(new Set<string>())

  useEffect(() => {
    if (!prefs.enabled) return
    const events = reminderEvents(activities, medication)
    const check = () => {
      if (document.hidden) return
      const now = new Date()
      const day = localDay(now)
      const time = localTime(now)
      if (isQuietTime(time, prefs.quietEnabled ? prefs : null)) return

      const custom = events.filter((event) => event.enabled !== false && time === event.time &&
        (event.date ? event.date === day : event.days?.includes(now.getDay())) &&
        !statuses.some((status) => status.activityId === event.id && status.date === day))
        .map((event) => ({ title: event.title, id: event.id, date: day, key: `${event.id}:${day}T${time}` }))

      const snoozed = statuses.flatMap((status) => {
        if (status.status !== 'snoozed' || !status.until) return []
        const at = new Date(status.until)
        if (localDay(at) !== day || localTime(at) !== time) return []
        const event = events.find(({ id, enabled }) => id === status.activityId && enabled !== false)
        return event ? [{ title: event.title, id: event.id, date: status.date, key: `${event.id}:${status.until}` }] : []
      })

      const due = [...custom, ...snoozed].filter((item) => !sent.current.has(item.key))
      if (!due.length) return
      due.forEach(({ key }) => sent.current.add(key))
      if (sent.current.size > 200) sent.current = new Set([...sent.current].slice(-100))
      setAnnouncement({ events: due })
      if ('Notification' in window && Notification.permission === 'granted') {
        void sendNotification('Meu Ritmo', due.map(({ title }) => title).join(' · ')).catch(() => undefined)
      }
    }
    check()
    const timer = window.setInterval(check, 15_000)
    document.addEventListener('visibilitychange', check)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
    }
  }, [activities, statuses, prefs, medication])

  if (!announcement || !prefs.enabled) return null
  const canSnooze = announcement.events.some((event) => activities.some(({ id }) => id === event.id))
  return (
    <aside className="rhythm-reminder" role="status">
      <strong><AlarmClock size={18} aria-hidden="true" /> Lembrete do Meu Ritmo</strong>
      <p>{announcement.events.map(({ title }) => title).join(' · ')}</p>
      <div className="row">
        {canSnooze && <button type="button" className="secondary" onClick={() => {
          const until = new Date(Date.now() + 10 * 60_000).toISOString()
          setStatuses((old) => announcement.events.reduce((items, event) => activities.some(({ id }) => id === event.id)
            ? updateStatus(items, event.date, event.id, 'snoozed', until) : items, old))
          setAnnouncement(null)
        }}>Adiar 10 min</button>}
        <button type="button" className="button" onClick={() => setAnnouncement(null)}>Fechar</button>
      </div>
    </aside>
  )
}

export default function Routine() {
  const [activities, setActivities] = useStored('routine', defaultActivities)
  const [statuses, setStatuses] = useStored('routineStatus', emptyStatuses)
  const [habits, setHabits] = useStored('habits', defaultHabits)
  const [checks, setChecks] = useStored<Record<string, string[]>>('habitChecks', {})
  const [motivation, setMotivation] = useStored('habitMotivation', false)
  const [date, setDate] = useState(localDay)
  const [week, setWeek] = useState(0)
  const [activityDraft, setActivityDraft] = useState<Activity | null>(null)
  const [habitDraft, setHabitDraft] = useState<Habit | null>(null)
  const [result, setResult] = useState('')
  const habitsHeading = useRef<HTMLHeadingElement>(null)
  const today = localDay()
  const selectedWeekday = new Date(`${date}T12:00:00`).getDay()
  const currentWeek = weekAt(week)
  const dayActivities = activities.filter(({ days }) => days.includes(selectedWeekday)).sort((first, second) => {
    const clockOrder = (time: string) => time === '00:00' ? '24:00' : time
    return clockOrder(first.time).localeCompare(clockOrder(second.time))
  })
  const weeklyMarks = habits.reduce((total, habit) => total + currentWeek.filter((day) => checks[localDay(day)]?.includes(habit.id)).length, 0)

  const saveActivity = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!activityDraft?.name.trim() || !activityDraft.days.length) return
    setActivities((old) => [...old.filter(({ id }) => id !== activityDraft.id), { ...activityDraft, name: activityDraft.name.trim() }])
    setActivityDraft(null)
    setResult('Atividade salva.')
  }

  const saveHabit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!habitDraft?.name.trim()) return
    const saved = { ...habitDraft, name: habitDraft.name.trim() }
    setHabits((old) => old.some(({ id }) => id === saved.id) ? old.map((habit) => habit.id === saved.id ? saved : habit) : [...old, saved])
    setHabitDraft(null)
    setResult('Hábito salvo.')
  }

  return (
    <div className="stack rhythm-routine">
      <header className="rhythm-page-heading">
        <div><h1>Rotina e hábitos</h1><p className="muted">Seus horários, lembretes e hábitos da semana.</p></div>
        <button type="button" className="secondary" onClick={() => {
          habitsHeading.current?.focus({ preventScroll: true })
          habitsHeading.current?.scrollIntoView({ block: 'start' })
        }}>Ver hábitos</button>
      </header>
      <p className="rhythm-feedback" role="status">{result}</p>

      <section className="panel stack" aria-labelledby="routine-title">
        <div className="rhythm-section-title">
          <div><h2 id="routine-title"><AlarmClock size={20} aria-hidden="true" /> Rotina diária</h2><p className="muted">{dateLabel(date)}</p></div>
          <button type="button" className="button" onClick={() => setActivityDraft(newActivity())}><Plus size={18} aria-hidden="true" /> Atividade</button>
        </div>
        <div className="rhythm-time-nav">
          <button type="button" className="secondary" aria-label="Dia anterior" onClick={() => setDate(shiftDay(date, -1))}><ChevronLeft size={18} aria-hidden="true" /></button>
          <label><span>Dia da rotina</span><input type="date" value={date} onChange={(event) => event.target.value && setDate(event.target.value)} /></label>
          <button type="button" className="secondary" aria-label="Próximo dia" onClick={() => setDate(shiftDay(date, 1))}><ChevronRight size={18} aria-hidden="true" /></button>
          {date !== today && <button type="button" className="secondary" onClick={() => setDate(today)}>Hoje</button>}
        </div>
        {activityDraft && <form className="stack rhythm-editor" onSubmit={saveActivity}>
          <h3>{activities.some(({ id }) => id === activityDraft.id) ? 'Editar atividade' : 'Nova atividade'}</h3>
          <div className="rhythm-fields">
            <label>Nome<input autoFocus required maxLength={100} value={activityDraft.name} onChange={(event) => setActivityDraft({ ...activityDraft, name: event.target.value })} /></label>
            <label>Horário<input type="time" required value={activityDraft.time} onChange={(event) => setActivityDraft({ ...activityDraft, time: event.target.value })} /></label>
            <label>Tipo<select value={activityDraft.kind} onChange={(event) => setActivityDraft({ ...activityDraft, kind: event.target.value as Activity['kind'] })}>
              {Object.entries(kinds).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
            </select></label>
          </div>
          <fieldset className="rhythm-days">
            <legend>Dias da semana</legend>
            {shortDays.map((day, index) => <button type="button" className="secondary" key={day} aria-label={fullDays[index]} aria-pressed={activityDraft.days.includes(index)} onClick={() => setActivityDraft({
              ...activityDraft,
              days: activityDraft.days.includes(index) ? activityDraft.days.filter((item) => item !== index) : [...activityDraft.days, index],
            })}>{day}</button>)}
          </fieldset>
          <label className="rhythm-check"><input type="checkbox" checked={activityDraft.enabled} onChange={(event) => setActivityDraft({ ...activityDraft, enabled: event.target.checked })} /> Incluir nos lembretes</label>
          <label className="rhythm-check"><input type="checkbox" checked={Boolean(activityDraft.optional)} onChange={(event) => setActivityDraft({ ...activityDraft, optional: event.target.checked })} /> Atividade opcional</label>
          <div className="row">
            <button type="submit" className="button" disabled={!activityDraft.name.trim() || !activityDraft.days.length}>Salvar atividade</button>
            <button type="button" className="secondary" onClick={() => setActivityDraft(null)}>Cancelar</button>
            {activities.some(({ id }) => id === activityDraft.id) && <button type="button" className="secondary" onClick={() => {
              if (!window.confirm('Excluir esta atividade da rotina?')) return
              setActivities((old) => old.filter(({ id }) => id !== activityDraft.id))
              setActivityDraft(null)
              setResult('Atividade excluída.')
            }}>Excluir atividade</button>}
          </div>
        </form>}
        {!dayActivities.length && <p className="muted">Nenhuma atividade neste dia. Você pode criar uma atividade acima.</p>}
        <ul className="rhythm-activity-list">
          {dayActivities.map((activity) => {
            const entry = statuses.find(({ date: entryDate, activityId }) => entryDate === date && activityId === activity.id)
            const status = entry?.status
            const setStatus = (next?: RoutineStatus['status']) => {
              const until = next === 'snoozed' ? new Date(Date.now() + 10 * 60_000).toISOString() : undefined
              setStatuses((old) => updateStatus(old, date, activity.id, next, until))
              setResult(next ? `${activity.name} · ${statusNames[next]}${until ? ' por 10 min' : ''}.` : `Registro de ${activity.name} desfeito.`)
            }
            return <li key={activity.id}>
              <time>{activity.time}</time>
              <div className="rhythm-activity-name"><strong>{activity.name}</strong><small className="muted">{[kinds[activity.kind], activity.optional && 'Opcional', !activity.enabled && 'Lembrete desativado', status && statusNames[status]].filter(Boolean).join(' · ')}</small></div>
              <div className="rhythm-activity-actions">
                <button type="button" className="secondary" aria-label={status === 'done' ? `Desfazer ${activity.name}` : `Concluir ${activity.name}`} onClick={() => setStatus(status === 'done' ? undefined : 'done')} aria-pressed={status === 'done'}><Check size={17} aria-hidden="true" /></button>
                <details>
                  <summary className="secondary" aria-label={`Mais ações de ${activity.name}`}>⋯</summary>
                  <div className="rhythm-activity-menu">
                    <button type="button" className="secondary" onClick={(event) => {
                      setActivityDraft(activity)
                      event.currentTarget.closest('details')?.removeAttribute('open')
                      requestAnimationFrame(() => document.querySelector('.rhythm-editor input')?.scrollIntoView({ block: 'nearest' }))
                    }}>Editar</button>
                    {date === today && activity.enabled && <button type="button" className="secondary" onClick={(event) => { setStatus('snoozed'); event.currentTarget.closest('details')?.removeAttribute('open') }}>Adiar 10 min</button>}
                    <button type="button" className="secondary" onClick={(event) => { setStatus(status === 'ignored' ? undefined : 'ignored'); event.currentTarget.closest('details')?.removeAttribute('open') }}>{status === 'ignored' ? 'Desfazer' : 'Ignorar neste dia'}</button>
                    {status && status !== 'ignored' && <button type="button" className="secondary" onClick={(event) => { setStatus(); event.currentTarget.closest('details')?.removeAttribute('open') }}>Desfazer registro</button>}
                  </div>
                </details>
              </div>
            </li>
          })}
        </ul>
      </section>

      <section className="panel stack" aria-labelledby="habits-title">
        <div className="rhythm-section-title">
          <div><h2 id="habits-title" ref={habitsHeading} tabIndex={-1}><CalendarDays size={20} aria-hidden="true" /> Meus hábitos</h2><p className="muted">{weeklyMarks} {weeklyMarks === 1 ? 'registro' : 'registros'} nesta semana</p></div>
          <button type="button" className="button" onClick={() => setHabitDraft({ id: crypto.randomUUID(), name: '' })}><Plus size={18} aria-hidden="true" /> Hábito</button>
        </div>
        <div className="rhythm-time-nav">
          <button type="button" className="secondary" aria-label="Semana anterior" onClick={() => setWeek((value) => value - 1)}><ChevronLeft size={18} aria-hidden="true" /></button>
          <strong>{currentWeek[0].toLocaleDateString('pt-BR')} a {currentWeek[6].toLocaleDateString('pt-BR')}</strong>
          <button type="button" className="secondary" aria-label="Próxima semana" disabled={week >= 0} onClick={() => setWeek((value) => value + 1)}><ChevronRight size={18} aria-hidden="true" /></button>
        </div>
        <label className="rhythm-check"><input type="checkbox" checked={motivation} onChange={(event) => setMotivation(event.target.checked)} /> Mostrar sequências e conquistas</label>
        {motivation && weeklyMarks > 0 && <p className="rhythm-achievement">Você registrou hábitos nesta semana. Cada registro ajuda a entender sua rotina.</p>}
        {habitDraft && <form className="stack rhythm-editor" onSubmit={saveHabit}>
          <h3>{habits.some(({ id }) => id === habitDraft.id) ? 'Editar hábito' : 'Novo hábito'}</h3>
          <label>Nome<input autoFocus required maxLength={100} value={habitDraft.name} onChange={(event) => setHabitDraft({ ...habitDraft, name: event.target.value })} /></label>
          <div className="row">
            <button type="submit" className="button" disabled={!habitDraft.name.trim()}>Salvar hábito</button>
            <button type="button" className="secondary" onClick={() => setHabitDraft(null)}>Cancelar</button>
            {habits.some(({ id }) => id === habitDraft.id) && <button type="button" className="secondary" onClick={() => {
              if (!window.confirm('Excluir este hábito e suas marcações?')) return
              setHabits((old) => old.filter(({ id }) => id !== habitDraft.id))
              setChecks((old) => Object.fromEntries(Object.entries(old).map(([day, ids]) => [day, ids.filter((id) => id !== habitDraft.id)])))
              setHabitDraft(null)
              setResult('Hábito excluído.')
            }}>Excluir hábito</button>}
          </div>
        </form>}
        {!habits.length && <p className="muted">Adicione um hábito para acompanhá-lo aqui.</p>}
        {habits.map((habit) => {
          let streak = 0
          let day = checks[today]?.includes(habit.id) ? today : shiftDay(today, -1)
          while (checks[day]?.includes(habit.id)) {
            streak += 1
            day = shiftDay(day, -1)
          }
          return <div className="rhythm-habit" key={habit.id}>
            <div><button type="button" className="rhythm-text-button" onClick={() => setHabitDraft(habit)} aria-label={`Editar hábito ${habit.name}`}>{habit.name}</button>
              {motivation && streak > 0 && <small className="muted"> · {streak} {streak === 1 ? 'dia seguido' : 'dias seguidos'}</small>}</div>
            <div className="rhythm-habit-days">{currentWeek.map((dateOfWeek) => {
              const dayKey = localDay(dateOfWeek)
              const active = Boolean(checks[dayKey]?.includes(habit.id))
              return <button className="secondary" type="button" key={dayKey} disabled={dayKey > today} aria-pressed={active}
                aria-label={`${shortDays[dateOfWeek.getDay()]} · ${habit.name} · ${dateLabel(dayKey)}`} onClick={() => setChecks((old) => {
                  const chosen = old[dayKey] ?? []
                  return { ...old, [dayKey]: chosen.includes(habit.id) ? chosen.filter((id) => id !== habit.id) : [...chosen, habit.id] }
                })}>{shortDays[dateOfWeek.getDay()]}{active && <Check size={13} aria-hidden="true" />}</button>
            })}</div>
          </div>
        })}
      </section>
    </div>
  )
}
