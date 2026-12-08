import {bootstrapApp as bootstrapRuntime} from './runtime.mjs';
import {attachScenarioController} from './core/scenario-runtime.mjs';

export function bootstrapApp(documentRef = document, windowRef = window) {
  if (!documentRef.querySelector('link[href="./mobile-demo.css"]')) {
    const link = documentRef.createElement('link'); link.rel = 'stylesheet'; link.href = './mobile-demo.css'; documentRef.head.append(link);
  }
  const context = bootstrapRuntime(documentRef, windowRef);
  const controller = documentRef.getElementById('demo-controller');
  const shell = documentRef.getElementById('phone-shell');
  attachScenarioController({controller, store: context.store, windowRef, documentRef});
  if (shell && !shell.querySelector('[data-mobile-demo-toggle]')) {
    const toggle = documentRef.createElement('button');
    toggle.type = 'button'; toggle.className = 'mobile-demo-toggle'; toggle.dataset.mobileDemoToggle = 'true'; toggle.textContent = 'Demo'; toggle.setAttribute('aria-expanded', 'false'); toggle.setAttribute('aria-label', 'Mở điều khiển demo');
    shell.append(toggle);
    toggle.addEventListener('click', () => { const open = controller.classList.toggle('is-open'); toggle.setAttribute('aria-expanded', String(open)); toggle.textContent = open ? 'Đóng' : 'Demo'; });
    controller?.addEventListener('click', event => { if (event.target.closest('a, [data-role]')) { controller.classList.remove('is-open'); toggle.setAttribute('aria-expanded', 'false'); toggle.textContent = 'Demo'; } });
  }
  return context;
}

if (typeof document !== 'undefined' && typeof window !== 'undefined') bootstrapApp(document, window);
