import { useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import { Bell, CalendarDays, Download, Moon, Shield, UserRound } from 'lucide-react'
import type { Profile } from './model'
import { clearData, exportBackup, importBackup, useStored } from './store'
import {
  defaultActivities,
  defaultNotificationPrefs,
  exportCalendar,
  googleCalendarUrl,
  reminderEvents,
  sendNotification,
  upcomingReminders,
} from './reminders'
import type { MedicationReminder } from './reminders'
import './routine.css'

const emptyProfile: Profile = {}
const themes = { system: 'Sistema', light: 'Claro', dark: 'Escuro' }
type Theme = keyof typeof themes

function downloadText(filename: string, content: string, type: string) {
  const objectUrl = URL.createObjectURL(new Blob([content], { type }))
  const link = document.createElement('a')
  link.href = objectUrl
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 30_000)
}

function messageFrom(error: unknown) {
  return error instanceof Error ? error.message : 'Ocorreu um erro. Tente novamente.'
}

export default function Settings() {
  const [profile, setProfile] = useStored<Profile>('profile', emptyProfile)
  const [activities, setActivities] = useStored('routine', defaultActivities)
  const [theme, setTheme] = useStored<Theme>('theme', 'system')
  const [waterReference, setWaterReference] = useStored<number>('waterReference', 0)
  const [prefs, setPrefs] = useStored('notificationPrefs', defaultNotificationPrefs)
  const [medication] = useStored<MedicationReminder[]>('medication-reminders', [])
  const [includePersonal, setIncludePersonal] = useState(false)
  const [calendarSelection, setCalendarSelection] = useState('')
  const [permission, setPermission] = useState(() => typeof Notification === 'undefined' ? 'unavailable' : Notification.permission)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const events = reminderEvents(
    activities,
    includePersonal ? medication : [],
  )
  const availableEvents = upcomingReminders(events).map(({ event }) => event)
  const selected = availableEvents.find(({ id }) => id === calendarSelection) ?? availableEvents[0]
  const calendarLink = selected && googleCalendarUrl(selected)

  function announce(text: string, failed = false) {
    setMessage(failed ? '' : text)
    setError(failed ? text : '')
  }

  function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const value = (key: string) => String(fields.get(key) ?? '').trim()
    const number = (key: string) => value(key) === '' ? undefined : Number(value(key))
    const next = {
      ...profile,
      name: value('name'),
      age: number('age'),
      height: number('height'),
      initialWeight: number('initialWeight'),
      foodPreferences: value('foodPreferences'),
      medication: value('medication'),
      dose: value('dose'),
      treatmentWeeks: number('treatmentWeeks'),
      wake: value('wake') || undefined,
      sleep: value('sleep') || undefined,
    }
    setProfile(next)
    setActivities((old) => old.map((activity) => {
      const time = activity.id === 'wake' ? next.wake : activity.id === 'sleep' ? next.sleep : ''
      return time && time !== activity.time ? { ...activity, time } : activity
    }))
    setWaterReference(number('waterReference') ?? 0)
    announce('Preferências salvas neste dispositivo.')
  }

  async function enableNotifications() {
    if (typeof Notification === 'undefined') {
      announce('Este navegador não oferece permissão de notificações. Os avisos dentro do app e a exportação de calendário continuam disponíveis.', true)
      return
    }
    try {
      const state = await Notification.requestPermission()
      setPermission(state)
      if (state === 'granted') {
        setPrefs((old) => ({ ...old, enabled: true }))
        announce('Notificações autorizadas.')
      } else {
        announce('A permissão não foi concedida. Você pode ajustá-la nas configurações do navegador.', true)
      }
    } catch (failure) {
      announce(messageFrom(failure), true)
    }
  }

  async function testNotification() {
    try {
      await sendNotification('Meu Ritmo', 'Esta é uma notificação de teste.')
      announce('Notificação de teste enviada.')
    } catch (failure) {
      announce(messageFrom(failure), true)
    }
  }

  async function downloadBackup() {
    setBusy(true)
    try {
      const backup: unknown = await exportBackup()
      downloadText('meu-ritmo-backup.json', typeof backup === 'string' ? backup : JSON.stringify(backup, null, 2), 'application/json')
      announce('Backup preparado para download.')
    } catch (failure) {
      announce(messageFrom(failure), true)
    } finally {
      setBusy(false)
    }
  }

  async function loadBackup(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (!file || !window.confirm('Substituir os dados deste dispositivo pelos dados deste backup?')) return
    setBusy(true)
    try {
      await importBackup(await file.text())
      announce('Backup importado.')
    } catch (failure) {
      announce(messageFrom(failure), true)
    } finally {
      setBusy(false)
    }
  }

  async function deleteData() {
    if (!window.confirm('Apagar os dados do Meu Ritmo neste dispositivo? Você pode cancelar e exportar um backup primeiro.')) return
    setBusy(true)
    try {
      await clearData()
      announce('Os dados locais foram apagados.')
    } catch (failure) {
      announce(messageFrom(failure), true)
    } finally {
      setBusy(false)
    }
  }

  const profileFormKey = JSON.stringify([profile, waterReference, activities.find(({ id }) => id === 'wake')?.time, activities.find(({ id }) => id === 'sleep')?.time])
  return (
    <div className="stack rhythm-settings">
      <header><h1>Configurações</h1><p className="muted">Personalize o Meu Ritmo neste dispositivo.</p></header>
      <p className="rhythm-feedback" role="status">{message}</p>
      {error && <p className="rhythm-error" role="alert">{error}</p>}

      <section className="panel stack" aria-labelledby="settings-profile">
        <h2 id="settings-profile"><UserRound size={20} aria-hidden="true" /> Perfil pessoal</h2>
        <p className="muted">Os campos são opcionais. O peso inicial é uma referência de perfil. Use Saúde para registrar e acompanhar as medições.</p>
        <form className="stack" onSubmit={saveProfile} key={profileFormKey}>
          <div className="rhythm-fields">
            <label>Nome<input name="name" maxLength={100} autoComplete="given-name" defaultValue={profile.name} /></label>
            <label>Idade em anos<input type="number" min="1" max="125" name="age" defaultValue={profile.age} /></label>
            <label>Altura em metros<input type="number" min="0.1" max="3" step="0.01" name="height" defaultValue={profile.height} /></label>
            <label>Peso inicial aproximado (kg)<input type="number" min="0.1" step="0.1" name="initialWeight" defaultValue={profile.initialWeight} /></label>
            <label>Acordar<input type="time" name="wake" defaultValue={activities.find(({ id }) => id === 'wake')?.time ?? profile.wake} /></label>
            <label>Dormir<input type="time" name="sleep" defaultValue={activities.find(({ id }) => id === 'sleep')?.time ?? profile.sleep} /></label>
            <label>Referência diária de água (ml)<input type="number" min="0" step="1" name="waterReference" defaultValue={waterReference || ''} /></label>
          </div>
          <label>Preferências e restrições alimentares<textarea name="foodPreferences" maxLength={500} rows={2} defaultValue={profile.foodPreferences} /></label>
          <details className="rhythm-detail">
            <summary>Informações pessoais sobre medicamento</summary>
            <div className="rhythm-fields">
              <label>Medicamento informado<input name="medication" maxLength={100} defaultValue={profile.medication} /></label>
              <label>Dose informada<input name="dose" maxLength={60} defaultValue={profile.dose} /></label>
              <label>Tempo de tratamento em semanas<input type="number" min="0" step="1" name="treatmentWeeks" defaultValue={profile.treatmentWeeks} /></label>
            </div>
            <p className="muted">Confirme a dose registrada com quem prescreveu o medicamento. Registre aplicações e sintomas na tela de medicamento.</p>
            <a href="#medicamento">Abrir registro de medicamento</a>
          </details>
          <div><button type="submit" className="button">Salvar perfil</button></div>
        </form>
      </section>

      <section className="panel stack" aria-labelledby="settings-food">
        <h2 id="settings-food">Alimentação e compras</h2>
        <div className="row">
          <a className="button secondary" href="#cardapio">Cardápio e receitas</a>
          <a className="button secondary" href="#compras">Supermercado e preferências de compra</a>
        </div>
      </section>

      <section className="panel stack" aria-labelledby="settings-theme">
        <h2 id="settings-theme"><Moon size={20} aria-hidden="true" /> Aparência</h2>
        <div className="row" role="group" aria-label="Tema">
          {Object.entries(themes).map(([key, label]) => <button className="secondary" type="button" key={key} aria-pressed={theme === key} onClick={() => {
            setTheme(key as Theme)
            announce(`Tema ${label.toLowerCase()} selecionado.`)
          }}>{label}</button>)}
        </div>
      </section>

      <section className="panel stack" aria-labelledby="settings-reminders">
        <h2 id="settings-reminders"><Bell size={20} aria-hidden="true" /> Notificações</h2>
        <label className="rhythm-check"><input type="checkbox" checked={prefs.enabled} onChange={(event) => setPrefs((old) => ({ ...old, enabled: event.target.checked }))} /> Ativar lembretes com o app aberto</label>
        <p className="muted">Escolha quais atividades geram lembretes na tela Rotina. Use o calendário para receber alertas com o aplicativo fechado.</p>
        <div className="row">
          <button type="button" className="secondary" disabled={permission === 'granted' || permission === 'unavailable'} onClick={() => void enableNotifications()}>{permission === 'granted' ? 'Notificações autorizadas' : 'Autorizar notificações'}</button>
          <button type="button" className="secondary" disabled={permission !== 'granted'} onClick={() => void testNotification()}>Testar notificação</button>
        </div>
        {permission === 'unavailable' && <p className="muted">Use os avisos dentro do aplicativo ou o calendário neste navegador. No iPhone, instale pelo menu Compartilhar do Safari e tente autorizar pelo app instalado.</p>}
        <label className="rhythm-check"><input type="checkbox" checked={prefs.quietEnabled} onChange={(event) => setPrefs((old) => ({ ...old, quietEnabled: event.target.checked }))} /> Usar horário silencioso no app</label>
        {prefs.quietEnabled && <div className="rhythm-fields">
          <label>Início<input type="time" value={prefs.start} onChange={(event) => event.target.value && setPrefs((old) => ({ ...old, start: event.target.value }))} /></label>
          <label>Fim<input type="time" value={prefs.end} onChange={(event) => event.target.value && setPrefs((old) => ({ ...old, end: event.target.value }))} /></label>
          {prefs.start === prefs.end && <p className="muted">Escolha horários diferentes para silenciar as notificações durante um intervalo.</p>}
        </div>}
      </section>

      <section className="panel stack" aria-labelledby="settings-calendar">
        <h2 id="settings-calendar"><CalendarDays size={20} aria-hidden="true" /> Agenda do celular</h2>
        <p className="muted">Baixe o ICS e importe pelo computador. Use a mesma conta do calendário no celular. O calendário gerencia seus próprios alertas e horários silenciosos. Se você alterar a rotina, atualize os eventos que já importou.</p>
        <div className="row rhythm-calendar-links">
          <a href="https://support.google.com/calendar/answer/37118?hl=pt-BR" target="_blank" rel="noopener noreferrer">Importar no Google Agenda</a>
          <a href="https://support.apple.com/pt-br/guide/calendar/icl1023/mac" target="_blank" rel="noopener noreferrer">Importar no Calendário do Mac</a>
        </div>
        {!!medication.length && <label className="rhythm-check"><input type="checkbox" checked={includePersonal} onChange={(event) => setIncludePersonal(event.target.checked)} /> Incluir lembretes pessoais com título genérico</label>}
        <div className="row">
          <button type="button" className="button" disabled={!availableEvents.length} onClick={() => {
            downloadText('meu-ritmo-lembretes.ics', exportCalendar(events), 'text/calendar;charset=utf-8')
            announce('Arquivo de calendário preparado para download.')
          }}><Download size={17} aria-hidden="true" /> Baixar calendário ICS</button>
        </div>
        {availableEvents.length ? <fieldset className="rhythm-google">
          <legend>Adicionar um lembrete ao Google Agenda</legend>
          <label>Evento<select value={selected?.id ?? ''} onChange={(event) => setCalendarSelection(event.target.value)}>
            {availableEvents.map((event) => <option key={event.id} value={event.id}>{event.time} · {event.title}</option>)}
          </select></label>
          {calendarLink && <a className="button secondary" href={calendarLink} target="_blank" rel="noopener noreferrer">Abrir no Google Agenda</a>}
        </fieldset> : <p className="muted">Ative pelo menos um lembrete na tela Rotina para exportá-lo.</p>}
      </section>

      <section className="panel stack" aria-labelledby="settings-privacy">
        <h2 id="settings-privacy"><Shield size={20} aria-hidden="true" /> Privacidade e backup</h2>
        <p className="muted">Seus dados ficam neste navegador. Limpar os dados do site ou trocar de dispositivo pode exigir a restauração de um backup. O arquivo de backup pode conter dados de saúde. Guarde-o em um local privado.</p>
        <div className="row">
          <button type="button" className="button" disabled={busy} onClick={() => void downloadBackup()}>Exportar backup</button>
          <label className="rhythm-file button secondary">Importar backup<input type="file" accept=".json,application/json" aria-label="Selecionar arquivo de backup" disabled={busy} onChange={(event) => void loadBackup(event)} /></label>
          <button type="button" className="secondary" disabled={busy} onClick={() => void deleteData()}>Apagar meus dados</button>
        </div>
      </section>
    </div>
  )
}
