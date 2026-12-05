import { createResource, createSignal, For, onCleanup, Show } from 'solid-js';
import { deletePhoto, loadPhotos } from '../utils/photos';
import { NavBar, NavButton } from './NavBar';
import { SwipeActions } from './SwipeActions';
import { CameraIcon, QRIcon } from './icons';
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

async function sharePhoto(blob: Blob, takenAt: number) {
  const timestamp = new Date(takenAt).toISOString().replace(/[:.]/g, '-');
  const name = `linkedin-selfie-${timestamp}.jpg`;

  try {
    const file = new File([blob], name, { type: 'image/jpeg' });

    if (navigator.share && navigator.canShare?.({ files: [file] })) {
      await navigator.share({
        files: [file],
        title: 'LinkedIn Selfie',
        text: 'My LinkedIn connection selfie',
      });
      return;
    }

    // Fallback: download link (desktop browsers).
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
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
      photos: photos.map((photo) => {
        const url = URL.createObjectURL(photo.blob);
        urls.push(url);
        return { ...photo, url };
      }),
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
                onSave={() => sharePhoto(photo.blob, photo.takenAt)}
                onDelete={() => remove(photo.id)}
              >
                <figure class="gallery-item">
                  <img
                    class="gallery-photo"
                    src={photo.url}
                    alt={`Selfie taken ${formatTaken(photo.takenAt)}`}
                    draggable={false}
                    onClick={() => sharePhoto(photo.blob, photo.takenAt)}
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
      </NavBar>
    </div>
  );
}
