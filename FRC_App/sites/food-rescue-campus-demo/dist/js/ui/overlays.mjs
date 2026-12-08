let restoreFocus = null;

function mount(documentRef, markup) {
  const root = documentRef.getElementById('overlay-root');
  if (!root) return;
  restoreFocus = documentRef.activeElement;
  root.innerHTML = markup;
  root.style.pointerEvents = 'auto';
  const dialog = root.querySelector('[role="dialog"]');
  const focusables = [...dialog.querySelectorAll('button, input, select, textarea, a[href]')];
  (focusables[0] ?? dialog).focus();
  root.onkeydown = event => {
    if (event.key === 'Escape') closeOverlay(documentRef);
    if (event.key !== 'Tab' || focusables.length < 2) return;
    const first = focusables[0];
    const last = focusables.at(-1);
    if (event.shiftKey && documentRef.activeElement === first) { event.preventDefault(); last.focus(); }
    if (!event.shiftKey && documentRef.activeElement === last) { event.preventDefault(); first.focus(); }
  };
  root.onclick = event => { if (event.target.matches('[data-close-overlay], .overlay-backdrop')) closeOverlay(documentRef); };
}

export function openSheet(documentRef, {title, content, actions = ''}) {
  mount(documentRef, `<div class="overlay-backdrop"><section class="sheet" role="dialog" aria-modal="true" aria-labelledby="overlay-title" tabindex="-1"><span class="sheet__handle" aria-hidden="true"></span><header><h2 id="overlay-title">${title}</h2><button class="icon-button" type="button" data-close-overlay aria-label="Đóng">×</button></header><div class="sheet__content">${content}</div>${actions ? `<footer>${actions}</footer>` : ''}</section></div>`);
}

export function openDialog(documentRef, {title, content, actions = ''}) {
  mount(documentRef, `<div class="overlay-backdrop"><section class="dialog" role="dialog" aria-modal="true" aria-labelledby="overlay-title" tabindex="-1"><h2 id="overlay-title">${title}</h2><div>${content}</div><footer>${actions || '<button class="button button--primary" data-close-overlay>Đã hiểu</button>'}</footer></section></div>`);
}

export function closeOverlay(documentRef) {
  const root = documentRef.getElementById('overlay-root');
  if (!root) return;
  root.innerHTML = '';
  root.style.pointerEvents = 'none';
  root.onkeydown = null;
  root.onclick = null;
  restoreFocus?.focus?.();
  restoreFocus = null;
}

export function showToast(documentRef, message, tone = 'success') {
  const root = documentRef.getElementById('toast-root');
  if (!root) return;
  root.innerHTML = `<div class="toast toast--${tone}">${message}</div>`;
  setTimeout(() => { if (root) root.innerHTML = ''; }, 2600);
}
