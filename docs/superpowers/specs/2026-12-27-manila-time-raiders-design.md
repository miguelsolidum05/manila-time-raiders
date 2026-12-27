# Manila Time Raiders: first two missions

Dec 27, 2026

## The game in brief

Manila Time Raiders is an after-class game that gets friends aged 9 to 13 off the couch and learning without noticing it. Two to six players share one phone and move through old Manila on short missions.

The phone is a prop, like a baton in a relay: players carry it, aim it and pass it on. History gives the game its world. Math and science are the tools that beat each mission.

The first build has two missions. It starts with simple graphics, then adds two small 3D scenes once the missions work. It exists to answer one question: **do kids ask to play again without being told?**

## What it must and must not be

The game competes with the mobile games kids already play, so fun comes first and learning is built into how you win.

**It must**

- Be understood within 30 seconds, without reading a manual
- Keep every player moving or deciding, with nobody knocked out
- Make the skill itself the way to win: guess, try, see, improve
- Explain the idea only after the win, in one sentence

**It is not**

- A classroom tool, a quiz or a set of lessons
- A camera game, or one that needs exact body tracking
- A full 3D world yet

**It has failed if** kids play once out of politeness, if they stare at the screen instead of each other, or if any random quiz question could replace the math or science.

## How a session plays

A session takes about 10 minutes and needs one phone and a clear indoor path about 5 meters long.

1. **Gather the crew.** Choose 2 to 6 players. No names or accounts.
2. **Clear the path.** The phone shows a short safety check, and a player confirms it.
3. **Hear the mission.** A guide sets the scene in 15 seconds, in English with natural Filipino phrases.
4. **Play Sneak Past the Guards.** Carry the lamp across without spilling its oil.
5. **Play Fort Cannon.** Hit floating targets by finding the right angle.
6. **See the result.** The crew restores one piece of a simple Manila map and sees its best score.
7. **Go again.** One tap starts a new round with different guards and targets.

## Mission 1: Sneak Past the Guards

Players learn that *sudden changes* in movement give them away, not speed. That is acceleration, felt in the hands.

**Story:** It is night in Intramuros. The crew must carry an oil lamp past the guards and hand it over safely.

**How it plays**

1. The carrier holds the phone flat in both hands. The screen becomes a lamp full of oil.
2. The carrier walks to a teammate at the far end and hands over the phone. That teammate brings it back.
3. Jerky movement spills oil. A full lamp empties after several hard jolts, so one bump never ends the round.
4. At random moments a guard calls “Hinto!” (stop). Everyone freezes, including those without the phone.
5. The crew wins if oil is left when every player has carried the lamp, before time runs out.

**The learning moment:** After round one, the crew picks a plan: *fast but smooth*, or *slow with stops and starts*. They test it in round two and compare the oil left.

**After the win:** “The lamp doesn’t mind speed. It minds sudden changes in speed.”

| Level | What changes |
| --- | --- |
| 1 | Generous oil, no guards |
| 2 | Guards call “Hinto!” |
| 3 | Less oil and a shorter time limit |

**Known limit:** The phone can sense jolts but cannot reliably measure how far someone walked. The handover to a teammate proves the crossing, so friends keep each other honest.

## Mission 2: Fort Cannon

Players learn how angle controls distance, and that two different angles can hit the same spot.

**Story:** The fort’s crew is in training. Floating barrels mark the targets on the water. No people or ships are fired on.

**How it plays**

1. The gunner holds the phone like a cannon barrel and tilts it. The screen shows the angle in degrees.
2. The crew sees the target distance and calls out a guess. The gunner taps to fire.
3. The shot’s path stays on screen, with how far it landed short or long.
4. **Reload:** The gunner carries the phone to the next player, waiting 4 meters away. That player brings it back to the firing spot and becomes the gunner.
5. The crew clears three targets in as few shots as possible.

The reload walk keeps the whole crew moving. It also gives each shot a cost, so thinking beats random firing.

