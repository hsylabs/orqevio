import { createProject, expect, openNewWorkspace, test } from './helpers'

// Crossing 900 px: narrowing the window closes the side panel, as a phone opens with it closed, and
// widening brings it back as it was left on a wide window. Each crossing checked here changes the
// panel's state, so each one needs the window's change to be heard.
test('the side panel closes when the window narrows and comes back as it was when it widens', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await openNewWorkspace(page, 'Panel lateral E2E')
  // Closed on a wide window it is hidden as well, so the locator has to find it hidden too.
  const nav = page.getByRole('navigation', { name: 'Navegación principal', includeHidden: true })
  // Closed, the side panel is inert (off the screen on a phone, folded away on a wide window).
  const closed = () => nav.evaluate((el) => Boolean(el.closest('[inert]')))
  const focused = () => page.evaluate(() => document.activeElement?.id || document.activeElement?.tagName)
  const toggle = page.getByRole('button', { name: 'Alternar barra lateral' })
  await expect.poll(closed).toBe(false)

  // Open on the wide window, with focus in it: narrowing closes it, and focus moves to the page.
  await nav.getByRole('link').first().focus()
  await page.setViewportSize({ width: 390, height: 844 })
  await expect.poll(closed).toBe(true)
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await expect.poll(focused).toBe('main')

  // Wide again, it opens, as the wide window had it.
  await page.setViewportSize({ width: 1280, height: 800 })
  await expect.poll(closed).toBe(false)

  // Closed on the wide window, then opened on a narrow one with focus in it: wide again, it is
  // closed, as the wide window had it, and focus moves to the page as well.
  await page.keyboard.press('ControlOrMeta+Backslash')
  await expect.poll(closed).toBe(true)
  await page.setViewportSize({ width: 390, height: 844 })
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  await expect.poll(closed).toBe(false)
  await nav.getByRole('link').first().focus()
  await expect(nav.getByRole('link').first()).toBeFocused()
  await page.setViewportSize({ width: 1280, height: 800 })
  await expect.poll(closed).toBe(true)
  await expect.poll(focused).toBe('main')
})

// A name the side panel cuts short (an ellipsis) shows whole beside it, on hovering its row or
// reaching it with the keyboard; one that fits shows nothing.
test('a name cut short in the side panel shows whole in a tooltip', async ({ page }) => {
  const wid = await openNewWorkspace(page, 'Títulos largos E2E')
  await createProject(page, 'Guías')
  const nav = page.getByRole('navigation', { name: 'Navegación principal' })
  const projectId = (await nav.getByRole('link', { name: 'Guías' }).getAttribute('href'))!.split('/p/')[1]!
  const long = 'Cloudflare Workers — Bloqueos de IP y recuperación con AWS CloudFront'
  for (const title of [long, 'Corta']) {
    const res = await page.request.post(`/api/projects/${projectId}/pages`, { data: { title, parentId: null } })
    expect(res.status(), await res.text()).toBe(201)
  }
  await page.goto(`/w/${wid}`)
  const tooltip = page.getByRole('tooltip')

  // Hovering the cut row: its whole title, beside the row rather than over the rows below it.
  const row = nav.getByRole('link', { name: long })
  await row.hover()
  await expect(tooltip).toHaveText(long)
  const link = (await row.boundingBox())!
  expect((await page.locator('[data-radix-popper-content-wrapper]').boundingBox())!.x).toBeGreaterThanOrEqual(link.x + link.width)

  // A title that fits: nothing, even after the tooltip's delay.
  await nav.getByRole('link', { name: 'Corta' }).hover()
  await page.waitForTimeout(800)
  await expect(tooltip).toHaveCount(0)

  // Reached with the keyboard, the cut title shows too.
  await page.mouse.move(900, 450)
  await row.focus()
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Tab')
  await expect(row).toBeFocused()
  await expect(tooltip).toHaveText(long)
  await page.keyboard.press('Escape')
  await expect(tooltip).toHaveCount(0)

  // Opened, the row looks like the current page: the tooltip around it leaves its look alone.
  await page.keyboard.press('Enter')
  await expect(row).toHaveAttribute('aria-current', 'page')
  await expect(row).toHaveClass(/(^|\s)group\/tree(\s|$)/)
  await expect(row).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')

  // With its menu open, the workspace's button stays highlighted, the pointer elsewhere.
  // An open menu hides the rest of the page from screen readers, the button too.
  const switcher = page.getByRole('button', { name: /^Títulos largos E2E/, includeHidden: true })
  await switcher.click()
  await page.mouse.move(900, 450)
  await expect(switcher).toHaveAttribute('aria-expanded', 'true')
  await expect(switcher).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  await page.keyboard.press('Escape')
  await expect(switcher).toHaveAttribute('aria-expanded', 'false')
})

// The side panel's right edge: dragged or with the keyboard, it sets the width between 220 and 480
// px, remembered on this device; a double click brings back the normal 260. A phone keeps its drawer.
test('the side panel can be widened and narrowed, and is remembered', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await openNewWorkspace(page, 'Ancho del panel E2E')
  const nav = page.getByRole('navigation', { name: 'Navegación principal' })
  const width = () => nav.evaluate((el) => Math.round(el.getBoundingClientRect().width))
  const edge = page.getByRole('separator', { name: 'Cambiar el ancho de la barra lateral' })
  await expect.poll(width).toBe(260)
  await expect(edge).toHaveAttribute('aria-valuenow', '260')

  // Dragged 100 px to the right, it follows the pointer, and a reload keeps it.
  const box = (await edge.boundingBox())!
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 50, y, { steps: 5 })
  await page.mouse.move(x + 100, y, { steps: 5 })
  await page.mouse.up()
  await expect.poll(width).toBe(360)
  await page.reload()
  await expect.poll(width).toBe(360)

  // With the keyboard: small and large steps, and the two ends, never past them.
  await edge.focus()
  await page.keyboard.press('ArrowRight')
  await expect.poll(width).toBe(376)
  await page.keyboard.press('Shift+ArrowRight')
  await expect.poll(width).toBe(440)
  await page.keyboard.press('End')
  await page.keyboard.press('ArrowRight')
  await expect.poll(width).toBe(480)
  await expect(edge).toHaveAttribute('aria-valuenow', '480')
  await page.keyboard.press('Home')
  await page.keyboard.press('ArrowLeft')
  await expect.poll(width).toBe(220)

  // A double click: the normal width again, remembered too.
  await edge.dblclick()
  await expect.poll(width).toBe(260)
  await page.reload()
  await expect.poll(width).toBe(260)

  // On a phone the drawer keeps its own width, with no edge to drag.
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('button', { name: 'Alternar barra lateral' }).click()
  await expect.poll(width).toBe(272)
  await expect(edge).toBeHidden()
})
