import { useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowUpRight, Check, Clipboard, Copy, Package, Plus, Printer, RefreshCw, ShoppingBasket, Sparkles, Trash2 } from 'lucide-react'
import { categories, units, generateItems, pendingProducts, quantityLabel, refreshItems, shoppingPrompt, supermarketLink } from './shopping'
import type { Product, ShoppingItem, ShoppingList, Stock } from './shopping'
import './shopping.css'

import { fullCatalog, snacks as snackCatalog } from './catalog'
import { dayKey } from './model'
import type { Ingredient, PlanEntry, Recipe } from './model'
import { updateStored, useStored } from './store'

function asProduct(ingredient: Ingredient, factor = 1): Product {
  return {
    name: ingredient.name, amount: ingredient.quantity * factor,
    category: categories.find(category => category === ingredient.category) ?? 'Outros',
    unit: units.find(unit => unit === ingredient.unit) ?? 'un',
  }
}
const groceryDate = dayKey
const emptyLists: ShoppingList[] = []
const emptyStock: Stock[] = []
const emptyPlan: PlanEntry[] = []
const emptyRecipes: Recipe[] = []
const emptyFavorites: string[] = []
function blankList(): ShoppingList {
  return { id: crypto.randomUUID(), name: 'Minha lista de compras', start: groceryDate(), days: 7, people: 1, budget: 0, store: '', url: '', brands: '', criterion: 'custo-benefício', substitutions: true, items: [] }
}
const money = (value: number) => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

function PeopleInput({ people, onChange }: { people: number; onChange: (value: number) => void }) {
  return <label>Pessoas<input type="number" min="1" max="100" step="1" defaultValue={people} onBlur={event => {
    const value = Math.min(100, Math.max(1, Math.round(event.currentTarget.valueAsNumber || people)))
    event.currentTarget.value = String(value)
    if (value !== people) onChange(value)
  }} /></label>
}

function ProductEditor({ product, submit, action, pantry }: { product?: ShoppingItem | Stock; submit: (product: ShoppingItem | Stock) => void; action: string; pantry?: boolean }) {
  const stock = product && 'purchased' in product ? product : undefined
  const item = product && !('purchased' in product) ? product : undefined
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const name = String(data.get('name')).trim()
    if (!name) return
    const common: Product & { id: string } = {
      id: product?.id || crypto.randomUUID(), name, amount: Number(data.get('amount')),
      unit: data.get('unit') as Product['unit'], category: data.get('category') as Product['category'],
    }
    if (pantry) {
      submit({ ...common, purchased: String(data.get('purchased')), expires: String(data.get('expires')),
        low: Number(data.get('low')), favorite: data.has('favorite'), recurring: data.has('recurring'),
        packageSize: Number(data.get('packageSize')) || undefined })
    } else {
      submit({ ...item, ...common, manual: product ? item?.manual : true,
        adjusted: !item || item.amount !== common.amount || item.unit !== common.unit || item.name !== common.name || item.category !== common.category || item.adjusted,
        required: data.has('required'), price: Number(data.get('price')) || undefined })
    }
    event.currentTarget.reset()
  }

  return <form className="grocery-form" onSubmit={save}>
    <label>Produto<input name="name" defaultValue={product?.name} required pattern={'.*\\S.*'} maxLength={100} /></label>
    <label>Quantidade<input name="amount" type="number" min={pantry ? 0 : 0.001} step={0.001} defaultValue={product?.amount ?? 1} required /></label>
    <label>Unidade<select aria-label="Unidade" name="unit" defaultValue={product?.unit ?? 'un'}>{units.map(unit => <option key={unit}>{unit}</option>)}</select></label>
    <label>Categoria<select aria-label="Categoria" name="category" defaultValue={product?.category ?? 'Outros'}>{categories.map(category => <option key={category}>{category}</option>)}</select></label>
    {pantry ? <>
      <label>Compra<input name="purchased" type="date" defaultValue={stock?.purchased ?? groceryDate()} required /></label>
      <label>Validade<input name="expires" type="date" defaultValue={stock?.expires} /></label>
      <label>Avisar abaixo de<input name="low" type="number" min="0" step="any" defaultValue={stock?.low} /></label>
      <label>Tamanho da embalagem<input name="packageSize" type="number" min="0.001" step="any" defaultValue={stock?.packageSize} /></label>
      <label className="grocery-check"><input name="favorite" type="checkbox" defaultChecked={stock?.favorite} /> Favorito</label>
      <label className="grocery-check"><input name="recurring" type="checkbox" defaultChecked={stock?.recurring} /> Compra recorrente</label>
    </> : <>
      <label>Preço total do item (R$)<input name="price" type="number" min="0" step="0.01" defaultValue={item?.price} /></label>
      <label className="grocery-check"><input name="required" type="checkbox" defaultChecked={item?.required} /> Produto obrigatório</label>
    </>}
    <button className="grocery-primary" type="submit"><Plus size={16} />{action}</button>
  </form>
}

