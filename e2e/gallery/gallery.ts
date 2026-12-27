import '../../src/style.css'
import * as THREE from 'three'
import { copy } from '../../src/copy'
import { createStreetView } from '../../src/views/street3d'
import type { SneakView } from '../../src/views/types'

const q = new URLSearchParams(location.search)
const root = document.querySelector<HTMLElement>('#app')!
const stageEl = document.createElement('div')
stageEl.className = 'stage'
root.append(stageEl)
const view = createStreetView(stageEl)
if (q.has('gray')) {
  view.stage.scene.overrideMaterial = new THREE.MeshLambertMaterial({ color: 0xaaaaaa })
  view.stage.scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 2))
}

type State = Parameters<SneakView['draw']>[0]
const state: State = {
  oil01: Number(q.get('oil') ?? 1), joltLevel: Number(q.get('jolt') ?? 0),
  guard: (q.get('guard') ?? 'quiet') as State['guard'], status: 'playing',
}
const effect = q.get('effect') as Parameters<SneakView['effect']>[0] | null
if (q.has('hud')) {
  const w = copy.sneak
  stageEl.dataset.guard = state.guard
  const call = state.guard === 'quiet' ? (q.get('note') ?? '') : `${w.stop}${state.guard === 'freeze' ? `<small>${w.dontMove}</small>` : ''}`
  stageEl.insertAdjacentHTML('beforeend', `<div class="hud"><h1>${effect === 'won' || effect === 'lost' ? '' : w.walkTo(1, 2)}</h1><div class="stats"><p class="big">${w.oil(Math.round(state.oil01 * 100))}</p><p class="big">${w.seconds(31)}</p></div>
    <div class="call">${call}</div>${effect === 'won' || effect === 'lost' ? '' : `<div class="bottom"><p class="big">${w.walk}</p><p>${w.handOverHint(2)}</p><button class="hold" ${q.has('wait') ? 'disabled' : ''}>${w.handOver}</button></div>`}</div>`)
}
// Move time on without drawing, then draw the last moment only: test machines have no graphics card.
const render = view.stage.render
view.stage.render = () => {}
for (let i = 0; i < 20; i++) view.draw(state, 50)
for (let i = 0; i < Number(q.get('spills') ?? 0); i++) { view.effect('jolt'); for (let k = 0; k < 20; k++) view.draw(state, 50) }
if (effect) { view.effect(effect); for (let i = 0; i < Number(q.get('after') ?? 6); i++) view.draw(state, 50) }
view.stage.render = render
view.draw(state, 1)
Object.assign(window, { stats: view.stage.stats(), ready: true })
