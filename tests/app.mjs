import assert from 'node:assert/strict'
import fs from 'node:fs'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'

const url = 'https://training.test/'
const exe =
  process.env.CHROME_PATH ||
  [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ].find((x) => fs.existsSync(x))
const errors = []
const click = (p, s) =>
  p
    .locator(s)
    .first()
    .evaluate((b) => b.click())
const text = (p, s) => p.locator(s).first().innerText()
const stop = async (p) => {
  for (const s of ['#exit', '#quitFinish', '#reset']) await click(p, s)
}
const open = async (webgl = true) => {
  const browser = await chromium.launch({
    executablePath: exe,
    args: ['--mute-audio', ...(webgl ? ['--enable-unsafe-swiftshader'] : ['--disable-webgl'])],
  })
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    timezoneId: 'Asia/Seoul',
  })
  ctx.on('page', (p) => p.on('pageerror', (e) => errors.push(e.message)))
  ctx.setDefaultTimeout(8000)
  await ctx.route('https://**/*', (r) =>
    r.request().url() === url
      ? r.fulfill({ path: 'index.html', contentType: 'text/html; charset=utf-8' })
      : r.abort(),
  )
  async function page(hash = '') {
    const p = await ctx.newPage()
    const time = new Date('2026-12-29T08:00:00+09:00')
    await p.clock.install({ time })
    await p.clock.pauseAt(new Date(+time + 2000))
    await p.goto(url + hash)
    return p
  }
  return { browser, page, ctx }
}

