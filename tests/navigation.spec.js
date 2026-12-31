import fs from 'node:fs/promises'
import { test, expect } from '@playwright/test'
async function login(page, account = 'mira', role = 'general') {
  await page.goto('/login/' + role)
  await page.getByLabel('Email', { exact: true }).fill(account + '@example.test')
  await page.getByLabel('Password', { exact: true }).fill(process.env.NX_UI_PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(
    page.getByRole('heading', { name: role === 'admin' ? 'Platform overview' : 'Community feed' })
  ).toBeVisible()
}
test('Visitor, feed, full profile, filters, private project and calendar', async ({ page }) => {
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('response', (r) => {
    if (r.status() >= 400 && !r.url().endsWith('/auth/refresh'))
      errors.push([r.url().split('/api/').at(-1), r.status()])
  })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: /Find your people/ })).toBeVisible()
  await expect(page.getByText('KrishiLink').first()).toBeVisible()
  if (process.env.NX_SCREEN_DIR)
    await page.screenshot({ path: process.env.NX_SCREEN_DIR + '/homepage.png' })
  const start = page.getByRole('link', { name: 'Get started free' })
  await expect(start).toHaveCSS('background-color', 'rgb(0, 118, 111)')
  await start.hover()
  await expect(start).toHaveCSS('background-color', 'rgb(0, 93, 88)')
  await start.press('Shift+Tab')
  await page.keyboard.press('Tab')
  await expect(start).toBeFocused()
  await expect(start).toHaveCSS('outline-color', 'rgb(46, 87, 161)')
  await login(page)
  await page
    .locator('article')
    .getByRole('link', { name: /Asha Karki/ })
    .first()
    .click()
  for (const title of ['Skills', 'Achievements', 'Certificates'])
    await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible()
  await page.getByRole('button', { name: /Agribusiness management/ }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  for (const width of [1440, 1024, 768, 360]) {
    await page.setViewportSize({ width, height: 840 })
    await expect(page.getByText('Agribusiness management').first()).toBeVisible()
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    ).toBeLessThanOrEqual(1)
  }
  await page.getByRole('button', { name: 'Open sidebar' }).click()
  await page.getByRole('dialog').getByRole('link', { name: 'Opportunities' }).click()
  await page.getByRole('button', { name: 'Filters' }).click()
  await page.getByLabel('Interests').selectOption('Agriculture')
  await expect(page.getByText('Frontend developer').first()).toBeVisible()
  await page.reload()
  await expect(page.getByText('Frontend developer').first()).toBeVisible()
  for (const path of [
    '/dashboard',
    '/profile',
    '/views',
    '/members',
    '/startups',
    '/workspace',
    '/mine',
    '/mentors',
    '/investors',
    '/schedule',
    '/create',
    '/messages',
    '/requests',
    '/notifications',
    '/saved',
  ]) {
    await page.goto(path)
    await expect(page.locator('main h1').first()).toBeVisible()
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
      path
    ).toBeLessThanOrEqual(1)
  }
  await page.goto('/workspace')
  await page.getByRole('combobox', { name: 'Workspace', exact: true }).selectOption({ index: 1 })
  await page.getByRole('button', { name: 'Milestones', exact: true }).click()
  await expect(page.getByText('25% complete')).toBeVisible()
  expect(errors).toEqual([])
})
test('Mentor, investor and admin have separate landing screens', async ({ browser }) => {
  for (const role of ['mentor', 'investor', 'admin']) {
    const page = await browser.newPage({ baseURL: 'http://127.0.0.1:4198' })
    await login(page, role, role)
    await page.close()
  }
})
test('New founder verifies an email, creates a private startup and posts an equity role', async ({
  page,
  browser,
}) => {
  const email = 'newfounder@example.test'
  await page.goto('/register')
  await page.getByLabel('Full name').fill('Kusum Rai')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel(/Password ·/).fill(process.env.NX_UI_PASSWORD)
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.getByText(/Verification links are saved/)).toBeVisible()
  const dir = '.local/' + process.env.NX_UI_SCHEMA + '/mail'
  const [file] = await fs.readdir(dir)
  const url = (await fs.readFile(dir + '/' + file, 'utf8'))
    .split('\n')
    .find((l) => l.startsWith('http:'))
  await page.goto(url)
  await page.getByRole('button', { name: 'Verify email' }).click()
  await expect(page.getByText(/All set/)).toBeVisible()
  await login(page, 'newfounder')
  await page.getByRole('button', { name: 'Create', exact: true }).click()
  await page.getByRole('link', { name: 'Create startup', exact: true }).click()
  await page.getByLabel('Startup name').fill('Pokhara Growers')
  await page.getByLabel('Industry').selectOption('Agriculture')
  await page.getByLabel('City or district').fill('Pokhara')
  await page.getByLabel('Startup summary').fill('Helping vegetable growers reach buyers.')
  await page.getByRole('button', { name: 'Save draft' }).click()
  await page.getByRole('link', { name: /Resume draft/ }).click()
  await expect(page.getByLabel('Startup name')).toHaveValue('Pokhara Growers')
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByLabel('How the solution works').fill('Private farm roster and routes')
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByRole('button', { name: 'Create startup' }).click()
  await expect(page.getByRole('heading', { name: 'Pokhara Growers' })).toBeVisible()
  const startup = page.url()
  await page.getByRole('button', { name: 'Post a role' }).click()
  await page.getByLabel('Role title').fill('Field researcher')
  await page.getByLabel('Role type').selectOption('Project contributor')
  await page.getByLabel('Compensation').selectOption('Equity only')
  await page.getByLabel('NPR amount').fill('Proposed 1% equity')
  await page.getByLabel('Hours per week').fill('8')
  await page.getByLabel('Location or remote').fill('Pokhara')
  await page.getByLabel('Work and skills').fill('Interview growers')
  await page.getByRole('button', { name: 'Publish role' }).click()
  await expect(page.getByRole('heading', { name: 'Field researcher' })).toBeVisible()
  const visitor = await browser.newPage({ baseURL: 'http://127.0.0.1:4198' })
  await login(visitor, 'anil')
  await visitor.goto(startup)
  await expect(visitor.getByText('Helping vegetable growers reach buyers.')).toBeVisible()
  await expect(visitor.getByText('Private farm roster and routes')).toHaveCount(0)
  await visitor.getByRole('button', { name: 'Apply', exact: true }).click()
  await visitor.getByLabel(/Your skills/).fill('I can help with research.')
  await visitor.getByRole('button', { name: 'Send request' }).click()
  await expect(visitor.getByRole('dialog')).toHaveCount(0)
  await page.getByRole('button', { name: 'Notifications', exact: true }).click()
  const preview = page.getByRole('region', { name: 'Recent notifications' })
  await preview.getByText('Anil Lama applied for a role at Pokhara Growers').click()
  await expect(page).toHaveURL(/\/requests\?focus=\d+$/)
  page.once('dialog', (d) => d.accept())
  await page.getByRole('button', { name: 'Accept', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Message', exact: true })).toBeVisible()
  await visitor.reload()
  await expect(visitor.getByText('Private farm roster and routes')).toBeVisible()
  await visitor.getByRole('link', { name: 'Open workspace' }).click()
  await visitor.getByRole('button', { name: 'Milestones', exact: true }).click()
  await expect(visitor.getByText('Set your first milestone')).toBeVisible()
  await visitor.close()
})
test('A member can set interests, find matching work and share an idea', async ({ page }) => {
  await login(page, 'mira')
  await page.goto('/profile')
  await page.getByRole('button', { name: 'Edit profile' }).click()
  await page.getByRole('button', { name: 'Skills & interests' }).click()
  await page.getByLabel('Skills, separated by commas').fill('Research, Experience design')
  await page.getByRole('checkbox', { name: 'Agriculture', exact: true }).check()
  await page.getByRole('checkbox', { name: 'Health & fitness', exact: true }).uncheck()
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await page.reload()
  await expect(page.getByText('Experience design', { exact: true })).toBeVisible()
  await page.goto('/opportunities')
  await page.getByRole('button', { name: 'Filters' }).click()
  await page.getByLabel('Interests').selectOption('mine')
  await expect(page.getByText('Frontend developer').first()).toBeVisible()
  await page.goto('/')
  await page.getByRole('button', { name: /Share an update/ }).click()
  await page.getByLabel('Post type').selectOption('Idea')
  await page.getByLabel('Your post').fill('A shared calendar for local farms')
  await page.getByLabel('Image (optional)').setInputFiles('client/public/img/nexusghar.png')
  await page.getByRole('button', { name: 'Publish', exact: true }).click()
  await expect(page.getByText('A shared calendar for local farms')).toBeVisible()
  await page.reload()
  await expect(page.getByText('A shared calendar for local farms')).toBeVisible()
})
for (const role of ['general', 'mentor', 'investor']) {
  test(`${role} uses the top navigation, personal sidebar and a role-safe mobile drawer`, async ({
    page,
  }) => {
    const general = role === 'general'
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('response', (r) => {
      if (r.status() >= 400 && !r.url().endsWith('/auth/refresh'))
        errors.push([r.url().split('/api/').at(-1), r.status()])
    })
    await page.setViewportSize({ width: 1366, height: 768 })
    await login(page, general ? 'mira' : role, role)
    const rail = page.getByRole('complementary', { name: 'Main navigation' })
    await expect(rail).toBeVisible()
    const box = await rail.boundingBox(),
      main = await page.locator('main').boundingBox()
    expect(box.x + box.width).toBeLessThan(main.x)
    if (process.env.NX_SCREEN_DIR)
      await page.screenshot({ path: process.env.NX_SCREEN_DIR + '/' + role + '.png' })
    const explore = page.locator('.top').getByRole('navigation', { name: 'Explore' })
    await expect(explore).toBeVisible()
    const bell = page.getByRole('button', { name: 'Notifications', exact: true })
    await bell.click()
    await expect(page.getByRole('region', { name: 'Recent notifications' })).toBeVisible()
    await page.keyboard.press('Escape')
    const logo = await page.locator('.signedTop .logo').boundingBox()
    const bounds = await explore.boundingBox()
    expect(bounds.x - logo.x - logo.width).toBeLessThan(45)
    expect(bounds.y + bounds.height).toBeLessThan(main.y)
    await expect(rail.getByRole('navigation', { name: 'Explore' })).toHaveCount(0)
    const check = async () => {
      await expect(page.getByRole('button', { name: 'Create', exact: true })).toHaveCount(
        general ? 1 : 0
      )
      if (!general)
        await expect(
          page.locator('a[href="/mine"],a[href="/members"],a[href="/workspace"]')
        ).toHaveCount(0)
      await expect(page.locator('.top nav a')).toHaveCount(5)
      await expect(explore.getByRole('link', { name: 'Community', exact: true })).toBeVisible()
    }
    await check()
    await expect(
      rail.getByRole('link', {
        name: general ? 'Requests' : role === 'mentor' ? 'Mentoring requests' : 'Deal pipeline',
      })
    ).toBeVisible()
    for (const label of ['Startups', 'Mentors', 'Investors', 'Opportunities']) {
      const link = explore.getByRole('link', { name: label, exact: true })
      await link.click()
      await expect(link).toHaveAttribute('aria-current', 'page')
      await expect(
        page.getByRole('heading', {
          name: label === 'Startups' ? 'Explore startups' : label,
          exact: true,
        })
      ).toBeVisible()
      await check()
    }
    // Cover the points where icons hide and the five tabs move into their own row.
    for (const width of [
      1440, 1231, 1230, 1161, 1151, 1051, 1024, 921, 920, 641, 640, 551, 550, 390, 359, 320,
    ]) {
      await page.setViewportSize({ width, height: 800 })
      await expect(bell).toBeInViewport()
      if (width > 920) {
        const last = await explore.locator('a').last().boundingBox()
        const account = await page.locator('.accountRow').boundingBox()
        expect(account.x - last.x - last.width).toBeGreaterThan(4)
      } else if (general && width < 360) {
        await expect(page.locator('.signedTop .createTrigger svg').first()).toBeVisible()
      }
      const clipped = await explore
        .locator('a')
        .evaluateAll((links) =>
          links
            .filter(
              (a) =>
                a.scrollWidth > a.clientWidth + 1 ||
                a.getBoundingClientRect().left < 0 ||
                a.getBoundingClientRect().right > innerWidth + 1
            )
            .map((a) => a.textContent)
        )
      expect(clipped, role + ' navigation at ' + width).toEqual([])
    }
    await page.setViewportSize({ width: 1366, height: 768 })
    await expect(page.getByText('Frontend developer').first()).toBeVisible()
    if (!general) {
      await expect(page.getByRole('button', { name: 'Apply', exact: true })).toHaveCount(0)
      await expect(page.getByText('Post a role from My startups')).toHaveCount(0)
      await page.getByRole('link', { name: 'View startup', exact: true }).first().click()
      await expect(page.getByRole('heading', { name: 'Summary' })).toBeVisible()
      await expect(page.getByRole('button', { name: /Post a role|^Apply$/ })).toHaveCount(0)
      await page.goto('/create')
      await expect(page.getByRole('heading', { name: 'Community feed' })).toBeVisible()
    } else
      await expect(page.getByRole('button', { name: 'Apply', exact: true }).first()).toBeVisible()
    await page.setViewportSize({ width: 375, height: 780 })
    await expect(rail).toBeHidden()
    await page.getByRole('button', { name: 'Open sidebar' }).click()
    const drawer = page.getByRole('dialog', { name: 'Navigation' })
    await expect(drawer).toBeVisible()
    expect((await drawer.boundingBox()).x).toBeLessThan(2)
    if (process.env.NX_SCREEN_DIR && role === 'mentor')
      await page.screenshot({ path: process.env.NX_SCREEN_DIR + '/drawer.png' })
    await drawer.getByRole('link', { name: 'Mentors', exact: true }).click()
    await expect(drawer).toHaveCount(0)
    await expect(page.getByRole('heading', { name: 'Mentors', exact: true })).toBeVisible()
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    ).toBeLessThanOrEqual(1)
    expect(errors).toEqual([])
  })
}
test('Workspace task status, agenda and resources persist', async ({ page }) => {
  await login(page)
  await page.goto('/workspace')
  await page.getByRole('button', { name: 'Add task' }).click()
  const modal = page.getByRole('dialog')
  await modal.getByLabel('Task name').fill('Confirm market research')
  await modal
    .getByLabel('Due date')
    .fill(new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Kathmandu' }))
  await modal.getByLabel('Status').selectOption('in_progress')
  await modal.getByRole('button', { name: 'Create task' }).click()
  await expect(modal).toHaveCount(0)
  await expect(page.locator('.taskLine.in_progress')).toContainText('Confirm market research')
  await page.goto('/schedule')
  await expect(page.locator('.dayList')).toContainText('Confirm market research')
  await page.getByRole('button', { name: 'Complete Confirm market research' }).click()
  await expect(page.getByRole('button', { name: 'Reopen Confirm market research' })).toBeVisible()
  await page.goto('/workspace')
  await expect(page.getByText('1 of 1 complete')).toBeVisible()
  await page
    .locator('.spaceLinks')
    .getByRole('link', { name: /Sajilo Fit/ })
    .click()
  await page.getByRole('button', { name: 'Resources', exact: true }).click()
  await page.getByRole('button', { name: 'Add resource' }).click()
  await modal.getByLabel('Title').fill('Research notes')
  await modal.getByLabel('Link or notes').fill('Share this only with the team')
  await modal.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByText('Share this only with the team')).toBeVisible()
})
test('Roles can switch 7 and 30 day reports and open their own dashboard tools', async ({
  browser,
}) => {
  for (const role of ['general', 'mentor', 'investor', 'admin']) {
    const page = await browser.newPage({ baseURL: 'http://127.0.0.1:4198' })
    await login(page, role === 'general' ? 'mira' : role, role)
    if (role !== 'admin') await page.goto('/dashboard')
    const graph = page.locator('svg.chartPlot')
    await expect(graph).toHaveAttribute('aria-label', /30 days/)
    await page.getByRole('button', { name: '7 days' }).click()
    await expect(graph).toHaveAttribute('aria-label', /7 days/)
    if (role === 'admin') {
      await expect(page.getByRole('heading', { name: 'Account mix' })).toBeVisible()
      await page.getByRole('link', { name: /Total accounts/ }).click()
      await expect(page.getByRole('heading', { name: 'Accounts' })).toBeVisible()
    } else {
      if (role === 'mentor') {
        await page.getByRole('button', { name: 'Edit availability' }).click()
        await expect(page.getByRole('checkbox', { name: 'Open to session requests' })).toBeVisible()
        await page.keyboard.press('Escape')
      }
      await page.goto('/views')
      if (role === 'general')
        await page.getByRole('combobox', { name: 'Viewing' }).selectOption({ index: 1 })
      await expect(graph).toHaveAttribute('aria-label', /Daily views/)
      await page.getByRole('button', { name: '7 days' }).click()
      await expect(graph).toHaveAttribute('aria-label', /7 days/)
    }
    await page.close()
  }
})
