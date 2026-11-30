import { loadCSS } from './aem.js';
import { el } from './articles.js';

// existing Westpac IQ (ASP.NET) endpoints; they must be routed to the same origin as this site
const LOGIN_URL = '/Login/Index';
const FORGOT_PASSWORD_URL = '/api/customer/forgotpassword/update';
const FORGOT_PASSWORD_SENT = '6';
const SUBSCRIBE_URL = '/subscribe';

let dialog;

// the anti-forgery token is rendered by the ASP.NET back end when it serves the page
function antiForgeryToken() {
  return document.querySelector('input[name="__RequestVerificationToken"]')?.value || '';
}

function field(id, label, type, autocomplete) {
  const input = el('input', {
    id, name: id, type, required: '', autocomplete,
  });
  return el('div', { class: 'sign-in-field' }, el('label', { for: id }, label), input);
}

function setBusy(form, busy) {
  form.querySelectorAll('button, input').forEach((c) => { c.disabled = busy; });
  form.setAttribute('aria-busy', busy);
}

function showMessage(form, text, type = 'error') {
  const msg = form.querySelector('.sign-in-message');
  msg.className = `sign-in-message sign-in-message-${type}`;
  msg.textContent = text;
  msg.hidden = !text;
}

async function postJson(url, body, contentType) {
  const token = antiForgeryToken();
  const headers = { 'Content-Type': contentType };
  if (token) headers['X-XSRF-Token'] = token;
  const resp = await fetch(url, {
    method: 'POST', headers, body, credentials: 'same-origin',
  });
  if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
  return resp.json();
}

async function signIn(form, returnUrl) {
  const params = new URLSearchParams({
    EmailAddress: form.elements['sign-in-email'].value.trim(),
    Password: form.elements['sign-in-password'].value,
    ReturnUrl: returnUrl,
  });
  const token = antiForgeryToken();
  if (token) params.set('__RequestVerificationToken', token);
  return postJson(LOGIN_URL, params.toString(), 'application/x-www-form-urlencoded; charset=utf-8');
}

function buildSignInView(showView) {
  const form = el(
    'form',
    { class: 'sign-in-form', novalidate: '' },
    el('p', { class: 'sign-in-intro' }, 'Westpac Corporate and Institutional clients sign in for access to all insights.'),
    el('p', { class: 'sign-in-message', role: 'alert', hidden: '' }),
    field('sign-in-email', 'Email', 'email', 'username'),
    field('sign-in-password', 'Password', 'password', 'current-password'),
    el('button', { type: 'submit', class: 'sign-in-primary' }, 'Sign in'),
    el(
      'div',
      { class: 'sign-in-secondary' },
      el('a', { href: SUBSCRIBE_URL, class: 'sign-in-link' }, 'Subscribe'),
      el('button', { type: 'button', class: 'sign-in-link', 'data-view': 'reset' }, 'Forgot your password?'),
    ),
  );
  form.querySelector('[data-view="reset"]').addEventListener('click', () => showView('reset'));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    showMessage(form, '');
    if (!form.reportValidity()) return;
    setBusy(form, true);
    try {
      const result = await signIn(form, dialog.dataset.returnUrl || '');
      if (result?.Success) {
        window.location.href = result.ReturnUrl || dialog.dataset.returnUrl || window.location.href;
        return;
      }
      showMessage(form, result?.Message || 'Your email or password is incorrect.');
    } catch (err) {
      showMessage(form, 'Sign in is unavailable right now. Please try again later.');
    }
    setBusy(form, false);
  });
  return form;
}

function buildResetView(showView) {
  const form = el(
    'form',
    { class: 'sign-in-form', novalidate: '', hidden: '' },
    el('p', { class: 'sign-in-intro' }, 'Enter your email and we will send you a link to reset your password.'),
    el('p', { class: 'sign-in-message', role: 'alert', hidden: '' }),
    field('sign-in-reset-email', 'Email', 'email', 'username'),
    el('button', { type: 'submit', class: 'sign-in-primary' }, 'Reset password'),
    el('div', { class: 'sign-in-secondary' }, el('button', { type: 'button', class: 'sign-in-link', 'data-view': 'sign-in' }, 'Back to sign in')),
  );
  form.querySelector('[data-view="sign-in"]').addEventListener('click', () => showView('sign-in'));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    showMessage(form, '');
    if (!form.reportValidity()) return;
    setBusy(form, true);
    const email = form.elements['sign-in-reset-email'].value.trim();
    try {
      const result = await postJson(FORGOT_PASSWORD_URL, JSON.stringify({ EmailAddress: email }), 'application/json');
      if (String(result?.message) === FORGOT_PASSWORD_SENT) {
        showMessage(form, `If ${email} is registered, a reset link is on its way.`, 'success');
      } else {
        showMessage(form, 'We could not reset your password. Please try again.');
      }
    } catch (err) {
      showMessage(form, 'Password reset is unavailable right now. Please try again later.');
    }
    setBusy(form, false);
  });
  return form;
}

function buildDialog() {
  const title = el('h2', { id: 'sign-in-title', class: 'sign-in-title' }, 'Sign in');
  const close = el('button', { type: 'button', class: 'sign-in-close', 'aria-label': 'Close' });
  const node = el('dialog', { class: 'sign-in-dialog', 'aria-labelledby': 'sign-in-title' }, el('div', { class: 'sign-in-header' }, title, close));

  const views = {};
  const showView = (name) => {
    Object.entries(views).forEach(([key, form]) => { form.hidden = key !== name; });
    title.textContent = name === 'reset' ? 'Reset your password' : 'Sign in';
    views[name].querySelector('input')?.focus();
  };
  views['sign-in'] = buildSignInView(showView);
  views.reset = buildResetView(showView);
  node.append(views['sign-in'], views.reset);

  close.addEventListener('click', () => node.close());
  // some browsers' close-watcher rules skip the native Escape handling, so handle it explicitly
  node.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      node.close();
    }
  });
  // clicks on the backdrop land on the dialog element itself
  node.addEventListener('click', (e) => { if (e.target === node) node.close(); });
  node.addEventListener('close', () => {
    showView('sign-in');
    node.querySelectorAll('.sign-in-message').forEach((m) => { m.hidden = true; });
    if (node.dataset.trigger) document.getElementById(node.dataset.trigger)?.focus();
  });
  node.showView = showView;
  document.body.append(node);
  return node;
}

/**
 * Opens the sign-in dialog.
 * @param {object} [options]
 * @param {string} [options.returnUrl] page to return to after signing in (e.g. a locked article)
 * @param {Element} [options.trigger] element to return focus to on close
 */
export default async function openSignIn({ returnUrl = '', trigger } = {}) {
  await loadCSS(`${window.hlx.codeBasePath}/styles/sign-in.css`);
  if (!dialog) dialog = buildDialog();
  dialog.dataset.returnUrl = returnUrl;
  dialog.dataset.trigger = trigger?.id || '';
  dialog.showView('sign-in');
  dialog.showModal();
  dialog.querySelector('input').focus();
}
