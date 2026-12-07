import { describe, expect, it } from 'vitest'
import { generateItems, pendingProducts, refreshItems, shoppingPrompt, supermarketLink } from '../src/shopping'
import type { Product, ShoppingList, Stock } from '../src/shopping'
import { validateBackup } from '../src/validation'

const grocery = (name: string, amount: number, unit: Product['unit']): Product => ({ name, amount, unit, category: 'Mercearia' })
const pantry = (name: string, amount: number, unit: Product['unit'], options: Partial<Stock> = {}): Stock => ({
  ...grocery(name, amount, unit), id: 'stock-' + name, purchased: '2026-12-02', expires: '', ...options,
})
const list = (items: ShoppingList['items']): ShoppingList => ({
  name: 'Lista semanal', id: 'weekly', start: '2026-12-07', days: 7, people: 2, budget: 350,
  store: 'Mercado', url: 'https://mercado.example', brands: 'Marca local', criterion: 'preço', substitutions: false, items,
})

describe('geração da lista de compras', () => {
  it('agrupa nomes equivalentes e normaliza massa e volume sem misturar unidades', () => {
    const result = generateItems([
      grocery('Feijão', 0.5, 'kg'), grocery(' feijao ', 100, 'g'),
      grocery('Leite', 0.4, 'l'), grocery('Leite', 100, 'ml'), grocery('Leite', 1, 'un'),
    ], [], 2, '2026-12-07')
    expect(result.map(({ id, amount, unit }) => [id, amount, unit])).toEqual([
      ['feijao|g', 1.2, 'kg'], ['leite|ml', 1, 'l'], ['leite|un', 2, 'un'],
    ])
  })

  it('desconta despensa não vencida, arredonda embalagens e inclui petiscos', () => {
    const result = generateItems(
      [grocery('Arroz', 800, 'g'), grocery('Leite', 750, 'ml')],
      [
        pantry('Arroz', 0.2, 'kg', { packageSize: 0.5 }),
        pantry('Arroz', 0.4, 'kg', { expires: '2026-12-06' }),
        pantry('Leite', 1, 'l', { expires: '2026-12-07' }),
      ],
      1, '2026-12-07', [{ name: 'Pipoca', category: 'Petiscos', amount: 2, unit: 'un' }],
    )
    expect(result).toMatchObject([
      { name: 'Arroz', amount: 1, unit: 'kg' },
      { name: 'Pipoca', category: 'Petiscos', amount: 2, unit: 'un' },
    ])
  })

  it('preserva produtos comprados ou ajustados e exclui os removidos', () => {
    const original = list([
      { ...grocery('Arroz', 1, 'kg'), id: 'arroz|g', amount: 1, adjusted: true },
      { ...grocery('Leite', 2, 'l'), id: 'leite|ml', bought: true, price: 20 },
      { ...grocery('Ovo', 1, 'un'), id: 'manual', manual: true },
    ])
    original.excluded = ['feijao|g']
    const generated = generateItems([grocery('Arroz', 2, 'kg'), grocery('Feijão', 1, 'kg')], [], 1, original.start)
    expect(refreshItems(original, generated)).toMatchObject(original.items)
  })
})

describe('prompt para o supermercado', () => {
  it('inclui somente os itens pendentes, as marcações obrigatórias e as preferências da lista', () => {
    const shopping = list([
      { ...grocery('Arroz', 2, 'kg'), id: 'arroz', required: true },
      { ...grocery('Leite', 2, 'l'), id: 'leite', bought: true },
    ])
    expect(pendingProducts(shopping)).toContain('Arroz — 2 kg')
    const prompt = shoppingPrompt(shopping)
    expect(prompt).toContain('Marca local')
    expect(prompt).toContain('350,00')
    expect(prompt).toContain('não faça substituições')
    expect(prompt).toContain('Não finalize a compra')
    expect(prompt).not.toContain('Leite')
  })

  it('admite apenas endereços HTTP e HTTPS sem credenciais embutidas', () => {
    expect(supermarketLink('javascript:alert(1)')).toBe('')
    expect(supermarketLink('https://username:password@mercado.example')).toBe('')
    expect(supermarketLink('https://mercado.example')).toBe('https://mercado.example/')
  })
})

describe('backup de compras', () => {
  it('valida listas e despensa e rejeita valores sem unidade reconhecida', () => {
    const data = { shoppingLists: [list([])], pantry: [pantry('Arroz', 1, 'kg')] }
    const backup = (data: unknown) => JSON.stringify({ app: 'meu-ritmo', version: 1, data })
    expect(validateBackup(backup(data))).toMatchObject(data)
    expect(() => validateBackup(backup({ pantry: [{ ...data.pantry[0], unit: 'inválida' }] }))).toThrow('pantry')
  })
})
