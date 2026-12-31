import { test, expect } from '@playwright/test'

async function login(page, slug) {
  await page.goto('/login/general')
  await page.getByLabel('Email', { exact: true }).fill(slug + '@example.test')
  await page.getByLabel('Password', { exact: true }).fill(process.env.NX_UI_PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { name: 'Community feed' })).toBeVisible()
}

async function checkLayout(page, label, width) {
  await page.setViewportSize({ width, height: 840 })
  await page.mouse.move(0, 0)
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth))
    .toBeLessThanOrEqual(1)
  if (process.env.NX_SCREEN_DIR)
    await page.screenshot({
      path: `${process.env.NX_SCREEN_DIR}/${label}${width}.png`,
      animations: 'disabled',
    })
}

test('Community opens at the composer and Create works on desktop and mobile', async ({ page }) => {
  await login(page, 'mira')
  await expect(page.locator('.welcome')).toHaveCount(0)
  const post = page.getByRole('region', { name: 'Create a post' })
  await expect(post).toBeVisible()
  for (const name of ['Photo', 'Idea', 'Question', 'Post']) {
    await post.getByRole('button', { name, exact: true }).click()
    await expect(page.getByLabel('Post type')).toHaveValue(
      ['Photo', 'Post'].includes(name) ? 'Update' : name
    )
    if (name === 'Photo')
      await expect(page.getByLabel('Choose an image')).toHaveJSProperty('required', true)
    await page.keyboard.press('Escape')
    await expect(page.getByLabel('Post type')).toHaveCount(0)
  }
  const modes = page.getByRole('group', { name: 'Feed' })
  for (const name of ['Following', 'Latest']) {
    const switcher = modes.getByRole('button', { name })
    await switcher.click()
    await expect(switcher).toHaveAttribute('aria-pressed', 'true')
  }
  const create = page.getByRole('button', { name: 'Create', exact: true })
  const menu = page.getByRole('region', { name: 'Create options' })
  for (const width of [1366, 1100, 960, 768, 550, 390, 360, 320]) {
    await checkLayout(page, 'feed', width)
    await create.click()
    await expect(menu.getByRole('link', { name: 'Create startup' })).toBeVisible()
    await expect(menu.getByRole('link', { name: 'Add company' })).toBeVisible()
    await checkLayout(page, 'create', width)
    const box = await menu.boundingBox()
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(width)
    await page.keyboard.press('Escape')
    await expect(menu).not.toBeVisible()
    await expect(create).toBeFocused()
  }
})
test('An established business can hire without a pitch and see its audience', async ({
  page,
  browser,
  baseURL,
}) => {
  await login(page, 'verifyme')
  await page.getByRole('button', { name: 'Create', exact: true }).click()
  await page.getByRole('link', { name: 'Add company', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Add company' })).toBeVisible()
  await expect(page.getByLabel(/problem|solution|stage/i)).toHaveCount(0)
  await checkLayout(page, 'editor', 320)
  await checkLayout(page, 'editor', 1366)
  await page.getByLabel('Company logo').setInputFiles('client/public/img/nexusghar.png')
  await page.getByLabel('Company name').fill('Valley Studio')
  await page.getByLabel('Industry').selectOption('Software')
  await page.getByLabel('City or district').fill('Pokhara')
  await page.getByLabel('About the company').fill('We build tools for local shops in Nepal.')
  await page.getByRole('button', { name: 'Add company' }).click()
  await expect(page.getByRole('heading', { name: 'Valley Studio' })).toBeVisible()
  await expect(page.getByRole('img', { name: 'Valley Studio logo' })).toBeVisible()
  await expect(page.locator('aside a[href="/companies"]')).toHaveClass(/active/)
  const company = page.url()
  const id = company.split('/').pop()
  await page.goto('/opportunities')
  await page.getByRole('button', { name: 'Post a job or role' }).click()
  await page.getByRole('link', { name: /Valley Studio/ }).click()
  await expect(page.getByLabel('Location or remote')).toHaveValue('Pokhara')
  await page.getByLabel('Job title').fill('Retail product designer')
  await page.getByLabel('Salary or range').fill('NPR 70,000 monthly')
  await page.getByLabel('Hours per week').fill('40')
  await page.getByLabel('Responsibilities and skills').fill('Design accessible checkout screens.')
  await checkLayout(page, 'publish', 1366)
  await page.getByRole('button', { name: 'Publish job' }).click()
  await expect(page.getByRole('heading', { name: 'Retail product designer' })).toBeVisible()
  await checkLayout(page, 'employer', 360)
  await checkLayout(page, 'employer', 1366)
  const applicant = await browser.newPage({ baseURL })
  try {
    await login(applicant, 'mira')
    await applicant.goto('/opportunities')
    await applicant.getByRole('button', { name: 'Paid jobs', exact: true }).click()
    const job = applicant.locator('.jobTile').filter({ hasText: 'Retail product designer' })
    await expect(job.getByText('Company job')).toBeVisible()
    await checkLayout(applicant, 'job', 320)
    await checkLayout(applicant, 'job', 1366)
    await job.getByRole('link', { name: 'View company' }).click()
    await expect(applicant).toHaveURL(company)
    await expect(applicant.getByRole('heading', { name: 'Valley Studio' })).toBeVisible()
    await expect(applicant.locator('nav.mainTabs a[href="/opportunities"]')).toHaveClass(/active/)
    await job.getByRole('button', { name: 'Apply', exact: true }).click()
    await applicant
      .getByLabel(/Your skills/)
      .fill('I can work full time and have experience with checkout design.')
    await applicant.getByRole('button', { name: 'Send application' }).click()
    await expect(applicant.getByRole('link', { name: 'View application' })).toBeVisible()
  } finally {
    await applicant.close()
  }
  await page.goto('/companies')
  await page.getByRole('link', { name: 'Applications (1)' }).click()
  await expect(page.getByText('Job application', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Shortlist' }).click()
  await expect(page.getByRole('button', { name: 'Shortlist' })).toHaveCount(0)
  page.once('dialog', (d) => d.accept())
  await page.getByRole('button', { name: 'Start conversation' }).click()
  await expect(page.getByRole('link', { name: 'Message', exact: true })).toBeVisible()
  await page.goto(company)
  await page.getByRole('link', { name: 'Company views' }).click()
  await expect(page.getByRole('combobox', { name: 'Viewing' })).toHaveValue('company-' + id)
  const owners = page.getByRole('button', { name: 'About Startup owners' })
  await expect(page.locator('.oneRole').filter({ has: owners }).locator('b')).toHaveText('1')
  await owners.click()
  await expect(page.getByText(/own at least one active startup/)).toBeVisible()
  await page.getByRole('button', { name: 'About General members' }).click()
  await expect(page.getByText(/only manage a company/)).toBeVisible()
  await checkLayout(page, 'views', 320)
  await checkLayout(page, 'views', 1366)
  await page.getByRole('link', { name: 'View company' }).click()
  page.once('dialog', (d) => d.accept())
  await page.getByRole('button', { name: 'Archive company' }).click()
  await expect(page.getByRole('button', { name: 'Restore company' })).toBeVisible()
})
