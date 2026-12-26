import type { Page } from '@playwright/test'
import { createProject, expect, openNewWorkspace, test } from './helpers'

// General documentation is a project marked as such: the sidebar lists it apart, above the
// projects, and nothing else about it changes.

const nav = (page: Page) => page.getByRole('navigation', { name: 'Navegación principal' })
/** The sidebar's headings and project names, top to bottom. */
const listed = (page: Page) =>
  nav(page).evaluate((root) => [...root.querySelectorAll<HTMLElement>('[data-sidebar-heading], [data-project-name]')].map((el) => el.textContent))

test('a project is made as general documentation, moved in and out of it, and ordered within it', async ({ page }) => {
  await openNewWorkspace(page, 'Documentación E2E')
  await createProject(page, 'Lanzamiento')
  await expect.poll(() => listed(page)).toEqual(['Proyectos', 'Lanzamiento'])

  // Made from the dialog: no board unless asked for.
  await page.getByRole('button', { name: 'Nuevo proyecto' }).first().click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Nombre').fill('Manual')
  await dialog.getByRole('checkbox', { name: 'Documentación general' }).click()
  await expect(dialog.getByRole('checkbox', { name: 'Crear un tablero' })).not.toBeChecked()
  await dialog.getByRole('button', { name: 'Crear proyecto' }).click()
  await expect(page).toHaveURL(/\/p\/[0-9a-f-]{36}$/)
  await expect.poll(() => listed(page)).toEqual(['Documentación', 'Manual', 'Proyectos', 'Lanzamiento'])

  // The heading's own button makes another one.
  await nav(page).getByRole('button', { name: 'Nueva documentación' }).click()
  await expect(dialog.getByRole('heading', { name: 'Nueva documentación general' })).toBeVisible()
  await expect(dialog.getByRole('checkbox', { name: 'Documentación general' })).toBeChecked()
  await dialog.getByLabel('Nombre').fill('Guías')
  await dialog.getByRole('button', { name: 'Crear proyecto' }).click()
  await expect.poll(() => listed(page)).toEqual(['Documentación', 'Manual', 'Guías', 'Proyectos', 'Lanzamiento'])

  // An existing project moves there from its menu, keeping what it holds.
  await nav(page).getByRole('button', { name: 'Acciones de Lanzamiento' }).click()
  await page.getByRole('menuitem', { name: 'Pasar a Documentación' }).click()
  await expect.poll(() => listed(page)).toEqual(['Documentación', 'Lanzamiento', 'Manual', 'Guías', 'Proyectos'])
  await expect(nav(page).getByRole('link', { name: 'Tareas' })).toBeVisible()

  // Ordered among the documentation, with the keyboard, and kept after reloading.
  const manual = nav(page).getByRole('link', { name: /Manual$/ })
  await manual.focus()
  await page.keyboard.press('Space')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Space')
  await expect.poll(() => listed(page)).toEqual(['Documentación', 'Lanzamiento', 'Guías', 'Manual', 'Proyectos'])
  await page.reload()
  await expect.poll(() => listed(page)).toEqual(['Documentación', 'Lanzamiento', 'Guías', 'Manual', 'Proyectos'])

  // And back from its settings.
  await nav(page).getByRole('button', { name: 'Acciones de Lanzamiento' }).click()
  await page.getByRole('menuitem', { name: 'Nombre y color' }).click()
  await dialog.getByRole('checkbox', { name: 'Documentación general' }).click()
  await dialog.getByRole('button', { name: 'Guardar' }).click()
  await expect.poll(() => listed(page)).toEqual(['Documentación', 'Guías', 'Manual', 'Proyectos', 'Lanzamiento'])
})
