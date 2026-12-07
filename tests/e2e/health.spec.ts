import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'

test('registra e edita o diário, seleciona campos e baixa relatório', async ({ page }) => {
  await page.goto('./#diario')
  await page.getByLabel('O que você consumiu?').fill('Pão com queijo')
  await page.getByLabel('Categoria', {exact: true}).selectOption('Café da manhã')
  await page.getByText('Adicionar foto e detalhes').click()
  await page.getByLabel('Fome', {exact: true}).selectOption('3')
  await page.getByRole('button', {name: 'Salvar registro'}).click()
  const timeline = page.getByRole('list').filter({hasText: 'Pão com queijo'})
  await expect(timeline).toContainText('Fome 3/5')
  await page.reload()
  await expect(timeline).toContainText('Pão com queijo')
  await timeline.getByRole('button', {name: 'Editar', exact: true}).click()
  await page.getByLabel('O que você consumiu?').fill('Pão com queijo e café')
  await page.getByRole('button', {name: 'Salvar alterações'}).click()
  await expect(timeline).toContainText('Pão com queijo e café')

  await page.goto('./#relatorios')
  await page.getByRole('button', {name: 'Para nutricionista'}).click()
  await expect(page.getByRole('table')).toContainText('Pão com queijo e café')
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', {name: 'Exportar CSV'}).click(),
  ])
  expect(download.suggestedFilename()).toBe('meu-ritmo-relatorio.csv')
  expect(await readFile(await download.path(), 'utf8')).toContain('Pão com queijo e café')
  await page.getByRole('checkbox', {name: 'Alimentação', exact: true}).uncheck()
  await expect(page.getByRole('table')).toHaveCount(0)
  await expect(page.getByRole('button', {name: 'Exportar CSV'})).toBeDisabled()
})

test('salva registros de saúde e oculta medicamentos do relatório padrão', async ({ page }, testInfo) => {
  await page.goto('./#saude')
  await page.getByLabel('Peso (kg)', {exact: true}).fill('80')
  await page.getByLabel('Cintura (cm), opcional').fill('84')
  await page.getByRole('button', {name: 'Salvar registro'}).click()
  await expect(page.getByText('84 cm de cintura')).toBeVisible()
  await page.screenshot({path: testInfo.outputPath('saude.png'), fullPage: true})

  await page.goto('./#medicamento')
  await page.getByLabel('Nome do medicamento').fill('Registro de teste')
  await page.getByLabel('Dose informada e unidade').fill('Dose informada para teste')
  await page.getByRole('button', {name: 'Salvar registro'}).click()
  await expect(page.getByText('Registro de teste · Dose informada para teste')).toBeVisible()
  await page.goto('./#relatorios')
  await expect(page.getByText('Registro de teste', {exact: false})).toHaveCount(0)
  await page.getByRole('checkbox', {name: 'Medicamentos', exact: true}).check()
  await expect(page.getByRole('table')).toContainText('Registro de teste')
})

test('exporta lembrete pessoal com título genérico somente após opt-in', async ({ page }) => {
  await page.goto('./#medicamento')
  const future = await page.evaluate(() => {
    const tomorrow = new Date(Date.now() + 86_400_000)
    return new Date(tomorrow.valueOf() - tomorrow.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
  })
  await page.getByLabel('Data e hora do lembrete').fill(future)
  await page.getByRole('button', {name: 'Adicionar lembrete'}).click()
  await expect(page.getByText('Lembrete salvo.')).toBeVisible()
  await page.getByRole('link', {name: 'Configurar notificações e calendário'}).click()
  const optIn = page.getByRole('checkbox', {name: 'Incluir lembretes pessoais com título genérico'})
  await expect(optIn).not.toBeChecked()

  async function downloadCalendar() {
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', {name: 'Baixar calendário ICS'}).click(),
    ])
    return readFile(await download.path(), 'utf8')
  }
  expect(await downloadCalendar()).not.toContain('SUMMARY:Lembrete pessoal')
  await optIn.check()
  expect(await downloadCalendar()).toContain('SUMMARY:Lembrete pessoal')
})
