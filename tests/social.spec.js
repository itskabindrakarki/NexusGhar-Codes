import { test, expect } from '@playwright/test'
import fs from 'node:fs/promises'
const button = (p, name) => p.getByRole('button', { name, exact: true })
const link = (p, name) => p.getByRole('link', { name, exact: true })
const url = 'http://127.0.0.1:4198'
const shots = process.env.NX_SCREEN_DIR
const snap = (p, key) => (shots ? p.screenshot({ path: shots + '/' + key + '.png' }) : null)
const wide = async (p) => {
  await expect
    .poll(() => p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth))
    .toBeLessThanOrEqual(1)
}
async function signIn(page, slug) {
  await page.goto(slug === 'admin' ? '/login/admin' : '/login')
  await page.getByLabel('Email', { exact: true }).fill(slug + '@example.test')
  await page.getByLabel('Password', { exact: true }).fill(process.env.NX_UI_PASSWORD)
  await button(page, 'Sign in').click()
  await expect(
    page.getByRole('heading', { name: slug === 'admin' ? 'Platform overview' : 'Community feed' })
  ).toBeVisible()
}
test('Phone sign up and sign in on a narrow screen', async ({ page }) => {
  await page.goto('/login')
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible()
  await page.waitForLoadState('networkidle')
  await snap(page, 'login')
  await link(page, 'Sign up').click()
  await button(page, 'Phone').click()
  await page.setViewportSize({ width: 360, height: 810 })
  await page.getByLabel('Full name').fill('Test Mobile')
  await page.getByLabel('Phone number').fill('9800000123')
  await page.getByLabel(/Password ·/).fill(process.env.NX_UI_PASSWORD)
  await wide(page)
  await snap(page, 'phone')
  await button(page, 'Create account').click()
  await expect(page.getByLabel('Six-digit code')).toBeVisible()
  const dir = '.local/' + process.env.NX_UI_SCHEMA + '/mail'
  const file = (await fs.readdir(dir)).find((n) => n.endsWith('-verify-code.txt'))
  const code = (await fs.readFile(dir + '/' + file, 'utf8')).match(/code: (\d{6})/)[1]
  await page.getByLabel('Six-digit code').fill(code)
  await button(page, 'Verify phone').click()
  await link(page, 'Sign in').click()
  await page.getByLabel('Phone number').fill('+9779800000123')
  await page.getByLabel('Password', { exact: true }).fill(process.env.NX_UI_PASSWORD)
  await button(page, 'Sign in').click()
  await expect(page.getByRole('heading', { name: 'Community feed' })).toBeVisible()
  await wide(page)
})
test('A founder selects a startup, posts an update and opens the linked venture', async ({
  page,
}) => {
  await signIn(page, 'mira')
  await page.locator('.prompt').click()
  await page.getByLabel('Post about').selectOption({ label: 'Sajilo Fit' })
  await page.getByLabel('Your post').fill('We launched our new studio today.')
  await snap(page, 'compose')
  await button(page, 'Publish').click()
  const post = page
    .locator('article')
    .filter({ hasText: 'We launched our new studio today.' })
    .first()
  await post.locator('.startupByline').click()
  await expect(page).toHaveURL(/startup\/\d+/)
  const updates = page.getByRole('region', { name: 'Startup updates' })
  await expect(updates).toContainText('We launched our new studio today.')
  await button(updates, 'Share update').click()
  await expect(page.getByRole('dialog')).toContainText('Posting about Sajilo Fit')
  await page.getByLabel('Your post').fill('We opened another class.')
  await button(page, 'Publish').click()
  await expect(updates).toContainText('We opened another class.')
  await page.setViewportSize({ width: 375, height: 830 })
  await wide(page)
})
test('Profile, people lists, mentor feedback and a private message request across accounts', async ({
  page,
  browser,
}) => {
  const mentor = await browser.newPage({ baseURL: url })
  try {
    await signIn(page, 'mira')
    await page.goto('/mentors')
    await page
      .locator('article')
      .filter({ hasText: 'Saraswati Shah' })
      .first()
      .getByText('View profile')
      .click()
    await button(page, 'Follow').click()
    await button(page, '1 follower').click()
    await expect(page.getByRole('dialog')).toContainText('Mira Rai')
    await page.keyboard.press('Escape')
    await button(page, 'Rate mentor').click()
    await button(page, '5 stars').click()
    await page.getByLabel(/What was helpful/).fill('Detailed feedback on pricing.')
    await button(page, 'Submit rating').click()
    await expect(page.locator('#mentor-reviews')).toContainText('Detailed feedback on pricing.')
    for (const width of [1440, 1024, 921, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 850 })
      await wide(page)
      if ([1440, 390].includes(width)) await snap(page, 'mentorProfile' + width)
    }
    await link(page, 'Message').click()
    await page.getByLabel('Message', { exact: true }).fill('Can we discuss our pricing plans?')
    await button(page, 'Send message').click()
    await expect(page.locator('.requestBar')).toContainText('Request sent')
    await wide(page)
    await snap(page, 'chatMobile')
    await signIn(mentor, 'mentor')
    await mentor.goto('/dashboard')
    await expect(mentor.locator('.ratingPanel')).toContainText('Detailed feedback on pricing.')
    await snap(mentor, 'mentorFeedback')
    await mentor.goto('/messages')
    await button(mentor, 'Requests').click()
    await mentor.getByLabel('Search conversations').fill('Mira')
    await mentor.locator('.mailRow').filter({ hasText: 'Mira Rai' }).first().click()
    await expect(mentor.locator('.mailBubble')).toHaveText('Can we discuss our pricing plans?')
    await snap(mentor, 'messageRequest')
    await button(mentor, 'Accept').click()
    await mentor.getByLabel('Message', { exact: true }).fill('Yes, please share the context.')
    await button(mentor, 'Send message').click()
    await expect(mentor.locator('.mailBubble').last()).toHaveText('Yes, please share the context.')
    await button(mentor, 'All').click()
    await expect(mentor.locator('.mailRow').first()).toContainText('Yes, please share')
    await snap(mentor, 'messages')
    await page.reload()
    await expect(page.locator('.mailBubble').last()).toContainText('Yes, please')
    await link(page, 'Back to chats').click()
    await expect(page.locator('.mailRow').first()).toContainText('Saraswati')
    await wide(page)
    await page.goto('/mentors')
    const score = page
      .locator('.personTile')
      .filter({ hasText: 'Saraswati Shah' })
      .locator('.mentorScore')
    await expect(score).toContainText('5.0')
    await expect(score).toContainText('1 rating')
    await wide(page)
    await page.setViewportSize({ width: 1366, height: 900 })
    await snap(page, 'directory')
    await score.click()
    await expect(page.locator('#mentor-reviews')).toContainText('Detailed feedback on pricing.')
  } finally {
    await mentor.close()
  }
})
test('A private identity submission is readable by staff and can be withdrawn', async ({
  page,
  browser,
}) => {
  const admin = await browser.newPage({ baseURL: url })
  try {
    await signIn(page, 'verifyme')
    await page.goto('/profile')
    await button(page, 'Account verification').click()
    const form = page.locator('form.identityForm')
    await form.locator('[name=portrait]').setInputFiles('client/public/img/nexusghar.png')
    await form.locator('[type=checkbox]').check()
    await button(page, 'Request review').click()
    await expect(form.getByRole('alert')).toContainText('at least one ID')
    await form.locator('[name=citizenship]').setInputFiles('client/public/img/nexusghar.png')
    await snap(page, 'proof')
    await button(page, 'Request review').click()
    await expect(page.getByText('Review pending')).toBeVisible()
    await signIn(admin, 'admin')
    await admin.goto('/admin/reviews')
    const section = admin.locator('section').filter({ hasText: 'Test Applicant' }).last()
    await button(section, 'Review private documents').click()
    await expect(section.getByAltText('Citizenship certificate')).toBeVisible()
    await button(page, 'Account verification').click()
    page.once('dialog', (d) => d.accept())
    await button(page, 'Withdraw request').click()
    await expect(page.getByText('Get verified')).toBeVisible()
    await admin.reload()
    await expect(admin.getByRole('heading', { name: 'Verification queue' })).toBeVisible()
    await expect(admin.getByText('Test Applicant')).toHaveCount(0)
  } finally {
    await admin.close()
  }
})
