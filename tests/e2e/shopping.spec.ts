import { expect, test } from '@playwright/test'

test('guarda compras na despensa uma vez e mantém os dados após recarregar', async ({ page }) => {
  await page.goto('./#compras')
  const shopping = page.locator('.grocery')
  await shopping.getByLabel('Produto', { exact: true }).fill('Arroz')
  await shopping.getByLabel('Quantidade', { exact: true }).fill('2')
  await shopping.getByLabel('Unidade', { exact: true }).selectOption('kg')
  await shopping.getByRole('button', { name: 'Adicionar produto', exact: true }).click()
  await shopping.getByRole('checkbox', { name: 'Comprado: Arroz' }).check()
  page.once('dialog', dialog => dialog.accept())
  await shopping.getByRole('button', { name: 'Guardar compras na despensa' }).click()
  await expect(shopping.getByText('Na despensa', { exact: true })).toBeVisible()
  await expect(shopping.getByRole('button', { name: 'Guardar compras na despensa' })).toHaveCount(0)
  await shopping.getByRole('link', { name: 'Despensa', exact: true }).click()
  await expect(shopping.getByText('Arroz', { exact: true })).toHaveCount(1)
  await page.reload()
  await expect(shopping.getByText('2 kg · Outros')).toBeVisible()
})
