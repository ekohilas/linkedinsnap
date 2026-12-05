import { createResource, createSignal, For, onCleanup, Show } from 'solid-js';
import { stampTakenAt } from '../utils/exif';
import { deletePhoto, loadPhotos } from '../utils/photos';
import { NavBar, NavButton } from './NavBar';
import { SwipeActions } from './SwipeActions';
import { CameraIcon, QRIcon, SaveIcon } from './icons';
import './GalleryScreen.css';

interface GalleryScreenProps {
  onQR: () => void;
  onCamera: () => void;
}

function formatTaken(takenAt: number) {
  return new Date(takenAt).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

/** How long the Undo button stays up after a delete. */
const UNDO_MS = 5000;

/**
 * The file a photo is saved as, dated by its capture: in its EXIF, which photo
 * apps sort by, and in its modified time. Built ahead of a tap, as the share
 * sheet only opens straight from one.
 */
async function photoFile(blob: Blob, takenAt: number) {
  const timestamp = new Date(takenAt).toISOString().replace(/[:.]/g, '-');
  let stamped = blob;
  try {
    stamped = await stampTakenAt(blob, takenAt);
  } catch (err) {
    console.error('Photo date stamp error:', err);
  }
  return new File([stamped], `linkedin-selfie-${timestamp}.jpg`, {
    type: 'image/jpeg',
    lastModified: takenAt,
  });
}

function download(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  // Revoked later so a download started by the click still has the file.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Gap between fallback downloads, so the browser doesn't drop any. */
const DOWNLOAD_GAP_MS = 200;

/**
 * Opens the share sheet with every photo at once, where "Save Images" puts
 * them all in the camera roll. Where files can't be shared (desktop browsers),
 * downloads each instead.
 */
async function sharePhotos(files: File[]) {
  if (files.length === 0) return;

  try {
    if (navigator.share && navigator.canShare?.({ files })) {
      await navigator.share({
        files,
        title: files.length === 1 ? 'LinkedIn Selfie' : 'LinkedIn Selfies',
        text: 'My LinkedIn connection selfies',
      });
      return;
    }

    for (const [index, file] of files.entries()) {
      if (index > 0) await new Promise((r) => setTimeout(r, DOWNLOAD_GAP_MS));
      download(file);
    }
  } catch (err) {
    console.error('Share error:', err);
  }
}

export function GalleryScreen(props: GalleryScreenProps) {
  const urls: string[] = [];
  const [roll] = createResource(async () => {
    const { photos, limited } = await loadPhotos();
    return {
      limited,
      photos: await Promise.all(
        photos.map(async (photo) => {
          const url = URL.createObjectURL(photo.blob);
          urls.push(url);
          return { ...photo, url, file: await photoFile(photo.blob, photo.takenAt) };
        }),
      ),
    };
  });
  onCleanup(() => urls.forEach((url) => URL.revokeObjectURL(url)));

  // Deleted photos are hidden rather than dropped from the roll, so an undo
  // puts them straight back in their place.
  const [deleted, setDeleted] = createSignal<ReadonlySet<string>>(new Set());
  const hide = (id: string, hidden: boolean) =>
    setDeleted((prev) => {
      const next = new Set(prev);
      if (hidden) next.add(id);
      else next.delete(id);
      return next;
    });
  const photos = () =>
    (roll.latest?.photos ?? []).filter((photo) => !deleted().has(photo.id));

  const [undo, setUndo] = createSignal<{ id: string; restore: () => Promise<void> }>();
  let undoTimer: number | undefined;
  onCleanup(() => clearTimeout(undoTimer));

  async function remove(id: string) {
    hide(id, true);
    try {
      const restore = await deletePhoto(id);
      clearTimeout(undoTimer);
      setUndo({ id, restore });
      undoTimer = window.setTimeout(() => setUndo(undefined), UNDO_MS);
    } catch (err) {
      console.error('Photo delete error:', err);
      hide(id, false);
    }
  }

  async function undoDelete() {
    const last = undo();
    if (!last) return;
    clearTimeout(undoTimer);
    setUndo(undefined);
    try {
      await last.restore();
      hide(last.id, false);
    } catch (err) {
      console.error('Photo restore error:', err);
    }
  }

  return (
    <div class="gallery-screen">
      <header class="gallery-header">
        <h2>Selfies</h2>
      </header>

      <Show when={roll.latest?.limited}>
        <p class="gallery-warning" role="status">
          Only one selfie can be stored here because this browser has limited
          storage, so each new selfie replaces the last. Add LinkedInSnap to
          your Home Screen to keep them all.
        </p>
      </Show>

      <Show
        when={roll.state !== 'ready' || photos().length > 0}
        fallback={
          <div class="gallery-empty">
            <p>No selfies yet.</p>
            <p class="gallery-empty-hint">Tap the camera below to take one.</p>
          </div>
        }
      >
        <div class="gallery-list">
          <For each={photos()}>
            {(photo) => (
              <SwipeActions
                class="gallery-row"
                onSave={() => sharePhotos([photo.file])}
                onDelete={() => remove(photo.id)}
              >
                <figure class="gallery-item">
                  <img
                    class="gallery-photo"
                    src={photo.url}
                    alt={`Selfie taken ${formatTaken(photo.takenAt)}`}
                    draggable={false}
                    onClick={() => sharePhotos([photo.file])}
                  />
                  <figcaption class="gallery-caption">
                    {formatTaken(photo.takenAt)}
                  </figcaption>
                </figure>
              </SwipeActions>
            )}
          </For>
        </div>
      </Show>

      <Show when={undo()}>
        <div class="gallery-undo" role="status">
          <span>Selfie deleted</span>
          <button type="button" class="gallery-undo-button" onClick={undoDelete}>
            Undo
          </button>
        </div>
      </Show>

      <NavBar>
        <NavButton label="Show QR code" class="nav-qr" onClick={props.onQR}>
          <QRIcon />
        </NavButton>
        <NavButton label="Take a selfie" class="nav-camera" onClick={props.onCamera}>
          <CameraIcon />
        </NavButton>
        <Show when={photos().length > 1}>
          <NavButton
            label="Save all selfies"
            class="gallery-save-all"
            onClick={() => sharePhotos(photos().map((photo) => photo.file))}
          >
            <SaveIcon />
          </NavButton>
        </Show>
      </NavBar>
    </div>
  );
}
