import { useState, type FormEvent, type ReactNode } from 'react'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useStored } from './store'
import { defaultHabits } from './reminders'
import { PageTitle, Panel } from './ui'
import type { DiaryEntry, Profile, WaterEntry, WeightEntry } from './model'
import { compressDiaryPhoto, csvCell, localDateTime, saveDownload, showDate } from './healthFormat'
import './health.css'

interface Timed { id: string; at: string }
interface WellnessEntry extends Timed {
  mood?: string
  energy?: number
  hunger?: number
  satiety?: number
  symptoms?: string[]
  notes?: string
}
interface SleepEntry extends Timed {
  start: string
  end: string
  hours: number
  notes?: string
}
interface MedicationEntry extends Timed {
  name: string
  dose: string
  site?: string
  symptoms?: string[]
  appetite?: string
  energy?: number
  notes?: string
}
interface MedicationReminder extends Timed { label: string }
type Update<T> = (value: T | ((old: T) => T)) => void

const symptoms = ['Náusea', 'Constipação', 'Diarreia', 'Refluxo', 'Vômitos', 'Dor abdominal', 'Alteração de apetite']
const diarySlots = ['Café da manhã', 'Lanche da manhã', 'Almoço', 'Café da tarde', 'Jantar', 'Ceia', 'Petisco', 'Café', 'Refrigerante', 'Outra bebida', 'Fora do planejamento']
const photoLimit = 15_000_000
const byNewest = <T extends Timed>(records: T[]) => [...records].sort((a, b) => +new Date(b.at) - +new Date(a.at))
const formatNumber = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 })
const fmt = (number: number) => formatNumber.format(number)
const textVal = (form: FormData, key: string) => String(form.get(key) ?? '').trim()
const numVal = (form: FormData, key: string) => textVal(form, key) ? Number(form.get(key)) : undefined
const symptomValues = (form: FormData) => form.getAll('symptoms').map(String)
function focusForm(id: string) {
  requestAnimationFrame(() => {
    const form = document.getElementById(id)
    form?.scrollIntoView({block: 'center'})
    form?.querySelector<HTMLElement>('input, select')?.focus({preventScroll: true})
  })
}
const display = (values: (string | undefined | false)[]) => values.filter(Boolean).join(' · ')
const scaleLabel = (label: string, value?: number) => value ? label + ' ' + value + '/5' : undefined

function addOrUpdate<T extends Timed>(set: Update<T[]>, value: T) {
  set(previous => previous.some(record => record.id === value.id)
    ? previous.map(record => record.id === value.id ? value : record)
    : [...previous, value])
}

function Frame({ title, subtitle, children }: {title: string; subtitle: string; children: ReactNode}) {
  return <section className="health-page stack">
    <PageTitle title={title} subtitle={subtitle}/>
    {children}
  </section>
}

function Card({ title, children }: {title: string; children: ReactNode}) {
  return <Panel title={title} className="health-card stack">{children}</Panel>
}

function When({ value, label = 'Data e hora', name = 'at' }: {value?: string; label?: string; name?: string}) {
  return <label>{label}<input name={name} type="datetime-local" required defaultValue={value ? localDateTime(new Date(value)) : localDateTime()}/></label>
}

function Scale({ label, name, value }: {label: string; name: string; value?: number}) {
  return <label>{label}<select aria-label={label} name={name} defaultValue={value ?? ''}>
    <option value="">Não registrar</option>
    {[1, 2, 3, 4, 5].map(step => <option key={step} value={step}>{step}{step === 1 ? ' · baixa' : step === 5 ? ' · alta' : ''}</option>)}
  </select></label>
}

function SymptomFields({ current }: {current?: string[]}) {
  return <fieldset className="health-fieldset"><legend>Sintomas percebidos</legend>
    <div className="health-checks">{symptoms.map(symptom => <label key={symptom}>
      <input type="checkbox" name="symptoms" value={symptom} defaultChecked={current?.includes(symptom)}/>{symptom}
    </label>)}</div>
  </fieldset>
}

function FormActions({ edit, cancel, disabled }: {edit?: boolean; cancel: () => void; disabled?: boolean}) {
  return <div className="row health-actions">
    <button type="submit" className="button" disabled={disabled}>{edit ? 'Salvar alterações' : 'Salvar registro'}</button>
    {edit && <button className="button secondary" type="button" onClick={cancel}>Cancelar edição</button>}
  </div>
}

