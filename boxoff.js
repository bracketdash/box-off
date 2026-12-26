/* BoxOff: the rules, new boards and the solver. Works in the page and in Node.
   A board is { w, h, cells }, with cells a string, row by row: "." is an empty
   square, and r g b y p o are the colors. A move is [a, b], two places in it. */
(function (root, factory) {
  if (typeof module !== "undefined" && module.exports) module.exports = factory(require("playset/utils"));
  else root.BoxOff = factory(root.Playset);
})(typeof self !== "undefined" ? self : this, function (Utils) {
  "use strict";
  const COLORS = "rgbypo";
  const MIN = 4, MAX_W = 12, MAX_H = 15;

  const pegs = (cells) => { let n = 0; for (const c of cells) if (c !== ".") n++; return n; };
  const won = (board) => pegs(board.cells) === 0;

  /** The squares of the box with a and b at its corners, without those two. */
  function between({ w }, a, b) {
    const r1 = Math.floor(a / w), r2 = Math.floor(b / w), c1 = a % w, c2 = b % w, out = [];
    for (let r = Math.min(r1, r2); r <= Math.max(r1, r2); r++)
      for (let c = Math.min(c1, c2); c <= Math.max(c1, c2); c++) if (r * w + c !== a && r * w + c !== b) out.push(r * w + c);
    return out;
  }
  const legal = (board, a, b) => a !== b && !!board.cells[a] && board.cells[a] !== "." && board.cells[a] === board.cells[b] && between(board, a, b).every((k) => board.cells[k] === ".");

  /** Take a pair off. */
  const take = (board, [a, b]) => ({ ...board, cells: [...board.cells].map((c, k) => (k === a || k === b ? "." : c)).join("") });

  /* The solver's own boards are arrays of numbers, 0 for an empty square. */
  const pack = (board) => Uint8Array.from(board.cells, (c) => COLORS.indexOf(c) + 1);

  /** Every pair that can go, as a flat list [a, b, a, b, ...] with a before b. From each peg it
      looks down the rows, and each peg it meets narrows how far across the next rows can go. */
  function pairs(cells, w, h, out = []) {
    out.length = 0;
    for (let a = 0; a < cells.length; a++) {
      const color = cells[a];
      if (!color) continue;
      const c = a % w, r = (a - c) / w;
      for (let y = r, far = w - 1; y < h && far >= c; y++) {
        for (let x = y === r ? c + 1 : c; x <= far; x++) {
          const k = y * w + x;
          if (!cells[k]) continue;
          if (cells[k] === color) out.push(a, k);
          far = x - 1;
        }
      }
      let near = c;
      while (near > 0 && !cells[r * w + near - 1]) near--;
      for (let y = r + 1, far = near; y < h && !cells[y * w + c] && far < c; y++) {
        for (let x = c - 1; x >= far; x--) {
          const k = y * w + x;
          if (!cells[k]) continue;
          if (cells[k] === color) out.push(a, k);
          far = x + 1;
        }
      }
    }
    return out;
  }
  function moves(board) {
    const flat = pairs(pack(board), board.w, board.h), out = [];
    for (let k = 0; k < flat.length; k += 2) out.push([flat[k], flat[k + 1]]);
    return out;
  }

  /** True if the board can't be cleared, by an easy test: say a peg could go as soon as its box with
      any peg of its color is empty, even one that has gone already. If some pegs are stuck even so,
      they're stuck for good. (False only means the test can't tell.) */
  function hopeless(cells, w) {
    const left = cells.slice(), groups = [];
    cells.forEach((c, k) => { if (c) (groups[c] ||= []).push(k); });
    let count = 0, going = true;
    for (const g of groups) if (g) count += g.length;
    while (going && count) {
      going = false;
      for (let a = 0; a < left.length; a++) {
        if (!left[a]) continue;
        const ca = a % w, ra = (a - ca) / w;
        next: for (const b of groups[left[a]]) {
          if (a === b) continue;
          const cb = b % w, rb = (b - cb) / w, c1 = Math.min(ca, cb), c2 = Math.max(ca, cb), r1 = Math.min(ra, rb), r2 = Math.max(ra, rb);
          for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) {
            const k = r * w + c;
            if (left[k] && k !== a && k !== b) continue next;
          }
          left[a] = 0;
          count--;
          going = true;
          break;
        }
      }
    }
    return count > 0;
  }

  // A number for each color on each square; a board's is all of its pegs' together.
  const KEYS = (() => { const rand = Utils.random.seeded(20130213); return Array.from({ length: MAX_W * MAX_H * 7 * 2 }, () => Math.floor(rand() * 4294967296) | 0); })();

  /**
   * Looks for a way to clear a board, a pair at a time, keeping the most promising boards at each
   * step. If none gets there it keeps more, until it has worked for `limit` milliseconds. Call step(ms) until it returns true, then read:
   *   path    the pairs to take: all of them, or as many as it could find
   *   clears  whether that empties the board
   *   proven  whether there's surely no way to (it looked at every board that could matter)
   */
  function solver(board, { widths = [4, 40, 300, Math.min(2000, Math.round(1e5 / board.cells.length))], limit = Infinity } = {}) {
    const { w, h } = board, first = pack(board), total = pegs(board.cells);
    const out = { path: [], clears: total === 0, proven: false, step };
    const list = [], after = [];
    let done = total === 0, turn = 0, level = null, kids = null, at = 0, cut = false, salvage = false, spent = 0;

    const root = () => {
      let x = 0, y = 0;
      first.forEach((c, k) => { if (c) { x ^= KEYS[(k * 7 + c) * 2]; y ^= KEYS[(k * 7 + c) * 2 + 1]; } });
      return { cells: first, x, y, up: null, a: 0, b: 0, score: 0, left: total };
    };
    const pathTo = (node) => { const p = []; for (; node.up; node = node.up) p.unshift([node.a, node.b]); return p; };
    const begin = () => { level = [root()]; kids = new Map(); at = 0; cut = false; };

    if (!done && hopeless(first, w)) { out.proven = true; salvage = true; }
    begin();

    /** How good a board looks: pegs with somewhere to go, and no color down to a stuck few. */
    function rate(cells, left) {
      pairs(cells, w, h, after);
      const can = new Uint8Array(cells.length), most = [0, 0, 0, 0, 0, 0, 0];
      let free = 0;
      for (let k = 0; k < after.length; k++) if (!can[after[k]]) { can[after[k]] = 1; free++; }
      for (let k = 0; k < cells.length; k++) most[cells[k]]++;
      let odd = 0;
      for (let c = 1; c < 7; c++) odd += most[c] * most[c];
      return free + after.length * 0.15 - (odd / left) * 0.5;
    }

    function open(node) {
      pairs(node.cells, w, h, list);
      if (!list.length) return;
      // The last two of a color can only go with each other, and going early never hurts. So if they can, they do.
      const count = [0, 0, 0, 0, 0, 0, 0];
      for (const c of node.cells) count[c]++;
      let from = 0, to = list.length;
      for (let k = 0; k < list.length; k += 2) if (count[node.cells[list[k]]] === 2) { from = k; to = k + 2; break; }
      for (let k = from; k < to; k += 2) {
        const a = list[k], b = list[k + 1], c = node.cells[a];
        const x = node.x ^ KEYS[(a * 7 + c) * 2] ^ KEYS[(b * 7 + c) * 2], y = node.y ^ KEYS[(a * 7 + c) * 2 + 1] ^ KEYS[(b * 7 + c) * 2 + 1];
        const key = (x >>> 0) * 2097152 + (y >>> 11);
        if (kids.has(key)) continue;
        const cells = node.cells.slice();
        cells[a] = cells[b] = 0;
        const left = node.left - 2;
        kids.set(key, { cells, x, y, up: node, a, b, left, score: left ? rate(cells, left) : 0 });
      }
    }

    function step(ms = 12) {
      const from = Date.now(), end = from + ms;
      while (!done) {
        // Out of time: settle for taking off as many as a quick look can.
        if (!salvage && spent > limit) { salvage = true; turn = 1; begin(); }
        while (at < level.length) {
          open(level[at++]);
          if (!(at & 3) && Date.now() >= end) { spent += Date.now() - from; return false; }
        }
        const width = widths[Math.min(turn, widths.length - 1)], all = [...kids.values()].sort((p, q) => q.score - p.score);
        // The best of them, leaving out any that can't be cleared.
        const next = [];
        for (const kid of all) {
          if (next.length === width) { cut = true; break; }
          if (salvage || !kid.left || !hopeless(kid.cells, w)) next.push(kid);
        }
        if (next.length && next[0].left === 0) {
          out.path = pathTo(next[0]);
          out.clears = done = true;
          break;
        }
        if (!next.length) {
          if (salvage) { out.path = pathTo(level[0]); done = true; break; } // the most it could take off
          if (!cut) out.proven = true;
          if (out.proven || ++turn === widths.length) { salvage = true; turn = 2; }
          begin();
          continue;
        }
        level = next;
        kids = new Map();
        at = 0;
      }
      return true;
    }
    return out;
  }

  /** The rest of a way to clear the board, after a pair that may not be the next one in it. A pair can always
      go early, since that only empties boxes. Null if the pair isn't in it. */
  function without(path, [a, b]) {
    const k = path.findIndex(([x, y]) => (x === a && y === b) || (x === b && y === a));
    return k < 0 ? null : path.filter((_, i) => i !== k);
  }

  /** Pegs of each color in even numbers, mixed up. */
  function deal(w, h, colors, random = Math.random) {
    const bag = [];
    for (let k = 0; k < (w * h) / 2; k++) bag.push(COLORS[k % colors], COLORS[k % colors]);
    return { w, h, cells: Utils.random.shuffle(bag, random).join("") };
  }
  /** A new board that can be cleared, and a way to do it. Plenty of mixed-up boards can't be, so if a quick
      look leaves some pegs stuck, those few trade colors until they can go too. */
  function make(w, h, colors, random = Math.random) {
    const board = deal(w, h, colors, random), s = solver(board, { widths: [4] });
    while (!s.step(1e9));
    const path = s.path.slice(), cells = [...board.cells];
    let left = path.reduce(take, board);
    const bag = Utils.random.shuffle([...COLORS].flatMap((c) => Array((left.cells.split(c).length - 1) / 2).fill(c)), random);
    for (const color of bag) {
      // Any two with an empty box will do. The two that are closest always have one.
      const stay = Array.from(left.cells, (_, k) => k).filter((k) => left.cells[k] !== "."), can = [];
      for (const a of stay) for (const b of stay) if (a < b && between(left, a, b).every((k) => left.cells[k] === ".")) can.push([a, b]);
      const pair = Utils.random.shuffle(can, random)[0];
      cells[pair[0]] = cells[pair[1]] = color;
      path.push(pair);
      left = take(left, pair);
    }
    return { board: { w, h, cells: cells.join("") }, path };
  }

  const isBoard = (b) => !!b && Number.isInteger(b.w) && Number.isInteger(b.h) && b.w >= MIN && b.w <= MAX_W && b.h >= MIN && b.h <= MAX_H
    && typeof b.cells === "string" && b.cells.length === b.w * b.h && [...b.cells].every((c) => c === "." || COLORS.includes(c));
  /** What's wrong with a board put in by hand: "empty", or the colors with an odd one out. */
  function trouble(board) {
    if (!pegs(board.cells)) return "empty";
    return [...COLORS].filter((c) => board.cells.split(c).length % 2 === 0).join("");
  }

  return { COLORS, MIN, MAX_W, MAX_H, pegs, won, between, legal, take, moves, hopeless: (b) => hopeless(pack(b), b.w), solver, without, deal, make, isBoard, trouble };
});
