// BoxOff checks. Run with: npm test, or node tests/boxoff.test.js
// The fast ways of finding pairs and of clearing a board are held against slow, plain ones.
const rand = require("playset/utils").random.seeded(9);
const B = require("../boxoff.js");
const { check, eq, section, done } = require("./check.js").suite();

const board = (...rows) => ({ w: rows[0].length, h: rows.length, cells: rows.join("") });
const pairs = (b) => B.moves(b).map((m) => m.join("-")).sort();
const plainMoves = (b) => {
  const out = [];
  for (let a = 0; a < b.cells.length; a++) for (let c = a + 1; c < b.cells.length; c++) if (B.legal(b, a, c)) out.push([a, c]);
  return out;
};
/** The fewest pegs that can be left, by trying everything. */
function fewest(b, seen = new Map()) {
  if (seen.has(b.cells)) return seen.get(b.cells);
  let least = B.pegs(b.cells);
  for (const m of plainMoves(b)) least = Math.min(least, fewest(B.take(b, m), seen));
  seen.set(b.cells, least);
  return least;
}
const run = (s) => { while (!s.step(1e9)); return s; };
/** Follow a path by the rules; how many pegs it leaves, or -1 if it breaks one. */
const follow = (b, path) => {
  for (const [a, c] of path) { if (!B.legal(b, a, c)) return -1; b = B.take(b, [a, c]); }
  return B.pegs(b.cells);
};

section("Pairs", () => {
  eq("neighbors of one color can go", pairs(board("rr", "gb")), ["0-1"]);
  eq("different colors can't", pairs(board("rg", "by")), []);
  eq("a peg between them blocks it", pairs(board("rgr", "...")), []);
  eq("an empty line between them is fine", pairs(board("r.r", "...")), ["0-2"]);
  eq("corners of a clear box", pairs(board("r..", "...", "..r")), ["0-8"]);
  eq("any peg in the box blocks it", pairs(board("r..", ".g.", "..r")), []);
  eq("the other diagonal works too", pairs(board("..b", "...", "b..")), ["2-6"]);
  check("a peg doesn't go with itself or with a hole", !B.legal(board("r.", ".."), 0, 0) && !B.legal(board("r.", ".."), 1, 2));
  eq("what's in the box", B.between(board("r..", "..r"), 0, 5), [1, 2, 3, 4]);
  let same = 0;
  for (let k = 0; k < 400; k++) {
    const w = 4 + Math.floor(rand() * 5), h = 4 + Math.floor(rand() * 5), b = { w, h, cells: Array.from({ length: w * h }, () => ("rgby" + ".".repeat(k % 12))[Math.floor(rand() * (4 + (k % 12)))]).join("") };
    if (JSON.stringify(pairs(b)) === JSON.stringify(plainMoves(b).map((m) => m.join("-")).sort())) same++;
  }
  eq("the fast list matches the plain rule on 400 boards", same, 400);
});

section("Solver", () => {
  const crossed = run(B.solver(board("rg..", "gr..", "....", "....")));
  check("two colors crossed are stuck, and it says so", !crossed.clears && crossed.proven && !crossed.path.length);
  check("an empty board is done", run(B.solver(board("....", "....", "....", "...."))).clears);
  let right = 0, stuck = 0, bestLeft = 0;
  const N = 150;
  for (let k = 0; k < N; k++) {
    const b = B.deal(4, 4, 3 + (k % 2), rand), least = fewest(b), s = run(B.solver(b)), left = follow(b, s.path);
    if (s.clears === (least === 0) && s.proven === (least > 0) && !(B.hopeless(b) && least === 0)) right++;
    if (least) stuck++;
    if (left === least) bestLeft++;
  }
  eq("small boards: right about which can be cleared, against trying everything", right, N);
  check("some of those couldn't be", stuck > 10 && stuck < N, stuck);
  check("and it nearly always leaves as few pegs as can be", bestLeft >= N * 0.97, bestLeft);
  for (const [w, h, c] of [[6, 6, 4], [8, 8, 3], [8, 8, 4], [8, 8, 5], [8, 12, 5]]) {
    let ok = 0;
    for (let k = 0; k < 8; k++) { const { board: b, path } = B.make(w, h, c, rand); if (path && path.length === (w * h) / 2 && follow(b, path) === 0) ok++; }
    eq(`new ${w} by ${h} boards with ${c} colors come with a way to clear them`, ok, 8);
  }
});

section("Taking a pair early", () => {
  let tried = 0, fine = 0;
  for (let k = 0; k < 12; k++) {
    const { board: b, path } = B.make(6, 6, 4, rand);
    for (const m of B.moves(b)) {
      const rest = B.without(path, [m[1], m[0]]);
      if (!rest) continue;
      tried++;
      if (follow(B.take(b, m), rest) === 0) fine++;
    }
  }
  check("the rest of the way still works", tried > 20 && tried === fine, { tried, fine });
  eq("a pair that isn't in it", B.without([[0, 1]], [0, 2]), null);
});

section("Boards", () => {
  for (const [w, h, c] of [[8, 8, 3], [8, 8, 4], [8, 8, 5], [8, 12, 5]]) {
    const b = B.deal(w, h, c, rand), n = [...B.COLORS].map((x) => b.cells.split(x).length - 1).filter(Boolean);
    check(`${w} by ${h} with ${c} colors: full, even, and shared out fairly`, B.isBoard(b) && n.length === c && n.every((x) => x % 2 === 0) && Math.max(...n) - Math.min(...n) <= 2 && !B.trouble(b), n);
  }
  eq("odd colors are named", B.trouble(board("rrrg", "bb..", "....", "....")), "rg");
  eq("an empty board", B.trouble(board("....", "....", "....", "....")), "empty");
  check("nonsense isn't a board", !B.isBoard(null) && !B.isBoard({ w: 4, h: 4, cells: "rr" }) && !B.isBoard({ w: 4, h: 4, cells: "x".repeat(16) }) && !B.isBoard({ w: 40, h: 4, cells: ".".repeat(160) }));
});

done();
