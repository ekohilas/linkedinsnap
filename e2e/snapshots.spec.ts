import { test, expect, type Page } from '@playwright/test'

const fakeCamera = async (page: Page) => {
  await page.addInitScript(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 640
    canvas.height = 480
    const ctx = canvas.getContext('2d')

    const drawScene = () => {
      if (!ctx) return
      ctx.fillStyle = '#87CEEB'
      ctx.fillRect(0, 0, canvas.width, canvas.height)

      const drawPerson = (x, shirtColor) => {
        ctx.strokeStyle = '#000'
        ctx.lineWidth = 4
        // Head
        ctx.beginPath()
        ctx.arc(x, 120, 40, 0, Math.PI * 2)
        ctx.fillStyle = '#FDBCB4'
        ctx.fill()
        ctx.stroke()
        // Body
        ctx.fillStyle = shirtColor
        ctx.fillRect(x - 35, 160, 70, 100)
        ctx.strokeRect(x - 35, 160, 70, 100)
        // Arms
        ctx.beginPath()
        ctx.moveTo(x - 35, 180)
        ctx.lineTo(x - 90, 240)
        ctx.moveTo(x + 35, 180)
        ctx.lineTo(x + 90, 240)
        ctx.stroke()
        // Legs
        ctx.beginPath()
        ctx.moveTo(x - 20, 260)
        ctx.lineTo(x - 30, 380)
        ctx.moveTo(x + 20, 260)
        ctx.lineTo(x + 30, 380)
        ctx.stroke()
      }

      drawPerson(180, '#4169E1')
      drawPerson(460, '#DC143C')
    }

    drawScene()
    // A capture stream only emits while the canvas is being painted.
    setInterval(drawScene, 100)

    Object.defineProperty(navigator, 'mediaDevices', {
      // A fresh stream per call: the screen stops its tracks when it unmounts.
      value: { getUserMedia: () => Promise.resolve(canvas.captureStream(30)) },
      writable: true,
      configurable: true,
    })
  })
}


interface StoredPhoto {
  id: string
  takenAt: number
  type: string
}

// Reads the gallery's IndexedDB roll, newest first.
const storedPhotos = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<StoredPhoto[]>((resolve, reject) => {
        const open = indexedDB.open('linkedinsnap')
        open.onerror = () => reject(open.error)
        open.onsuccess = () => {
          const req = open.result
            .transaction('photos', 'readonly')
            .objectStore('photos')
            .getAll()
          req.onerror = () => reject(req.error)
          req.onsuccess = () => {
            open.result.close()
            resolve(
              req.result
                .map(({ id, takenAt, blob }) => ({ id, takenAt, type: blob.type }))
                .sort((a, b) => b.takenAt - a.takenAt),
            )
          }
        }
      }),
  )

// Rewrites each stored photo's capture time, newest first.
const setTakenAt = (page: Page, times: number[]) =>
  page.evaluate(
    (times) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('linkedinsnap')
        open.onerror = () => reject(open.error)
        open.onsuccess = () => {
          const tx = open.result.transaction('photos', 'readwrite')
          const store = tx.objectStore('photos')
          const req = store.getAll()
          req.onsuccess = () => {
            req.result
              .sort((a, b) => b.takenAt - a.takenAt)
              .forEach((photo, index) => store.put({ ...photo, takenAt: times[index] }))
          }
          tx.oncomplete = () => {
            open.result.close()
            resolve()
          }
          tx.onerror = () => reject(tx.error)
        }
      }),
    times,
  )

test('QR instructions view', async ({ page }) => {
  await page.goto('/')
  await expect(page).toHaveScreenshot('qr-instructions.png')
})

test('username field navigates to the QR code view', async ({ page }) => {
  await page.goto('/')
  await page.fill('.username-input', 'ekohilas')
  await page.click('.username-submit')
  await page.waitForSelector('.qr-code')
  expect(new URL(page.url()).hash).toBe('#ekohilas')
})

test('help menu unzips the steps', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.help-steps')).toBeHidden()
  await page.click('.help-toggle')
  await expect(page.locator('.help-steps li')).toHaveCount(3)
  await expect(page.locator('.help-link')).toHaveAttribute(
    'href',
    'https://linkedin.com/in/me',
  )
  await expect(page).toHaveScreenshot('qr-help.png')
})

test('pasting a profile URL extracts the username', async ({ page }) => {
  const urls = [
    'https://www.linkedin.com/in/ekohilas/',
    'https://linkedin.com/in/ekohilas?originalSubdomain=au',
    'linkedin.com/in/ekohilas',
  ]

  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/')
  for (const url of urls) {
    await page.fill('.username-input', '')
    await page.locator('.username-input').focus()
    await page.evaluate(async (text) => {
      await navigator.clipboard.writeText(text)
    }, url)
    await page.keyboard.press('ControlOrMeta+V')
    await expect(page.locator('.username-input')).toHaveValue('ekohilas')
  }

  await page.click('.username-submit')
  await page.waitForSelector('.qr-code')
  expect(new URL(page.url()).hash).toBe('#ekohilas')
})

