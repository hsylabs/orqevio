import { expect, openNewWorkspace, test } from './helpers'

// An agent's access is renamed from its card in Agents: only its name changes, and it goes on
// working. A revoked one is no longer renamed.

test('an access is renamed from its card, keeps working, and a revoked one offers no renaming', async ({ page, request, baseURL }, testInfo) => {
  const workspaceId = await openNewWorkspace(page, 'Renombrar acceso E2E')
  const made = await page.request.post('/api/tokens', { data: { name: 'Asistente', workspaceId, scopes: ['tasks:read'], expiresInDays: 30 } })
  expect(made.status()).toBe(201)
  const { id, token } = (await made.json()) as { id: string; token: string }
  const other = await page.request.post('/api/tokens', { data: { name: 'Antiguo', workspaceId, scopes: ['tasks:read'], expiresInDays: 30 } })
  expect((await page.request.delete(`/api/tokens/${((await other.json()) as { id: string }).id}`)).status()).toBe(204)

  await page.goto(`/w/${workspaceId}/agents`)
  const card = page.getByRole('article').filter({ has: page.getByRole('heading', { name: 'Asistente', exact: true }) })
  await card.getByRole('button', { name: 'Renombrar «Asistente»' }).click()
  const prompt = page.getByRole('dialog', { name: 'Renombrar el acceso' })
  await expect(prompt.getByRole('textbox', { name: 'Nombre del agente' })).toHaveValue('Asistente')
  await prompt.getByRole('textbox', { name: 'Nombre del agente' }).fill('Asistente de soporte')
  await page.screenshot({ path: testInfo.outputPath('1-renombrar-acceso.png'), animations: 'disabled' })
  await prompt.getByRole('button', { name: 'Guardar' }).click()

  await expect(page.locator('[data-sonner-toast]', { hasText: 'Acceso renombrado' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Asistente de soporte', exact: true })).toBeVisible()
  const tokens = (await (await page.request.get('/api/tokens')).json()) as Array<{ id: string; name: string; scopes: string[] }>
  expect(tokens.find((t) => t.id === id)).toMatchObject({ name: 'Asistente de soporte', scopes: ['tasks:read'] })
  // The agent goes on working with it.
  expect((await request.get(`${baseURL}/api/workspaces/${workspaceId}/overview`, { headers: { Authorization: `Bearer ${token}` } })).status()).toBe(200)

  // The revoked one is listed, folded, without renaming.
  await page.getByText('1 revocado o caducado').click()
  const revoked = page.getByRole('article').filter({ has: page.getByRole('heading', { name: 'Antiguo', exact: true }) })
  await expect(revoked).toBeVisible()
  await expect(revoked.getByRole('button', { name: /^Renombrar/ })).toHaveCount(0)
})
