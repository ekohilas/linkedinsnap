import { createSignal, createEffect, Show } from 'solid-js';
import QRCode from 'qrcode';
import { useHashParam } from '../hooks/useHashParam';
import { extractUsername } from '../utils/username';
import {
  formatProfile,
  isCustomLink,
  normaliseLink,
  parseProfile,
  profileFromInput,
  profileUrl,
  qrLink,
} from '../utils/profile';
import { NavBar, NavButton } from './NavBar';
import { ImageIcon, PencilIcon } from './icons';
import './QRScreen.css';

/** A link without its scheme or www, as people read it out. */
function displayLink(link: string): string {
  return link
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '')
    .replace(/[?#].*$/, '');
}

interface QRScreenProps {
  onTap: () => void;
  onGallery: () => void;
}

export function QRScreen(props: QRScreenProps) {
  const hash = useHashParam();
  const profile = () => parseProfile(hash());
  const username = () => profile().name;
  const hasProfile = () => Boolean(profile().name || profile().link);
  const [qrDataUrl, setQrDataUrl] = createSignal('');
  const [error, setError] = createSignal('');
  const [usernameInput, setUsernameInput] = createSignal('');

  const [editing, setEditing] = createSignal(false);
  const [nameInput, setNameInput] = createSignal('');
  const [linkInput, setLinkInput] = createSignal('');
  const [linkError, setLinkError] = createSignal('');

  const startEditing = () => {
    setNameInput(profile().name);
    setLinkInput(profile().link);
    setLinkError('');
    setEditing(true);
  };

  const handleEditSubmit = (event: Event) => {
    event.preventDefault();
    // A QR link pasted into the name box belongs in the link box.
    const nameIsLink = isCustomLink(nameInput());
    const name = nameIsLink ? '' : extractUsername(nameInput());
    const link = normaliseLink(linkInput().trim() ? linkInput() : nameIsLink ? nameInput() : '');
    if (link === null) {
      setLinkError("That doesn't look like a link. Paste the full https:// address.");
      return;
    }
    if (!name && !link) return;
    // The default profile link needs no override.
    const custom = name && link === profileUrl(name) ? '' : link;
    window.location.hash = formatProfile({ name, link: custom });
    setEditing(false);
  };

  const targetHash = () => formatProfile(profileFromInput(usernameInput()));

  const handlePaste = (event: ClipboardEvent) => {
    const pasted = event.clipboardData?.getData('text') ?? '';
    // A QR link is used as it is, so leave the paste alone.
    if (isCustomLink(pasted)) return;
    const extracted = extractUsername(pasted);
    // Only take over the paste when there was a URL to unwrap.
    if (extracted === pasted.trim()) return;
    event.preventDefault();
    setUsernameInput(extracted);
  };

  const handleSubmit = (event: Event) => {
    event.preventDefault();
    if (targetHash() === '#') return;
    window.location.hash = targetHash();
  };

  createEffect(async () => {
    const current = profile();
    if (current.name || current.link) {
      try {
        const url = qrLink(current);
        const dataUrl = await QRCode.toDataURL(url, {
          width: 300,
          margin: 2,
          color: {
            dark: '#000000',
            light: '#ffffff',
          },
        });
        setQrDataUrl(dataUrl);
        setError('');
      } catch (err) {
        setError('Failed to generate QR code');
        console.error(err);
      }
    } else {
      setQrDataUrl('');
      setError('');
    }
  });

  return (
    <div class="qr-screen">
      <Show
        when={hasProfile()}
        fallback={
          <div class="qr-instructions">
            <h1>LinkedInSnap</h1>
            <p>
              <label for="username-input">Enter your LinkedIn username:</label>
            </p>
            <form class="username-form" onSubmit={handleSubmit}>
              <span class="username-prefix">#</span>
              <input
                id="username-input"
                class="username-input"
                type="text"
                name="username"
                value={usernameInput()}
                onInput={(event) => setUsernameInput(event.currentTarget.value)}
                onPaste={handlePaste}
                placeholder="username or URL"
                autocapitalize="none"
                autocorrect="off"
                spellcheck={false}
                enterkeyhint="go"
              />
              <button
                class="username-submit"
                type="submit"
                disabled={targetHash() === '#'}
                aria-label="Show QR code"
              >
                →
              </button>
            </form>
            <p class="example">Example: #ekohilas</p>
            <details class="help">
              <summary class="help-toggle">Need help?</summary>
              <ol class="help-steps">
                <li>
                  Click{' '}
                  <a
                    class="help-link"
                    href="https://linkedin.com/in/me"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    linkedin.com/in/me
                  </a>
                </li>
                <li>Navigate to your contact info to find your URL</li>
                <li>Paste the URL above</li>
              </ol>
            </details>
          </div>
        }
      >
        <div class="qr-container">
          <button
            type="button"
            class="profile-name"
            classList={{ 'profile-name--editing': editing() }}
            onClick={() => (editing() ? setEditing(false) : startEditing())}
            aria-expanded={editing()}
            aria-controls="profile-edit"
            title="Edit name and QR link"
          >
            <Show
              when={username()}
              fallback={
                <span class="profile-name-text profile-name-text--empty">Add your name</span>
              }
            >
              <span class="profile-name-text">@{username()}</span>
            </Show>
            <span class="profile-name-edit">
              <PencilIcon />
              <span class="visually-hidden">Edit name and QR link</span>
            </span>
          </button>
          <Show when={!editing()}>
            <p class="profile-link" title={qrLink(profile())}>
              {displayLink(qrLink(profile()))}
            </p>
          </Show>
          <Show when={editing()}>
            <form id="profile-edit" class="profile-edit" onSubmit={handleEditSubmit}>
              <label class="profile-edit-label" for="profile-name-input">
                Name
              </label>
              <input
                id="profile-name-input"
                class="profile-edit-input"
                type="text"
                value={nameInput()}
                onInput={(event) => setNameInput(event.currentTarget.value)}
                autocapitalize="none"
                autocorrect="off"
                spellcheck={false}
                placeholder="username"
              />
              <label class="profile-edit-label" for="profile-link-input">
                QR code link
              </label>
              <input
                id="profile-link-input"
                class="profile-edit-input"
                type="text"
                inputmode="url"
                value={linkInput()}
                onInput={(event) => {
                  setLinkInput(event.currentTarget.value);
                  setLinkError('');
                }}
                placeholder={profileUrl(
                  (!isCustomLink(nameInput()) && extractUsername(nameInput())) || 'username',
                )}
                autocapitalize="none"
                autocorrect="off"
                spellcheck={false}
                aria-describedby="profile-link-hint"
                aria-invalid={linkError() ? true : undefined}
              />
              <Show
                when={linkError()}
                fallback={
                  <p id="profile-link-hint" class="profile-edit-hint">
                    In the LinkedIn app, open your QR code and share it to copy a link like
                    linkedin.com/qr/…, then paste it here. Leave it empty to use your profile link.
                  </p>
                }
              >
                <p id="profile-link-hint" class="profile-edit-hint profile-edit-error" role="alert">
                  {linkError()}
                </p>
              </Show>
              <div class="profile-edit-actions">
                <button type="button" class="profile-edit-cancel" onClick={() => setEditing(false)}>
                  Cancel
                </button>
                <button
                  type="submit"
                  class="profile-edit-save"
                  disabled={!nameInput().trim() && !linkInput().trim()}
                >
                  Save
                </button>
              </div>
            </form>
          </Show>
          <Show when={!editing() && qrDataUrl() && !error()}>
            <div class="qr-code-wrapper" onClick={props.onTap}>
              <img src={qrDataUrl()} alt="LinkedIn QR Code" class="qr-code" />
              <p class="tap-hint">👆 Tap to take a selfie</p>
            </div>
          </Show>
          <Show when={!editing() && error()}>
            <p class="error">{error()}</p>
          </Show>
        </div>
      </Show>

      <NavBar>
        <NavButton label="Show selfies" class="nav-gallery" onClick={props.onGallery}>
          <ImageIcon />
        </NavButton>
      </NavBar>
    </div>
  );
}