function History<T extends Timed>({ records, title, detail, edit, remove }: {
  records: T[]
  title: (value: T) => string
  detail: (value: T) => ReactNode
  edit: (value: T) => void
  remove: (id: string) => void
}) {
  const [confirm, setConfirm] = useState('')
  return records.length ? <ol className="health-history">{byNewest(records).map(record =>
    <li key={record.id}>
      <div className="health-history-head"><strong>{title(record)}</strong><time dateTime={record.at}>{showDate(record.at)}</time></div>
      <div>{detail(record)}</div>
      <div className="row health-actions">
        <button className="button secondary" onClick={() => {setConfirm(''); edit(record)}}>Editar</button>
        <button className="button secondary" onClick={() => setConfirm(record.id)}>Excluir</button>
      </div>
      {confirm === record.id && <div className="health-confirm row" role="group" aria-label="Confirmação">
        <span>Excluir este registro?</span>
        <button className="button" onClick={() => {remove(record.id); setConfirm('')}}>Confirmar exclusão</button>
        <button className="button secondary" onClick={() => setConfirm('')}>Cancelar</button>
      </div>}
    </li>
  )}</ol> : <p className="muted">Seus registros aparecerão aqui.</p>
}

function Diary() {
  const [entries, setEntries] = useStored<DiaryEntry[]>('diary', [])
  const [editing, setEditing] = useState<DiaryEntry>()
  const [date, setDate] = useState('')
  const [revision, setRevision] = useState(0)
  const [message, setMessage] = useState('')
  const [pending, setPending] = useState(false)
  const reset = () => {setEditing(undefined); setRevision(old => old + 1)}
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const name = textVal(form, 'name')
    if (!name) return setMessage('Informe o alimento ou a bebida.')
    const upload = form.get('photo')
    setPending(true)
    try {
      let photo = form.has('removePhoto') ? undefined : editing?.photo
      if (upload instanceof File && upload.size) photo = await compressDiaryPhoto(upload)
      const total = entries.reduce((sum, entry) => sum + (entry.id === editing?.id ? 0 : entry.photo?.length ?? 0), photo?.length ?? 0)
      if (total > photoLimit) throw new Error('O espaço reservado para fotos está cheio. Exclua fotos antigas para continuar.')
      addOrUpdate(setEntries, {
        id: editing?.id ?? crypto.randomUUID(), at: textVal(form, 'at'), name, photo,
        slot: textVal(form, 'slot'), notes: textVal(form, 'notes'),
        hunger: numVal(form, 'hunger'), satiety: numVal(form, 'satiety'), energy: numVal(form, 'energy'),
      })
      reset()
      setMessage('Registro salvo.')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível salvar a foto.')
    } finally {
      setPending(false)
    }
  }
  const filtered = entries.filter(entry => !date || localDateTime(new Date(entry.at)).slice(0, 10) === date)
  const photoUsage = entries.reduce((total, entry) => total + (entry.photo?.length ?? 0), 0)
  return <Frame title="Diário alimentar" subtitle="Refeições, petiscos e bebidas em uma só timeline.">
    <Card title={editing ? 'Editar registro' : 'Registrar alimento ou bebida'}>
      <form className="stack" id="diary-form" key={editing?.id ?? revision} onSubmit={submit}>
        <div className="health-fields">
          <label>O que você consumiu?<input required name="name" maxLength={150} defaultValue={editing?.name}/></label>
          <label>Categoria<select aria-label="Categoria" name="slot" defaultValue={editing?.slot ?? 'Almoço'}>
            {[...new Set([...diarySlots, editing?.slot].filter((slot): slot is string => Boolean(slot)))].map(slot => <option key={slot}>{slot}</option>)}
          </select></label>
          <When value={editing?.at}/>
        </div>
        <details><summary>Adicionar foto e detalhes</summary><div className="stack health-details">
          <label>Foto da refeição<input name="photo" type="file" accept="image/jpeg,image/png,image/webp"/></label>
          <small className="muted">Armazenamento de fotos usado {fmt(photoUsage / 1_000_000)} de 15 MB.</small>
          {editing?.photo && <label className="health-inline"><input type="checkbox" name="removePhoto"/>Remover foto atual</label>}
          <div className="health-fields">
            <Scale name="hunger" label="Fome" value={editing?.hunger}/>
            <Scale name="satiety" label="Saciedade" value={editing?.satiety}/>
            <Scale name="energy" label="Disposição" value={editing?.energy}/>
          </div>
          <label>Observações<textarea name="notes" rows={3} maxLength={1500} defaultValue={editing?.notes}/></label>
        </div></details>
        <FormActions edit={Boolean(editing)} cancel={reset} disabled={pending}/>
      </form>
      {message && <p role="status">{message}</p>}
    </Card>
    <Card title="Timeline">
      <div className="row health-actions"><label>Filtrar por dia<input type="date" value={date} onChange={event => setDate(event.target.value)}/></label>
      {date && <button className="button secondary" onClick={() => setDate('')}>Mostrar todos</button>}</div>
      <History records={filtered} title={entry => entry.name} edit={entry => {setEditing(entry); focusForm('diary-form')}}
        remove={id => {setEntries(old => old.filter(entry => entry.id !== id)); if (editing?.id === id) reset(); setMessage('Registro excluído.')}}
        detail={entry => <div className="stack">
          <span className="muted">{display([entry.slot, scaleLabel('Fome', entry.hunger), scaleLabel('Saciedade', entry.satiety), scaleLabel('Disposição', entry.energy)])}</span>
          {entry.notes && <p>{entry.notes}</p>}
          {entry.photo && /^data:image\/(jpeg|png|webp);base64,/.test(entry.photo) && <img className="health-photo" src={entry.photo} alt={'Foto de ' + entry.name} loading="lazy"/>}
        </div>}/>
    </Card>
  </Frame>
}

