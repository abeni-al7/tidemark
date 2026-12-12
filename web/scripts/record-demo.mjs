// Records the demo video from a running site:
//   node scripts/record-demo.mjs [url] [out-dir]
// Writes a .webm; docs/media holds the mp4 and gif made from it with ffmpeg.

import { chromium } from 'playwright'

const url = process.argv[2] ?? 'https://tidemark-logs.vercel.app/'
const out = process.argv[3] ?? 'demo-out'
const pause = (ms) => new Promise((r) => setTimeout(r, ms))

const browser = await chromium.launch()
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  recordVideo: { dir: out, size: { width: 1440, height: 900 } },
})
const page = await context.newPage()
await page.goto(url)
await page.locator('.notice').waitFor({ timeout: 30000 })
await pause(3000)

// Down the notice with j: the new error, the payment failures, the retries.
await page.locator('body').click({ position: { x: 700, y: 30 } })
for (let i = 0; i < 3; i++) {
  await page.keyboard.press('j')
  await pause(1600)
}
await page.getByRole('button', { name: /request finished/ }).click()
await page.locator('.tab-panel').evaluate((el) => el.scrollTo({ top: 420, behavior: 'smooth' }))
await pause(2600)
await page.getByRole('tab', { name: 'Lines' }).click()
await pause(2200)
await page.getByRole('tab', { name: 'Pattern' }).click()

// One log across the deploy: drag the change rule and watch the notice re-time.
await page.getByRole('button', { name: /Examples/ }).click()
await pause(900)
await page.getByRole('button', { name: /one log across the deploy/ }).click()
await page.getByRole('slider', { name: 'Change moment' }).waitFor()
await pause(2200)
const box = await page.getByRole('slider', { name: 'Change moment' }).boundingBox()
const y = box.y + 10
const x0 = box.x + box.width / 2
await page.mouse.move(x0, y)
await page.mouse.down()
await page.mouse.move(x0 - 220, y, { steps: 30 })
await pause(1200)
await page.mouse.move(x0 + 160, y, { steps: 40 })
await pause(1200)
await page.mouse.move(x0, y, { steps: 20 })
await page.mouse.up()
await pause(2500)

// Share a read-only link.
await page.getByRole('button', { name: 'Share' }).click()
await pause(1500)
await page.getByRole('button', { name: 'Make link' }).click()
await page.getByRole('button', { name: 'Copy link' }).waitFor({ timeout: 90000 })
await pause(2500)
await page.getByRole('button', { name: 'Delete this link now' }).click()
await pause(1500)

await context.close()
await browser.close()
console.log(`video written to ${out}`)
