import { expect, test } from '@playwright/test'
import { expectAccessible } from './axe'

for (const theme of ['light', 'dark'] as const) {
  test(`landing and sample workspace pass automated accessibility checks in ${theme} mode`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' })
    await page.goto('/')
    await expect(page.getByRole('button', { name: 'Calculate impact' })).toBeVisible()
    await expectAccessible(page)
    await page.goto('/organizer/preview')
    await expect(page.getByRole('heading', { name: 'Registration and reservation trend' })).toBeVisible()
    await expectAccessible(page)
  })
}

test('keyboard users can skip navigation and continue to a new page', async ({ page, isMobile }) => {
  await page.goto('/')
  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('main')).toBeFocused()
  if (isMobile) {
    const toggle = page.getByRole('button', { name: 'Open navigation' })
    await toggle.focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('link', { name: 'Product', exact: true })).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(toggle).toBeFocused()
    await toggle.press('Enter')
  }
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Discover events' }).press('Enter')
  await expect(page.getByRole('heading', { name: 'Discover events' })).toBeVisible()
  await expect(page.getByRole('main')).toBeFocused()
})
