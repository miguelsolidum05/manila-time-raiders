import { expect, test } from '@playwright/test'

// Phones must hold 45 frames a second. This machine cannot measure that, but it can count the work.
const MAX_DRAW_CALLS = 100
const MAX_TRIANGLES = 150_000

for (const [name, query] of Object.entries({
  'a full lamp': 'oil=1',
  'a spill with puddles': 'oil=0.4&jolt=1&spills=6&effect=jolt',
  'a guard call': 'guard=freeze',
  'a cannon shot in the air': 'scene=sea&shots=20,31&fly=900',
  'a shot stopped by the wall': 'scene=sea&obstacle=wall&shots=24',
  'a hit under the arch': 'scene=sea&obstacle=arch&shots=55,24',
})) {
  test(`the 3D scene stays within budget: ${name}`, async ({ page }) => {
    const errors: string[] = []
    page.on('pageerror', e => errors.push(e.message))
    page.on('console', m => ['error', 'warning'].includes(m.type()) && !m.text().includes('GPU stall') && errors.push(m.text()))
    await page.goto(`http://localhost:4174/e2e/gallery/?${query}`, { waitUntil: 'commit' })
    await page.waitForFunction('window.ready', null, { timeout: 60_000 })
    const stats = await page.evaluate('window.stats') as { drawCalls: number; triangles: number }
    expect(stats.drawCalls).toBeGreaterThan(20)
    expect(stats.drawCalls).toBeLessThanOrEqual(MAX_DRAW_CALLS)
    expect(stats.triangles).toBeLessThanOrEqual(MAX_TRIANGLES)
    expect(errors).toEqual([])
  })
}
