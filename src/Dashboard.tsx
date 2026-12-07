import { useEffect, useState } from 'react';
import { ArrowDownRight, ArrowRight, ArrowUpRight, CalendarDays, Check, ChevronLeft, ChevronRight, Clock3, Droplets, Leaf, Moon, Plus, Scale, ShoppingBasket, Sparkles, Utensils, Zap } from 'lucide-react';
import { useStored } from './store';
import { dayKey, sameDay } from './model';
import type { Activity, DiaryEntry, Habit, PlanEntry, Profile, Recipe, RoutineStatus, WaterEntry, WeightEntry } from './model';
import { defaultActivities, defaultHabits } from './reminders';
import { fullCatalog } from './catalog';
import { Panel } from './ui';

const format = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
const shortDay = new Intl.DateTimeFormat('pt-BR', { weekday: 'short' });
const time = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' });
const emptyProfile: Profile = {};

type Undo = { label: string; run: () => void };

export default function Dashboard() {
  const [now, setNow] = useState(() => new Date());
  const [offset, setOffset] = useState(0);
  const [undo, setUndo] = useState<Undo>();
  const [profile] = useStored('profile', emptyProfile);
  const [water, setWater] = useStored<WaterEntry[]>('water', []);
  const [reference] = useStored('waterReference', 0);
  const [routine] = useStored<Activity[]>('routine', defaultActivities);
  const [statuses, setStatuses] = useStored<RoutineStatus[]>('routineStatus', []);
  const [habits] = useStored<Habit[]>('habits', defaultHabits);
  const [habitChecks, setHabitChecks] = useStored<Record<string, string[]>>('habitChecks', {});
  const [diary, setDiary] = useStored<DiaryEntry[]>('diary', []);
  const [plan] = useStored<PlanEntry[]>('plan', []);
  const [custom] = useStored<Recipe[]>('recipes', []);
  const [weight] = useStored<WeightEntry[]>('weight', []);
  const [sleep] = useStored<{id:string; at:string; hours:number}[]>('sleep', []);
  const [wellness] = useStored<{id:string; at:string; mood?:string; energy?:number}[]>('wellness', []);
  useEffect(() => {
    const interval = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(interval);
  }, []);

  const selected = new Date(now);
  selected.setDate(selected.getDate() + offset);
  const day = dayKey(selected);
  const today = dayKey(now);
  const selectedWater = water.filter(entry => sameDay(entry.at, day));
  const waterTotal = selectedWater.reduce((sum, entry) => sum + entry.ml, 0);
  const dailyMeals = diary.filter(entry => sameDay(entry.at, day));
  const planned = plan.filter(entry => entry.date === day);
  const active = routine.filter(activity => activity.days.includes(selected.getDay()))
    .sort((a, b) => (a.time === '00:00' ? '24:00' : a.time).localeCompare(b.time === '00:00' ? '24:00' : b.time));
  const activityStatus = (id: string) => statuses.find(status => status.activityId === id && status.date === day);
  const isPending = (activity: Activity) => !['done', 'ignored'].includes(activityStatus(activity.id)?.status ?? '');
  const tomorrow = new Date(selected);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const effectiveTime = (activity: Activity) => activityStatus(activity.id)?.until ?? `${activity.time === '00:00' ? dayKey(tomorrow) : day}T${activity.time}`;
  const future = active.filter(activity => isPending(activity) && (activity.kind === 'meal' || activity.enabled) && new Date(effectiveTime(activity)) >= now)
    .sort((a,b) => +new Date(effectiveTime(a)) - +new Date(effectiveTime(b)));
  const upcoming = future.find(activity => activity.enabled);
  const nextMeal = future.find(activity => activity.kind === 'meal');
  const minutes = upcoming ? Math.max(0, Math.ceil((+new Date(effectiveTime(upcoming)) - +now) / 60_000)) : 0;
  const checked = habitChecks[day] ?? [];
  const latestWeight = [...weight].sort((a,b) => +new Date(b.at) - +new Date(a.at))[0];
  const dailySleep = [...sleep].reverse().find(entry => sameDay(entry.at, day));
  const mood = [...wellness].reverse().find(entry => sameDay(entry.at, day));
  const weekBeginning = new Date(selected);
  weekBeginning.setDate(selected.getDate() - ((selected.getDay() + 6) % 7));
  const week = Array.from({length:7}, (_, index) => {
    const date = new Date(weekBeginning);
    date.setDate(weekBeginning.getDate() + index);
    return date;
  });
  const weekKeys = new Set(week.map(dayKey));
  const weeklyDays = new Set(diary.map(entry => dayKey(new Date(entry.at))).filter(key => weekKeys.has(key))).size;
  const weeklyHabits = Object.entries(habitChecks).filter(([key]) => weekKeys.has(key)).reduce((sum, [, items]) => sum + items.length, 0);

  function addWater(ml: number) {
    const id = crypto.randomUUID();
    const at = day === today ? now.toISOString() : new Date(`${day}T12:00`).toISOString();
    setWater(previous => [...previous, {id, at, ml}]);
    setUndo({label: `${ml} ml registrados`, run: () => setWater(previous => previous.filter(entry => entry.id !== id))});
  }

  function setActivity(activity: Activity, status: RoutineStatus['status']) {
    const id = `${day}/${activity.id}`;
    const previous = activityStatus(activity.id);
    const until = status === 'snoozed' ? new Date(Date.now() + 15 * 60_000).toISOString() : undefined;
    setStatuses(current => [...current.filter(row => row.date !== day || row.activityId !== activity.id), { id, date: day, activityId: activity.id, status, until }]);
    let mealId: string | undefined;
    if (status === 'done' && activity.kind === 'meal') {
      const entry = planned.find(item => item.slot.toLowerCase() === activity.name.toLowerCase());
      const recipe = [...fullCatalog, ...custom].find(item => item.id === entry?.recipeId);
      mealId = `routine/${id}`;
      const newMeal = { id: mealId, at: new Date(`${day}T${day === today ? time.format(now) : activity.time}`).toISOString(), name: recipe?.name ?? activity.name, slot: activity.name };
      setDiary(current => [...current.filter(row => row.id !== newMeal.id), newMeal]);
    }
    setUndo({ label: status === 'done' ? 'Atividade concluída' : status === 'ignored' ? 'Atividade ignorada' : 'Adiado por 15 minutos', run: () => {
      setStatuses(current => [...current.filter(row => row.date !== day || row.activityId !== activity.id), ...(previous ? [previous] : [])]);
      if (mealId) setDiary(current => current.filter(row => row.id !== mealId));
    } });
  }

  return <>
    <header className="dashboard-heading">
      <div>
        <p className="date-line"><CalendarDays size={16} /> {format.format(selected)}</p>
        <h1>{profile.name ? `Olá, ${profile.name.split(' ')[0]}!` : 'Seu dia, seu ritmo.'}</h1>
        <p>Planeje suas refeições e registre o que fizer sentido hoje.</p>
      </div>
      <a className="button secondary dashboard-date" href="#configuracoes"><Clock3 size={17} /> {time.format(now)}</a>
    </header>

    <section className="dashboard-top">
      <div className="daily-feature">
        <div className="feature-content">
          <div className="feature-label"><Zap size={16} /> PARA OS DIAS CORRIDOS</div>
          <h2>Estou sem tempo</h2>
          <p>Encontre refeições rápidas com o que tem em casa.</p>
          <a href="#rapido" className="button feature-button">Ver opções rápidas <ArrowRight size={17}/></a>
        </div>
        <div className="feature-art" aria-hidden="true"><span /><span /><span /><Leaf size={56} strokeWidth={1.15}/><Leaf size={39} strokeWidth={1.15}/><Sparkles size={27} strokeWidth={1.25}/></div>
      </div>
      <Panel className="next-card">
        <div className="row"><span className="metric-icon amber"><Clock3 size={20}/></span><span className="kicker">NA SUA ROTINA</span></div>
        <h2>{nextMeal?.name ?? upcoming?.name ?? 'Rotina do dia'}</h2>
        <p>{nextMeal ? `${time.format(new Date(effectiveTime(nextMeal)))} · próxima refeição` : upcoming ? time.format(new Date(effectiveTime(upcoming))) : 'Nenhum lembrete futuro para esta data.'}</p>
        {upcoming && <small>{`${upcoming.name} em ${minutes >= 60 ? `${Math.floor(minutes / 60)}h ${minutes % 60}min` : `${minutes} min`}`}</small>}
        <a href="#rotina" className="text-link">Ajustar rotina <ArrowUpRight size={16}/></a>
      </Panel>
    </section>

    <div className="dashboard-columns">
      <div className="stack">
        <Panel className="water-card">
          <div className="row section-title"><span className="metric-icon water"><Droplets size={22}/></span><div><h2>Hidratação</h2><p>Água registrada no dia</p></div><a href="#hidratacao" className="text-link push">Histórico <ArrowUpRight size={16}/></a></div>
          <div className="water-total">{waterTotal.toLocaleString('pt-BR')} <span>ml</span>{reference > 0 && <small> / {reference.toLocaleString('pt-BR')} ml</small>}</div>
          {reference > 0 && <progress aria-label="Referência de hidratação" max={reference} value={Math.min(reference, waterTotal)}/>}
          <div className="water-actions">{[150,250,500,750].map(ml => <button className="button water-button" key={ml} onClick={() => addWater(ml)} aria-label={`+ ${ml} ml`}><Plus size={15}/> {ml} ml</button>)}</div>
          <a href="#hidratacao" className="text-link">Outras quantidades <ArrowRight size={15}/></a>
        </Panel>

        <Panel className="routine-panel">
          <div className="row section-title"><span className="metric-icon green"><CalendarDays size={21}/></span><div><h2>Minha rotina</h2><p>{dailyMeals.length} {dailyMeals.length === 1 ? 'registro alimentar' : 'registros alimentares'} · {planned.length} no cardápio</p></div><div className="row push"><button className="icon-button" aria-label="Semana anterior" onClick={() => setOffset(offset - 7)}><ChevronLeft size={19}/></button><button className="icon-button" aria-label="Próxima semana" onClick={() => setOffset(offset + 7)}><ChevronRight size={19}/></button></div></div>
          <div className="week-strip">{week.map(date => <button key={dayKey(date)} aria-pressed={dayKey(date) === day} onClick={() => setOffset(Math.round((+new Date(date.getFullYear(), date.getMonth(), date.getDate()) - +new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 86_400_000))}><span>{shortDay.format(date).replace('.', '')}</span><strong>{date.getDate()}</strong></button>)}</div>
          {planned.length > 0 && <details className="planned-day"><summary>Ver refeições planejadas</summary><ul>{planned.map(entry => <li key={entry.id}>{entry.slot} · {[...fullCatalog, ...custom].find(recipe => recipe.id === entry.recipeId)?.name ?? 'Receita indisponível'}</li>)}</ul><a href="#cardapio" className="text-link">Editar cardápio <ArrowRight size={14}/></a></details>}
          <div className="timeline">{active.length ? active.map(activity => {
            const status = activityStatus(activity.id);
            return <div className="timeline-row" key={activity.id}>
              <span className="timeline-time">{activity.time}</span>
              <div className="timeline-name"><strong>{activity.name}</strong><small>{status?.status === 'done' ? 'Concluído' : status?.status === 'ignored' ? 'Ignorado' : status?.status === 'snoozed' && status.until ? `Adiado para ${time.format(new Date(status.until))}` : activity.optional ? 'Opcional' : ''}</small></div>
              {isPending(activity) && <>
                <button className="icon-button" title="Concluir" aria-label={`Concluir ${activity.name}`} onClick={() => setActivity(activity,'done')}><Check size={18}/></button>
                <details className="timeline-options"><summary aria-label={`Opções para ${activity.name}`}>⋯</summary><button className="secondary" onClick={() => setActivity(activity,'ignored')}>Ignorar</button>{day === today && <button className="secondary" onClick={() => setActivity(activity,'snoozed')}>Adiar 15 min</button>}</details>
              </>}
              {!isPending(activity) && <button className="secondary" onClick={() => { setStatuses(items => items.filter(item => item.date !== day || item.activityId !== activity.id)); if (activity.kind === 'meal') setDiary(items => items.filter(item => item.id !== `routine/${day}/${activity.id}`)); }}>Reabrir</button>}
            </div>;
          }) : <p className="muted">Sem atividades agendadas.</p>}</div>
        </Panel>
      </div>
      <div className="stack">
        <Panel className="shortcuts">
          <h2>Registro rápido</h2>
          <a href="#diario"><span className="metric-icon green"><Utensils size={18}/></span> Refeição <ArrowRight size={17}/></a>
          <a href="#petiscos"><span className="metric-icon amber"><Sparkles size={18}/></span> Petisco <ArrowRight size={17}/></a>
          <a href="#compras"><span className="metric-icon green"><ShoppingBasket size={18}/></span> Lista de compras <ArrowRight size={17}/></a>
        </Panel>
        <Panel className="habits-card">
          <div className="row section-title"><span className="metric-icon green"><Leaf size={21}/></span><div><h2>Hábitos</h2><p>{checked.length} marcados no dia</p></div></div>
          {habits.map(habit => <label className="habit-line" key={habit.id}><input type="checkbox" checked={checked.includes(habit.id)} onChange={() => setHabitChecks(current => {
            const ids = current[day] ?? [];
            return { ...current, [day]: ids.includes(habit.id) ? ids.filter(id => id !== habit.id) : [...ids, habit.id] };
          })} /> {habit.name}</label>)}
        </Panel>
        <Panel className="shortcuts">
          <h2>Saúde e bem-estar</h2>
          <a href="#saude"><span className="metric-icon green"><Scale size={18}/></span><span>Último peso <small>{latestWeight ? `${latestWeight.kg.toLocaleString('pt-BR')} kg` : 'Adicionar registro'}</small></span><ArrowRight size={17}/></a>
          <a href="#saude"><span className="metric-icon amber"><Moon size={18}/></span><span>Sono <small>{dailySleep ? `${dailySleep.hours.toLocaleString('pt-BR')} h` : profile.sleep || 'Adicionar registro'}</small></span><ArrowRight size={17}/></a>
          <a href="#saude"><span className="metric-icon green"><Sparkles size={18}/></span><span>Bem-estar <small>{mood?.mood || 'Adicionar registro'}</small></span><ArrowRight size={17}/></a>
        </Panel>
        <Panel className="weekly-card">
          <div className="row section-title"><span className="metric-icon green"><ArrowDownRight size={21}/></span><div><h2>Resumo da semana</h2><p>{weeklyDays} dias com diário · {weeklyHabits} hábitos marcados</p></div></div>
          <a href="#relatorios" className="text-link">Ver relatórios <ArrowRight size={16}/></a>
        </Panel>
      </div>
    </div>
    {undo && <div className="toast"><span role="status">{undo.label}</span><button className="secondary" onClick={() => { undo.run(); setUndo(undefined); }}>Desfazer</button><button className="icon-button" aria-label="Fechar aviso" onClick={() => setUndo(undefined)}>×</button></div>}
  </>;
}
