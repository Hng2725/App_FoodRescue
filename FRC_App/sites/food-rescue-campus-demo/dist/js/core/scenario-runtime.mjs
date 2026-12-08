import {applyScenario, SCENARIOS} from './scenarios.mjs';
import {routeFor} from './router.mjs';
import {showToast} from '../ui/overlays.mjs';

export function attachScenarioController({controller, store, windowRef, documentRef}) {
  if (!controller || controller.dataset.scenariosAttached === 'true') return;
  controller.dataset.scenariosAttached = 'true';
  controller.addEventListener('change', event => {
    if (!event.target.matches('[data-scenario]')) return;
    const scenario = SCENARIOS.find(item => item.id === event.target.value);
    if (!scenario) return;
    let target;
    store.update(draft => { target = applyScenario(draft, scenario.id); });
    windowRef.location.hash = routeFor(target.role, target.screen, target.params);
    showToast(documentRef, `Đã mở: ${scenario.label}`);
  });
}