function WeightChart({ records }: {records: WeightEntry[]}) {
  const points = byNewest(records).slice(0, 12).reverse()
  if (!points.length) return <p className="muted">Registre seu peso para acompanhar a evolução.</p>
  const data = points.map(point => ({
    label: new Date(point.at).toLocaleDateString('pt-BR', {day: '2-digit', month: '2-digit'}),
    kg: point.kg,
  }))
  const column = { stroke: 'currentColor', fontSize: 12 }
  return <figure className="health-chart">
    <figcaption>{points.length === 1 ? 'Última medição em kg' : 'Últimas ' + points.length + ' medições em kg'}</figcaption>
    <ResponsiveContainer width="100%" height={220} minWidth={0}>
      <LineChart data={data} margin={{ top: 12, right: 14, bottom: 6, left: 0 }}>
        <CartesianGrid stroke="var(--border, #e0e7e3)" vertical={false}/>
        <XAxis dataKey="label" {...column}/>
        <YAxis domain={['auto', 'auto']} width={42} {...column}/>
        <Tooltip formatter={value => [fmt(Number(value)) + ' kg', 'Peso']} contentStyle={{background: 'var(--surface, Canvas)', color: 'var(--text, CanvasText)'}}/>
        <Line type="linear" dataKey="kg" stroke="var(--brand, #4b8f74)" strokeWidth={3} isAnimationActive={false} dot={{r: 4}}/>
      </LineChart>
    </ResponsiveContainer>
  </figure>
}

const periodDays = (count: number) => {
  const day = new Date()
  day.setDate(day.getDate() - count + 1)
  return localDateTime(day).slice(0, 10)
}
const withinDays = <T extends Timed>(records: T[], count: number) =>
  records.filter(record => +new Date(record.at) >= +new Date(periodDays(count) + 'T00:00') && +new Date(record.at) <= Date.now())
const mean = (numbers: number[], unit: string) => numbers.length ? fmt(numbers.reduce((sum, n) => sum + n, 0) / numbers.length) + ' ' + unit : 'Sem registros'