test('QR code view', async ({ page }) => {
  await page.goto('/#ekohilas')
  await page.waitForSelector('.qr-code')
  await expect(page).toHaveScreenshot('qr-code.png')
})

const QR_LINK =
  'https://www.linkedin.com/qr/AQCFV0MXf4FFQh1BA_N28bLMDhrL3y-5w8fJzJI0gIT-IXa7?trkCode=wallet'

test('tapping the name edits the QR link', async ({ page }) => {
  await page.goto('/#ekohilas')
  await page.waitForSelector('.qr-code')
  await expect(page.locator('.profile-link')).toHaveText('linkedin.com/in/ekohilas')

  await page.click('.profile-name')
  await expect(page.locator('.qr-code')).toBeHidden()
  await expect(page.locator('#profile-name-input')).toHaveValue('ekohilas')
  await expect(page.locator('#profile-link-input')).toHaveValue('')
  await expect(page).toHaveScreenshot('qr-edit.png')

  await page.fill('#profile-link-input', QR_LINK)
  await page.click('.profile-edit-save')
  await page.waitForSelector('.qr-code')
  await expect(page.locator('.profile-link')).toHaveText(
    'linkedin.com/qr/AQCFV0MXf4FFQh1BA_N28bLMDhrL3y-5w8fJzJI0gIT-IXa7',
  )

  // The link travels in the hash, so it survives a reload and can be shared.
  const hash = new URL(page.url()).hash
  expect(hash.startsWith('#ekohilas&link=')).toBe(true)
  await page.reload()
  await page.waitForSelector('.qr-code')
  await expect(page.locator('.profile-link')).toHaveText(/^linkedin\.com\/qr\//)

  // Remembered when the app is reopened without a hash.
  await page.goto('/')
  await page.waitForSelector('.qr-code')
  expect(new URL(page.url()).hash).toBe(hash)

  // Clearing the link goes back to the profile URL.
  await page.click('.profile-name')
  await expect(page.locator('#profile-link-input')).toHaveValue(QR_LINK)
  await page.fill('#profile-link-input', '')
  await page.click('.profile-edit-save')
  await page.waitForSelector('.qr-code')
  expect(new URL(page.url()).hash).toBe('#ekohilas')
})

test('the edit form renames and rejects a bad link', async ({ page }) => {
  await page.goto('/#ekohilas')
  await page.waitForSelector('.qr-code')
  await page.click('.profile-name')

  await page.fill('#profile-link-input', 'not a link')
  await page.click('.profile-edit-save')
  await expect(page.locator('.profile-edit-error')).toBeVisible()
  expect(new URL(page.url()).hash).toBe('#ekohilas')

  // Cancel leaves everything as it was.
  await page.click('.profile-edit-cancel')
  await expect(page.locator('.qr-code')).toBeVisible()

  await page.click('.profile-name')
  await page.fill('#profile-name-input', 'https://www.linkedin.com/in/someone-else/')
  await page.fill('#profile-link-input', 'linkedin.com/qr/abc')
  await page.click('.profile-edit-save')
  await page.waitForSelector('.qr-code')
  await expect(page.locator('.profile-name-text')).toHaveText('@someone-else')
  await expect(page.locator('.profile-link')).toHaveText('linkedin.com/qr/abc')
})

test('camera loading state', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'mediaDevices', {
      value: { getUserMedia: () => new Promise(() => {}) },
      writable: true,
      configurable: true,
    })
  })
  await page.goto('/#ekohilas')
  await page.waitForSelector('.qr-code')
  await page.click('.qr-code-wrapper')
  await page.waitForSelector('.loading-overlay')
  await expect(page).toHaveScreenshot('camera-loading.png')
})

test('camera error state', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'mediaDevices', {
      value: {
        getUserMedia: () => Promise.reject(new Error('Permission denied')),
      },
      writable: true,
      configurable: true,
    })
  })
  await page.goto('/#ekohilas')
  await page.waitForSelector('.qr-code')
  await page.click('.qr-code-wrapper')
  await page.waitForSelector('.error-overlay')
  await expect(page).toHaveScreenshot('camera-error.png')
})

test('camera ready state', async ({ page }) => {
  await fakeCamera(page)
  await page.goto('/#ekohilas')
  await page.waitForSelector('.qr-code')
  await page.click('.qr-code-wrapper')
  await page.waitForSelector('.loading-overlay', { state: 'hidden' })
  await expect(page).toHaveScreenshot('camera-ready.png')
})

test('the QR screen opens the gallery', async ({ page }) => {
  await page.goto('/#ekohilas')
  await page.waitForSelector('.qr-code')
  await page.click('.nav-gallery')
  await expect(page.locator('.gallery-empty')).toBeVisible()
  await expect(page).toHaveScreenshot('gallery-empty.png')
})

