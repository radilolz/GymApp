// App chrome: the top bar, plus the two dialogs every view needs.

import { el, render } from './lib/dom.js';
import { back, go } from './router.js';

const headerEl = () => document.getElementById('app-header');
const tabsEl = () => document.getElementById('app-tabs');

/**
 * setHeader({ title, back: true, actions: [{ label, icon, onClick, danger }] })
 */
export function setHeader({ title, back: showBack = false, subtitle = null, actions = [] }) {
  render(
    headerEl(),
    el('div.bar', {},
      showBack && el('button.icon-btn', { type: 'button', 'aria-label': 'Back', onclick: () => back() }, '←'),
      el('div.bar-title', {},
        el('h1', {}, title),
        subtitle && el('p.bar-sub', {}, subtitle)),
      el('div.bar-actions', {},
        actions.map((action) => el(`button.icon-btn${action.danger ? '.danger' : ''}`, {
          type: 'button',
          'aria-label': action.label,
          title: action.label,
          onclick: action.onClick,
        }, action.icon || action.label)))),
  );
}

const TABS = [
  { id: 'log', label: 'Log', icon: '☰', to: '/' },
  { id: 'program', label: 'Program', icon: '▤', to: '/program' },
];

/**
 * The bottom tab bar. Top-level views call setTabs with their own id; a screen you
 * reached by tapping into something (history, settings) passes null and the bar
 * gets out of the way, so there is never a tab and a back arrow fighting over
 * where 'back' goes.
 */
export function setTabs(active) {
  const nav = tabsEl();
  document.body.classList.toggle('has-tabs', Boolean(active));
  if (!active) {
    render(nav);
    return;
  }
  render(nav, el('div.tab-bar', {},
    TABS.map((tab) => el(`button.tab${tab.id === active ? '.active' : ''}`, {
      type: 'button',
      'aria-current': tab.id === active ? 'page' : null,
      onclick: () => go(tab.to),
    },
      el('span.tab-icon', {}, tab.icon),
      el('span.tab-label', {}, tab.label)))));
}

/**
 * Modal plumbing shared by the dialogs below. `build(settle)` returns the dialog
 * contents; call settle(value) to close with a result.
 *
 * Cleanup is explicit rather than hung off the 'close' event: dismissing via the
 * Escape key ('cancel') is the only path that has to be caught reactively.
 */
function openDialog({ className = 'dialog', build, dismissValue = null, onOpen = null }) {
  return new Promise((resolve) => {
    let settled = false;

    const settle = (value) => {
      if (settled) return;
      settled = true;
      dialog.close();
      dialog.remove();
      resolve(value);
    };

    const dialog = el(`dialog.${className}`, {
      oncancel: (event) => { event.preventDefault(); settle(dismissValue); },
      onclose: () => settle(dismissValue),
    }, build(settle));

    document.body.append(dialog);
    dialog.showModal();
    onOpen?.(dialog);
  });
}

/** Ask for a line of text. Resolves to the trimmed string, or null if cancelled. */
export function promptText({ title, label = '', value = '', okLabel = 'Save', placeholder = '' }) {
  const input = el('input.input', { type: 'text', value, placeholder, autocomplete: 'off', enterkeyhint: 'done' });
  const error = el('p.dialog-error', {});

  return openDialog({
    onOpen: () => { input.focus(); input.select(); },
    build: (settle) => el('form', {
      onsubmit: (event) => {
        event.preventDefault();
        const text = input.value.trim();
        if (!text) { error.textContent = 'Type something first.'; input.focus(); return; }
        settle(text);
      },
    },
      el('h2', {}, title),
      label && el('label.field-label', {}, label),
      input,
      error,
      el('div.dialog-actions', {},
        el('button.btn.ghost', { type: 'button', onclick: () => settle(null) }, 'Cancel'),
        el('button.btn.primary', { type: 'submit' }, okLabel))),
  });
}

/** Yes/no confirmation. Resolves true only on the confirm button. */
export function confirmAction({ title, body = '', okLabel = 'Confirm', danger = false }) {
  return openDialog({
    dismissValue: false,
    build: (settle) => [
      el('h2', {}, title),
      body && el('p.dialog-body', {}, body),
      el('div.dialog-actions', {},
        el('button.btn.ghost', { type: 'button', onclick: () => settle(false) }, 'Cancel'),
        el(`button.btn.${danger ? 'danger' : 'primary'}`, { type: 'button', onclick: () => settle(true) }, okLabel)),
    ],
  });
}

/** Sheet of choices. Resolves the chosen item's `value`, or null. */
export function chooseAction({ title, options }) {
  return openDialog({
    className: 'dialog.sheet',
    build: (settle) => [
      el('h2', {}, title),
      el('div.sheet-options', {},
        options.map((option) => el(`button.sheet-option${option.danger ? '.danger' : ''}`, {
          type: 'button',
          onclick: () => settle(option.value),
        }, option.label))),
      el('div.dialog-actions', {},
        el('button.btn.ghost', { type: 'button', onclick: () => settle(null) }, 'Cancel')),
    ],
  });
}
