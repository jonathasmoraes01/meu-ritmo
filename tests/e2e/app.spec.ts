import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'

async function openSection(page: Page, title: string) {
  await expect(page.locator('main')).toBeVisible()
  const mobile = page.getByRole('navigation', { name: 'Navegação rápida' })
  const mobileLink = mobile.getByRole('link', { name: title, exact: true })
  if (await mobileLink.isVisible()) {
    await mobileLink.click()
    return
  }
  if (await mobile.isVisible()) {
    await mobile.getByRole('button', { name: 'Mais' }).click()
  }
  await page.getByRole('navigation', { name: 'Menu principal' }).getByRole('link', { name: title, exact: true }).click()
}

test('registra água pelo teclado, preserva o registro e cabe na largura da tela', async ({ page }, testInfo) => {
  await page.goto('./')
  const water = page.getByRole('button', { name: /250\s*ml/i }).first()
  await expect(water).toBeVisible()
  await water.focus()
  await expect(water).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('.water-total')).toHaveText('250 ml')
  await page.reload()
  await expect(page.locator('.water-total')).toHaveText('250 ml')
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    await page.evaluate(() => window.innerWidth),
  )
  await page.screenshot({ path: testInfo.outputPath('hoje.png') })
})

test('salva produto de compra e monta prompt de supermercado', async ({ page }, testInfo) => {
  await page.goto('./')
  await openSection(page, 'Compras')
  const shopping = page.locator('.grocery')
  await expect(shopping.getByRole('heading', { name: 'Compras e despensa' })).toBeVisible()
  await shopping.getByLabel('Produto', { exact: true }).fill('Biscoito de polvilho')
  await shopping.getByLabel('Quantidade', { exact: true }).fill('2')
  await shopping.getByRole('button', { name: 'Adicionar produto', exact: true }).click()
  await expect(shopping.getByRole('checkbox', { name: 'Comprado: Biscoito de polvilho' })).toBeVisible()
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
  await page.screenshot({ path: testInfo.outputPath('compras.png') })
  await shopping.getByRole('link', { name: 'Comprar com Claude' }).click()
  await shopping.getByLabel('Supermercado', { exact: true }).fill('Mercado do bairro')
  await shopping.getByLabel('Endereço do site').fill('https://example.com/mercado')
  await expect(shopping.getByLabel('Prévia do prompt')).toHaveValue(/Biscoito de polvilho/i)
  await expect(shopping.getByLabel('Prévia do prompt')).toHaveValue(/Mercado do bairro/i)
  await expect(shopping.getByRole('link', { name: 'Abrir supermercado' })).toHaveAttribute('href', 'https://example.com/mercado')
})

test('usa o cardápio e favoritos para gerar uma lista de compras', async ({ page }) => {
  await page.goto('./')
  await openSection(page, 'Cardápio')
  const menu = page.locator('.menu-page')
  await menu.getByRole('button', { name: 'Dia', exact: true }).click()
  await menu.getByRole('button', { name: 'Sugerir refeições' }).click()
  await expect(menu.getByRole('status')).toContainText('refeições adicionadas')
  await openSection(page, 'Petiscos')
  await page.getByRole('button', { name: 'Favoritar Cheetos', exact: true }).click()
  await openSection(page, 'Compras')
  const shopping = page.locator('.grocery')
  await shopping.getByRole('button', { name: 'Gerar lista', exact: true }).click()
  await expect(shopping.getByRole('checkbox', { name: 'Comprado: Cheetos' })).toBeVisible()
  await expect(shopping.getByRole('checkbox', { name: /^Comprado: Pão francês$/i })).toBeVisible()
})

test('registra uma opção rápida com um toque', async ({ page }, testInfo) => {
  await page.goto('./')
  await openSection(page, 'Estou sem tempo')
  const quick = page.locator('.menu-page')
  await expect(quick.getByRole('heading', { name: 'Estou sem tempo' })).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('estou-sem-tempo.png') })
  await quick.getByRole('button', { name: 'Registrar agora' }).first().click()
  await expect(quick.getByRole('status')).toContainText('foi registrado no diário')
  await quick.getByRole('button', { name: 'Desfazer' }).click()
  await expect(quick.getByRole('status')).toContainText('Registro desfeito')
})


test('mantém tema escuro, restaura um backup e exporta lembretes recorrentes', async ({ page }, testInfo) => {
  await page.goto('./')
  await openSection(page, 'Configurações')
  await page.getByRole('group', { name: 'Tema' }).getByRole('button', { name: 'Escuro' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await page.getByLabel('Nome', { exact: true }).fill('Pessoa de teste')
  await page.getByRole('button', { name: 'Salvar perfil' }).click()
  await expect(page.getByRole('status')).toContainText(/preferências salvas/i)
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(page.getByLabel('Nome', { exact: true })).toHaveValue('Pessoa de teste')
  await page.screenshot({ path: testInfo.outputPath('tema-escuro.png') })

  const getBackup = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Exportar backup' }).click()
  const backup = await getBackup
  expect(backup.suggestedFilename()).toBe('meu-ritmo-backup.json')
  const backupPath = await backup.path()
  expect(JSON.parse(await readFile(backupPath, 'utf8')).data.profile.name).toBe('Pessoa de teste')

  page.once('dialog', dialog => dialog.accept())
  await page.getByRole('button', { name: 'Apagar meus dados' }).click()
  await expect(page.getByLabel('Nome', { exact: true })).toHaveValue('')
  page.once('dialog', dialog => dialog.accept())
  await page.getByLabel('Selecionar arquivo de backup').setInputFiles(backupPath)
  await expect(page.getByRole('status')).toContainText('Backup importado')
  await expect(page.getByLabel('Nome', { exact: true })).toHaveValue('Pessoa de teste')

  const getCalendar = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Baixar calendário ICS' }).click()
  const calendar = await getCalendar
  expect(calendar.suggestedFilename()).toBe('meu-ritmo-lembretes.ics')
  const contents = await readFile(await calendar.path(), 'utf8')
  expect(contents).toContain('BEGIN:VCALENDAR')
  expect(contents).toContain('SUMMARY:Café da manhã')
  expect(contents).toContain('RRULE:FREQ=DAILY')
  expect(contents).not.toContain('Pessoa de teste')
})
