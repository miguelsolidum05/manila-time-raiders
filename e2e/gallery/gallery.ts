import '../../src/style.css'
import * as THREE from 'three'
import { copy } from '../../src/copy'
import { fire, type Obstacle } from '../../src/core/cannon'
import { createSeaWallView } from '../../src/views/seaWall3d'
import { createStreetView } from '../../src/views/street3d'
import type { SneakView } from '../../src/views/types'

const q = new URLSearchParams(location.search)
const root = document.querySelector<HTMLElement>('#app')!
const stageEl = document.createElement('div')
stageEl.className = 'stage'
root.append(stageEl)
if (q.get('scene') === 'sea') sea()
else street()

function street() {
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
    <div class="call">${call}</div>${effect === 'won' || effect === 'lost' ? '' : `<div class="bottom"><p class="big" ${call ? 'hidden' : ''}>${w.walk}</p><p>${w.handOverHint(2)}</p><button class="hold" ${q.has('wait') ? 'disabled' : ''}>${w.handOver}</button></div>`}</div>`)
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
}

function sea() {
  const w = copy.cannon
  const target = Number(q.get('target') ?? 300)
  const kind = q.get('obstacle') as Obstacle['kind'] | null
  const angle = Number(q.get('angle') ?? 20)
  const shots = (q.get('shots') ?? '').split(',').filter(Boolean).map(a => fire(Number(a), target, kind ? { kind } : undefined))
  const flying = q.get('fly') // how many ms into the last shot
  const message = q.get('note') ?? w.tilt
  stageEl.classList.add('cannon')
  const buttons = q.has('fire') ? `<button class="fire">${w.fire}</button>`
    : `<p class="big">${w.reload(1, 2)}</p><p>${w.bringBack(2)}</p><button class="hold">${w.atCannon}</button>`
  stageEl.innerHTML = `<div class="hud"><h1>${w.aim(1)}</h1><div class="numbers"><p class="huge">${w.distance(target)}</p><p class="huge">${q.has('hide') ? '' : w.angle(angle)}</p></div>
    <div class="scene"></div><div class="call"><p class="big">${message}</p></div><div class="bottom">${buttons}</div></div>`
  const view = createSeaWallView(stageEl.querySelector<HTMLElement>('.scene')!)
  if (q.has('gray')) view.stage.scene.overrideMaterial = new THREE.MeshLambertMaterial({ color: 0xaaaaaa })
  const render = view.stage.render
  view.stage.render = () => {}
  view.setTarget(target, kind ? { kind } : undefined)
  const state = { angle, showAngle: !q.has('hide') }
  const run = (ms: number) => { for (let t = 0; t < ms; t += 25) view.draw(state, 25) }
  run(800)
  shots.forEach((shot, i) => {
    void view.playShot(shot)
    run(i === shots.length - 1 && flying ? Number(flying) : 2000 + (i === shots.length - 1 ? Number(q.get('after') ?? 300) : 3000))
  })
  view.stage.render = render
  view.draw(state, 1)
  Object.assign(window, { stats: view.stage.stats(), ready: true })
}
