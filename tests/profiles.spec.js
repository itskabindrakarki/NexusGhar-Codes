import { test, expect } from '@playwright/test'
const shots = process.env.NX_SCREEN_DIR
async function capture(page, label) {
  if (shots) await page.screenshot({ path: shots + '/' + label + '.png', fullPage: true })
}
async function member(page, slug, role) {
  await page.goto('/login/' + role)
  await page.getByLabel('Email', { exact: true }).fill(slug + '@example.test')
  await page.getByLabel('Password', { exact: true }).fill(process.env.NX_UI_PASSWORD)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { name: 'Community feed' })).toBeVisible()
}
const button = (scope, name) => scope.getByRole('button', { name, exact: true })
const dialog = (page) => page.getByRole('dialog')
const nav = (page) => page.getByRole('navigation', { name: 'Profile sections' })
async function tab(page, name) {
  const link = nav(page).getByRole('link', { name, exact: true })
  await link.click()
  await expect(link).toHaveAttribute('aria-current', 'page')
}
async function responsive(page, role) {
  for (const width of [1440, 1280, 1024, 960, 921, 850, 768, 740, 697, 640, 414, 390, 360, 320]) {
    await page.setViewportSize({ width, height: 860 })
    await expect(nav(page)).toBeVisible()
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
      role + ' ' + width
    ).toBeLessThanOrEqual(1)
    const tools = await nav(page).boundingBox(),
      details = await page.locator('.pf-details').boundingBox()
    expect(tools.y + tools.height).toBeLessThan(details.y)
    expect(tools.y).toBeLessThan(500)
    if ([1440, 390].includes(width)) await capture(page, role + '-' + width)
  }
}
for (const role of ['general', 'mentor', 'investor']) {
  test(
    'Role profile for ' + role + ' supports edits, picture changes and activity tabs',
    async ({ page }) => {
      const errors = []
      page.on('pageerror', (e) => errors.push(e.message))
      page.on('response', (r) => {
        if (r.status() >= 400 && !r.url().endsWith('/auth/refresh'))
          errors.push([r.url().split('/api/').at(-1), r.status()])
      })
      await member(page, role === 'general' ? 'mira' : role, role)
      await page.getByRole('button', { name: 'My account' }).click()
      await dialog(page).getByRole('link', { name: 'My profile' }).click()
      const pic = page.locator('.pf-portrait img')
      await button(page, 'Add photo').click()
      const file = dialog(page).locator('input[type="file"]')
      await file.setInputFiles({
        name: 'bad.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from('test'),
      })
      await expect(dialog(page).getByRole('alert')).toBeVisible()
      await file.setInputFiles('client/public/img/founders.webp')
      await expect(dialog(page).getByAltText('Profile preview')).toBeVisible()
      await button(dialog(page), 'Save photo').click()
      await expect(pic).toBeVisible()
      await button(page, 'Change photo').click()
      await file.setInputFiles('client/public/img/krishi.webp')
      await button(dialog(page), 'Save photo').click()
      await expect(dialog(page)).toHaveCount(0)
      await button(page, 'Edit profile').click()
      const edit = dialog(page)
      await edit.getByLabel('Languages', { exact: true }).fill('Nepali, English')
      await edit.getByLabel('Years of experience', { exact: true }).fill('6')
      await edit.getByLabel('Website or portfolio').fill('https://example.org/')
      await edit.getByLabel('LinkedIn profile').fill('https://www.linkedin.com/in/profile')
      const org =
        role === 'mentor'
          ? 'Valley Founders'
          : role === 'investor'
            ? 'Valley Capital'
            : 'Design Lab'
      await edit.getByLabel(/organization/i).fill(org)
      if (role === 'general') {
        await edit
          .getByRole('textbox', { name: 'Education', exact: true })
          .fill('BSc in Computer Science')
        await button(edit, 'Work').click()
        await edit.getByLabel('Co-founder', { exact: true }).check()
        await edit.getByLabel('Work arrangement').selectOption('Hybrid')
        await edit
          .getByLabel('What I want to build')
          .fill('I’m looking for a co-founder to build tools for local shops.')
      } else {
        await button(edit, role === 'mentor' ? 'Mentoring' : 'Investing').click()
        await edit.getByLabel('Prototype', { exact: true }).check()
        if (role === 'mentor') {
          await edit.getByLabel('Typical session').selectOption('45 minutes')
          await edit.getByLabel('Session format').selectOption('Online')
          await edit
            .getByLabel('How I can help')
            .fill('I help founders plan interviews and test early product ideas.')
        } else {
          await edit.getByLabel('Investor type').selectOption('Angel investor')
          await edit.getByLabel('Minimum (NPR)').fill('100000')
          await edit.getByLabel('Maximum (NPR)').fill('5000')
          await button(edit, 'Save changes').click()
          await expect(edit.getByRole('alert')).toBeVisible()
          await edit.getByLabel('Maximum (NPR)').fill('1200000')
          await edit
            .getByLabel('Investment thesis')
            .fill('I look for teams making it easier for small businesses to grow.')
        }
      }
      await button(edit, 'Save changes').click()
      await expect(edit).toHaveCount(0)
      await page.reload()
      await expect(pic).toBeVisible()
      await expect(page.getByText('Nepali, English', { exact: true })).toBeVisible()
      await expect(page.locator('.pf-bio')).toContainText(org)
      await expect(page.locator('.pf-work')).toContainText(
        role === 'general' ? 'Co-founder' : role === 'mentor' ? '45 minutes' : 'NPR 12,00,000'
      )
      // Test the CSS that reached the browser, including the decorative heading icons.
      const headings = page.locator('.pf-details .pf-heading h2')
      const icons = await headings.evaluateAll((rows) =>
        rows.map((h) => getComputedStyle(h, '::before').backgroundImage)
      )
      expect(icons).toHaveLength(3)
      expect(icons.every((icon) => icon.includes('image/svg+xml'))).toBe(true)
      expect(new Set(icons).size).toBe(3)
      await expect(page.locator('.pf-tags span').first()).toHaveCSS('color', 'rgb(88, 50, 174)')
      await expect(page.locator('.achievements .pf-medal')).toHaveCSS(
        'background-color',
        'rgb(255, 240, 201)'
      )
      await expect(page.locator('.certificates .pf-medal')).toHaveCSS(
        'background-color',
        'rgb(231, 240, 255)'
      )
      await responsive(page, role)
      if (role === 'general') {
        await button(page, 'Add achievement').click()
        await edit.getByLabel('Achievement title').fill('Community pitch day')
        await edit.getByLabel('Project or organization').fill('Valley Lab')
        await button(edit, 'Save changes').click()
        await page.getByRole('button', { name: /Community pitch day/ }).click()
        await button(edit, 'Edit or remove').click()
        page.once('dialog', (d) => d.accept())
        await button(edit, 'Remove entry').click()
        await expect(page.getByRole('button', { name: /Community pitch day/ })).toHaveCount(0)
        await expect(page.locator('.pf-bio')).toContainText(org)
      }
      await page.setViewportSize({ width: 375, height: 760 })
      await button(page, 'Edit profile').click()
      await capture(page, role + '-edit')
      await button(edit, 'Skills & interests').click()
      await expect(edit.getByLabel('Skills, separated by commas')).toBeVisible()
      const longSkill = 'A'.repeat(65)
      await edit.getByLabel('Skills, separated by commas').fill(longSkill)
      await button(edit, 'Save changes').click()
      await expect(page.locator('.pf-tags span').first()).toHaveText(longSkill)
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
      ).toBeLessThanOrEqual(1)
      await button(page, 'Add skill').click()
      await edit.getByLabel('Skills, separated by commas').fill('Leadership, Product discovery')
      await button(edit, 'Save changes').click()
      await expect(edit).toHaveCount(0)
      await expect(page.getByText('Leadership', { exact: true })).toBeVisible()
      await tab(page, 'Startups')
      if (role === 'general') {
        await expect(page.getByRole('link', { name: 'Manage startups' })).toBeVisible()
      } else {
        await expect(page.locator('a[href="/create"]')).toHaveCount(0)
        await button(page, 'Feature a startup').click()
        await edit.getByRole('button', { name: /KrishiLink/ }).click()
        await expect(page.locator('.pf-project')).toContainText('KrishiLink')
        page.once('dialog', (d) => d.accept())
        await button(page, 'Remove from profile').click()
        await expect(page.locator('.pf-project')).toHaveCount(0)
      }
      await tab(page, 'Ideas')
      await button(page, 'Share an idea').click()
      await expect(edit.getByLabel('Post type')).toHaveValue('Idea')
      const body = 'Profile activity for ' + role
      await edit.getByLabel('Your post').fill(body)
      await edit.locator('input[type="file"]').setInputFiles('client/public/img/nexusghar.png')
      await button(edit, 'Publish').click()
      await expect(page.getByText(body)).toBeVisible()
      await tab(page, 'Posts')
      await expect(page.getByText(body)).toBeVisible()
      await tab(page, 'Photos')
      await expect(page.locator('.pf-gallery img').first()).toBeVisible()
      await page.getByRole('link', { name: 'Open photo post · ' + body }).click()
      await expect(page.getByText(body)).toBeVisible()
      await page.goBack()
      await expect(nav(page).getByRole('link', { name: 'Photos' })).toHaveAttribute(
        'aria-current',
        'page'
      )
      await button(page, 'Change photo').click()
      page.once('dialog', (d) => d.accept())
      await button(dialog(page), 'Remove photo').click()
      await expect(button(page, 'Add photo')).toBeVisible()
      expect(errors).toEqual([])
    }
  )
}
test('A visitor can follow a founder and see profile activity but cannot edit their profile', async ({
  page,
}) => {
  await member(page, 'anil', 'general')
  await page
    .locator('article')
    .getByRole('link', { name: /Asha Karki/ })
    .first()
    .click()
  await expect(button(page, 'Edit profile')).toHaveCount(0)
  await expect(button(page, 'Add photo')).toHaveCount(0)
  await expect(button(page, 'Account verification')).toHaveCount(0)
  await button(page, 'Follow').click()
  await expect(page.locator('.pf-meta')).toContainText('1 follower')
  await responsive(page, 'visitor')
  await tab(page, 'Startups')
  await expect(page.locator('.pf-project').first()).toContainText('KrishiLink')
  await expect(button(page, 'Feature a startup')).toHaveCount(0)
  await tab(page, 'Photos')
  await expect(page.locator('.pf-gallery img')).toBeVisible()
  await expect(button(page, 'Share a photo')).toHaveCount(0)
})