**The learning moment:** The crew sees its past shots and uses them to choose the next angle. Level 2 blocks the shot they used before, with a wall for low shots or an arch for high ones, so they must find the *other* angle that works.

**After the win:** “A low shot and a high shot can land in the same place.”

| Level | What changes | What players discover |
| --- | --- | --- |
| 1 | Three targets at different distances | Raising the angle sends the shot farther, up to 45° |
| 2 | A wall or arch blocks the path used before | A second angle reaches the same target |
| 3 | The angle number is hidden | Players judge the angle by eye |

With a fixed firing speed, flat ground and no air drag, the shot follows this rule:

```latex
R = R_{\max}\,\sin(2\theta)
```

The game sets the farthest shot at 400 meters. These values give the builder a check:

| Angle | Lands at |
| --- | --- |
| 15° or 75° | 200 m |
| 30° or 60° | 346 m |
| 45° | 400 m |

**Known limit:** This is a simplified cannon. Real shots lose distance to air drag, and steep angles were the job of mortars, not ordinary cannons. The guide can say so in one line.

## Approaches considered

One shared phone is the chosen approach because it keeps friends together and needs only simple motion sensing.

| Approach | Strength | Weakness | Decision |
| --- | --- | --- | --- |
| One shared phone as a prop | Social, cheap, no camera | Players wait for turns, so rounds must be short | **Chosen** |
| Phone camera and a screen | Whole-body play | Earlier tests misread movements; needs space and setup | Later, if at all |
| One phone per player | No waiting | Every child needs a phone, and eyes return to screens | Rejected |

## Build notes and safety

The first version is a web game that opens from a link on iPhone or Android, with nothing to install.

**Build**

- Use the phone’s motion and tilt sensors only. On iPhone, a player must tap to allow motion access, and the page must be served over a secure (https) link.
- Start each mission with a 3-second hold to set the player’s natural grip as zero.
- Smooth the readings so normal footsteps don’t count as jolts. Set the exact limit by testing, not by guessing.
- Use large text, strong sound cues and vibration where the phone supports it. Players should be able to look up.
- Keep the art to two small scenes: a lamplit street and a sea wall at night. Build both in simple 2D first, then in 3D, and keep the 2D version for slower phones. Reuse the motion work from the pickleball app if it fits.
- Leave the full walkable Manila world out until the game passes its playtest.

**Safety and privacy**

- Walk, don’t run. Play indoors on a clear floor, never near stairs or roads.
- Use both hands for the lamp, and a wrist strap or grip case where possible.
- Nobody throws or swings the phone.
- No camera, microphone, accounts, ads or chat. Scores stay on the phone.

## Playtest and go or no-go

Test with 4 or 5 kids aged 9 to 13, with their parents’ permission, then again a week later. An adult stays within sight for safety but gives no help or encouragement.

| What we check | Pass mark |
| --- | --- |
| Fun | At least 3 kids ask to play again unprompted |
| Lasting fun | At least 3 choose it again a week later |
| Learning | The crew needs fewer shots per target in its last round than its first |
| Understanding | Most can explain, in their own words, how to get past the wall or arch |
| Fairness | No more than 1 in 10 smooth walks is wrongly marked as a jolt |
| Safety | No falls, collisions or dropped phones |

- **Fun and learning pass:** add the next missions, then the 3D Manila world.
- **Fun passes, learning fails:** keep the game and rework the learning moment.
- **Fun fails:** change the core game. Better graphics won’t fix it.
- **Fairness or safety fails:** fix it before any more testing.

A group this small shows direction, not proof. A pass earns a larger test with kids who don’t know the family.

## Choices to confirm

These are proposals that fill gaps in the brief. Changing any of them now is cheap.

- **Pass marks:** The playtest numbers are starting points, not industry standards.
- **Language:** English with Filipino phrases, matching the Manila world.
- **Era:** Both missions take place in Spanish-era Manila. A specific year and all history lines need checking before release.
- **Targets:** The cannon fires only at training barrels, to suit the age group.
- **Solo play:** Left out of the first test, because playing with friends is the point being tested.
