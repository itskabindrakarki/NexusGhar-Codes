import { test, expect } from '@playwright/test'
const baseURL = 'http://127.0.0.1:4198'
const button = (p, name) => p.getByRole('button', { name, exact: true })
const link = (p, name) => p.getByRole('link', { name, exact: true })
async function login(p, slug) {
  await p.goto(slug === 'admin' ? '/login/admin' : '/login')
  await p.getByLabel('Email', { exact: true }).fill(slug + '@example.test')
  await p.getByLabel('Password', { exact: true }).fill(process.env.NX_UI_PASSWORD)
  await button(p, 'Sign in').click()
  await expect(
    p.getByRole('heading', { name: slug === 'admin' ? 'Platform overview' : 'Community feed' })
  ).toBeVisible()
}
async function inspect(p, key) {
  for (const width of [1366, 921, 768, 390, 320]) {
    await p.setViewportSize({ width, height: 900 })
    await expect
      .poll(() => p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), {
        message: key + ' at ' + width,
      })
      .toBeLessThanOrEqual(1)
    if (process.env.NX_SCREEN_DIR && [1366, 390].includes(width))
      await p.screenshot({ path: process.env.NX_SCREEN_DIR + '/' + key + width + '.png' })
  }
  await p.setViewportSize({ width: 1366, height: 900 })
}
test('Logo and problem survive a draft. Staff remove and return a listing to its owner privately', async ({
  page,
  browser,
}) => {
  const visitor = await browser.newPage({ baseURL }),
    staff = await browser.newPage({ baseURL })
  try {
    await login(page, 'verifyme')
    await page.goto('/create')
    await page.getByLabel('Startup logo').setInputFiles('client/public/img/nexusghar.png')
    await expect(page.getByAltText('Logo preview')).toBeVisible()
    await page.getByLabel('Startup name').fill('Bazar Bridge')
    await page.getByLabel('Industry').selectOption('Agriculture')
    await page.getByLabel('City or district').fill('Chitwan')
    await page
      .getByLabel('Startup summary')
      .fill('A local ordering service connecting growers in Chitwan with independent food shops.')
    await inspect(page, 'form')
    await button(page, 'Save draft').click()
    await page.getByRole('link', { name: /Resume draft/ }).click()
    await expect(page.getByAltText('Current startup logo')).toBeVisible()
    await button(page, 'Continue').click()
    await page
      .getByLabel(/Customer problem/)
      .fill('Small farms lose produce when buyers change their orders after harvest.')
    await page
      .getByLabel('How the solution works')
      .fill(
        'Shops reserve a weekly order. Growers pool deliveries by neighbourhood and confirm quantities a day in advance.'
      )
    await button(page, 'Continue').click()
    await page.getByRole('radio', { name: /^Public/ }).check()
    await button(page, 'Create startup').click()
    await expect(page.getByRole('heading', { name: 'Bazar Bridge' })).toBeVisible()
    const path = page.url()
    await login(visitor, 'anil')
    await visitor.goto('/startups')
    const tile = visitor.locator('.startupTile').filter({ hasText: 'Bazar Bridge' })
    await expect(tile.getByAltText('Bazar Bridge logo')).toBeVisible()
    await expect(tile.locator('.badge')).toHaveCount(0)
    await link(tile, 'View startup').click()
    await expect(visitor.getByText(/Small farms lose/)).toBeVisible()
    await expect(visitor.getByText(/Shops reserve/)).toBeVisible()
    await expect(visitor.locator('.ventureBanner img')).toBeVisible()
    await inspect(visitor, 'startup')
    await login(staff, 'admin')
    await staff.goto('/admin/startups')
    await expect(button(staff, 'Manage Bazar Bridge')).toBeVisible()
    await inspect(staff, 'admin')
    await button(staff, 'Manage Bazar Bridge').click()
    const modal = staff.getByRole('dialog')
    await button(modal, 'Delete startup').click()
    await expect(button(modal, 'Delete startup')).toBeDisabled()
    await modal.getByLabel(/Reason shared/).fill('Duplicate listing under review.')
    await inspect(staff, 'decision')
    await button(modal, 'Delete startup').click()
    await expect(staff.locator('.staffRow').filter({ hasText: 'Bazar Bridge' })).toContainText(
      'Removed'
    )
    await visitor.goto(path)
    await expect(visitor.getByText('This item is unavailable.')).toBeVisible()
    await page.goto(path)
    await expect(page.getByText('This item is unavailable.')).toBeVisible()
    await staff.getByLabel('Filter records').selectOption('removed')
    await button(staff, 'Manage Bazar Bridge').click()
    await button(modal, 'Return to archive').click()
    await modal.getByLabel(/Reason shared/).fill('Listing reviewed and released.')
    await button(modal, 'Return to archive').click()
    await expect(staff.getByText('Bazar Bridge', { exact: true })).toHaveCount(0)
    await page.reload()
    await expect(button(page, 'Restore')).toBeVisible()
    await visitor.reload()
    await expect(visitor.getByText('This item is unavailable.')).toBeVisible()
  } finally {
    await visitor.close()
    await staff.close()
  }
})
test('Request inbox, founder to mentor, and the investor view work without filter dropdowns', async ({
  page,
  browser,
}) => {
  const mentor = await browser.newPage({ baseURL }),
    investor = await browser.newPage({ baseURL })
  try {
    await login(page, 'asha')
    await page.goto('/mentors')
    const tile = page.locator('.personTile').filter({ hasText: 'Saraswati Shah' })
    await expect(tile.locator('.mentorScore')).toBeVisible()
    await button(tile, 'Request session').click()
    await page.getByLabel('Your startup').selectOption({ label: 'KrishiLink' })
    await page
      .getByLabel('Message', { exact: true })
      .fill('Could you help us price weekly deliveries for restaurants in Chitwan?')
    await button(page, 'Send request').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await page.goto('/requests')
    await expect(page.locator('.requestTabs [aria-pressed=true]')).toContainText('Sent')
    await login(mentor, 'mentor')
    await mentor.goto('/requests')
    await expect(mentor.locator('.requestTabs [aria-pressed=true]')).toContainText('Needs a reply')
    await expect(mentor.locator('main select')).toHaveCount(0)
    await expect(mentor.locator('.requestCard')).toContainText('Asha Karki')
    await inspect(mentor, 'queue')
    mentor.once('dialog', (d) => d.accept())
    await button(mentor, 'Accept').click()
    await expect(link(mentor, 'Message')).toBeVisible()
    await page.reload()
    await expect(button(page, 'Complete mentoring')).toBeVisible()
    page.once('dialog', (d) => d.accept())
    await button(page, 'Complete mentoring').click()
    await expect(button(page, 'Rate mentor')).toBeVisible()
    await login(investor, 'investor')
    await investor.goto('/requests')
    await expect(investor.getByRole('heading', { name: 'Deal pipeline' })).toBeVisible()
    await expect(investor.locator('.requestEmpty')).toBeVisible()
    await inspect(investor, 'investorEmpty')
  } finally {
    await mentor.close()
    await investor.close()
  }
})