test('An unapproved mentor can set up a separate profile and request review', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 790 })
  await page.goto('/login')
  await page.getByLabel('Email', { exact: true }).fill('applicant@example.test')
  await page.getByLabel('Password', { exact: true }).fill(process.env.NX_UI_PASSWORD)
  await button(page, 'Sign in').click()
  await expect(page.locator('.pf-page')).toBeVisible()
  await expect(nav(page)).toHaveCount(0)
  await capture(page, 'pending')
  await button(page, 'Edit profile').click()
  await button(dialog(page), 'Mentoring').click()
  await dialog(page).getByLabel('How I can help').fill('Preparing research plans')
  await button(dialog(page), 'Save changes').click()
  await expect(page.locator('.pf-work')).toContainText('Preparing research plans')
  await button(page, 'Add photo').click()
  await dialog(page).locator('input[type="file"]').setInputFiles('client/public/img/nexusghar.png')
  await button(dialog(page), 'Save photo').click()
  await expect(page.locator('.pf-portrait img')).toBeVisible()
  await button(page, 'Request review').click()
  await dialog(page)
    .getByLabel('Experience, references or public links')
    .fill('Example private reference')
  for (const field of ['portrait', 'passport'])
    await dialog(page)
      .locator('input[name="' + field + '"]')
      .setInputFiles('client/public/img/nexusghar.png')
  await dialog(page).getByRole('checkbox').check()
  await button(dialog(page), 'Request review').click()
  await expect(page.getByText('Review in progress')).toBeVisible()
  await expect(page.getByText('Example private reference')).toHaveCount(0)
  await button(page, 'My account').click()
  await expect(dialog(page).getByText('Add Mentor')).toHaveCount(0)
})
