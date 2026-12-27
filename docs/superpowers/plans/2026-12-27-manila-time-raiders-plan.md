# Manila Time Raiders: First Two Missions Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking. If those skills are not installed, work through the tasks in order and tick each box.

**Goal:** Build a phone web game with two movement missions, ready to playtest with 4 or 5 kids aged 9 to 13.

**Architecture:** Game rules live in pure functions with no browser code, so they can be tested without a phone. A thin sensor layer turns phone motion into simple readings. Each mission talks to a replaceable view: simple 2D first, then a small 3D scene. The 2D view stays as the fallback for slower phones.

**Tech Stack:** TypeScript (strict), Vite, Vitest with jsdom, Canvas 2D, Three.js r188 (visual tasks only), Playwright 1.66, Node 22 or newer. No game engine, no backend, no paid services.

**Spec:** `docs/superpowers/specs/2026-12-27-manila-time-raiders-design.md` (read both files before starting)

## Global Constraints

- Runs from an https link on iPhone Safari and Android Chrome; nothing to install.
- 2 to 6 players, one shared phone, ages 9 to 13, indoor path of about 5 meters.
- Motion and tilt sensors only. No camera, microphone, accounts, ads, chat or analytics. Scores stay on the phone.
- Never ask for or store a child's name. Players are "Player 1" to "Player 6".
- Nobody is knocked out. No instruction asks a player to run, throw or swing the phone.
- The science or math idea appears only after the win, in one sentence.
- Guide text is English with natural Filipino phrases. The stop call is exactly `Hinto!`
- The cannon fires only at floating training barrels.
- Two small scenes only: a lamplit street and a sea wall at night. No walkable world.
- All art is original and made in code. Do not copy the scenes in any reference image. No downloaded models or textures.
- 3D never decides the rules. Swapping views must not change a score.
- 3D budget on a mid-range phone: at least 45 frames a second, 100 draw calls or fewer, 150,000 triangles or fewer, pixel ratio 2 or lower, one shadow-casting light. These are starting limits; change them only with phone measurements.
- Text players need while moving is at least 32 px; buttons are at least 64 px tall.
- All time-based logic uses elapsed milliseconds, never frame or event counts.

## Review Focus

1. **Motion access denied, or the link opened inside a chat app's browser:** show how to fix it and "Open in Safari or Chrome", never a dead screen. (Task 5)
2. **Screen sleeps, a call arrives, or the player switches apps mid-round:** pause, then recalibrate and resume with the same oil and time. (Tasks 5 and 6)
3. **Thumbs rest on the screen while carrying the lamp:** nothing triggers unless a button is held for 600 ms. (Task 6)
4. **Phones report motion at different rates:** the same movement costs the same oil at 30, 60 and 100 readings a second. (Task 3)
5. **No sensor, or empty readings (a laptop, some tablets):** within 2 seconds say "This game needs a phone with motion sensors". (Task 5)

## Models, reviews and gates

Use the cheapest model that can do each task. Switch with `/model` in Claude Code.

| Task | Model | Then |
| --- | --- | --- |
| 1. Setup, reviewers and motion recorder | Sonnet | **Gate A** |
| 2. Cannon math | Haiku | |
| 3. Lamp rules | Sonnet | |
| 4. Session, scores and map | Haiku | |
| 5. Phone services | Sonnet | **Review 1** |
| 6. Sneak mission | Sonnet | |
| 7. Fort Cannon mission | Sonnet | |
| 8. Full session flow | Sonnet | **Review 2, Gate B** |
| 9. 3D street scene | Opus | **Review 3** |
| 10. 3D sea wall scene | Sonnet, reusing Task 9 | **Review 3 again** |
| 11. Game feel and release build | Sonnet | **Review 4, Gate C** |

**Gates need a person.** Stop and wait at each one.

- **Gate A:** motion readings are tested on a real phone. Do not start Task 3 until it passes. Task 2 may go ahead.
- **Gate B:** the owner plays a full session in simple graphics, then says whether to start the 3D work. A quick try with kids here is strongly advised, before paying for visuals.
- **Gate C:** the owner approves the finished build before the full playtest.

## Reviewers

Six read-only reviewers check the work. Each starts fresh, without the builder's reasoning, so nobody grades their own work. Task 1 creates them in `.claude/agents/`.

| Reviewer | Model | Checks | Used in |
| --- | --- | --- | --- |
| `code-reviewer` | Sonnet | Rules match the spec, tests prove them, phone failures are handled | Reviews 1, 2 |
| `phone-tester` | Haiku | Plays the build by script, screenshots, errors, 3D budget | Reviews 2, 3, 4 |
| `game-designer` | Sonnet | Clear in 30 seconds, no idle players, reason to replay | Review 2 |
| `child-learning-safety` | Sonnet | Right for ages 9 to 13, learning is in the play, safe movement, privacy | Reviews 2, 4 |
| `art-director` | Opus | Screenshots against the visual brief below | Review 3 |
| `history-language` | Sonnet | Manila history lines and Filipino wording, with sources | Review 4 |

Review 4 also includes one final whole-project review by `code-reviewer`, run on Opus.

**How every review works**

1. Run that review's reviewers side by side. Give each the spec, this plan, the changes since the last review and any screenshots.
2. Each returns `PASS` or `FIX`, with at most 7 findings, worst first. Every finding names the file or screenshot, what goes wrong for a player, and the smallest fix.
3. The builder checks each finding is real, fixes every `blocker` and `important` one, and lists `minor` ones in `docs/reviews.md`.
4. The same reviewer checks the fixes once. Anything still open goes to the owner. Do not loop again.

**What reviewers cannot do:** judge whether kids find it fun, feel real motion, measure a real phone's speed, or have the final word on history and Filipino. People do that at the gates and in the playtest.

## Skills

