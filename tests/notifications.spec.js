import { test, expect } from '@playwright/test'

async function signIn(page, account, role = 'general') {
  await page.goto('/login/' + role)
  await page.getByLabel('Email', { exact: true }).fill(account + '@example.test')
  await page.getByLabel('Password', { exact: true }).fill(process.env.NX_UI_PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('button', { name: 'Notifications', exact: true })).toBeVisible()
}
async function snapshot(page, name) {
  if (process.env.NX_SCREEN_DIR)
    await page.screenshot({
      path: process.env.NX_SCREEN_DIR + '/' + name + '.png',
      animations: 'disabled',
    })
}
test('Recent notifications, individual read, history and bulk read stay in sync', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 850 })
  await signIn(page, 'anil')
  const bell = page.getByRole('button', { name: 'Notifications', exact: true })
  const popup = page.getByRole('region', { name: 'Recent notifications' })
  const badge = bell.locator('#notice-count')
  const more = popup.getByRole('link', { name: 'View more notifications' })
  await expect(badge).toBeVisible()
  const initial = Number(await badge.textContent())
  expect(initial).toBeGreaterThanOrEqual(4)
  await bell.click()
  await expect(bell).toHaveAttribute('aria-expanded', 'true')
  await expect(popup.getByRole('listitem')).toHaveCount(5)
  await expect(popup.getByText('Meeting proposed for KrishiLink')).toBeVisible()
  await expect(page).toHaveURL(/\/$/)
  await snapshot(page, 'preview1366')
  await page.keyboard.press('Escape')
  await expect(bell).toBeFocused()
  await expect(popup).toHaveCount(0)
  await bell.click()
  await page.locator('.signedTop .logo').click()
  await expect(popup).toHaveCount(0)
  await expect(badge).toHaveText(String(initial))
  await bell.click()
  for (const [width, height] of [
    [768, 710],
    [390, 800],
    [320, 520],
    [667, 320],
  ]) {
    await page.setViewportSize({ width, height })
    const box = await popup.boundingBox()
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(width)
    expect(box.y + box.height).toBeLessThanOrEqual(height)
    await expect(more).toBeInViewport()
    await snapshot(page, 'preview' + width)
  }
  await page.setViewportSize({ width: 390, height: 800 })
  await popup.getByText('Meeting proposed for KrishiLink').click()
  await expect(page).toHaveURL(/\/schedule$/)
  await expect(popup).toHaveCount(0)
  await expect(badge).toHaveText(String(initial - 1))
  await bell.click()
  await more.click()
  await expect(page).toHaveURL(/\/notifications$/)
  await expect(popup).toHaveCount(0)
  const main = page.locator('main')
  const rows = main.getByRole('listitem')
  await expect(rows).toHaveCount(20)
  for (const name of ['Today', 'Yesterday', 'Earlier'])
    await expect(main.getByRole('heading', { name })).toBeVisible()
  for (const width of [320, 390, 768, 1366]) {
    await page.setViewportSize({ width, height: 880 })
    await expect(main.getByRole('heading', { name: 'Notifications' })).toBeVisible()
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    ).toBeLessThanOrEqual(1)
    await snapshot(page, 'notice' + width)
  }
  await main.getByRole('button', { name: 'Older' }).click()
  await expect(main.getByText('Schedule update 1', { exact: true })).toBeVisible()
  await main.getByRole('button', { name: 'Newer' }).click()
  await expect(rows).toHaveCount(20)
  await main.getByRole('button', { name: /^Unread/ }).click()
  await expect(rows).toHaveCount(initial - 1)
  await expect(main.getByText('Meeting proposed for KrishiLink')).toHaveCount(0)
  await main.getByRole('button', { name: /Mark as read .*Message from Asha/ }).click()
  await expect(main.getByText('Message from Asha Karki')).toHaveCount(0)
  await expect(badge).toHaveText(String(initial - 2))
  await main.getByRole('button', { name: 'Mark all as read' }).click()
  await expect(main.getByText('You’re all caught up')).toBeVisible()
  await expect(badge).toHaveCount(0)
  await main.getByRole('button', { name: 'View all notifications' }).click()
  await expect(rows).toHaveCount(20)
  await page.reload()
  await expect(rows).toHaveCount(20)
  await expect(badge).toHaveCount(0)
  await expect(main.getByRole('button', { name: 'Mark all as read' })).toHaveCount(0)
})

test('An empty admin preview still links to the full notifications page', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await signIn(page, 'admin', 'admin')
  const bell = page.getByRole('button', { name: 'Notifications', exact: true })
  await bell.click()
  const popup = page.getByRole('region', { name: 'Recent notifications' })
  await expect(popup.getByText('No notifications yet')).toBeVisible()
  await popup.getByRole('button', { name: 'Close notifications' }).click()
  await expect(bell).toBeFocused()
  await bell.click()
  await popup.getByRole('link', { name: 'View more notifications' }).click()
  await expect(page.locator('main').getByText('No notifications yet')).toBeVisible()
  await snapshot(page, 'emptyAdmin')
})
