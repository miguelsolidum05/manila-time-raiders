# Review log

Minor findings and anything still open after a review. Blocker and important findings are fixed before moving on.

| Review | Reviewer | Severity | Finding | Status |
| --- | --- | --- | --- | --- |
| 1 | code-reviewer | minor | The same walk can cost a different number of jolts at 30 readings a second than at 60, because many real peaks sit close to the threshold. Which walks are marked at all did not change. | Open: compare oil on two phones at Gate B |
| 2 | code-reviewer | minor | A lost lamp round makes no sound or vibration, so a crew looking up keeps walking. | Fixed in Task 11 |
| 2 | code-reviewer | minor | The large Fire button sits where hands hold a phone and fires on touch down. | Closed: tried at Gate B, passed |
| 2 | code-reviewer | minor | The test for firing with the pre-tap angle uses a steady tilt, so it would pass if that were broken (the angle buffer itself is tested). | Fixed after Gate C opened |
| 2 | code-reviewer | minor | The barrel is drawn 12 m each side but hits count to 20 m, so a "Hit!" can look like a miss. | Fixed after Gate C opened |
| 2 | phone-tester | minor | Dimmed hold buttons are hard to read. | Fixed in Review 3 |
| 2 | phone-tester | minor | A past shot's angle label can overlap the cannon. | Fixed after Gate C opened |
| 2 | child-learning-safety | minor | "Real cannonballs lose distance to the air... mortars" is hard for a 9-year-old. It is the plan's exact wording. | Open: owner |
| 2 | child-learning-safety | minor | The 15-second story moves on by itself and is not read aloud. | Open: owner |
| 2 | child-learning-safety | minor | With 3 or more players, only Player 2 is told to stand apart before the first carry (both stories also say it). | Open |
| 2 | game-designer | minor | On a very small phone the map's "Go again" needs a short scroll. | Open |
| 3 | phone-tester | minor | In the simple view, the oil's wave edge crosses the oil and seconds text. Readable. | Open |
| 3 | phone-tester | minor | The browser test covers a win but not a loss or a pause (the unit tests cover both). | Open |
| 3 | art-director | minor | Leaves have no vein or color variation. | Open |
| 3, sea wall | phone-tester | minor | On narrow phones the reload words take about a third of the screen. Nothing overlaps. | Open |
| 4 | child-learning-safety | minor | The second reload line is 18 px, and "Reload!" drops under 32 px on short phones. | Fixed after Gate C opened |
| 4 | child-learning-safety | minor | The cannon boom could crackle at full volume; the first hold said "Gunner" without naming a player. | Fixed |
| 4 | history-language | minor | The guard's hat looked like a plain cone, not a salakot; flat-topped shapes on the far shore looked modern. | Fixed |
| 4 | history-language | minor | The watch post looks like a small house. A garita (old sentry box) may have looked different. | Open: ask a Manila historian |
| 4 | phone-tester | minor | In the simple view, old angle labels can overlap each other and the wall. | Fixed after Gate C opened |
| 4 | phone-tester | minor | "Try a steeper shot." appears only after 6 misses, so a wall can take a crew several tries. | Kept: this is the plan's rule |
| Final | code-reviewer | important | A phone that reports motion but no tilt got stuck at 0° in Fort Cannon. | Fixed: turned away at the start |
| Final | code-reviewer | important | The winning cannon hit was never seen; the results replaced it at once. | Fixed: stays 1.2 s |
| Final | code-reviewer | important | After a phone call on iPhone, sound could stay off and later play all at once. | Fixed in code. Confirm with a real call at Gate C |
| Final | code-reviewer | minor | Cleanup, screen lock and sound unlock had no tests; leaving the app during the last shot leaked listeners; "Go!" had no sound of its own; a full map still said a piece was won. | Fixed |
| Final, re-check | code-reviewer | important | The first "Hinto!" horn after a phone call could be skipped. | Fixed: sound restarts when the crew returns. Confirm at Gate C |
| Final | code-reviewer | minor | Holding still again after leaving Fort Cannon accepts a tilted phone, which can shift the aim by up to 10 degrees. | Fixed after Gate C opened |

## For the owner to decide (each would change the plan). Decided at Gate B

| Review | Finding | Decision |
| --- | --- | --- |
| 2 | The lamp idea is shown after a win even if no oil was spilled, so the crew may have seen nothing to explain. | Changed: shown only after a jolt |
| 2 | The cannon idea ("a low shot and a high shot...") is shown even if only low shots were used (levels 1 and 3). | Kept until kids have been watched |
| 2 | The level counts games saved on the phone, so a crew that loses still moves up, and a new crew starts where the last one left off. | Changed: move up only after a win. Clear scores at #playtest before each new group |
| 2 | Running barely spills oil, because up-and-down bounce is almost ignored. "Walk, don't run" is now shown in the story and while carrying. | Kept, watch at the playtest |
