import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { CalendarDays, Check, ChevronLeft, ChevronRight, Clock3, Copy, Heart, Pencil, Plus, Search, Trash2, Zap } from 'lucide-react'
import { catalog, fullCatalog, mealTypes, normalizeFood, prepMethods, snackRecipe, snacks } from './catalog'
import type { Ingredient, DiaryEntry, PlanEntry, Recipe } from './model'
import { dayKey as localDay } from './model'
import { useStored } from './store'
import { PageTitle } from './ui'
import { categories, normalizeQuantity, productKey, units } from './shopping'
import type { Stock, Unit } from './shopping'
import './menu.css'

type Mode = 'menu' | 'quick' | 'snacks'
type Period = 'day' | 'week' | 'month'

const periods = { day: 'Dia', week: 'Semana', month: 'Mês' }
const times = [2, 5, 10, 15]
const emptyIngredient: Ingredient = { name: '', quantity: 1, unit: 'g', category: 'Mercearia' }

function shiftDay(date: string, days: number) {
  const day = new Date(date + 'T12:00')
  day.setDate(day.getDate() + days)
  return localDay(day)
}

function displayDay(date: string, long = false) {
  return new Intl.DateTimeFormat('pt-BR', { weekday: long ? 'long' : 'short', day: 'numeric', month: long ? 'long' : 'short' }).format(new Date(date + 'T12:00'))
}

function daysInPeriod(date: string, period: Period) {
  if (period === 'day') return [date]
  if (period === 'week') {
    const weekday = new Date(date + 'T12:00').getDay()
    const monday = shiftDay(date, -((weekday + 6) % 7))
    return Array.from({ length: 7 }, (_, index) => shiftDay(monday, index))
  }
  const [year, month] = date.split('-').map(Number)
  const first = date.slice(0, 8) + '01'
  return Array.from({ length: new Date(year, month, 0).getDate() }, (_, index) => shiftDay(first, index))
}

function slotNow() {
  const hour = new Date().getHours()
  if (hour < 6 || hour >= 23) return 'Petisco'
  if (hour < 10) return 'Café da manhã'
  if (hour < 14) return 'Almoço'
  if (hour < 18) return 'Café da tarde'
  return 'Jantar'
}

function supportsSlot(recipe: Recipe, slot: string) {
  return recipe.slot === slot || recipe.tags.includes(slot)
}

function pantryQuantities(pantry: Stock[], today: string) {
  const amounts = new Map<string, number>()
  for (const item of pantry) {
    if (item.expires && item.expires < today) continue
    const key = productKey(item)
    amounts.set(key, (amounts.get(key) ?? 0) + normalizeQuantity(item.amount, item.unit).amount)
  }
  return amounts
}

function unavailableCount(recipe: Recipe, pantry: Map<string, number>) {
  const needed = new Map<string, number>()
  for (const item of recipe.ingredients) {
    const unit = item.unit as Unit
    const key = productKey({ name: item.name, unit })
    needed.set(key, (needed.get(key) ?? 0) + normalizeQuantity(item.quantity, unit).amount)
  }
  return Array.from(needed).filter(([key, quantity]) => (pantry.get(key) ?? 0) < quantity).length
}

function newRecipe(): Recipe {
  return {
    id: '', name: '', slot: 'Café da manhã', minutes: 5, method: 'Sem cozinhar', difficulty: 'Fácil',
    instructions: '', ingredients: [{ ...emptyIngredient }], tags: [],
  }
}