async function workout() {
  const { browser, page } = await open(false)
  try {
    const p = await page(),
      other = await page()
    await click(p, '#start')
    for (const [width, height] of [
      [320, 568],
      [390, 844],
      [667, 375],
      [812, 375],
      [844, 390],
      [1024, 768],
      [1280, 720],
      [1366, 650],
      [1536, 730],
      [1920, 1080],
    ]) {
      await p.setViewportSize({ width, height })
      for (const id of ['pause', 'exit']) {
        const r = await p.locator('#' + id).boundingBox()
        assert(
          r.x >= 0 && r.y >= 0 && r.x + r.width <= width + 1 && r.y + r.height <= height + 1,
          id + ' at ' + width + 'x' + height,
        )
        assert(
          await p.locator('#' + id).evaluate((el) => {
            const r = el.getBoundingClientRect()
            return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
          }),
          id + ' covered at ' + width + 'x' + height,
        )
      }
    }
    console.log('10 viewport sizes: pause and finish visible and reachable')
    await click(p, '#advance')
    await p.clock.fastForward(30000)
    await stop(p)
    assert.match(await text(p, '#resumeSession'), /60초 남음/)
    assert.match(await text(p, '#weekCount'), /^0 /)
    await p.reload()
    await click(p, '#resumeSession')
    await click(p, '#advance')
    assert.equal(await text(p, '#seconds'), '60')
    await p.clock.fastForward(60500)
    await click(p, '#add')
    assert.match(await text(p, '#schedule'), /휴식 18초 .*다음 운동 60초/)
    await stop(p)
    await other.selectOption('#dayGoal', '3')
    await p.reload()
    assert.equal(await text(p, '#weekCount'), '1 / 3일')
    assert.match(await text(p, '#weekNote'), /1분 30초/)
    await click(p, '#resumeSession')
    assert.equal(await text(p, '#seconds'), '18')
    await click(p, '#advance')
    await click(p, '#advance')
    await p.clock.fastForward(20000)
    await p.reload()
    assert.match(await text(p, '#resumeSession'), /40초 남음/)
    await click(p, '#resumeSession')
    await click(p, '#advance')
    assert.equal(await text(p, '#seconds'), '40')
    await p.clock.fastForward(40010)
    await stop(p)
    assert.match(await text(p, '#weekNote'), /2분 30초/)
    await click(other, '#start')
    await click(other, '#advance')
    p.once('dialog', (d) => d.accept())
    await click(p, '#clearLog')
    await other.clock.fastForward(91000)
    await stop(other)
    await click(other, '[data-level="2"]')
    await p.reload()
    assert(await p.locator('#clearLog').isHidden())
    await other.close()
    console.log('first and later resume, rest extension, multi-tab goal and reset')
    await click(p, '[data-level="0"]')
    await click(p, '[data-include="warm"]')
    await click(p, '[data-course="1"]')
    await p.reload()
    await click(p, '[data-course="0"]')
    assert(!(await p.isChecked('[data-include="warm"]')))
    await click(p, '#start')
    await click(p, '#advance')
    assert.equal(await text(p, '#add'), '+1회')
    await click(p, '#add')
    assert.equal(await text(p, '#seconds'), '28')
    assert.match(await text(p, '#target'), /7회/)
    await p.clock.fastForward(25000)
    await stop(p)
    await click(p, '#resumeSession')
    await click(p, '#advance')
    assert.equal(await text(p, '#seconds'), '3')
    assert.match(await text(p, '#status'), /7 \/ 7회/)
    await p.clock.fastForward(3050)
    assert.equal(await text(p, '#phase'), '휴식')
    await stop(p)
    console.log('per-course selection, whole squat extension and resumed rep')
    await click(p, '[data-include="warm"]')
    const count = await p.evaluate(() => {
      const click = (s) => document.querySelector(s).click()
      const sec = (s) => s.split(':').reduce((a, b) => a * 60 + Number(b), 0)
      let count = 0
      for (let c = 0; c < 3; c++)
        for (let l = 0; l < 4; l++)
          for (let k = 0; k < 3; k++) {
            click('[data-course="' + c + '"]')
            click('[data-level="' + l + '"]')
            click('[data-core="' + k + '"]')
            const sum = [...document.querySelectorAll('.block:not(.off) .time')].reduce(
              (a, b) => a + sec(b.innerText),
              0,
            )
            click('#start')
            if (sum !== sec(document.querySelector('#timeLeft').innerText))
              throw Error('duration mismatch')
            click('#exit')
            click('#quitFinish')
            click('#reset')
            count++
          }
      return count
    })
    assert.equal(count, 36)
    await click(p, '#suggest summary')
    for (const min of [7, 10, 15, 20, 30]) {
      await p.selectOption('#budget', String(min))
      await click(p, '#applySuggestion')
      await click(p, '#start')
      const duration = (await text(p, '#timeLeft')).split(':').reduce((a, b) => a * 60 + Number(b), 0)
      assert(duration > 0 && duration <= min * 60)
      await stop(p)
    }
    await p.selectOption('#match', 'today')
    await click(p, '#applySuggestion')
    assert.equal(await p.locator('[data-include]:checked').count(), 1)
    await click(p, '#start')
    await p.clock.fastForward(355000)
    assert.equal(await text(p, '#doneTitle'), '운동 완료!')
    console.log('36 presets, 5 time budgets, full routine')
    const d = await page('#demo')
    await d.clock.fastForward(250)
    assert.equal(await d.getAttribute('#sample .demoStage', 'data-mode'), '2D')
    await click(d, '#demoNav [data-video]')
    await d.clock.fastForward(9000)
    assert.match(await text(d, '#demoMsg'), /자세선/)
    console.log('WebGL disabled, external video unavailable: built-in guide remains usable')
  } finally {
    await browser.close()
  }
}
async function preview() {
  const { browser, page } = await open()
  try {
    const p = await page('#demo')
    await p.waitForFunction(() => window.trainer.ready, null, { polling: 100 })
    const names = new Set()
    for (let i = 0; i < 14; i++) {
      await p.locator('#seekPose').fill('740')
      await p.clock.fastForward(90)
      assert.equal(await p.getAttribute('#sample .demoStage', 'data-mode'), '3D')
      names.add(await text(p, '#previewName'))
      if (i === 11 || i === 12) assert.match(await text(p, '#subcap'), /반대/)
      await click(p, '#after')
    }
    assert.equal(names.size, 14)
    await click(p, '#preview [data-angle="90"]')
    assert.equal(await p.getAttribute('#preview [data-angle="90"]', 'aria-pressed'), 'true')
    for (let i = 0; i < 3; i++) await click(p, '#motionSpeed')
    assert.equal(await text(p, '#motionSpeed'), '0.25×')
    await click(p, '#preview .viewControls [data-mode]')
    await p.clock.fastForward(100)
    assert.equal(await p.getAttribute('#sample .demoStage', 'data-mode'), '2D')
    await click(p, '#preview .viewControls [data-mode]')
    await p.clock.fastForward(100)
    assert.equal(await p.getAttribute('#sample .demoStage', 'data-mode'), '3D')
    const file = await browser.newPage({ offline: true })
    file.on('pageerror', (e) => errors.push(e.message))
    await file.goto(pathToFileURL(process.cwd() + '/index.html').href + '#moves')
    await file.waitForFunction(
      () => window.trainer.ready && document.querySelector('#atlas').open,
      null,
      { timeout: 15000 },
    )
    console.log('14 offline 3D previews, captions, speed, camera, fallback and file:// reel')
  } finally {
    await browser.close()
  }
}
await workout()
await preview()
assert.deepEqual(errors, [])