function Tracking() {
  const [weights, setWeights] = useStored<WeightEntry[]>('weight', [])
  const [wellness, setWellness] = useStored<WellnessEntry[]>('wellness', [])
  const [sleep, setSleep] = useStored<SleepEntry[]>('sleep', [])
  const [view, setView] = useState<'weight' | 'wellness' | 'sleep'>('weight')
  const [weightEdit, setWeightEdit] = useState<WeightEntry>()
  const [wellnessEdit, setWellnessEdit] = useState<WellnessEntry>()
  const [sleepEdit, setSleepEdit] = useState<SleepEntry>()
  const [revision, setRevision] = useState(0)
  const [message, setMessage] = useState('')
  const saved = () => {setRevision(old => old + 1); setMessage('Registro salvo.')}
  const goToForm = () => focusForm('tracking-form')
  function saveWeight(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const kg = numVal(form, 'kg')
    if (!kg || kg <= 0 || !Number.isFinite(kg)) return setMessage('Informe um peso válido.')
    addOrUpdate(setWeights, {id: weightEdit?.id ?? crypto.randomUUID(), at: textVal(form, 'at'), kg, waist: numVal(form, 'waist')})
    setWeightEdit(undefined)
    saved()
  }
  function saveWellness(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const record = {
      id: wellnessEdit?.id ?? crypto.randomUUID(), at: textVal(form, 'at'), mood: textVal(form, 'mood'),
      energy: numVal(form, 'energy'), hunger: numVal(form, 'hunger'), satiety: numVal(form, 'satiety'),
      notes: textVal(form, 'notes'), symptoms: symptomValues(form),
    }
    if (!record.mood && !record.energy && !record.hunger && !record.satiety && !record.notes && !record.symptoms.length) {
      return setMessage('Preencha ao menos um dado de bem-estar.')
    }
    addOrUpdate(setWellness, record)
    setWellnessEdit(undefined)
    saved()
  }
  function saveSleep(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const start = textVal(form, 'start')
    const end = textVal(form, 'end')
    const hours = (+new Date(end) - +new Date(start)) / 3_600_000
    if (!Number.isFinite(hours) || hours <= 0 || hours > 48) return setMessage('Confira as datas. O fim deve acontecer até 48 horas depois do início.')
    addOrUpdate(setSleep, {id: sleepEdit?.id ?? crypto.randomUUID(), at: end, start, end, hours, notes: textVal(form, 'notes')})
    setSleepEdit(undefined)
    saved()
  }
  function remove<T extends Timed>(setter: Update<T[]>, id: string, reset: () => void) {
    setter(old => old.filter(entry => entry.id !== id))
    reset()
    setMessage('Registro excluído.')
  }
  return <Frame title="Minha saúde" subtitle="Acompanhe as mudanças e registre como você se sente.">
    <div className="row health-actions" aria-label="Registro de saúde">
      {(['weight', 'wellness', 'sleep'] as const).map((option, index) => <button key={option} aria-pressed={view === option}
        className={'button' + (view === option ? '' : ' secondary')}
        onClick={() => {setView(option); setMessage('')}}>{['Peso e medidas', 'Bem-estar', 'Sono'][index]}</button>)}
    </div>
    <Card title={view === 'weight' ? 'Peso e cintura' : view === 'sleep' ? 'Registro de sono' : 'Como você está hoje?'}>
      {view === 'weight' && <form className="stack" id="tracking-form" key={weightEdit?.id ?? revision} onSubmit={saveWeight}>
        <div className="health-fields">
          <label>Peso (kg)<input name="kg" inputMode="decimal" type="number" min="0.1" step="0.01" required defaultValue={weightEdit?.kg}/></label>
          <label>Cintura (cm), opcional<input name="waist" inputMode="decimal" type="number" min="0.1" step="0.01" defaultValue={weightEdit?.waist}/></label>
          <When value={weightEdit?.at}/>
        </div>
        <FormActions edit={Boolean(weightEdit)} cancel={() => setWeightEdit(undefined)}/>
      </form>}
      {view === 'wellness' && <form className="stack" id="tracking-form" key={wellnessEdit?.id ?? revision} onSubmit={saveWellness}>
        <div className="health-fields">
          <label>Humor<select aria-label="Humor" name="mood" defaultValue={wellnessEdit?.mood ?? ''}>
            <option value="">Não registrar</option>
            {['Bem', 'Calmo', 'Neutro', 'Cansado', 'Estressado', 'Triste'].map(option => <option key={option}>{option}</option>)}
          </select></label>
          <Scale name="energy" label="Disposição" value={wellnessEdit?.energy}/>
          <Scale name="hunger" label="Fome" value={wellnessEdit?.hunger}/>
          <Scale name="satiety" label="Saciedade" value={wellnessEdit?.satiety}/>
          <When value={wellnessEdit?.at}/>
        </div>
        <SymptomFields current={wellnessEdit?.symptoms}/>
        <label>Observações<textarea name="notes" rows={3} maxLength={1500} defaultValue={wellnessEdit?.notes}/></label>
        <FormActions edit={Boolean(wellnessEdit)} cancel={() => setWellnessEdit(undefined)}/>
      </form>}
      {view === 'sleep' && <form className="stack" id="tracking-form" key={sleepEdit?.id ?? revision} onSubmit={saveSleep}>
        <div className="health-fields">
          <When name="start" label="Dormi às" value={sleepEdit?.start}/>
          <When name="end" label="Acordei às" value={sleepEdit?.end}/>
        </div>
        <label>Observações<textarea name="notes" rows={3} maxLength={1500} defaultValue={sleepEdit?.notes}/></label>
        <FormActions edit={Boolean(sleepEdit)} cancel={() => setSleepEdit(undefined)}/>
      </form>}
      {message && <p role="status">{message}</p>}
    </Card>
    {view === 'weight' && <Card title="Evolução">
      <WeightChart records={weights}/>
      <p className="muted">Média em 7 dias: {mean(withinDays(weights, 7).map(entry => entry.kg), 'kg')} · Média em 30 dias: {mean(withinDays(weights, 30).map(entry => entry.kg), 'kg')}</p>
      <History records={weights} title={entry => fmt(entry.kg) + ' kg'} detail={entry => entry.waist ? fmt(entry.waist) + ' cm de cintura' : null}
        edit={entry => {setWeightEdit(entry); goToForm()}} remove={id => remove(setWeights, id, () => {if (weightEdit?.id === id) setWeightEdit(undefined)})}/>
    </Card>}
    {view === 'wellness' && <Card title="Histórico de bem-estar">
      <p className="muted">{withinDays(wellness, 7).length} registros nos últimos 7 dias · {withinDays(wellness, 30).length} nos últimos 30 dias</p>
      <History records={wellness} title={entry => entry.mood || 'Bem-estar'} detail={entry => display([
        scaleLabel('Disposição', entry.energy), scaleLabel('Fome', entry.hunger), scaleLabel('Saciedade', entry.satiety), entry.symptoms?.join(', '), entry.notes,
      ])} edit={entry => {setWellnessEdit(entry); goToForm()}} remove={id => remove(setWellness, id, () => {if (wellnessEdit?.id === id) setWellnessEdit(undefined)})}/>
    </Card>}
    {view === 'sleep' && <Card title="Histórico de sono">
      <p className="muted">Média em 7 dias: {mean(withinDays(sleep, 7).map(entry => entry.hours), 'h')} · Média em 30 dias: {mean(withinDays(sleep, 30).map(entry => entry.hours), 'h')}</p>
      <History records={sleep} title={entry => fmt(entry.hours) + ' h de sono'} detail={entry => display([showDate(entry.start) + ' a ' + showDate(entry.end), entry.notes])}
        edit={entry => {setSleepEdit(entry); goToForm()}} remove={id => remove(setSleep, id, () => {if (sleepEdit?.id === id) setSleepEdit(undefined)})}/>
    </Card>}
  </Frame>
}

