# BoxOff Automator

BoxOff is a solitaire puzzle: take pegs off an 8 × 8 board two of a color at a time, when the box they mark out is empty, until the board is clear. This app doesn't play it with you; it plays a random board by itself while you watch.

1. Go here: https://bracketdash.github.io/box-off/
2. Watch. Each visit deals a new board (16 pegs of each of four colors) and the computer starts taking pairs.
3. Pick a speed, from Slow to Plaid; it's saved in your browser for next time. The line under the board shows the most pegs cleared so far.

If it clears all 64 pegs it says so and stops. If it runs out of moves to try, it shows the best board it found and its score.

## How it works

It searches depth first: it takes the first pair it can, then the first pair after that, and so on. At a dead end it goes back to the last board that had a pair it hasn't tried yet, and tries that one. Every board you see is one legal move on from a board shown earlier. Only the speed is saved: picking a run up again would mean saving every move still untried on the way back to the deal, and a fresh deal on each visit is half the fun.

## Built with

[Playset](https://bracketdash.github.io/playset/) draws the page: its stylesheet, the help window and the light / dark / system switch. Its utils plugin saves the speed and shuffles the pegs for each deal. All of it loads from jsDelivr, so the folder is just the page, `app.js` (the rules, the search and the page's code) and `styles.css`. Open `index.html` straight from disk, or see it live.

Tests: `npm install`, then `npm test`. `tests/rules.test.js` checks which moves are allowed, and that each new board has sixteen pegs of each color, shuffled. `tests/page.test.js` checks that `index.html` asks for the newest copy of each file. Run `npm run stamp` after changing one, so nobody's browser mixes the new page with an old file it had saved.
