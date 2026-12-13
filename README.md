# LinkedInSnap 📸

A Progressive Web App (PWA) that makes it easy to share your LinkedIn profile and take selfies with new connections!

## How It Works

1. Navigate to `ekohilas.github.io/linkedinsnap#YOUR_LINKEDIN_USERNAME`
2. A QR code appears showing your LinkedIn profile
3. Tap your name above the QR code to change it, or to point the QR code at a
   different link (see [Using LinkedIn's QR link](#using-linkedins-qr-link))
4. Tap the QR code to open the camera (selfie mode)
5. Tap the screen to capture a photo
6. The photo is saved to the device and the gallery opens
7. Tap a photo to open the share sheet and save it to your camera roll
8. Swipe a photo right to save it: like tapping it, this opens the share
   sheet, where **Save Image** saves it to Photos
9. Tap the save button in the bottom row of the gallery to save every photo at once:
   the share sheet offers **Save Images** for all of them together
10. Swipe a photo left to delete it (tap **Undo** to bring it back)
11. The buttons at the bottom switch between the QR code, the camera and the gallery

## Features

✅ No backend required  
✅ Hostable via GitHub Pages  
✅ Progressive Web App - installable on mobile devices  
✅ Keeps a gallery of your selfies in the browser's IndexedDB storage  
✅ Saves photos to camera roll via Web Share API  
✅ Save all photos at once from the gallery  
✅ Saved photos keep the time they were taken (in their EXIF), so Photos files them by capture date  
✅ Swipe right to save photos, swipe left to delete them (with undo)  
✅ Built with SolidJS and TypeScript  
✅ Front-facing camera (selfie mode) by default  
✅ Responsive design for mobile and desktop

## Tech Stack

- **Framework**: SolidJS
- **Language**: TypeScript
- **Toolchain**: [Vite+](https://viteplus.dev/) (Vite, Oxlint, Oxfmt)
- **QR Code**: qrcode library
- **PWA**: vite-plugin-pwa
- **Camera**: getUserMedia API
- **Photo Save**: Web Share API (with download fallback)
- **Photo Storage**: IndexedDB, falling back to a single photo in localStorage where IndexedDB can't save (e.g. private browsing)

## Development

### Prerequisites

- Node.js 22.18+ (or 24.11+) and npm

### Install Dependencies

```bash
npm install
```

### Run Development Server

```bash
npm run dev
```

Visit `http://localhost:5173/linkedinsnap/#yourusername` to test locally.

### Build for Production

```bash
npm run build
```

The production build will be in the `dist/` directory.

### Lint, Format and Type Check

```bash
npm run check      # report issues
npm run check:fix  # fix formatting and auto-fixable lint issues
```

### Preview Production Build

```bash
npm run preview
```

## Deployment to GitHub Pages

This project is configured to automatically deploy to GitHub Pages via GitHub Actions.

### Setup Steps

1. Push your code to GitHub
2. Go to your repository Settings → Pages
3. Under "Build and deployment":
   - Source: **GitHub Actions**
4. Push to the `main` branch to trigger a deployment

The workflow in `.github/workflows/deploy.yml` will automatically:

- Install dependencies
- Build the project
- Deploy to GitHub Pages

Your app will be available at: `https://YOUR_USERNAME.github.io/linkedinsnap/`

## Pull Request Previews

Every pull request is deployed to a temporary [Surge](https://surge.sh/) URL by
`.github/workflows/preview.yml`, which comments the link on the PR and tears the
deployment down when the PR is closed or merged.

This requires a `SURGE_TOKEN` repository secret (generate one with
`npx surge token`).

Previews are served from the domain root rather than the `/linkedinsnap/`
subpath used by GitHub Pages, so the preview build overrides the base path by
setting `BASE_PATH=/`. To reproduce a preview build locally:

```bash
BASE_PATH=/ npm run build
```

## Usage Example

Share this link with people you meet:

```
https://ekohilas.github.io/linkedinsnap#ekohilas
```

When they scan or visit the link:

- They see your LinkedIn QR code
- They can tap it to take a selfie with you
- The selfie lands in the gallery, and tapping it saves the photo to their camera roll

## Using LinkedIn's QR link

LinkedIn's own QR codes now point at `linkedin.com/qr/…` links, and a plain
`linkedin.com/in/username` link no longer opens the profile when scanned from
inside the LinkedIn app. To use the new kind of link:

1. In the LinkedIn app, open your QR code and share it to copy its link, e.g.
   `https://www.linkedin.com/qr/AQCFV0MX…?trkCode=wallet`
2. In LinkedInSnap, tap your name above the QR code
3. Paste the link into **QR code link** and tap **Save**

The link is kept in the URL hash alongside your name, so it is remembered and
can be shared:

```
https://ekohilas.github.io/linkedinsnap#ekohilas&link=https%3A%2F%2Fwww.linkedin.com%2Fqr%2F…
```

Clear the link field to go back to your profile URL.

## Browser Compatibility

- ✅ **iOS Safari**: Full support (PWA, Camera, Web Share API)
- ✅ **Android Chrome**: Full support
- ⚠️ **Desktop**: QR code works, camera works, but uses download fallback for saving photos
- ⚠️ **Firefox Mobile**: May have limited Web Share API support

## Camera Permissions

The app requires camera access. On first use:

- **iOS**: You'll be prompted to allow camera access
- **Android**: You'll be prompted to allow camera access
- **Desktop**: Browser will ask for camera permission

Note: iOS Safari may ask for camera permission each session for web apps.

## Photo Storage

Captured selfies are downscaled and kept in `localStorage`, so the gallery
survives a reload. The roll holds the 12 most recent photos; older ones are
dropped as newer ones come in (and sooner if storage runs out).

## Photo Saving

Tapping a photo in the gallery uses the **Web Share API** which:

- Opens the native share sheet on mobile devices
- Allows users to select "Save Image" or "Add to Photos"
- Requires one additional tap, but works reliably across iOS and Android

On desktop browsers without Web Share API support, photos are automatically downloaded to your Downloads folder.

## PWA Installation

To install as an app on your device:

**iOS (Safari):**

1. Open the site in Safari
2. Tap the Share button
3. Tap "Add to Home Screen"

**Android (Chrome):**

1. Open the site in Chrome
2. Tap the menu (⋮)
3. Tap "Add to Home screen" or "Install app"

## License

MIT

## Author

Built as a proof of concept for quick LinkedIn networking and photo taking.