export default function Menu({ mode }: { mode: Mode }) {
  const [plan, setPlan] = useStored<PlanEntry[]>('plan', [])
  const [userRecipes, setUserRecipes] = useStored<Recipe[]>('recipes', [])
  const [, setDiary] = useStored<DiaryEntry[]>('diary', [])
  const [favoriteRecipes, setFavoriteRecipes] = useStored<string[]>('recipeFavorites', [])
  const [favoriteSnacks, setFavoriteSnacks] = useStored<string[]>('snackFavorites', [])
  const [pantry] = useStored<Stock[]>('pantry', [])
  const [period, setPeriod] = useState<Period>('week')
  const [day, setDay] = useState(localDay)
  const [search, setSearch] = useState('')
  const [slot, setSlot] = useState(mode === 'quick' ? slotNow : '')
  const [limit, setLimit] = useState(mode === 'quick' ? 15 : 0)
  const [method, setMethod] = useState('')
  const [favoritesOnly, setFavoritesOnly] = useState(false)
  const [pantryOnly, setPantryOnly] = useState(false)
  const [useType, setUseType] = useState('')
  const [snackCategory, setSnackCategory] = useState('')
  const [foodCategory, setFoodCategory] = useState('')
  const [editor, setEditor] = useState<Recipe | null>(null)
  const [entry, setEntry] = useState<PlanEntry | null>(null)
  const [notice, setNotice] = useState('')
  const [lastLog, setLastLog] = useState('')
  const today = localDay()
  const recipes = useMemo(() => [...fullCatalog, ...userRecipes], [userRecipes])
  const unavailable = useMemo(() => {
    const amounts = pantryQuantities(pantry, today)
    return new Map(recipes.map(recipe => [recipe.id, unavailableCount(recipe, amounts)]))
  }, [pantry, recipes, today])
  const dayList = daysInPeriod(day, period)
  const shownRecipes = (mode === 'quick' ? recipes : [...catalog, ...userRecipes])
    .filter(recipe => {
      if (slot && !supportsSlot(recipe, slot)) return false
      if (limit && recipe.minutes > limit) return false
      if (method === 'Sem cozinhar' && recipe.method !== 'Pronto para consumir' && recipe.method !== method) return false
      if (method && method !== 'Sem cozinhar' && recipe.method !== method) return false
      if (useType && !recipe.tags.includes(useType)) return false
      if (favoritesOnly && !favoriteRecipes.includes(recipe.id)) return false
      if (foodCategory && !recipe.ingredients.some(item => item.category === foodCategory)) return false
      if (pantryOnly && unavailable.get(recipe.id)) return false
      return normalizeFood([recipe.name, ...recipe.ingredients.map(ingredient => ingredient.name)].join(' ')).includes(normalizeFood(search))
    })
  if (mode === 'quick') {
    shownRecipes.sort((a, b) => {
      const stockOrder = pantry.length ? (unavailable.get(a.id) ?? 0) - (unavailable.get(b.id) ?? 0) : 0
      return stockOrder || a.minutes - b.minutes
    })
  }

  function log(recipe: Recipe) {
    const id = crypto.randomUUID()
    const logSlot = slot && supportsSlot(recipe, slot) ? slot : recipe.slot
    setDiary(current => [...current, { id, at: new Date().toISOString(), name: recipe.name, slot: logSlot }])
    setLastLog(id)
    setNotice(recipe.name + ' foi registrado no diário.')
  }

  function toggleFavorite(name: string, snack = false) {
    const setter = snack ? setFavoriteSnacks : setFavoriteRecipes
    setter(current => current.includes(name) ? current.filter(item => item !== name) : [...current, name])
  }

  function savePlan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!entry) return
    setPlan(current => current.some(item => item.id === entry.id) ? current.map(item => item.id === entry.id ? entry : item) : [...current, entry])
    setEntry(null)
    setLastLog('')
    setNotice('Cardápio salvo. Você pode atualizar a lista na aba Compras.')
  }

  function startPlan(recipe: Recipe, date = day) {
    editPlan({ id: crypto.randomUUID(), recipeId: recipe.id, slot: slot && supportsSlot(recipe, slot) ? slot : recipe.slot, date, servings: 1 })
  }

  function editPlan(nextEntry: PlanEntry) {
    setEntry(nextEntry)
    requestAnimationFrame(() => {
      const input = document.querySelector<HTMLSelectElement>('#meal-plan-form select')
      input?.focus({ preventScroll: true })
      document.getElementById('meal-plan-form')?.scrollIntoView({ block: 'start' })
    })
  }

  function fillPeriod() {
    const planned: PlanEntry[] = []
    dayList.forEach((date, index) => {
      mealTypes.filter(type => type !== 'Petisco').forEach((type, slotIndex) => {
        if (plan.some(item => item.date === date && item.slot === type)) return
        const candidates = catalog.filter(recipe => supportsSlot(recipe, type))
        const recipe = candidates[(index + slotIndex * 2) % candidates.length]
        planned.push({ id: crypto.randomUUID(), date, slot: type, recipeId: recipe.id, servings: 1 })
      })
    })
    if (planned.length) setPlan(current => [...current, ...planned])
    setLastLog('')
    setNotice(planned.length ? `${planned.length} refeições adicionadas aos horários livres.` : 'Este período já tem refeições nos horários principais.')
  }

  function changePeriod(direction: number) {
    if (period !== 'month') {
      setDay(shiftDay(day, direction * (period === 'week' ? 7 : 1)))
      return
    }
    const [year, month] = day.split('-').map(Number)
    setDay(localDay(new Date(year, month - 1 + direction, 1)))
  }

  function updateIngredient(index: number, patch: Partial<Ingredient>) {
    setEditor(current => current && ({ ...current, ingredients: current.ingredients.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item) }))
  }

  function saveRecipe(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editor) return
    const saved: Recipe = {
      ...editor, id: editor.id || crypto.randomUUID(), name: editor.name.trim(), instructions: editor.instructions.trim(),
      ingredients: editor.ingredients.map(item => ({ ...item, name: item.name.trim() })),
    }
    if (!saved.name || !saved.instructions || saved.ingredients.some(item => !item.name)) return
    setUserRecipes(current => current.some(item => item.id === saved.id) ? current.map(item => item.id === saved.id ? saved : item) : [...current, saved])
    setEditor(null)
    setLastLog('')
    setNotice('Receita salva na sua biblioteca.')
  }

  const RecipeHeading = mode === 'menu' ? 'h3' : 'h2'
  const visibleSnacks = snacks.filter(item =>
    (!snackCategory || snackCategory === item.category) &&
    (!favoritesOnly || favoriteSnacks.includes(item.name)) &&
    normalizeFood(item.name).includes(normalizeFood(search))
  )

  return (
    <div className="stack menu-page">
      <PageTitle title={mode === 'menu' ? 'Cardápio' : mode === 'quick' ? 'Estou sem tempo' : 'Petiscos e besteirinhas'}
        description={mode === 'menu' ? 'Planeje refeições que cabem na sua rotina.' :
          mode === 'quick' ? 'Encontre algo para agora, com o tempo e os ingredientes que você tem.' :
            'Registre o que beliscou e coloque seus favoritos na próxima lista de compras.'} />

      {notice && <div className="panel row meal-notice" role="status">
        <Check size={17} aria-hidden="true" /> <span>{notice}</span>
        {lastLog && <button type="button" className="secondary" onClick={() => {
          setDiary(current => current.filter(item => item.id !== lastLog))
          setLastLog('')
          setNotice('Registro desfeito.')
        }}>Desfazer</button>}
      </div>}

      {mode === 'menu' && <section className="panel stack" id="meal-editor-target" aria-label="Planejamento">
        <div className="row meal-actions">
          {(Object.entries(periods) as [Period, string][]).map(([key, label]) => <button key={key} type="button"
            className={period === key ? 'button' : 'secondary'} aria-pressed={period === key} onClick={() => setPeriod(key)}>{label}</button>)}
          <button type="button" className="secondary" onClick={() => setDay(today)}>Hoje</button>
        </div>
        <div className="row meal-actions">
          <button type="button" className="secondary" onClick={() => changePeriod(-1)} aria-label="Período anterior"><ChevronLeft size={18} /></button>
          <label>Dia selecionado<input type="date" value={day} onChange={event => event.target.value && setDay(event.target.value)} /></label>
          <button type="button" className="secondary" onClick={() => changePeriod(1)} aria-label="Próximo período"><ChevronRight size={18} /></button>
          <button type="button" className="secondary" onClick={fillPeriod}><Zap size={16} /> Sugerir refeições</button>
        </div>
        {entry && <form className="meal-editor stack" id="meal-plan-form" onSubmit={savePlan}>
          <h3>{plan.some(item => item.id === entry.id) ? 'Editar refeição planejada' : 'Planejar refeição'}</h3>
          <div className="meal-fields">
            <label>Receita<select required value={entry.recipeId} onChange={event => setEntry({ ...entry, recipeId: event.target.value })}>
              {recipes.map(recipe => <option key={recipe.id} value={recipe.id}>{recipe.name}</option>)}</select></label>
            <label>Dia<input required type="date" value={entry.date} onChange={event => setEntry({ ...entry, date: event.target.value })} /></label>
            <label>Horário<select value={entry.slot} onChange={event => setEntry({ ...entry, slot: event.target.value })}>
              {mealTypes.map(type => <option key={type}>{type}</option>)}</select></label>
            <label>Porções planejadas<input type="number" min="1" max="100" required value={entry.servings}
              onChange={event => setEntry({ ...entry, servings: Number(event.target.value) })} /></label>
          </div>
          <div className="row meal-actions"><button className="button" type="submit">Salvar no cardápio</button>
            <button className="secondary" type="button" onClick={() => setEntry(null)}>Cancelar</button></div>
        </form>}
        <div className="meal-calendar">
          {dayList.map(date => {
            const entries = plan.filter(item => item.date === date)
            return <details key={date} className="meal-day" open={period !== 'month' || date === day}>
              <summary>{displayDay(date, period === 'day')} <span className="muted">{entries.length ? ` · ${entries.length} refeiç${entries.length === 1 ? 'ão' : 'ões'}` : ''}</span></summary>
              <div className="stack meal-day-content">
                {!entries.length && <p className="muted">Nenhuma refeição planejada.</p>}
                {[...entries].sort((a, b) => mealTypes.findIndex(type => type === a.slot) - mealTypes.findIndex(type => type === b.slot)).map(item => {
                  const recipe = recipes.find(candidate => candidate.id === item.recipeId)
                  return <div key={item.id} className="stack meal-planned">
                    <div><strong>{recipe?.name ?? 'Receita removida'}</strong><p className="muted">{item.slot} · {item.servings} porç{item.servings === 1 ? 'ão' : 'ões'}</p></div>
                    <div className="row meal-actions">
                      <button className="secondary" type="button" onClick={() => editPlan(item)} aria-label={`Editar ${recipe?.name ?? 'refeição'}`}><Pencil size={16} /></button>
                      <button className="secondary" type="button" onClick={() => editPlan({ ...item, id: crypto.randomUUID(), date: shiftDay(date, 1) })} aria-label={`Duplicar ${recipe?.name ?? 'refeição'}`}><Copy size={16} /></button>
                      <button className="secondary" type="button" onClick={() => {
                        setPlan(current => current.filter(candidate => candidate.id !== item.id))
                        setLastLog('')
                        setNotice('Refeição removida do cardápio.')
                      }} aria-label={`Remover ${recipe?.name ?? 'refeição'}`}><Trash2 size={16} /></button>
                    </div>
                  </div>
                })}
                <button type="button" className="secondary" onClick={() => startPlan(catalog[0], date)}><Plus size={16} /> Planejar</button>
              </div>
            </details>
          })}
        </div>
      </section>}

      {mode === 'menu' && <section className="stack" id="recipe-editor-target">
        <div className="row meal-actions meal-section-header"><h2>Biblioteca de receitas</h2>
          <button type="button" className="button" onClick={() => setEditor(newRecipe())}><Plus size={17} /> Nova receita</button></div>
        {editor && <form className="panel stack" onSubmit={saveRecipe}>
          <h3>{editor.id ? 'Editar receita' : 'Sua receita'}</h3>
          <div className="meal-fields">
            <label>Nome<input required maxLength={100} value={editor.name} onChange={event => setEditor({ ...editor, name: event.target.value })} /></label>
            <label>Refeição<select value={editor.slot} onChange={event => setEditor({ ...editor, slot: event.target.value })}>
              {mealTypes.map(type => <option key={type}>{type}</option>)}</select></label>
            <label>Tempo em minutos<input type="number" required min="0" max="600" value={editor.minutes}
              onChange={event => setEditor({ ...editor, minutes: Number(event.target.value) })} /></label>
            <label>Preparo<select value={editor.method} onChange={event => setEditor({ ...editor, method: event.target.value })}>
              {prepMethods.map(type => <option key={type}>{type}</option>)}</select></label>
            <label>Dificuldade<select value={editor.difficulty} onChange={event => setEditor({ ...editor, difficulty: event.target.value })}>
              <option>Fácil</option><option>Intermediário</option></select></label>
          </div>
          <label>Instruções<textarea rows={3} required maxLength={2500} value={editor.instructions} onChange={event => setEditor({ ...editor, instructions: event.target.value })} /></label>
          <h4>Ingredientes por porção</h4>
          {editor.ingredients.map((item, index) => <div className="meal-fields meal-ingredient" key={index}>
            <label>Ingrediente {index + 1}<input required maxLength={100} value={item.name} onChange={event => updateIngredient(index, { name: event.target.value })} /></label>
            <label>Quantidade<input type="number" required min="0.001" step="any" value={item.quantity} onChange={event => updateIngredient(index, { quantity: Number(event.target.value) })} /></label>
            <label>Unidade<select value={item.unit} onChange={event => updateIngredient(index, { unit: event.target.value })}>{units.map(unit => <option key={unit}>{unit}</option>)}</select></label>
            <label>Categoria<select value={item.category} onChange={event => updateIngredient(index, { category: event.target.value })}>{categories.map(category => <option key={category}>{category}</option>)}</select></label>
            {editor.ingredients.length > 1 && <button className="secondary" type="button" aria-label={`Remover ingrediente ${index + 1}`}
              onClick={() => setEditor({ ...editor, ingredients: editor.ingredients.filter((_, itemIndex) => itemIndex !== index) })}><Trash2 size={16} /></button>}
          </div>)}
          <div className="row meal-actions">
            <button type="button" className="secondary" onClick={() => setEditor({ ...editor, ingredients: [...editor.ingredients, { ...emptyIngredient }] })}><Plus size={16} /> Ingrediente</button>
            <button type="submit" className="button">Salvar receita</button>
            <button type="button" className="secondary" onClick={() => setEditor(null)}>Cancelar</button>
          </div>
        </form>}
      </section>}

      <section className={`panel stack${mode === 'quick' ? ' quick-filters' : ''}`} aria-label="Filtros">
        <div className="meal-fields">
          <label><span className="row"><Search size={16} aria-hidden="true" /> Buscar {mode === 'snacks' ? 'petisco' : 'receita ou ingrediente'}</span>
            <input type="search" value={search} onChange={event => setSearch(event.target.value)} /></label>
          {mode === 'snacks' ? <label>Categoria<select value={snackCategory} onChange={event => setSnackCategory(event.target.value)}>
            <option value="">Todas</option><option>Petiscos</option><option>Salgadinhos e besteirinhas</option></select></label> :
            <>
              <label>Refeição<select value={slot} onChange={event => setSlot(event.target.value)}><option value="">Todas</option>
                {mealTypes.map(type => <option key={type}>{type}</option>)}</select></label>
              {mode === 'quick' && <label>Tempo<select value={limit} onChange={event => setLimit(Number(event.target.value))}>
                <option value={0}>Qualquer tempo</option>{times.map(time => <option key={time} value={time}>Até {time} min</option>)}</select></label>}
              <label>Preparo<select value={method} onChange={event => setMethod(event.target.value)}><option value="">Todos</option>
                {prepMethods.map(type => <option key={type}>{type}</option>)}</select></label>
              {mode === 'menu' && <label>Tipo de ingrediente<select value={foodCategory} onChange={event => setFoodCategory(event.target.value)}>
                <option value="">Todos</option>{categories.map(category => <option key={category}>{category}</option>)}</select></label>}
              {mode === 'menu' && <label>Uso<select value={useType} onChange={event => setUseType(event.target.value)}><option value="">Todos</option>
                <option>Marmitas</option><option>Sobras</option></select></label>}
            </>}
        </div>
        <div className="row meal-actions">
          <label className="meal-checkbox"><input type="checkbox" checked={favoritesOnly} onChange={event => setFavoritesOnly(event.target.checked)} /> Só favoritos</label>
          {mode !== 'snacks' && <label className="meal-checkbox"><input type="checkbox" checked={pantryOnly} onChange={event => setPantryOnly(event.target.checked)} /> Só com o que tenho em casa</label>}
        </div>
      </section>

      {mode === 'snacks' ? <div className="meal-grid">
        {!visibleSnacks.length && <p className="panel muted">Nenhum petisco encontrado.</p>}
        {visibleSnacks.map(item => <article className="panel stack meal-card" key={item.id}>
          <div className="row meal-card-heading"><h2>{item.name}</h2>
            <button className="secondary" type="button" aria-pressed={favoriteSnacks.includes(item.name)} aria-label={`Favoritar ${item.name}`} onClick={() => toggleFavorite(item.name, true)}>
              <Heart size={18} fill={favoriteSnacks.includes(item.name) ? 'currentColor' : 'none'} /></button>
          </div>
          <p className="muted">{item.category === 'Petiscos' ? 'Petisco prático' : 'Opção ocasional · embalagem individual'}</p>
          <button type="button" className="button" onClick={() => log(snackRecipe(item))}><Plus size={16} /> Registrar</button>
        </article>)}
      </div> : <div className="meal-grid">
        {!shownRecipes.length && <p className="panel muted">Nenhuma receita combina com estes filtros. Tente escolher outra refeição, preparo ou tempo.</p>}
        {shownRecipes.map(recipe => {
          const missing = pantry.length ? (unavailable.get(recipe.id) ?? 0) : null
          return <article key={recipe.id} className="panel stack meal-card">
            <div className="row meal-card-heading"><RecipeHeading>{recipe.name}</RecipeHeading>
              <button className="secondary" type="button" aria-pressed={favoriteRecipes.includes(recipe.id)} aria-label={`Favoritar ${recipe.name}`} onClick={() => toggleFavorite(recipe.id)}>
                <Heart size={18} fill={favoriteRecipes.includes(recipe.id) ? 'currentColor' : 'none'} /></button>
            </div>
            <p className="row muted"><Clock3 size={16} aria-hidden="true" /> {recipe.minutes ? `${recipe.minutes} min` : 'Pronto'} · {recipe.method}</p>
            {missing !== null && <p className="muted">{missing === 1 ? 'Falta 1 ingrediente' : missing > 1 ? `Faltam ${missing} ingredientes` : 'Tudo na despensa'}</p>}
            <details>
              <summary>Ingredientes e preparo</summary>
              <div className="meal-recipe-detail">
                <p>{recipe.difficulty} · ingredientes por porção</p>
                <ul>{recipe.ingredients.map((item, index) => <li key={index}>{new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 }).format(item.quantity)} {item.unit} · {item.name}</li>)}</ul>
                <p>{recipe.instructions}</p>
              </div>
            </details>
            <div className="row meal-actions">
              {mode === 'quick' ? <button type="button" className="button" onClick={() => log(recipe)}><Check size={16} /> Registrar agora</button> :
                <>
                  <button type="button" className="button" onClick={() => startPlan(recipe)}><CalendarDays size={16} /> Planejar</button>
                  <button type="button" className="secondary" aria-label={`Registrar ${recipe.name}`} onClick={() => log(recipe)}><Check size={16} /> Registrar</button>
                  <button type="button" className="secondary" onClick={() => {
                    const isPersonal = userRecipes.some(item => item.id === recipe.id)
                    setEditor(isPersonal ? recipe : { ...recipe, id: '', name: recipe.name + ' (minha versão)' })
                    document.getElementById('recipe-editor-target')?.scrollIntoView({ block: 'start' })
                  }} aria-label={`Alterar ingredientes de ${recipe.name}`}><Pencil size={16} /></button>
                </>}
            </div>
          </article>
        })}
      </div>}
    </div>
  )
}
