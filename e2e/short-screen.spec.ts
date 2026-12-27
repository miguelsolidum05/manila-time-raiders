import { expect, test } from '@playwright/test'

test.use({ viewport: { width: 375, height: 548 } }) // a small phone with the browser bars showing

test('after 6 misses every cannon button is still on screen', async ({ page }) => {
  await page.addInitScript(() => {
    setInterval(() => {
      window.dispatchEvent(new DeviceMotionEvent('devicemotion', { acceleration: { x: 0.05, y: 0, z: 0 } }))
      window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { beta: 4 }))
    }, 20)
  })
  await page.goto('/')
  await page.getByRole('button', { name: '2', exact: true }).click()
  for (const box of await page.getByRole('checkbox').all()) await box.check()
  await page.getByRole('button', { name: 'Start' }).click()
  await page.getByRole('button', { name: 'Skip' }).click()
  // Let the lamp round run out without carrying, twice, to reach the cannon.
  await page.getByRole('button', { name: 'Fast but smooth' }).click({ timeout: 60_000 })
  await page.getByRole('button', { name: 'Continue' }).click({ timeout: 60_000 })
  await page.getByRole('button', { name: 'Skip' }).click()

  const onScreen = async (name: string) => {
    const box = (await page.getByRole('button', { name }).boundingBox())!
    expect(box.y).toBeGreaterThanOrEqual(0)
    expect(box.y + box.height).toBeLessThanOrEqual(548)
  }
  for (let miss = 1; miss <= 6; miss++) {
    await expect(page.getByRole('button', { name: 'Fire!' })).toBeEnabled({ timeout: 15_000 })
    await onScreen('Fire!')
    await page.getByRole('button', { name: 'Fire!' }).dispatchEvent('pointerdown')
    const again = page.getByRole('button', { name: 'At the cannon' })
    await expect(again).toBeEnabled({ timeout: 15_000 })
    await onScreen('At the cannon')
    await again.hover(); await page.mouse.down(); await page.waitForTimeout(800); await page.mouse.up()
  }
  await expect(page.getByText('Try closer to 45°')).toBeVisible()
  await onScreen('Fire!')
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/short-after-6.png` })
})
