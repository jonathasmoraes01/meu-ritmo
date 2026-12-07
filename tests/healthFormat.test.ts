import { describe, expect, it } from 'vitest'
import { csvCell, localDateTime } from '../src/healthFormat'

describe('formatação de relatórios de saúde', () => {
  it('protege textos interpretáveis como fórmulas por planilhas', () => {
    expect(csvCell('=SUM(A1:A5)')).toBe('"\'=SUM(A1:A5)"')
    expect(csvCell('\t+1')).toBe('"\'\t+1"')
    expect(csvCell('@SUM(1)')).toBe('"\'@SUM(1)"')
    expect(csvCell('-10')).toBe('"\'-10"')
  })

  it('preserva campos com acentos, aspas e separadores', () => {
    expect(csvCell('Pão; "integral"')).toBe('"Pão; ""integral"""')
    expect(csvCell(12)).toBe('"12"')
  })

  it('converte datas para entrada local de data e hora', () => {
    expect(localDateTime(new Date(2026, 11, 7, 7, 30, 12))).toBe('2026-12-07T07:30')
  })
})
