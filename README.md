# BoxOff Helper

Take the pegs off the board two of a color at a time, whenever the box between them is empty, until the board is clear. The page shows the best pair and says whether you can still do it, and Auto plays it for you.

1. Go here: https://bracketdash.github.io/box-off/
2. Tap a peg to pick it up. The ones it can go with are ringed; tap one to take them both. If something is in the way, the page shows you the box and what's in it.
3. The dashed box and the blue button show the best pair. The line under the board says whether it can still be cleared. If not, it says so, and Undo takes you back.
4. Tap **Auto** and watch. Turn on **Start another once it's clear** to keep it going.
5. Pick 3, 4 or 5 colors, and a board of 6 × 6, 8 × 8 or 8 × 12. More colors is harder.
6. Playing on a real board? **Enter your own** takes it, up to 12 across and 15 down with six colors, part way through a game too. Tap the colors in the order they lie (or type R, G, B, Y, P and O). Tap a square to go to it.
7. **Letters on the colors** helps if some of them look alike to you.

Your game is saved in your browser.

BoxOff is a game you can buy, so this is a helper for it: it always shows the best pair, and there's no switch for that.

## How it works

At each step the solver tries every pair on the boards it's holding, and keeps the few that look best: the ones where the most pegs have somewhere to go. It starts by keeping four. If none of those ends with a clear board, it keeps 40, then 300, then up to 2,000, for six seconds at most. Three things save it time:

- The last two pegs of a color can only go with each other, and taking a pair early never blocks anything. So as soon as those two can go, they do.
- It drops a board once some pegs are stuck for good, by an easy test: even if a peg could go with any peg of its color, gone or not, would it ever get out?
- When you take a pair that's anywhere in its plan, the rest of the plan still works, so there's nothing to work out again.

"There's no way to clear the board" means it's sure: it looked at every board that could matter, or the easy test proved it. "I can't find a way" means it ran out of room or time, which happens mostly on big boards with many colors. "The best I can find" is just that, and now and then there's a slightly better end.

Plenty of mixed-up boards can't be cleared, at least one in three at 6 × 6 with four colors. So each new board is played through before you see it. If a few pegs get stuck, those trade colors until they can go too. There are always as many of each color as there should be.

## Built with

[Playset](https://bracketdash.github.io/playset/) draws the page: its stylesheet, the Auto button, the help window and the light / dark / system switch. Its utils plugin saves the game, shuffles the pegs and moves the keyboard around the board. Both load from jsDelivr, and the switch for how fast it plays comes from [Hatchlings](https://github.com/bracketdash/hatchlings). The rest of the folder is the page, `app.js` (the page's code), `boxoff.js` (the rules, new boards and the solver) and `styles.css`. Open `index.html` straight from disk, or see it live.

Tests: `npm install`, then `npm test`. `tests/boxoff.test.js` checks the pairs against the plain rule on 400 boards, the solver against trying everything on small ones, and that every new board can be cleared. `tests/page.test.js` checks that `index.html` asks for the newest copy of each file. Run `npm run stamp` after changing one, so nobody's browser mixes the new page with an old file it had saved.
