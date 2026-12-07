export const categories = ['Açougue', 'Padaria', 'Frios', 'Laticínios', 'Hortifruti', 'Mercearia', 'Congelados', 'Bebidas', 'Petiscos', 'Salgadinhos e besteirinhas', 'Temperos', 'Outros'] as const
export type Category = typeof categories[number]
export const units = ['g', 'kg', 'ml', 'l', 'un'] as const
export type Unit = typeof units[number]

export interface Product {
  name: string
  amount: number
  unit: Unit
  category: Category
}
export interface Stock extends Product {
  id: string
  purchased: string
  expires: string
  low?: number
  favorite?: boolean
  recurring?: boolean
  packageSize?: number
}
export interface ShoppingItem extends Product {
  id: string
  bought?: boolean
  stocked?: boolean
  manual?: boolean
  adjusted?: boolean
  required?: boolean
  price?: number
}
export interface ShoppingList {
  id: string
  name: string
  start: string
  days: number
  people: number
  budget: number
  store: string
  url: string
  brands: string
  criterion: 'preço' | 'custo-benefício'
  substitutions: boolean
  items: ShoppingItem[]
  basis?: (readonly [string, number, Unit])[]
  excluded?: string[]
}

const quantityFormat = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 })

export const quantityLabel = (amount: number, unit: Unit) =>
  quantityFormat.format(amount) + ' ' + unit

export function normalizeQuantity(amount: number, unit: Unit): { amount: number; unit: Unit } {
  if (unit === 'kg') return { amount: amount * 1000, unit: 'g' }
  if (unit === 'l') return { amount: amount * 1000, unit: 'ml' }
  return { amount, unit }
}

function displayQuantity(amount: number, unit: Unit): { amount: number; unit: Unit } {
  if (amount >= 1000 && unit === 'g') return { amount: amount / 1000, unit: 'kg' }
  if (amount >= 1000 && unit === 'ml') return { amount: amount / 1000, unit: 'l' }
  return { amount: Math.round(amount * 1000) / 1000, unit }
}

export function productKey(product: Pick<Product, 'name' | 'unit'>): string {
  const name = product.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().replace(/\s+/g, ' ').toLowerCase()
  return name + '|' + normalizeQuantity(0, product.unit).unit
}

export function generateItems(requirements: Product[], stock: Stock[], people: number, today: string, extra: Product[] = []): ShoppingItem[] {
  const totals = new Map<string, Product>()
  const add = (product: Product, factor: number) => {
    const key = productKey(product)
    const normalized = normalizeQuantity(product.amount * factor, product.unit)
    const current = totals.get(key)
    if (current) current.amount += normalized.amount
    else totals.set(key, { ...product, ...normalized })
  }
  requirements.forEach(product => add(product, people))
  extra.forEach(product => add(product, 1))

  const packageSizes = new Map<string, number>()
  for (const product of stock) {
    const key = productKey(product)
    if (product.packageSize) packageSizes.set(key, normalizeQuantity(product.packageSize, product.unit).amount)
    const total = totals.get(key)
    if (total && (!product.expires || product.expires >= today)) {
      total.amount -= normalizeQuantity(product.amount, product.unit).amount
    }
  }

  return [...totals.entries()].flatMap(([id, product]) => {
    const balance = Math.round(product.amount * 1000) / 1000
    if (balance <= 0) return []
    const size = packageSizes.get(id)
    const amount = size ? Math.ceil(balance / size) * size : balance
    return [{ ...product, ...displayQuantity(amount, product.unit), id }]
  })
}

export function refreshItems(list: ShoppingList, generated: ShoppingItem[]): ShoppingItem[] {
  const saved = new Map(list.items.map(item => [item.id, item]))
  const existing = new Set(generated.map(item => item.id))
  const merged = generated.filter(item => !list.excluded?.includes(item.id)).map(item => {
    const previous = saved.get(item.id)
    if (!previous) return item
    if (previous.adjusted || previous.bought) return previous
    return { ...item, required: previous.required, price: previous.price }
  })
  return [...merged, ...list.items.filter(item => item.manual || (!existing.has(item.id) && (item.bought || item.adjusted)))]
}

export function pendingProducts(list: ShoppingList): string {
  return list.items.filter(item => !item.bought).map(item =>
    '- ' + item.name + ' — ' + quantityLabel(item.amount, item.unit) + (item.required ? ' [sem substituição sem minha autorização]' : '')
  ).join('\n')
}

export function supermarketLink(value: string): string {
  try {
    const url = new URL(value)
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? url.href : ''
  } catch {
    return ''
  }
}

export function shoppingPrompt(list: ShoppingList): string {
  const budget = list.budget > 0 ? new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(list.budget) : 'sem limite informado'
  const storeLink = supermarketLink(list.url)
  return [
    'Você está utilizando a extensão Claude no navegador. Acesse o supermercado informado e monte meu carrinho de compras utilizando a lista abaixo.',
    'Supermercado: ' + (list.store || 'não informado') + (storeLink ? ' (' + storeLink + ')' : ''),
    'Orçamento: ' + budget + '. Compra para ' + list.people + ' pessoa(s), por ' + list.days + ' dias, a partir de ' + list.start + '.',
    'Preferências de marcas: ' + (list.brands || 'sem preferência') + '.',
    'Prioridade: melhor ' + list.criterion + '. Compare a equivalência por quilograma, litro ou unidade, considerando a quantidade solicitada. Escolha embalagens compatíveis, evite duplicidades e aproveite promoções sem excesso. Priorize alimentos frescos e de boa qualidade.',
    list.substitutions ? 'Se algum produto estiver indisponível, sugira uma alternativa equivalente. Não substitua produtos marcados como obrigatórios sem minha autorização.' : 'Se algum produto estiver indisponível, reporte no resumo e não faça substituições.',
    'Produtos pendentes:\n' + (pendingProducts(list) || '(nenhum)'),
    'Adicione os produtos ao carrinho respeitando o orçamento. Apresente o valor total, itens selecionados, indisponíveis, substituições sugeridas e possíveis economias.',
    'Não finalize a compra, não realize pagamentos, não confirme pedidos e não compartilhe informações pessoais. Aguarde minha confirmação.',
  ].join('\n\n')
}
