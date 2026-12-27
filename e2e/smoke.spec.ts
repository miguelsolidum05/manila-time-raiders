import { expect, test, type Page } from '@playwright/test'

/** Sends made-up motion, 50 readings a second, for a phone held flat and steady. */
async function fakeSensors(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { beta: number }
    w.beta = 0
    setInterval(() => {
      window.dispatchEvent(new DeviceMotionEvent('devicemotion', { acceleration: { x: 0.05, y: 0, z: 0 } }))
      window.dispatchEvent(new DeviceOrientationEvent('deviceorientation', { beta: w.beta }))
    }, 20)
  })
}

async function hold(page: Page, name: string) {
  const button = page.getByRole('button', { name })
  await expect(button).toBeEnabled({ timeout: 15_000 })
  await button.hover()
  await page.mouse.down()
  await page.waitForTimeout(800)
  await page.mouse.up()
}

test('one full session reaches the map with no errors and no outside requests', async ({ page }) => {
  const errors: string[] = [], outside: string[] = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => m.type() === 'error' && errors.push(m.text()))
  page.on('request', r => !r.url().startsWith('http://localhost:4173') && outside.push(r.url()))
  const shot = async (name: string) => {
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${page.viewportSize()!.width}-${name}.png` })
  }

  await fakeSensors(page)
  await page.goto('/')
  await shot('01-crew')
  await page.getByRole('button', { name: '2', exact: true }).click()
  await shot('02-safety')
  for (const box of await page.getByRole('checkbox').all()) await box.check()
  await page.getByRole('button', { name: 'Start' }).click()
  await expect(page.getByText('Intramuros')).toBeVisible()
  await shot('03-story')
  await page.getByRole('button', { name: 'Skip' }).click()

  // Sneak, level 1: two rounds of two carriers
  for (let round = 1; round <= 2; round++) {
    await expect(page.getByText(/stay still/i)).toBeVisible()
    if (round === 1) await shot('04-hold-still')
    await expect(page.getByText(/Walk to Player 2/)).toBeVisible()
    await expect(page.getByText(/stay still/i)).toBeHidden()
    if (round === 1) await shot('05-carry')
    await hold(page, 'I have the lamp')
    await expect(page.getByText(/Walk to Player 1/)).toBeVisible()
    await hold(page, 'I have the lamp')
    if (round === 1) {
      await shot('06-plan')
      await page.getByRole('button', { name: 'Slow with stops and starts' }).click()
    }
  }
  await expect(page.getByText('sudden changes')).toBeVisible()
  await shot('07-lamp-result')
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByRole('button', { name: 'Skip' }).click()

  // Fort Cannon, level 1
  for (let target = 1; target <= 3; target++) {
    await expect(page.getByRole('button', { name: 'Fire!' })).toBeEnabled({ timeout: 15_000 })
    const metres = Number((await page.locator('.hud .huge').first().textContent())!.replace(/\D/g, ''))
    const angle = Math.round((Math.asin(metres / 400) * 180) / Math.PI / 2)
    if (target === 1) {
      // one deliberate miss first
      await page.getByRole('button', { name: 'Fire!' }).dispatchEvent('pointerdown')
      await expect(page.getByText(/m short/)).toBeVisible()
      await shot('08-miss')
      await hold(page, 'At the cannon')
      await expect(page.getByRole('button', { name: 'Fire!' })).toBeEnabled({ timeout: 15_000 })
    }
    await page.evaluate(a => ((window as unknown as { beta: number }).beta = a), angle)
    await page.waitForTimeout(1500)
    if (target === 1) await shot('09-aim')
    await page.getByRole('button', { name: 'Fire!' }).dispatchEvent('pointerdown')
    await page.evaluate(() => ((window as unknown as { beta: number }).beta = 0))
    if (target < 3) {
      await expect(page.getByText('Hit!')).toBeVisible()
      if (target === 1) await shot('10-hit')
      await hold(page, 'At the cannon')
    }
  }
  await expect(page.getByText('same place')).toBeVisible()
  await shot('11-cannon-result')
  await page.getByRole('button', { name: 'Continue' }).click()

  await expect(page.getByText('A piece of Manila is back!')).toBeVisible()
  await shot('12-map')
  await page.getByRole('button', { name: 'Go again' }).click()
  await expect(page.getByText(/stay still/i)).toBeVisible()

  expect(errors).toEqual([])
  expect(outside).toEqual([])
})