function Medication() {
  const [entries, setEntries] = useStored<MedicationEntry[]>('medication', [])
  const [profile] = useStored<Profile>('profile', {})
  const [reminders, setReminders] = useStored<MedicationReminder[]>('medication-reminders', [])
  const [editing, setEditing] = useState<MedicationEntry>()
  const [revis, setRevis] = useState(0)
  const [message, setMessage] = useState('')
  const [reminderMessage, setReminderMessage] = useState('')
  const reset = () => {setEditing(undefined); setRevis(value => value + 1)}
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const name = textVal(form, 'name')
    const dose = textVal(form, 'dose')
    if (!name || !dose) return setMessage('Informe o nome e a dose registrada.')
    addOrUpdate(setEntries, {
      id: editing?.id ?? crypto.randomUUID(), at: textVal(form, 'at'), name, dose, site: textVal(form, 'site'),
      symptoms: symptomValues(form), appetite: textVal(form, 'appetite'), energy: numVal(form, 'energy'), notes: textVal(form, 'notes'),
    })
    reset()
    setMessage('Aplicação salva.')
  }
  function saveReminder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const at = textVal(form, 'at')
    if (!(+new Date(at) > Date.now())) return setReminderMessage('Escolha uma data e hora futuras.')
    if (reminders.some(reminder => reminder.at === at)) return setReminderMessage('Já existe um lembrete nesse horário.')
    addOrUpdate(setReminders, {id: crypto.randomUUID(), at, label: 'Lembrete pessoal'})
    setReminderMessage('Lembrete salvo.')
  }
  return <Frame title="Medicamento" subtitle="Registro opcional e privado de aplicações e sintomas.">
    <aside className="health-notice" aria-label="Orientação sobre Mounjaro">
      <p>Confirme a dose de Mounjaro com seu médico prescritor, especialmente se tiver iniciado o tratamento diretamente com 7,5 mg.</p>
      <p>Procure avaliação médica imediata se tiver dor abdominal intensa e persistente, vômitos repetidos ou dificuldade para ingerir líquidos.</p>
      <div className="row health-actions">
        <a href="https://medical.lilly.com/br/products/respostas/escalonamento-de-dose-270551" target="_blank" rel="noreferrer">Orientações do fabricante</a>
        <a href="https://www.accessdata.fda.gov/drugsatfda_docs/label/2026/215866s044s045lbl.pdf#page=5" target="_blank" rel="noreferrer">Informações de segurança</a>
      </div>
    </aside>
    <Card title={editing ? 'Editar aplicação' : 'Registrar aplicação'}>
      <form className="stack" id="medication-form" key={editing?.id ?? revis} onSubmit={submit}>
        <div className="health-fields">
          <label>Nome do medicamento<input name="name" required maxLength={100} defaultValue={editing?.name ?? profile.medication}/></label>
          <label>Dose informada e unidade<input name="dose" required maxLength={60} defaultValue={editing?.dose ?? profile.dose}/></label>
          <label>Local da aplicação<input name="site" maxLength={80} defaultValue={editing?.site}/></label>
          <When value={editing?.at}/>
        </div>
        <details><summary>Sintomas e observações</summary><div className="stack health-details">
          <SymptomFields current={editing?.symptoms}/>
          <div className="health-fields">
            <label>Alterações de apetite<input name="appetite" maxLength={120} defaultValue={editing?.appetite}/></label>
            <Scale name="energy" label="Disposição" value={editing?.energy}/>
          </div>
          <label>Observações<textarea name="notes" rows={3} maxLength={1500} defaultValue={editing?.notes}/></label>
        </div></details>
        <FormActions edit={Boolean(editing)} cancel={reset}/>
      </form>
      {message && <p role="status">{message}</p>}
    </Card>
    <Card title="Lembretes pessoais">
      <p className="muted">Escolha somente datas e horários orientados pelo seu médico. O lembrete usa um título genérico ao aparecer em notificações ou no calendário.</p>
      <a href="#configuracoes">Configurar notificações e calendário</a>
      <form className="row health-actions" onSubmit={saveReminder}>
        <When label="Data e hora do lembrete"/>
        <button type="submit" className="button">Adicionar lembrete</button>
      </form>
      {reminderMessage && <p role="status">{reminderMessage}</p>}
      {byNewest(reminders).map(reminder => <div className="row health-actions" key={reminder.id}>
        <time dateTime={reminder.at}>{showDate(reminder.at)}</time>
        <button className="button secondary" onClick={() => {setReminders(old => old.filter(item => item.id !== reminder.id)); setReminderMessage('Lembrete removido.')}}>Remover lembrete</button>
      </div>)}
    </Card>
    <Card title="Histórico de aplicações">
      <History records={entries} title={entry => entry.name + ' · ' + entry.dose}
        detail={entry => display([entry.site, entry.symptoms?.join(', '), entry.appetite, scaleLabel('Disposição', entry.energy), entry.notes])}
        edit={entry => {setEditing(entry); focusForm('medication-form')}}
        remove={id => {setEntries(old => old.filter(item => item.id !== id)); if (editing?.id === id) reset(); setMessage('Registro excluído.')}}/>
    </Card>
  </Frame>
}