All are free and need no paid service. `scripts/install-skills.sh` copies these 11 into the project, pinned to the versions reviewed on 2026-12-27.

| Skill | Source and license | Used for |
| --- | --- | --- |
| `threejs-fundamentals`, `-geometry`, `-materials`, `-lighting`, `-textures`, `-shaders`, `-postprocessing`, `-performance` | [CloudAI-X/threejs-skills](https://github.com/CloudAI-X/threejs-skills), MIT | Tasks 9 and 10 |
| `web-game-playtest` | [gamedev-skills/awesome-gamedev-agent-skills](https://github.com/gamedev-skills/awesome-gamedev-agent-skills), Apache 2.0 | `phone-tester`, Task 8 |
| `game-feel` | Same repo, Apache 2.0 | Task 11 |
| `frontend-design` | [anthropics/skills](https://github.com/anthropics/skills), Apache 2.0 | Menus and result screens |

Also install [Superpowers](https://github.com/obra/superpowers) (MIT) for test-first building and reviews: `/plugin install superpowers@claude-plugins-official`.

Load a skill only for the tasks listed. Do not install whole packs, because extra skills add cost and distraction.

## Visual brief

The phone should feel like **a tiny lit model of old Manila held in your hands**. Warm lamplight stands out against deep night blue. Two reference images supplied the techniques; every scene here is original.

| Technique | Decision | How it is used here |
| --- | --- | --- |
| Procedural noise and textures | Use | Stone, wood and roof tiles, made once at loading |
| Bump and normal mapping | Use | Depth on stone and tiles without extra shapes |
| Roughness variation | Use | Damp stones that catch the lamplight |
| Instancing and scattering | Use | Roof tiles, paving stones, leaves, barrels |
| Practical lights | Use | Lamp and capiz windows look like the light sources |
| Soft shadows | Use, one light | Lamp shadow in the street, moon shadow at the wall |
| Emissive and bloom | Use, half size | Flame, windows, cannon flash |
| Color grade | Use | Same warm and blue look in both scenes |
| Animated normals | Use | Moving water |
| Alpha-cut foliage | Use, sparingly | A few plants at the edges |
| Softbox key light | Fake it | One soft moonlight from above |
| Volumetric fog and steam | Fake it | Drifting transparent layers for mist and cannon smoke |
| Planar reflection | Fake it | Stretched light streaks on the water, not a second render |
| Depth of field | Fake it | Blur painted into the far background |
| Displacement | At loading only | Uneven ground, fixed once built |
| Subsurface scattering | Fake it | A warm glow in the flame and capiz shell |
| Water refraction | Skip | Costly, and night water hides it |

**Rule for every effect:** if it makes the lamp, target or `Hinto!` harder to read, remove it.

## File structure

```
src/core/cannon.ts        distance, height, obstacles, targets
src/core/lamp.ts          jolt detection and lamp round rules
src/core/session.ts       which level comes next, map pieces
src/core/scores.ts        saved results, playtest summary
src/core/rng.ts           seeded random numbers
src/phone/motion.ts       permission, readings, calibration
src/phone/services.ts     keep screen awake, pause, sound, speech
src/missions/sneak.ts     Sneak Past the Guards screen
src/missions/fortCannon.ts  Fort Cannon rules and screen
src/ui/holdButton.ts      press-and-hold button
src/ui/screens.ts         crew, safety, intro, result, map, help
src/views/types.ts        what any view must be able to show
src/views/simple2d.ts     simple view for both missions, and the fallback
src/views/stage3d.ts      shared 3D setup, lighting, budget and fallback
src/views/street3d.ts     lamplit street
src/views/seaWall3d.ts    sea wall at night
src/copy.ts               every word shown or spoken
src/main.ts               session flow
recorder.html, src/recorder.ts   motion recorder for Gate A
.claude/agents/*.md       the six reviewers
scripts/install-skills.sh   copies the free skills
```

---

### Task 1: Setup, reviewers and motion recorder

**Files:**
- Create: project scaffold, `src/phone/motion.ts`, `recorder.html`, `src/recorder.ts`, `docs/gate-a.md`, `docs/reviews.md`, `.claude/agents/*.md`, `scripts/install-skills.sh`, `.github/workflows/deploy.yml`
- Test: `tests/motion.test.ts`

**Interfaces:**
- Produces:

```ts
export interface MotionSample { t: number; ax: number; ay: number; az: number } // ms; m/s² with gravity removed
export function toSample(e: Pick<DeviceMotionEvent,'acceleration'>, t: number): MotionSample | null
export function elevationFromBeta(betaDeg: number): number // 0 to 90
export type AccessResult = 'granted' | 'denied' | 'unsupported'
export function requestMotionAccess(): Promise<AccessResult> // call directly inside a tap handler
export function watchMotion(onSample: (s: MotionSample) => void, onElevation: (t: number, deg: number) => void): () => void
```

- [ ] **Step 1: Scaffold** a Vite vanilla-TypeScript project with Vitest (jsdom). Scripts: `dev`, `build`, `test` (`vitest run`). `recorder.html` is a second build entry.

- [ ] **Step 2: Install the skills.** Save this as `scripts/install-skills.sh` and run it. Expected: `Installed 11 skills in .claude/skills`.

```bash
#!/usr/bin/env bash
# Copies 11 free skills into this project, pinned to the versions that were reviewed.
set -euo pipefail
root="$(pwd)"; dest="$root/.claude/skills"; mkdir -p "$dest"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
get() { # repo commit source-folder skill...
  local repo=$1 commit=$2 base=$3; shift 3
  local dir="$tmp/$(basename "$repo")"
  [ -d "$dir" ] || { git clone -q "https://github.com/$repo" "$dir"; git -C "$dir" checkout -q "$commit"; }
  for s in "$@"; do rm -rf "${dest:?}/$s"; cp -R "$dir/$base/$s" "$dest/$s"
    [ -f "$dest/$s/LICENSE" ] || [ -f "$dest/$s/LICENSE.txt" ] || cp "$dir"/LICENSE* "$dest/$s/" 2>/dev/null || true
  done
}
get CloudAI-X/threejs-skills 9dd1234d3a3bbc23be6d0d46bce63c2962b940c6 skills threejs-fundamentals threejs-geometry threejs-materials \
  threejs-lighting threejs-textures threejs-shaders threejs-postprocessing threejs-performance
get gamedev-skills/awesome-gamedev-agent-skills 2edd54a2af7234030770e862b155057df79988be skills/web-engines web-game-playtest
get gamedev-skills/awesome-gamedev-agent-skills 2edd54a2af7234030770e862b155057df79988be skills/disciplines game-feel
get anthropics/skills 719bc4d770751e89b8937629f83a2f87bcdef070 skills frontend-design
echo "Installed $(ls "$dest" | wc -l | tr -d ' ') skills in .claude/skills"
```

- [ ] **Step 3: Create the six reviewers** in `.claude/agents/<name>.md`. All share this shape:

```markdown
---
name: code-reviewer
description: Read-only reviewer for Manila Time Raiders. Use at the review points in the plan.
tools: Read, Grep, Glob, Bash, Skill
model: sonnet
---
You review work you did not build. Never edit, commit or install anything.
Read the design and the plan first, then only what you were given.
[The reviewer's own instructions, below]
Reply PASS or FIX. Then list at most 7 findings, worst first. For each give:
severity (blocker, important or minor), file or screenshot, what goes wrong
for a player, and the smallest fix. Report only what you can show. If you
could not check something, say so. Do not praise or pad.
```

| Reviewer | `model` | Own instructions |
| --- | --- | --- |
| `code-reviewer` | `sonnet` | Run the tests. Check the rules against the spec's exact numbers and every line of Review Focus. Look for tests that would pass even if the feature were broken, timing based on frames, and motion data kept or sent anywhere. |
| `phone-tester` | `haiku` | Use the web-game-playtest skill. Play one full session at 390 × 844 and 360 × 740 with made-up motion, including a loss, a pause and Go again. Report overlaps, unreadable text, errors and requests to other sites. For 3D, report draw calls and triangles. Never claim to have tested a real phone. |
| `game-designer` | `sonnet` | Act as a game designer for ages 9 to 13. From the flow and screenshots: is the goal clear in 30 seconds, is anyone waiting over 30 seconds with nothing to do, does a loss lead to a better second try, and what would make a crew play again? Do not suggest new features. |
| `child-learning-safety` | `sonnet` | Act as a children's educator and safety reviewer. Can a child win by luck without using the idea? Would any quiz question work just as well? Is each sentence easy for a 9-year-old? Does anything encourage running, throwing or unsafe spaces? Is any personal data asked for or stored? |
| `art-director` | `opus` | Judge screenshots only. In half a second, what does the eye see first, and is it the lamp or target? Check depth, warm and cool contrast, material quality, and whether both scenes feel like one world. Name anything that looks like default 3D. Compare against the Visual brief. |
| `history-language` | `sonnet` | Add `WebSearch, WebFetch` to `tools`. Check every history line in `src/copy.ts` against at least two reliable sources and list the links. Mark each line confirmed, wrong or unproven. Check Filipino phrases for meaning and natural tone, and mark all of them for a fluent speaker to confirm. |

- [ ] **Step 4: Write the failing tests**

```ts
test('empty readings are rejected', () => {
  expect(toSample({ acceleration: { x: null, y: null, z: null } }, 5)).toBeNull()
  expect(toSample({ acceleration: null }, 5)).toBeNull()
})
test('elevation stays correct past vertical', () => {
  expect(elevationFromBeta(30)).toBeCloseTo(30)
  expect(elevationFromBeta(100)).toBeCloseTo(80)
  expect(elevationFromBeta(-10)).toBe(0)
})
test('access is denied if either permission is refused', async () => {
  stubPermissions({ motion: 'granted', orientation: 'denied' })
  expect(await requestMotionAccess()).toBe('denied')
})
test('phones without a permission prompt count as granted', async () => {
  stubPermissions(null)
  expect(await requestMotionAccess()).toBe('granted')
})
```

`stubPermissions` is a test helper that adds or removes `requestPermission` on `DeviceMotionEvent` and `DeviceOrientationEvent`.

- [ ] **Step 5: Run** `npm test`. Expected: FAIL, functions not defined.
- [ ] **Step 6: Implement `motion.ts`.** Elevation is `asin(sin(beta))` in degrees, limited to 0 to 90. Start both permission requests in the same tap, before any `await`. Return `unsupported` when `DeviceMotionEvent` is missing.
- [ ] **Step 7: Run** `npm test`. Expected: PASS.
- [ ] **Step 8: Build the recorder page.** A dropdown (`smooth walk`, `fast smooth walk`, `stop-start walk`, `standing`), Start and Stop buttons, live raw readings, and a button that saves all recordings as one JSON file: `{ label, samples: MotionSample[] }[]`.
- [ ] **Step 9: Deploy** to an https address with GitHub Pages. Before switching it on, tell the owner whether the repo must be public on their plan and wait for a yes.
- [ ] **Step 10: Commit** `feat: scaffold and motion recorder`

**Gate A (a person does this, about 15 minutes):** Hold the phone flat in both hands on a real path. Record 10 walks of each walking type and save the file to `tests/fixtures/walks.json`. Task 3 checks it. If smooth and stop-start walks cannot be told apart, stop and revisit Mission 1's design. Do not keep adjusting numbers.

---

### Task 2: Cannon math

**Files:** Create `src/core/cannon.ts`, `src/core/rng.ts`. Test `tests/cannon.test.ts`.

**Interfaces:**
- Produces:

```ts
export const MAX_RANGE = 400, HIT_TOLERANCE = 20, OBSTACLE_HEIGHT = 100 // meters
export type Obstacle = { kind: 'wall' | 'arch' } // stands halfway to the target
export function makeRng(seed: number): () => number // 0 up to 1
export function landingDistance(angleDeg: number): number
export function heightAt(angleDeg: number, x: number): number
export interface Shot { angle: number; landed: number; hit: boolean; blocked: boolean; missBy: number } // missBy > 0 is long
export function fire(angleDeg: number, target: number, obstacle?: Obstacle): Shot // rounds to whole degrees
export function makeTargets(rng: () => number): [number, number, number]
export function obstacleFor(previousHitAngle: number): Obstacle
```

- [ ] **Step 1: Write the failing tests**

```ts
test.each([[15,200],[75,200],[30,346],[60,346],[45,400]])('%i° lands at %i m', (a, d) =>
  expect(Math.round(landingDistance(a))).toBe(d))
test('the wall blocks the low shot and lets the high one through', () => {
  expect(fire(30, 346, { kind: 'wall' })).toMatchObject({ hit: false, blocked: true })
  expect(fire(60, 346, { kind: 'wall' })).toMatchObject({ hit: true, blocked: false })
})
test('the arch does the opposite', () => {
  expect(fire(60, 346, { kind: 'arch' }).blocked).toBe(true)
  expect(fire(30, 346, { kind: 'arch' }).hit).toBe(true)
})
test('level 2 always blocks the way they won before', () => {
  expect(obstacleFor(30).kind).toBe('wall')
  expect(obstacleFor(60).kind).toBe('arch')
})
test('every target can be hit both ways', () => {
  for (let d = 200; d <= 346; d++) for (const kind of ['wall', 'arch'] as const) {
    const wins = range(0, 90).filter(a => fire(a, d, { kind }).hit)
    expect(wins.length).toBeGreaterThanOrEqual(3)
    expect(wins.every(a => (kind === 'wall' ? a > 45 : a < 45))).toBe(true)
  }
})
test('targets come from three separate distance bands', () => {
  const [a, b, c] = makeTargets(makeRng(1))
  expect(a).toBeGreaterThanOrEqual(200); expect(a).toBeLessThanOrEqual(240)
  expect(b).toBeGreaterThanOrEqual(255); expect(b).toBeLessThanOrEqual(300)
  expect(c).toBeGreaterThanOrEqual(315); expect(c).toBeLessThanOrEqual(346)
})
```

- [ ] **Step 2: Run** `npm test`. Expected: FAIL.
- [ ] **Step 3: Implement.** `landingDistance = 400·sin(2θ)`. `heightAt = x·tan θ − x² / (800·cos² θ)`. A wall blocks when the height at half the target distance is at or below 100. An arch blocks when it is at or above 100. A blocked shot has `landed` equal to the obstacle's position. Targets are whole meters.
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: cannon math`

---

### Task 3: Lamp rules (starts only after Gate A)

**Files:** Create `src/core/lamp.ts`. Test `tests/lamp.test.ts`.

**Interfaces:**
- Consumes: `MotionSample`, `makeRng`
- Produces:

```ts
export interface JoltTuning { tauMs: number; threshold: number; rearm: number; gapMs: number; verticalWeight: number }
export const DEFAULT_TUNING: JoltTuning // 150, 1.5, 1.0, 400, 0.3
export function createJoltMeter(t?: JoltTuning): { push(s: MotionSample): { level: number; jolt: boolean }; reset(): void }
export type SneakLevel = 1 | 2 | 3
export interface LampState { oil: number; startOil: number; msLeft: number; carried: number; players: number
  guard: 'quiet' | 'warning' | 'freeze'; status: 'playing' | 'paused' | 'won' | 'lost'; jolts: number; caught: number }
export function createLampRound(o: { players: number; level: SneakLevel; rng: () => number }): {
  state(): LampState; tick(ms: number): void; motion(r: { level: number; jolt: boolean }): void
  handOver(): boolean; pause(): void; resume(): void }
```

**Rules**

| Rule | Level 1 | Level 2 | Level 3 |
| --- | --- | --- | --- |
| Starting oil | 100 | 100 | 60 |
| Time per player | 20 s | 20 s | 14 s |
| Guards | No | Yes | Yes |

- A jolt costs 15 oil. Moving during a freeze (level 0.8 or more) costs 15 oil, once per freeze.
- A guard calls every 5 to 9 seconds: 1 second of `warning`, then 2 seconds of `freeze`. Stopping suddenly during `warning` costs nothing.
- `handOver()` returns false in the first 3 seconds of a carry. After a handover, jolts are ignored for 2 seconds and no guard calls for 3 seconds.
- The round is won when `carried === players` and oil is above 0. It is lost when oil or time reaches 0.

- [ ] **Step 1: Write the failing tests**

```ts
// feed(fn, seconds, hz) pushes made-up motion through a new meter and returns the jolt count
const bounce = (t: number) => 3 * Math.sin(4 * Math.PI * t)
const smooth = (t: number) => [0.6 * Math.sin(2 * Math.PI * t), 0.8 * Math.sin(4 * Math.PI * t), bounce(t)]
const stopStart = (t: number) => { const p = t % 2
  return [0, p < 0.5 ? 2.4 : p >= 1 && p < 1.5 ? -2.4 : 0, bounce(t)] }

test.each([30, 60, 100])('same result at %i readings a second', hz => {
  expect(feed(smooth, 10, hz)).toBe(0)
  expect(feed(stopStart, 10, hz)).toBe(10)
})
test('one bump never ends a round', () => {
  const r = round({ players: 2, level: 3 }); r.motion({ level: 9, jolt: true })
  expect(r.state()).toMatchObject({ oil: 45, status: 'playing' })
})
test('stopping for the guard is free, moving in the freeze costs 15 once', () => {
  const r = roundInGuard('warning'); r.motion({ level: 3, jolt: true }); expect(r.state().oil).toBe(100)
  r.tick(1000); r.motion({ level: 0.9, jolt: false }); r.motion({ level: 0.9, jolt: false })
  expect(r.state()).toMatchObject({ guard: 'freeze', oil: 85, caught: 1 })
})
test('a handover is refused in the first 3 seconds', () => {
  const r = round({ players: 2, level: 1 }); r.tick(2999); expect(r.handOver()).toBe(false)
  r.tick(1); expect(r.handOver()).toBe(true); expect(r.state().carried).toBe(1)
})
test('the crew wins when everyone has carried the lamp', () => {
  const r = round({ players: 2, level: 1 })
  r.tick(3000); r.handOver(); r.tick(3000); r.handOver()
  expect(r.state().status).toBe('won')
})
test('time runs out', () => {
  const r = round({ players: 2, level: 1 }); r.tick(40000); expect(r.state().status).toBe('lost') })
test('pausing keeps oil and time', () => {
  const r = round({ players: 2, level: 1 }); r.tick(1000); r.pause(); r.tick(60000)
  expect(r.state()).toMatchObject({ status: 'paused', msLeft: 39000, oil: 100 })
})
test('real walks from Gate A', () => {
  const smoothWalks = walks('smooth walk', 'fast smooth walk'), jerky = walks('stop-start walk')
  expect(share(smoothWalks, w => joltsIn(w) > 0)).toBeLessThanOrEqual(0.1)
  expect(share(jerky, w => joltsIn(w) > 0)).toBeGreaterThanOrEqual(0.8)
})
```

- [ ] **Step 2: Run** `npm test`. Expected: FAIL.
- [ ] **Step 3: Implement the jolt meter.** Smooth each axis by itself with `k = 1 − exp(−dt / tauMs)`, starting from 0. Then `level = hypot(x, y, verticalWeight · z)`. Record a jolt when the level reaches `threshold`, the meter is armed and `gapMs` has passed. Re-arm once the level falls below `rearm`. The low vertical weight ignores normal footsteps, because x and y are the horizontal directions when the phone is flat.
- [ ] **Step 4: Implement the round** from the rules above.
- [ ] **Step 5: Run** `npm test`. Expected: PASS. If only the real-walk test fails, adjust `DEFAULT_TUNING` and nothing else; the made-up-motion tests must still pass. If no values pass, stop and report back.
- [ ] **Step 6: Commit** `feat: lamp rules tuned on real walks`

---

### Task 4: Session, scores and map

**Files:** Create `src/core/session.ts`, `src/core/scores.ts`. Test `tests/session.test.ts`.

**Interfaces:**
- Produces:

```ts
export interface CannonResult { targets: { distance: number; shots: number; hitAngle: number }[] }
export interface SneakResult { rounds: { plan: 'none' | 'fast-smooth' | 'stop-start'; oilLeft: number; jolts: number; won: boolean }[] }
export interface SessionRecord { level: 1 | 2 | 3; players: number; sneak: SneakResult; cannon: CannonResult; at: string }
export interface Store { load(): SessionRecord[]; add(r: SessionRecord): void; clear(): void }
export function createStore(storage: Storage | null): Store // falls back to memory
export function nextLevel(history: SessionRecord[]): 1 | 2 | 3
export function mapPieces(history: SessionRecord[]): number // 0 to 6
export function shotsPerTarget(r: SessionRecord): number
```

- [ ] **Step 1: Write the failing tests**

```ts
test('levels go 1, 2, 3, then stay at 3', () => {
  expect([0, 1, 2, 5].map(n => nextLevel(sessions(n)))).toEqual([1, 2, 3, 3]) })
test('each session restores one of six map pieces', () => {
  expect([0, 1, 6, 9].map(n => mapPieces(sessions(n)))).toEqual([0, 1, 6, 6]) })
test('shots per target is an average', () => {
  expect(shotsPerTarget(sessionWithShots(4, 3, 2))).toBe(3) })
test('blocked or damaged storage never crashes the game', () => {
  const s = createStore(throwingStorage()); s.add(sessions(1)[0]); expect(s.load()).toHaveLength(1)
  expect(createStore(storageHolding('not json')).load()).toEqual([]) })
```

- [ ] **Step 2: Run** `npm test`. Expected: FAIL.
- [ ] **Step 3: Implement.** Storage key is `mtr.v1`.
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: session progress and local scores`

---

### Task 5: Phone services

**Files:** Modify `src/phone/motion.ts`. Create `src/phone/services.ts`, `src/copy.ts`, `src/ui/screens.ts` (help screens only). Test `tests/services.test.ts`.

**Interfaces:**
- Consumes: `requestMotionAccess`, `watchMotion`
- Produces:

```ts
export function waitForSensor(timeoutMs?: number): Promise<boolean> // default 2000
export function calibrate(onProgress: (p: number) => void): Promise<{ offsetDeg: number }>
export function createAngleBuffer(offsetDeg: number): { push(t: number, deg: number): void; current(): number; at(t: number): number }
export function keepAwake(): Promise<() => void>
export function onInterrupt(cb: () => void): () => void
export const sound: { unlock(): void; horn(): void; win(): void; splash(): void; say(text: string, lang: 'en' | 'fil'): void }
export function showHelp(kind: 'denied' | 'unsupported'): void
```

- [ ] **Step 1: Write the failing tests**

```ts
test('no readings within 2 seconds means no sensor', async () => {
  const p = waitForSensor(); vi.advanceTimersByTime(2000); expect(await p).toBe(false) })
test('moving restarts the 3-second hold', async () => { /* still 2 s, move, still 3 s */
  expect(await calibrationTime([still(2000), shake(200), still(3000)])).toBe(5200) })
test('the grip offset is limited to 10 degrees', async () => {
  expect((await calibrateAt(25)).offsetDeg).toBe(10) })
test('firing uses the angle just before the tap shook the phone', () => {
  const b = createAngleBuffer(0); for (let t = 0; t <= 1000; t += 16) b.push(t, 30)
  b.push(1016, 48); expect(b.at(1016 - 150)).toBeCloseTo(30) })
test('hiding the page interrupts the round', () => {
  const cb = vi.fn(); onInterrupt(cb); hidePage(); expect(cb).toHaveBeenCalledOnce() })
test('denied help names the way out', () => {
  showHelp('denied'); expect(document.body.textContent).toContain('Open in Safari or Chrome') })
test('unsupported help is plain', () => {
  showHelp('unsupported'); expect(document.body.textContent).toContain('This game needs a phone with motion sensors') })
```

- [ ] **Step 2: Run** `npm test`. Expected: FAIL.
- [ ] **Step 3: Implement.** "Moving" during calibration means any acceleration above 0.8 m/s². The angle is smoothed with a 200 ms time constant. `keepAwake` uses the Wake Lock API, asks again when the page returns and does nothing if unsupported. Sounds are generated with Web Audio. `horn()` always plays with `Hinto!`; speech is added only if the phone has a Filipino voice.
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Commit** `feat: calibration, pause, sound and help screens`
- [ ] **Step 6: Review 1.** Run `code-reviewer` on Tasks 1 to 5.

---

### Task 6: Sneak Past the Guards

**Files:** Create `src/missions/sneak.ts`, `src/ui/holdButton.ts`, `src/views/types.ts`, `src/views/simple2d.ts`. Modify `src/copy.ts`. Test `tests/sneak.test.ts`.

**Interfaces:**
- Consumes: Tasks 3 and 5
- Produces:

```ts
export function holdButton(label: string, onHeld: () => void, holdMs?: number): HTMLButtonElement // default 600
export interface SneakView {
  draw(s: { oil01: number; joltLevel: number; guard: LampState['guard']; status: LampState['status'] }, dtMs: number): void
  effect(kind: 'jolt' | 'caught' | 'handover' | 'won' | 'lost'): void
  dispose(): void
}
export function createSimpleSneakView(root: HTMLElement): SneakView
export function runSneak(root: HTMLElement, o: { players: number; level: SneakLevel; rng: () => number
  makeView?: (root: HTMLElement) => SneakView }): Promise<SneakResult> // default is the simple view
```

**Flow:** calibrate, carry, "I have the lamp" (held by the receiver), repeat for every player, then the result. Level 1 has two rounds. Before round two the crew picks `Fast but smooth` or `Slow with stops and starts`, and the result shows both oil levels side by side. Levels 2 and 3 have one round.

**Exact copy after a win:** `The lamp doesn't mind speed. It minds sudden changes in speed.`
After a loss, show `The lamp went out. Try again!` and no explanation.

- [ ] **Step 1: Write the failing tests**

```ts
test('a resting thumb does nothing', () => {
  const cb = vi.fn(), b = holdButton('I have the lamp', cb)
  press(b, 599); expect(cb).not.toHaveBeenCalled(); press(b, 600); expect(cb).toHaveBeenCalledOnce() })
test('an interruption recalibrates and keeps the oil', async () => {
  const g = await startSneak({ players: 2, level: 1 }); g.jolt(); g.hidePage(); g.showPage(); await g.finishCalibration()
  expect(g.oilShown()).toBe(85) })
test('level 1 compares two rounds', async () => {
  const r = await playSneak({ players: 2, level: 1, plan: 'stop-start' })
  expect(r.rounds.map(x => x.plan)).toEqual(['none', 'stop-start']) })
test('the idea appears only after a win', async () => {
  expect(await textAfter('lost')).not.toContain('sudden changes'); expect(await textAfter('won')).toContain('sudden changes') })
```

- [ ] **Step 2: Run** `npm test`. Expected: FAIL.
- [ ] **Step 3: Implement.** Text and buttons are normal page elements above the view, so every view shares them. In the simple view, the whole screen is the lamp: the oil level drops, the flame flickers with the jolt level, and a jolt splashes. A freeze turns the screen red with `Hinto!`, readable from 2 meters. Turn off scrolling, zoom and text selection. Vibrate on a jolt where supported.
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Play it on a real phone** and confirm a careful walk loses no oil.
- [ ] **Step 6: Commit** `feat: Sneak Past the Guards`

---

### Task 7: Fort Cannon

**Files:** Create `src/missions/fortCannon.ts`. Modify `src/views/types.ts`, `src/views/simple2d.ts`, `src/copy.ts`. Test `tests/fortCannon.test.ts`.

**Interfaces:**
- Consumes: Tasks 2, 4 and 5, and `holdButton`
- Produces:

```ts
export interface CannonView {
  setTarget(distance: number, obstacle?: Obstacle): void
  draw(s: { angle: number; showAngle: boolean }, dtMs: number): void
  playShot(shot: Shot): Promise<void> // about 2 seconds
  dispose(): void
}
export function createSimpleCannonView(root: HTMLElement): CannonView
export function runFortCannon(root: HTMLElement, o: { players: number; level: 1 | 2 | 3; rng: () => number; previous?: CannonResult
  makeView?: (root: HTMLElement) => CannonView }): Promise<CannonResult>
```

**Flow for each shot:** show the distance and `Call your angle!` for 3 seconds, tilt, tap to fire, watch the path, then the reload walk. The next player holds `At the cannon` for 600 ms; the button works 4 seconds after the shot. The gunner changes after every shot. The mission ends when three targets are hit.

- Level 1: new targets from `makeTargets`.
- Level 2: the same distances as `previous`, each with `obstacleFor(previous hitAngle)`. If `previous` is missing, use new targets with walls.
- Level 3: new targets with the angle number hidden.
- After 6 misses on one target, show a hint: `Too short? Try closer to 45°. Too long? Move away from it.` For a wall, use `Try a steeper shot.` For an arch, use `Try a lower shot.` On level 3, the first hint is `Too short? Try closer to halfway up.` so the number stays hidden.

**Exact copy after a win:** `A low shot and a high shot can land in the same place.`
Below it, in smaller text: `Real cannonballs lose distance to the air, and steep shots were a job for mortars.`

- [ ] **Step 1: Write the failing tests**

```ts
test('the gunner changes after every shot', async () => {
  expect(await gunnersFor({ players: 3, shots: 4 })).toEqual([1, 2, 3, 1]) })
test('reload cannot be skipped', async () => {
  const g = await startCannon(); await g.fire(20); g.advance(3999); expect(g.reloadEnabled()).toBe(false)
  g.advance(1); expect(g.reloadEnabled()).toBe(true) })
test('level 2 blocks the angle they used before', async () => {
  const g = await startCannon({ level: 2, previous: hits([[346, 30], [260, 70], [220, 17]]) })
  expect(g.obstacles()).toEqual(['wall', 'arch', 'wall']) })
test('level 3 hides the angle', async () => {
  const g = await startCannon({ level: 3 }); g.tilt(33); expect(g.text()).not.toMatch(/33|°/) })
test('a miss says which way', async () => {
  const g = await startCannon({ target: 346 }); await g.fire(15); expect(g.text()).toContain('146 m short') })
test('a hint comes after 6 misses', async () => {
  const g = await startCannon({ target: 346 }); await g.miss(6); expect(g.text()).toContain('Try closer to 45°') })
```

- [ ] **Step 2: Run** `npm test`. Expected: FAIL.
- [ ] **Step 3: Implement.** Fire with `angleBuffer.at(tapTime − 150)`. Animate each shot in about 2 seconds, whatever the real flight time. Keep earlier shot paths on screen, faded and labeled with their angle except on level 3. Hide the target's obstacle until its turn.
- [ ] **Step 4: Run** `npm test`. Expected: PASS.
- [ ] **Step 5: Play it on a real phone** and confirm the angle can be held steady to within about 2 degrees.
- [ ] **Step 6: Commit** `feat: Fort Cannon`

---

### Task 8: Full session flow

**Files:** Modify `src/main.ts`, `src/ui/screens.ts`, `src/copy.ts`. Test `tests/flow.test.ts`, `e2e/smoke.spec.ts`.

**Interfaces:** Consumes everything above. Produces the finished flow.

**Flow:** crew size (2 to 6), safety check, motion access, 15-second story (skippable), Sneak, Fort Cannon, map piece, `Go again`. `Go again` keeps the crew and uses a new seed and `nextLevel`.

**Safety check, each ticked before starting:** `The floor is clear.` `We are indoors, away from stairs.` `We will walk, not run.` `Both hands on the phone.` Also show `Turn silent mode off and the volume up.`

**Playtest page at `#playtest`:** a table of sessions with level, jolts, oil left and shots per target, plus `Clear all`. It is not linked from the game.

- [ ] **Step 1: Write the failing tests**

```ts
test('the game cannot start until all four safety boxes are ticked', () => {
  tick(3); expect(startButton().disabled).toBe(true); tick(1); expect(startButton().disabled).toBe(false) })
test('refused motion access leads to help', async () => {
  stubPermissions({ motion: 'denied', orientation: 'denied' }); await tapStart()
  expect(document.body.textContent).toContain('Open in Safari or Chrome') })
test('go again moves up a level and keeps the crew', async () => {
  await finishSession({ players: 4 }); tapGoAgain(); expect(currentSetup()).toMatchObject({ players: 4, level: 2 }) })
```

- [ ] **Step 2: Run** `npm test`. Expected: FAIL.
- [ ] **Step 3: Implement** the flow.
- [ ] **Step 4: Write the smoke test.** Playwright, at 390 × 844, sends made-up motion events through one full session, reaches the map screen and finds no console errors and no network requests to other sites.
- [ ] **Step 5: Run** `npm test && npx playwright test`. Expected: PASS.
- [ ] **Step 6: Commit** `feat: full session flow`
- [ ] **Step 7: Review 2.** Run `code-reviewer`, `phone-tester`, `game-designer` and `child-learning-safety` side by side on Tasks 6 to 8.
- [ ] **Step 8: Deploy and stop at Gate B.** Give the owner the link and this checklist:
  - A full session works on a real phone, and a phone call pauses the round
  - A careful walk loses no oil on at least 9 of 10 tries
  - The angle can be held steady to within about 2 degrees
  - Advised: 2 or 3 kids try it once. Do they ask for another turn?

---

### Task 9: 3D street scene (starts only after Gate B)

**Files:** Create `src/views/stage3d.ts`, `src/views/street3d.ts`. Modify `src/main.ts`. Test `tests/stage3d.test.ts`.

**Interfaces:**
- Consumes: `SneakView`
- Produces:

```ts
export interface Stage { scene: THREE.Scene; camera: THREE.PerspectiveCamera; render(dtMs: number): void
  stats(): { drawCalls: number; triangles: number }; dispose(): void }
export function createStage(root: HTMLElement): Stage // renderer, moonlight, bloom, color grade
export const materials: { stone(): THREE.Material; wood(): THREE.Material; tile(): THREE.Material; capiz(): THREE.Material }
export function createSpeedGuard(onTooSlow: () => void): { frame(dtMs: number): void }
export function createStreetView(root: HTMLElement): SneakView
export function pickView<T>(make3d: () => Promise<T>, make2d: () => T): Promise<T>
```

**Scene:** The oil lamp stands large at the center of a tiny stone street. Tiled houses with capiz windows curve around it. Looking down at the phone should feel like looking into a model box. The flame leans with movement, oil visibly sloshes and drops, and shadows shift as the flame moves. On `Hinto!`, the windows go dark and one guard's lantern sweeps the street.

- [ ] **Step 1: Write the failing tests**

```ts
test('three slow seconds switch to the simple view, once', () => {
  const cb = vi.fn(), g = createSpeedGuard(cb)
  for (let i = 0; i < 200; i++) g.frame(30)
  expect(cb).toHaveBeenCalledOnce() })
test('one slow moment does not', () => {
  const cb = vi.fn(), g = createSpeedGuard(cb)
  g.frame(400); for (let i = 0; i < 300; i++) g.frame(16)
  expect(cb).not.toHaveBeenCalled() })
test('a phone that cannot start 3D gets the simple view', async () => {
  expect(await pickView(() => Promise.reject(new Error('no WebGL')), () => 'simple')).toBe('simple') })
test('switching views mid-round keeps oil and time', async () => {
  const g = await startSneak({ players: 2, level: 1 }); g.jolt(); const before = g.state()
  g.switchToSimple(); expect(g.state()).toEqual(before) })
```

- [ ] **Step 2: Run** `npm test`. Expected: FAIL.
- [ ] **Step 3: Implement the stage and the speed guard.** The guard fires once when frames average over 24 ms for 3 seconds. A lost graphics context also switches to the simple view. Load Three.js only when a 3D view is needed. Use `PCFShadowMap`; r188 has dropped the older soft setting.
- [ ] **Step 4: Build the scene in plain gray first.** Take a screenshot and fix the framing before adding any materials.
- [ ] **Step 5: Add light, then materials, then effects,** in that order, following the Visual brief. Take a screenshot after each stage.
- [ ] **Step 6: Run** `npm test && npx playwright test`. Expected: PASS. Check `stats()` against the budget.
- [ ] **Step 7: Commit** `feat: 3D street`
- [ ] **Step 8: Review 3.** Run `art-director` and `phone-tester` on screenshots of a full lamp, low oil, a spill, `Hinto!` and a win.

---

### Task 10: 3D sea wall scene

**Files:** Create `src/views/seaWall3d.ts`. Modify `src/main.ts`. Test `tests/seaWall.test.ts`.

**Interfaces:**
- Consumes: `createStage`, `materials`, `pickView`, `CannonView`, `heightAt`
- Produces: `createSeaWallView(root: HTMLElement): CannonView`, `shotPoints(shot: Shot, count: number): { x: number; y: number }[]`

**Scene:** A side view from a stone sea wall across dark, moving water. A lantern marks each floating barrel, with a long warm reflection beneath it. The cannon tilts with the phone. Firing gives a flash, drifting smoke and a splash. It uses the same materials and color grade as the street.

- [ ] **Step 1: Write the failing tests**

```ts
test('the 3D shot follows the real math', () => {
  const p = shotPoints(fire(30, 346), 11)
  expect(p[0]).toEqual({ x: 0, y: 0 }); expect(p[10].y).toBeCloseTo(0, 0)
  expect(p[5].y).toBeCloseTo(heightAt(30, p[5].x), 5) })
test('a blocked shot stops at the obstacle', () => {
  expect(shotPoints(fire(30, 346, { kind: 'wall' }), 11)[10].x).toBeCloseTo(173) })
```

- [ ] **Step 2: Run** `npm test`. Expected: FAIL.
- [ ] **Step 3: Implement,** gray shapes first, then light, materials and effects.
- [ ] **Step 4: Run** `npm test && npx playwright test`. Expected: PASS, within the 3D budget.
- [ ] **Step 5: Commit** `feat: 3D sea wall`
- [ ] **Step 6: Repeat Review 3** on aiming, a miss, a hit, a wall and an arch. Include one street screenshot so `art-director` can check that the scenes match.

---

### Task 11: Game feel and release build

**Files:** Modify the views, screens and `src/copy.ts`; `src/core` stays unchanged. Create `docs/gate-c.md`.

- [ ] **Step 1: Improve the five moments that matter** with the `game-feel` skill: a spill, a `Hinto!` freeze, a cannon shot, a hit, and a map piece returning. Each gets motion and sound together, within 100 ms of the action. Reduce flashes and shaking when the phone's reduced-motion setting is on. Nothing flashes more than 3 times a second.
- [ ] **Step 2: Restyle the menus and results** with the `frontend-design` skill, using capiz-window patterns and no more than 6 colors. Text contrast is at least 4.5:1.
- [ ] **Step 3: Run** `npm test && npx playwright test && npm run build`. Expected: PASS.
- [ ] **Step 4: Commit** `feat: game feel and menus`
- [ ] **Step 5: Review 4.** Run `phone-tester`, `child-learning-safety` and `history-language`. Fix what they find, then run `code-reviewer` on Opus across the whole project.
- [ ] **Step 6: Deploy, write `docs/gate-c.md` and stop.** Commit `feat: playtest build`.

**Gate C (a person does this before the full playtest):**

- [ ] A full session works on one iPhone and one Android phone, and stays smooth
- [ ] The phone does not get uncomfortably hot after 10 minutes
- [ ] A new player understands each mission within 30 seconds
- [ ] `docs/reviews.md` has no open blocker or important finding
- [ ] A person who knows them has checked the history lines and the Filipino wording

Then run the playtest in the spec, and repeat it a week later.

## Out of scope

Camera play, a walkable 3D Manila, solo mode, online play, accounts, more missions, a full Filipino version. Add these only after the playtest passes.