test.describe('gallery with photos', () => {
  // Captions carry the capture time: pin the clock's formatting for snapshots.
  test.use({ timezoneId: 'UTC', locale: 'en-US' })

  test('a capture is stored and shown in the gallery', async ({ page }) => {
    await fakeCamera(page)
    await page.goto('/#ekohilas')
    await page.waitForSelector('.qr-code')
    await page.click('.qr-code-wrapper')
    await page.waitForSelector('.loading-overlay', { state: 'hidden' })
    await page.click('.camera-preview')

    await expect(page.locator('.gallery-photo')).toHaveCount(1)
    const stored = await storedPhotos(page)
    expect(stored).toHaveLength(1)
    expect(stored[0].type).toBe('image/jpeg')

    // A second selfie stacks on top of the first.
    await page.click('.nav-camera')
    await page.waitForSelector('.loading-overlay', { state: 'hidden' })
    await page.click('.camera-preview')
    await expect(page.locator('.gallery-photo')).toHaveCount(2)

    // Freeze the capture times so the captions are stable across runs.
    await setTakenAt(page, [
      Date.UTC(2026, 0, 2, 3, 4),
      Date.UTC(2026, 0, 2, 3, 3),
    ])
    await page.reload()
    await page.waitForSelector('.qr-code')
    await page.click('.nav-gallery')
    await expect(page.locator('.gallery-photo')).toHaveCount(2)

    await expect(page).toHaveScreenshot('gallery-photos.png')
  })
})

test('the gallery survives a reload', async ({ page }) => {
  await fakeCamera(page)
  await page.goto('/#ekohilas')
  await page.waitForSelector('.qr-code')
  await page.click('.qr-code-wrapper')
  await page.waitForSelector('.loading-overlay', { state: 'hidden' })
  await page.click('.camera-preview')
  await expect(page.locator('.gallery-photo')).toHaveCount(1)

  await page.reload()
  await page.waitForSelector('.qr-code')
  await page.click('.nav-gallery')
  await expect(page.locator('.gallery-photo')).toHaveCount(1)
})

test('the gallery navigates back to the QR code and the camera', async ({ page }) => {
  await fakeCamera(page)
  await page.goto('/#ekohilas')
  await page.waitForSelector('.qr-code')
  await page.click('.nav-gallery')

  await page.click('.nav-qr')
  await expect(page.locator('.qr-code')).toBeVisible()

  await page.click('.nav-gallery')
  await page.click('.nav-camera')
  await expect(page.locator('.camera-preview')).toBeVisible()
})

test('the gallery keeps more than twelve photos', async ({ page }) => {
  await fakeCamera(page)
  await page.goto('/#ekohilas')
  await page.waitForSelector('.qr-code')
  await page.click('.qr-code-wrapper')

  for (let shot = 1; shot <= 13; shot++) {
    await page.waitForSelector('.loading-overlay', { state: 'hidden' })
    await page.click('.camera-preview')
    await expect(page.locator('.gallery-photo')).toHaveCount(shot)
    if (shot < 13) await page.click('.nav-camera')
  }

  expect(await storedPhotos(page)).toHaveLength(13)
})

test('without IndexedDB the gallery keeps one photo and says why', async ({ page }) => {
  // Stand in for a private window, where IndexedDB can't save photos.
  await page.addInitScript(() => {
    IDBFactory.prototype.open = () => {
      throw new DOMException('Not available', 'InvalidStateError')
    }
  })
  await fakeCamera(page)
  await page.goto('/#ekohilas')
  await page.waitForSelector('.qr-code')
  await page.click('.nav-gallery')
  await expect(page.locator('.gallery-empty')).toBeVisible()
  await expect(page.locator('.gallery-warning')).toHaveCount(0)

  await page.click('.nav-camera')
  await page.waitForSelector('.loading-overlay', { state: 'hidden' })
  await page.click('.camera-preview')
  await expect(page.locator('.gallery-photo')).toHaveCount(1)
  await expect(page.locator('.gallery-warning')).toContainText('Home Screen')
  const first = await page.evaluate(() =>
    localStorage.getItem('linkedinsnap:fallback-photo'),
  )

  // A second selfie replaces the first rather than failing.
  await page.click('.nav-camera')
  await page.waitForSelector('.loading-overlay', { state: 'hidden' })
  await page.click('.camera-preview')
  await expect(page.locator('.gallery-photo')).toHaveCount(1)
  const second = await page.evaluate(() =>
    localStorage.getItem('linkedinsnap:fallback-photo'),
  )
  expect(JSON.parse(second ?? '{}').id).not.toBe(JSON.parse(first ?? '{}').id)

  await page.reload()
  await page.waitForSelector('.qr-code')
  await page.click('.nav-gallery')
  await expect(page.locator('.gallery-photo')).toHaveCount(1)
  await expect(page.locator('.gallery-warning')).toBeVisible()
})