const categoryNames = ['Alimentação', 'Hidratação', 'Peso e medidas', 'Sono', 'Bem-estar', 'Hábitos', 'Sintomas', 'Medicamentos', 'Compras', 'Gastos'] as const
type Category = typeof categoryNames[number]
interface ReportRow { at: string; category: Category; observation: string }
interface ReportShoppingList {
  start: string
  name: string
  store?: string
  items: {name: string; bought?: boolean; price?: number}[]
}
const currency = new Intl.NumberFormat('pt-BR', {style: 'currency', currency: 'BRL'})

function Reports() {
  const [diary] = useStored<DiaryEntry[]>('diary', [])
  const [water] = useStored<WaterEntry[]>('water', [])
  const [weights] = useStored<WeightEntry[]>('weight', [])
  const [wellness] = useStored<WellnessEntry[]>('wellness', [])
  const [sleep] = useStored<SleepEntry[]>('sleep', [])
  const [medication] = useStored<MedicationEntry[]>('medication', [])
  const [shopping] = useStored<ReportShoppingList[]>('shoppingLists', [])
  const [habits] = useStored<{id: string; name: string}[]>('habits', defaultHabits)
  const [habitChecks] = useStored<Record<string, string[]>>('habitChecks', {})
  const [range, setRange] = useState('7')
  const [start, setStart] = useState(periodDays(7))
  const [end, setEnd] = useState(periodDays(1))
  const [categories, setCategories] = useState<Category[]>(['Alimentação', 'Hidratação'])
  const [reportType, setReportType] = useState<'personal' | 'nutrition'>('personal')
  const [message, setMessage] = useState('')
  const firstDay = range === 'custom' ? start : periodDays(Number(range))
  const lastDay = range === 'custom' ? end : periodDays(1)
  const invalid = !firstDay || !lastDay || firstDay > lastDay
  const rows: ReportRow[] = []
  const include = (category: Category, at: string, observation: string) => {
    if (invalid || !categories.includes(category) || !Number.isFinite(+new Date(at))) return
    const day = at.length === 10 ? at : localDateTime(new Date(at)).slice(0, 10)
    if (day >= firstDay && day <= lastDay) rows.push({at, category, observation})
  }
  diary.forEach(entry => include('Alimentação', entry.at, display([
    entry.name, entry.slot, scaleLabel('Fome', entry.hunger), scaleLabel('Saciedade', entry.satiety), scaleLabel('Disposição', entry.energy), entry.notes,
  ])))
  water.forEach(entry => include('Hidratação', entry.at, fmt(entry.ml) + ' ml'))
  weights.forEach(entry => include('Peso e medidas', entry.at, display([fmt(entry.kg) + ' kg', entry.waist ? fmt(entry.waist) + ' cm de cintura' : undefined])))
  sleep.forEach(entry => include('Sono', entry.at, display([fmt(entry.hours) + ' h', showDate(entry.start) + ' a ' + showDate(entry.end), entry.notes])))
  wellness.forEach(entry => {
    const note = display([entry.mood, scaleLabel('Disposição', entry.energy), scaleLabel('Fome', entry.hunger), scaleLabel('Saciedade', entry.satiety), entry.notes])
    if (note) include('Bem-estar', entry.at, note)
    if (entry.symptoms?.length) include('Sintomas', entry.at, entry.symptoms.join(', '))
  })
  medication.forEach(entry => {
    include('Medicamentos', entry.at, display([entry.name, entry.dose, entry.site, entry.appetite, scaleLabel('Disposição', entry.energy), entry.notes]))
    if (entry.symptoms?.length) include('Sintomas', entry.at, entry.symptoms.join(', '))
  })
  Object.entries(habitChecks).forEach(([date, ids]) => ids.forEach(id => include('Hábitos', date, habits.find(habit => habit.id === id)?.name ?? 'Hábito concluído')))
  shopping.forEach(list => {
    include('Compras', list.start, display([list.name, list.store, list.items.filter(item => item.bought).length + ' de ' + list.items.length + ' itens comprados']))
    const purchased = list.items.filter(item => item.bought && typeof item.price === 'number' && Number.isFinite(item.price))
    if (purchased.length) include('Gastos', list.start, display([list.name, list.store, currency.format(purchased.reduce((sum, item) => sum + (item.price ?? 0), 0)), purchased.length + ' itens com preço registrado']))
  })
  rows.sort((one, two) => two.at.localeCompare(one.at))
  function preset(type: 'personal' | 'nutrition') {
    setReportType(type)
    setCategories(type === 'nutrition' ? ['Alimentação', 'Hidratação', 'Sono'] : ['Alimentação', 'Hidratação'])
  }
  function toggleCategory(category: Category) {
    setCategories(old => old.includes(category) ? old.filter(value => value !== category) : [...old, category])
  }
  function download(format: 'csv' | 'json') {
    if (!rows.length) return
    if (format === 'csv') {
      const csv = [['Data', 'Categoria', 'Registro'], ...rows.map(row => [row.at, row.category, row.observation])]
        .map(line => line.map(csvCell).join(';')).join('\r\n')
      saveDownload('meu-ritmo-relatorio.csv', '\uFEFF' + csv, 'text/csv;charset=UTF-8')
    } else {
      saveDownload('meu-ritmo-relatorio.json', JSON.stringify({firstDay, lastDay, categories, rows}, null, 2), 'application/json')
    }
    setMessage('Arquivo gerado.')
  }

  return <Frame title="Relatórios" subtitle="Escolha o período e os registros que deseja incluir.">
    <div className="health-report-options stack">
      <div className="row health-actions">
        <button aria-pressed={reportType === 'personal'} className={'button' + (reportType === 'personal' ? '' : ' secondary')} onClick={() => preset('personal')}>Relatório pessoal</button>
        <button aria-pressed={reportType === 'nutrition'} className={'button' + (reportType === 'nutrition' ? '' : ' secondary')} onClick={() => preset('nutrition')}>Para nutricionista</button>
      </div>
      <Card title="Período e informações">
        <div className="health-fields">
          <label>Período<select aria-label="Período" value={range} onChange={event => setRange(event.target.value)}>
            <option value="1">Hoje</option><option value="7">Últimos 7 dias</option><option value="30">Últimos 30 dias</option><option value="custom">Personalizado</option>
          </select></label>
          {range === 'custom' && <>
            <label>De<input type="date" value={start} onChange={event => setStart(event.target.value)}/></label>
            <label>Até<input type="date" value={end} onChange={event => setEnd(event.target.value)}/></label>
          </>}
        </div>
        {invalid && <p role="status">Escolha um período válido.</p>}
        <fieldset className="health-fieldset"><legend>Informações incluídas no relatório</legend>
          <div className="health-checks">{categoryNames.map(category => <label key={category}>
            <input type="checkbox" checked={categories.includes(category)} onChange={() => toggleCategory(category)}/>{category}
          </label>)}</div>
        </fieldset>
        <div className="row health-actions">
          <button disabled={!rows.length} className="button" onClick={() => download('csv')}>Exportar CSV</button>
          <button disabled={!rows.length} className="button secondary" onClick={() => download('json')}>Exportar JSON</button>
          <button disabled={!rows.length} className="button secondary" onClick={() => window.print()}>Imprimir ou salvar PDF</button>
        </div>
        <small className="muted">Confira a prévia antes de compartilhar. Os arquivos são gerados neste dispositivo.</small>
        {message && <p role="status">{message}</p>}
      </Card>
    </div>
    <section className="health-card health-print-report stack" aria-label="Prévia do relatório">
      <h2>{reportType === 'nutrition' ? 'Relatório para nutricionista' : 'Relatório pessoal'}</h2>
      {!invalid && <p className="muted">{showDate(firstDay)} a {showDate(lastDay)} · {rows.length} registros</p>}
      {rows.length > 0 ? <div className="health-table-wrap"><table className="health-table">
        <thead><tr><th scope="col">Data</th><th scope="col">Categoria</th><th scope="col">Registro</th></tr></thead>
        <tbody>{rows.map((row, index) => <tr key={row.at + index}><td>{showDate(row.at)}</td><td>{row.category}</td><td>{row.observation}</td></tr>)}</tbody>
      </table></div> : <p className="muted">Nenhum registro corresponde aos filtros atuais.</p>}
    </section>
  </Frame>
}

export default function Health({mode}: {mode: 'health' | 'diary' | 'medication' | 'reports'}) {
  if (mode === 'diary') return <Diary/>
  if (mode === 'medication') return <Medication/>
  if (mode === 'reports') return <Reports/>
  return <Tracking/>
}
