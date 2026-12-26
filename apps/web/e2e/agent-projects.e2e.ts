import { createHash, randomBytes } from 'node:crypto'
import type { Page } from '@playwright/test'
import { createProject, expect, openNewWorkspace, test } from './helpers'

// An access reaches all the projects or only some: the person chooses when creating a token or
// approving an application, and can change it later in Agents.
const REDIRECT = 'https://claude.ai/api/mcp/auth_callback'

const choose = (page: Page) => page.getByRole('radiogroup', { name: 'Proyectos a los que llega' })
const chosen = (page: Page, name: string) => page.getByRole('list', { name: 'Proyectos para elegir' }).getByRole('checkbox', { name })

test('an agent is limited to some projects, when created, later, and when connecting with OAuth', async ({ page, request, baseURL }) => {
  const workspaceId = await openNewWorkspace(page, 'Alcance E2E')
  await createProject(page, 'Web')
  await createProject(page, 'Finanzas')

  let id = 1
  const rpc = async (token: string, method: string, params?: unknown) => {
    const res = await request.post(`${baseURL}/mcp`, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json, text/event-stream' }, data: { jsonrpc: '2.0', id: ++id, method, params } })
    expect(res.status()).toBe(200)
    return (await res.json()).result
  }
  const reached = async (token: string) =>
    (JSON.parse((await rpc(token, 'tools/call', { name: 'list_projects', arguments: {} })).content[0].text).projects as Array<{ name: string }>).map((p) => p.name)
  const tools = async (token: string) => ((await rpc(token, 'tools/list')).tools as Array<{ name: string }>).map((t) => t.name)

  // A new token: all the projects unless some are chosen, and then none until ticked.
  await page.getByRole('navigation').getByRole('link', { name: 'Agentes' }).click()
  await page.getByRole('button', { name: 'Conectar un agente' }).first().click()
  await page.getByLabel('Nombre del agente').fill('Codex')
  const create = page.getByRole('button', { name: 'Crear token' })
  const creates = page.getByRole('checkbox', { name: 'Puede crear proyectos' })
  await expect(creates).toBeChecked()
  await choose(page).getByRole('radio', { name: 'Solo algunos' }).click()
  await expect(page.getByText('Marca al menos un proyecto.')).toBeVisible()
  await expect(create).toBeDisabled()
  await expect(creates).not.toBeChecked()
  await chosen(page, 'Web').click()
  await create.click()
  const token = (await page.getByRole('dialog').locator('code').first().innerText()).trim()
  await page.getByRole('button', { name: 'Hecho' }).click()

  const card = page.locator('article').filter({ hasText: token.slice(0, 12) })
  await expect(card.getByText('Web', { exact: true })).toBeVisible()
  await expect(card.getByText('No crea proyectos')).toBeVisible()
  expect(await reached(token)).toEqual(['Web'])
  expect(await tools(token)).not.toContain('create_project')

  // Changed later: it reaches the others from then on.
  await card.getByRole('button', { name: 'Cambiar los proyectos de «Codex»' }).click()
  await expect(chosen(page, 'Web')).toBeChecked()
  await chosen(page, 'Web').click()
  await chosen(page, 'Finanzas').click()
  await page.getByRole('button', { name: 'Guardar' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(card.getByText('Finanzas', { exact: true })).toBeVisible()
  expect(await reached(token)).toEqual(['Finanzas'])

  // With its projects gone, it says so and sees nothing.
  const overview = (await (await page.request.get(`/api/workspaces/${workspaceId}/overview`)).json()) as { projects: Array<{ id: string; name: string }> }
  expect((await page.request.delete(`/api/projects/${overview.projects.find((p) => p.name === 'Finanzas')!.id}`)).status()).toBe(200)
  await page.reload()
  await expect(card.getByText('Sus proyectos ya no están: no ve nada.')).toBeVisible()
  expect(await reached(token)).toEqual([])

  // Connecting an application: the same choice, kept when it connects again.
  const { client_id: clientId } = (await (await request.post(`${baseURL}/oauth/register`, { data: { client_name: 'Claude', redirect_uris: [REDIRECT], token_endpoint_auth_method: 'none' } })).json()) as { client_id: string }
  await page.route('https://claude.ai/**', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>Claude</title>' }))
  const consent = async () => {
    const verifier = randomBytes(32).toString('base64url')
    const query = new URLSearchParams({
      response_type: 'code',
      client_id: clientId,
      redirect_uri: REDIRECT,
      code_challenge: createHash('sha256').update(verifier).digest('base64url'),
      code_challenge_method: 'S256',
      scope: 'tasks:read docs:read',
      resource: `${baseURL}/mcp`,
      state: 's',
    })
    await page.goto(`/oauth/authorize?${query}`)
    await expect(page.getByRole('heading', { name: 'Conectar Claude' })).toBeVisible()
    await page.getByLabel('Espacio').selectOption({ label: 'Alcance E2E' })
    return async () => {
      await page.getByRole('button', { name: 'Permitir acceso' }).click()
      await page.waitForURL(/^https:\/\/claude\.ai\//)
      const code = new URL(page.url()).searchParams.get('code')!
      const res = await request.post(`${baseURL}/oauth/token`, { form: { grant_type: 'authorization_code', code, code_verifier: verifier, client_id: clientId, redirect_uri: REDIRECT, resource: `${baseURL}/mcp` } })
      expect(res.status()).toBe(200)
      return ((await res.json()) as { access_token: string }).access_token
    }
  }
  let allow = await consent()
  await expect(choose(page).getByRole('radio', { name: 'Todos' })).toBeChecked()
  await choose(page).getByRole('radio', { name: 'Solo algunos' }).click()
  await expect(page.getByRole('button', { name: 'Permitir acceso' })).toBeDisabled()
  await chosen(page, 'Web').click()
  expect(await reached(await allow())).toEqual(['Web'])

  allow = await consent()
  await expect(choose(page).getByRole('radio', { name: 'Solo algunos' })).toBeChecked()
  await expect(chosen(page, 'Web')).toBeChecked()
  expect(await reached(await allow())).toEqual(['Web'])
})
