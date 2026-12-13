# tidewrights-of-kuala-senja

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/RizQ2023/tidewrights-of-kuala-senja/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/RizQ2023/tidewrights-of-kuala-senja/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

**Tidewrights of Kuala Senja** is a turn-based tactics game on a harbour
that floods while you fight. The tide rises every 2 rounds and drowns the
low tiles first, so the map itself is a clock: hold the high dock, or open
a sluice gate and send the water pouring into the basin where the raiders
are standing — knowing the townsfolk you are escorting might be standing
there too. Twelve campaign maps, eight keeper classes, twenty-four
abilities that unlock as you advance, twelve raider types who telegraph
exactly who they mean to hit next, three difficulties and thirty-six
medals. Every attack shows a forecast before you commit, every keeper has
2 action points, and the whole harbour is drawn in isometric canvas with
no network requests and no external assets.

## Run it

```sh
node main.ts          # content check: counts maps, classes, abilities, raiders
# then open game/index.html in a desktop browser and play
```

Controls: click a keeper, green tiles move, red tiles attack (forecast
first), keys 1–3 pick abilities, Space ends the turn, U undoes one step,
C opens the campaign map, H opens help. Standing beside a sluice gate and
clicking it opens or closes the gate for 1 AP.

---

<sub>Entered in make.fun's "Make the best turn-based tactics game" bounty.</sub>