export default function Shopping({ mode }: { mode: 'shopping' | 'pantry' | 'claude' }) {
  const [lists, onLists] = useStored('shoppingLists', emptyLists)
  const [stock, onStock] = useStored('pantry', emptyStock)
  const [plan] = useStored('plan', emptyPlan)
  const [recipes] = useStored('recipes', emptyRecipes)
  const [favorites] = useStored('snackFavorites', emptyFavorites)
  const recipesById = new Map([...fullCatalog, ...recipes].map(recipe => [recipe.id, recipe]))
  const tab = { shopping: 'lista', pantry: 'despensa', claude: 'claude' }[mode]
  const [initial] = useState(blankList)
  const [selected, setSelected] = useStored('shoppingActiveList', lists[0]?.id ?? initial.id)
  const [pending, setPending] = useState(false)
  const [editStock, setEditStock] = useState('')
  const [editItem, setEditItem] = useState('')
  const [status, setStatus] = useState('')
  const [removedItem, setRemovedItem] = useState<{ listId: string; item: ShoppingItem }>()
  const list = lists.find(entry => entry.id === selected) ?? (selected === initial.id ? initial : lists[0] ?? initial)
  const today = groceryDate()
  const end = new Date(list.start + 'T12:00:00')
  end.setDate(end.getDate() + list.days - 1)
  const periodMeals = plan.filter(meal => meal.date >= list.start && meal.date <= groceryDate(end) && recipesById.has(meal.recipeId))
  const ingredients = periodMeals.flatMap(meal => recipesById.get(meal.recipeId)?.ingredients.map(ingredient => asProduct(ingredient, meal.servings)) ?? [])
  const snacks = snackCatalog.filter(snack => favorites.includes(snack.id) || favorites.includes(snack.name)).map(snack => asProduct(snack, Math.ceil(list.days / 7)))
  const recurring = stock.filter(product => product.recurring).map(product => ({ ...product, amount: product.packageSize ?? (product.low || 1) }))
  const generated = generateItems(ingredients, stock, list.people, list.start > today ? list.start : today, [...snacks, ...recurring])
  const basis = generated.map(item => [item.id, item.amount, item.unit] as const)
  const previousBasis = new Map(list.basis?.map(item => [item[0], item]))
  const changed = generated.filter(item => {
    const before = previousBasis.get(item.id)
    return !before || before[1] !== item.amount || before[2] !== item.unit
  }).map(item => item.name)
  const generatedIds = new Set(generated.map(item => item.id))
  const removed = [...previousBasis.keys()].filter(id => !generatedIds.has(id)).map(id => list.items.find(item => item.id === id)?.name ?? id.split('|')[0])
  const listTotal = list.items.reduce((total, item) => total + (item.price ?? 0), 0)
  const showItems = list.items.filter(item => !pending || !item.bought)
  const bought = list.items.filter(item => item.bought).length
  const selectedStock = stock.find(product => product.id === editStock)
  const selectedItem = list.items.find(product => product.id === editItem)

  function updatedLists(update: Partial<ShoppingList>) {
    const next = { ...list, ...update }
    return lists.some(entry => entry.id === list.id) ? lists.map(entry => entry.id === list.id ? next : entry) : [next, ...lists]
  }

  function saveList(update: Partial<ShoppingList>) {
    onLists(updatedLists(update))
  }

  function freshList(duplicate = false) {
    const { store, url, budget, brands, criterion, substitutions, people, days } = list
    const next = duplicate
      ? { ...list, id: crypto.randomUUID(), name: list.name + ' (cópia)', items: list.items.map(item => ({ ...item, bought: false, stocked: false })) }
      : { ...blankList(), store, url, budget, brands, criterion, substitutions, people, days }
    updateStored({ shoppingLists: [next, ...lists], shoppingActiveList: next.id })
    setEditItem('')
    setStatus(duplicate ? 'Lista duplicada.' : 'Nova lista criada.')
  }

  function saveStock(product: Stock) {
    onStock(stock.some(entry => entry.id === product.id) ? stock.map(entry => entry.id === product.id ? product : entry) : [...stock, product])
    setEditStock('')
    setStatus('Despensa atualizada.')
  }

  function addPurchased() {
    const products = list.items.filter(item => item.bought && !item.stocked)
    if (!products.length || !window.confirm('Adicionar ' + products.length + ' produto(s) comprado(s) à despensa?')) return
    const purchases: Stock[] = products.map(item => ({
      name: item.name, amount: item.amount, unit: item.unit, category: item.category,
      id: crypto.randomUUID(), purchased: today, expires: '',
    }))
    updateStored({
      pantry: [...stock, ...purchases],
      shoppingLists: updatedLists({ items: list.items.map(item => item.bought ? { ...item, stocked: true } : item) }),
    })
    setStatus('Compras adicionadas à despensa.')
  }

  async function copy(value: string) {
    if (!value) { setStatus('Nenhum produto para copiar.'); return }
    try {
      await navigator.clipboard.writeText(value)
      setStatus('Copiado.')
    } catch {
      setStatus('O navegador bloqueou a cópia. Selecione e copie o texto manualmente.')
    }
  }

  const validStore = supermarketLink(list.url)
  const prompt = shoppingPrompt(list)
  return <section className="grocery">
    <header className="grocery-header grocery-no-print">
      <div><h1>{{ lista: 'Compras e despensa', despensa: 'Despensa', claude: 'Comprar com Claude' }[tab]}</h1><p>{{ lista: 'Organize o que falta e aproveite o que já tem em casa.', despensa: 'Acompanhe o que você tem em casa.', claude: 'Leve sua lista para o supermercado online.' }[tab]}</p></div>
      {tab === 'lista' && <button className="grocery-primary" onClick={() => freshList()}><Plus size={18} /> Nova lista</button>}
    </header>
    <nav className="grocery-tabs grocery-no-print" aria-label="Compras e despensa">
      <a href="#compras" aria-current={tab === 'lista' ? 'page' : undefined}><ShoppingBasket size={18} /> Lista de compras</a>
      <a href="#despensa" aria-current={tab === 'despensa' ? 'page' : undefined}><Package size={18} /> Despensa</a>
      <a href="#claude" aria-current={tab === 'claude' ? 'page' : undefined}><Sparkles size={18} /> Comprar com Claude</a>
    </nav>
    {status && <div className="grocery-status grocery-no-print"><span role="status">{status}</span>
      {removedItem?.listId === list.id && tab === 'lista' && <button onClick={() => {
        saveList({ items: [...list.items, removedItem.item], excluded: list.excluded?.filter(id => id !== removedItem.item.id) })
        setRemovedItem(undefined)
        setStatus('Produto recolocado na lista.')
      }}>Desfazer remoção</button>}
    </div>}
    {tab === 'despensa' ? <>
      <article className="grocery-card">
        <h2>{selectedStock ? 'Editar produto da despensa' : 'Cadastrar produto'}</h2>
        <ProductEditor key={selectedStock?.id ?? 'new'} pantry product={selectedStock} submit={product => saveStock(product as Stock)} action={selectedStock ? 'Salvar produto' : 'Adicionar à despensa'} />
        {selectedStock && <button onClick={() => setEditStock('')}>Cancelar edição</button>}
      </article>
      <article className="grocery-card">
        <div className="grocery-header"><h2>Em casa</h2><a className="grocery-link" href="#rapido">Ver opções para preparar</a></div>
        {!stock.length && <p>A despensa está vazia. Cadastre ingredientes ou adicione produtos comprados pela lista.</p>}
        {stock.map(product => {
          const days = (new Date(product.expires + 'T12:00:00').getTime() - new Date(today + 'T12:00:00').getTime()) / 86400000
          return <div className="grocery-row" key={product.id}>
            <div><strong>{product.name}</strong><small>{quantityLabel(product.amount, product.unit)} · {product.category}{product.favorite ? ' · Favorito' : ''}{product.recurring ? ' · Recorrente' : ''}</small>
              {product.expires && <small>{days < 0 ? 'Vencido' : days <= 3 ? 'Validade próxima' : 'Validade'} · {product.expires.split('-').reverse().join('/')}</small>}
              {product.low !== undefined && product.amount <= product.low && <small>Estoque baixo</small>}
            </div>
            <div className="grocery-actions">
              <button onClick={() => { setEditStock(product.id); requestAnimationFrame(() => document.querySelector<HTMLInputElement>('.grocery input[name="amount"]')?.focus()) }}>Editar quantidade</button>
              <button aria-label={'Remover ' + product.name} onClick={() => { if (window.confirm('Remover ' + product.name + ' da despensa?')) { onStock(stock.filter(entry => entry.id !== product.id)); if (editStock === product.id) setEditStock('') } }}><Trash2 size={16} /></button>
            </div>
          </div>
        })}
      </article>
    </> : <>
      <div className="grocery-selection grocery-no-print">
        <label>Lista atual<select aria-label="Lista atual" value={list.id} onChange={event => { setSelected(event.target.value); setEditItem('') }}>
          {!lists.some(entry => entry.id === initial.id) && <option value={initial.id}>{initial.name}</option>}
          {lists.map(entry => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
        </select></label>
        <button onClick={() => freshList(true)}><Copy size={16} /> Duplicar lista</button>
      </div>
      {tab === 'lista' ? <>
        <article className="grocery-card grocery-no-print">
          <h2>Gerar a partir do cardápio</h2>
          <p>Usa as refeições planejadas, desconta o estoque e inclui petiscos favoritos e produtos recorrentes. As porções planejadas são multiplicadas pelo número de pessoas.</p>
          <div className="grocery-form">
            <label>Nome da lista<input value={list.name} maxLength={100} onChange={event => saveList({ name: event.target.value })} /></label>
            <label>Começa em<input type="date" value={list.start} onChange={event => { if (event.target.value) saveList({ start: event.target.value }) }} /></label>
            <label>Período<select aria-label="Período" value={list.days} onChange={event => saveList({ days: Number(event.target.value) })}>{[7, 15, 30].map(days => <option value={days} key={days}>{days} dias</option>)}</select></label>
            <PeopleInput key={list.id} people={list.people} onChange={people => saveList({ people })} />
            <label>Supermercado<input value={list.store} maxLength={100} onChange={event => saveList({ store: event.target.value })} /></label>
            <label>Orçamento (R$)<input type="number" min="0" step="0.01" value={list.budget || ''} onChange={event => saveList({ budget: Math.max(0, Number(event.target.value)) })} /></label>
          </div>
          <div className="grocery-actions">
            <button className="grocery-primary" onClick={() => { saveList({ items: refreshItems(list, generated), basis }); setStatus('Lista atualizada com ' + periodMeals.length + ' refeição(ões) planejada(s).') }}><RefreshCw size={16} /> {list.basis ? 'Atualizar lista' : 'Gerar lista'}</button>
            <span>{periodMeals.length} refeições planejadas no período</span>
          </div>
          {list.basis && (changed.length > 0 || removed.length > 0) && <p>Para atualizar: {[...changed, ...removed].join(', ')}.</p>}
        </article>
        <article className="grocery-card grocery-print">
          <div className="grocery-header">
            <div><h2>{list.name}</h2><p>{bought} de {list.items.length} comprados{list.store ? ' · ' + list.store : ''}{listTotal > 0 ? ' · ' + money(listTotal) : ''}{list.budget > 0 ? ' / ' + money(list.budget) : ''}</p></div>
            <div className="grocery-actions grocery-no-print">
              <button disabled={!list.items.length} onClick={() => void copy(list.items.map(item => item.name + ' — ' + quantityLabel(item.amount, item.unit)).join('\n'))}><Clipboard size={16} /> Copiar</button>
              <button disabled={!list.items.length} onClick={() => window.print()}><Printer size={16} /> Imprimir / PDF</button>
            </div>
          </div>
          {list.items.length > 0 && <progress className="grocery-progress grocery-no-print" aria-label="Itens comprados" value={bought} max={list.items.length} />}
          {list.budget > 0 && listTotal > list.budget && <p role="status">Os preços informados ultrapassam o orçamento em {money(listTotal - list.budget)}.</p>}
          <div className="grocery-actions grocery-no-print">
            <label className="grocery-check"><input type="checkbox" checked={pending} onChange={event => setPending(event.target.checked)} /> Apenas pendentes</label>
            {list.items.some(item => item.bought && !item.stocked) && <button onClick={addPurchased}><Package size={16} /> Guardar compras na despensa</button>}
          </div>
          {!showItems.length && <p>{list.items.length ? 'Todos os produtos desta lista foram comprados.' : 'Gere a lista pelo cardápio ou adicione os produtos abaixo.'}</p>}
          {categories.map(category => {
            const items = showItems.filter(item => item.category === category)
            if (!items.length) return null
            return <div className="grocery-category" key={category}>
              <h3>{category}</h3>
              {items.map(item => <div key={item.id} className="grocery-row">
                <label className="grocery-check"><input aria-label={'Comprado: ' + item.name} type="checkbox" checked={!!item.bought} onChange={event => saveList({ items: list.items.map(entry => entry.id !== item.id ? entry : { ...entry, bought: event.target.checked }) })} />
                  <span><strong>{item.name}</strong><small>{quantityLabel(item.amount, item.unit)}{item.price ? ' · ' + money(item.price) : ''}{item.required ? ' · Obrigatório' : ''}</small></span>
                </label>
                <div className="grocery-actions grocery-no-print">
                  {item.stocked && <span><Check size={16} /> Na despensa</span>}
                  <button onClick={() => { setEditItem(item.id); requestAnimationFrame(() => document.querySelector<HTMLInputElement>('.grocery input[name="amount"]')?.focus()) }}>Editar</button>
                  <button aria-label={'Remover ' + item.name} onClick={() => { saveList({ items: list.items.filter(entry => entry.id !== item.id), excluded: item.manual ? list.excluded : [...list.excluded ?? [], item.id] }); setRemovedItem({ listId: list.id, item }); setStatus('Produto removido da lista.'); if (editItem === item.id) setEditItem('') }}><Trash2 size={16} /></button>
                </div>
              </div>)}
            </div>
          })}
        </article>
        <article className="grocery-card grocery-no-print">
          <h2>{selectedItem ? 'Editar ' + selectedItem.name : 'Adicionar produto à lista'}</h2>
          <ProductEditor key={selectedItem?.id ?? 'new'} product={selectedItem} submit={product => { const item = product as ShoppingItem; saveList({ items: selectedItem ? list.items.map(entry => entry.id === item.id ? item : entry) : [...list.items, item] }); setEditItem(''); setStatus('Produto salvo.') }} action={selectedItem ? 'Salvar alterações' : 'Adicionar produto'} />
          {selectedItem && <button onClick={() => setEditItem('')}>Cancelar edição</button>}
        </article>
      </> : <article className="grocery-card">
        <p>Copie o prompt para a extensão do Claude no navegador. Revise o carrinho antes de confirmar qualquer compra.</p>
        <div className="grocery-form">
          <label>Supermercado<input value={list.store} onChange={event => saveList({ store: event.target.value })} /></label>
          <label>Endereço do site<input type="url" aria-invalid={!!list.url && !validStore} value={list.url} onChange={event => saveList({ url: event.target.value })} />{list.url && !validStore && <span>Informe um endereço começando com https:// ou http://.</span>}</label>
          <label>Orçamento (R$)<input type="number" min="0" step="0.01" value={list.budget || ''} onChange={event => saveList({ budget: Math.max(0, Number(event.target.value)) })} /></label>
          <PeopleInput key={list.id} people={list.people} onChange={people => saveList({ people })} />
          <label>Período<select aria-label="Período" value={list.days} onChange={event => saveList({ days: Number(event.target.value) })}>{[7, 15, 30].map(days => <option value={days} key={days}>{days} dias</option>)}</select></label>
          <label>Preferências de marcas<input value={list.brands} onChange={event => saveList({ brands: event.target.value })} /></label>
          <label>Prioridade<select aria-label="Prioridade" value={list.criterion} onChange={event => saveList({ criterion: event.target.value as ShoppingList['criterion'] })}><option value="preço">Melhor preço</option><option value="custo-benefício">Melhor custo-benefício</option></select></label>
          <label className="grocery-check"><input type="checkbox" checked={list.substitutions} onChange={event => saveList({ substitutions: event.target.checked })} /> Permitir sugerir substituições</label>
        </div>
        <details><summary>Produtos obrigatórios</summary>
          {list.items.filter(item => !item.bought).map(product => <label className="grocery-check" key={product.id}><input type="checkbox" checked={!!product.required} onChange={event => saveList({ items: list.items.map(item => item.id === product.id ? { ...item, required: event.target.checked } : item) })} />{product.name}</label>)}
          {!list.items.some(item => !item.bought) && <p>Adicione produtos à lista para marcá-los aqui.</p>}
        </details>
        <label className="grocery-preview">Prévia do prompt<textarea value={prompt} readOnly rows={12} /></label>
        <div className="grocery-actions">
          <button className="grocery-primary" disabled={!pendingProducts(list)} onClick={() => void copy(prompt)}><Clipboard size={16} /> Copiar prompt</button>
          <button disabled={!pendingProducts(list)} onClick={() => void copy(pendingProducts(list))}><Copy size={16} /> Copiar produtos pendentes</button>
          {validStore && <a href={validStore} target="_blank" rel="noopener noreferrer">Abrir supermercado <ArrowUpRight size={16} /></a>}
        </div>
      </article>}
    </>}
  </section>
}
