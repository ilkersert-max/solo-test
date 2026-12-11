/**
 * DOM dialog used to collect the player name for the entry menu and the local
 * leaderboard. Kept outside the Pixi scene because text entry needs real
 * platform keyboard/IME support.
 */

import { MAX_PLAYER_NAME, sanitizePlayerName } from '../core/profile';
import { t } from '../i18n';

export interface NameDialogOptions {
  current?: string;
  allowCancel?: boolean;
  title?: string;
  hint?: string;
  saveLabel?: string;
  onSubmit: (name: string) => void;
  onCancel?: () => void;
}

let active: NameDialogOptions | null = null;
let escapeBound = false;

function elements() {
  return {
    dialog: document.getElementById('name-dialog') as HTMLDivElement | null,
    form: document.getElementById('name-form') as HTMLFormElement | null,
    title: document.getElementById('name-title') as HTMLElement | null,
    hint: document.getElementById('name-hint') as HTMLElement | null,
    input: document.getElementById('name-input') as HTMLInputElement | null,
    cancel: document.getElementById('name-cancel') as HTMLButtonElement | null,
    save: document.getElementById('name-save') as HTMLButtonElement | null,
  };
}

function hideDialog(): void {
  const { dialog } = elements();
  if (dialog) dialog.hidden = true;
}

function cancelDialog(): void {
  const options = active;
  active = null;
  hideDialog();
  options?.onCancel?.();
}

export function isNameDialogOpen(): boolean {
  return active !== null;
}

export function closeNameDialog(): void {
  active = null;
  hideDialog();
}

export function openNameDialog(options: NameDialogOptions): void {
  const { dialog, form, title, hint, input, cancel, save } = elements();
  if (!dialog || !form || !input) return;

  active = options;
  dialog.hidden = false;

  if (title) title.textContent = options.title ?? t('scene.dialog.nameTitle');
  if (hint) hint.textContent = options.hint ?? t('scene.dialog.defaultHint');
  if (save) save.textContent = options.saveLabel ?? t('common.save');
  if (cancel) cancel.hidden = options.allowCancel === false;
  if (cancel) cancel.textContent = options.allowCancel === false ? '' : t('common.cancel');

  input.value = options.current ?? '';
  input.maxLength = MAX_PLAYER_NAME;
  input.setCustomValidity('');
  input.removeAttribute('aria-invalid');

  input.oninput = () => {
    input.setCustomValidity('');
    input.removeAttribute('aria-invalid');
  };

  form.onsubmit = event => {
    event.preventDefault();
    const name = sanitizePlayerName(input.value);
    if (name.length < 2) {
      input.setCustomValidity(t('scene.dialog.minLength'));
      input.setAttribute('aria-invalid', 'true');
      input.reportValidity();
      input.focus();
      return;
    }
    active = null;
    hideDialog();
    options.onSubmit(name);
  };

  if (cancel) {
    cancel.onclick = () => {
      if (options.allowCancel === false) return;
      cancelDialog();
    };
  }

  requestAnimationFrame(() => {
    input.focus();
    input.select();
    // On phones the soft keyboard can cover a centered dialog; nudge it back
    // into the visible viewport after the keyboard animation starts.
    window.setTimeout(() => {
      if (!active || dialog.hidden) return;
      input.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }, 300);
  });

  if (!escapeBound) {
    escapeBound = true;
    document.addEventListener('keydown', event => {
      if (!active || event.key !== 'Escape') return;
      if (active.allowCancel === false) return;
      event.preventDefault();
      event.stopPropagation();
      cancelDialog();
    });
  }
}
