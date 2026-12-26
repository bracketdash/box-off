/* BoxOff Helper: the page. The rules and the solver are in boxoff.js. */
(() => {
  "use strict";
  const B = window.BoxOff;
  const STORAGE_KEY = "box-off";
  const NAMES = { r: "red", g: "green", b: "blue", y: "yellow", p: "purple", o: "orange" };
  const SIZES = { "6x6": [6, 6], "8x8": [8, 8], "8x12": [8, 12] };
  const $ = (id) => document.getElementById(id);
  const boardEl = $("board");
  const rate = () => window.AnimationSpeed?.rate() ?? 1;
  const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches || document.hidden;

  /* ---------- the game ---------- */

  const fresh = (board) => ({ start: board, now: board });
  function normalize(s) {
    if (!s || !B.isBoard(s.start) || !B.isBoard(s.now) || s.start.w !== s.now.w || s.start.h !== s.now.h) return null;
    if (!B.pegs(s.start.cells) || B.trouble(s.start) || (B.pegs(s.now.cells) && B.trouble(s.now))) return null;
    return [...s.now.cells].every((c, k) => c === "." || c === s.start.cells[k]) ? { start: s.start, now: s.now } : null;
  }
  const saved = Playset.store.read(STORAGE_KEY) || {};
  let colors = [3, 4, 5].includes(saved.colors) ? saved.colors : 4;
  let size = Object.hasOwn(SIZES, saved.size) ? saved.size : "8x8";
  const deal = () => B.make(...SIZES[size], colors);
  let game = normalize(saved.game), dealt = null;
  let history = Playset.store.history(200, game ? saved.history : null, normalize);
  if (!game) { dealt = deal(); game = fresh(dealt.board); }
  let again = saved.again === true, letters = saved.letters === true;
  let picked = -1;      // the peg that's been picked up
  let wrong = null;     // { a, b }: two that can't go together, because of what's between them
  let editing = null;   // { board, at }: a board being put in, and the square the next color goes on
  let path = null;      // the pairs to take from here, or null while that's being worked out
  let clears = false, proven = false, search = null, thinking = 0;

  const save = () => Playset.store.write(STORAGE_KEY, { game, colors, size, again, letters, history: history.list }, { shrink: () => history.halve() });
  const isWon = () => B.won(game.now);
  const isOver = () => isWon() || !B.moves(game.now).length;

  /** Work out the best way on. `known` is a way to clear it, if there's one already. */
  function think(known = null) {
    clearTimeout(thinking);
    search = null;
    path = known;
    clears = !!known;
    proven = false;
    if (known) return;
    search = B.solver(game.now, { limit: 6000 });
    const go = () => {
      if (!search.step(12)) { thinking = setTimeout(go, 0); return; }
      ({ path, clears, proven } = search);
      search = null;
      render();
    };
    go();
  }

  /** Take a pair; returns how long that takes to show, in milliseconds. */
  function play(a, b) {
    if (!B.legal(game.now, a, b)) return 0;
    history.push(game);
    const color = game.now.cells[a];
    game = { ...game, now: B.take(game.now, [a, b]) };
    picked = -1;
    wrong = null;
    save();
    think(clears && path ? B.without(path, [a, b]) : null);
    render();
    const time = show(a, b, color);
    if (isWon()) {
      celebrate(time);
      if (again && !auto.on) { ready = performance.now() + time + 100; auto.start(); } // Auto starts the next one
    }
    return time;
  }
  const best = () => (path && path.length ? play(...path[0]) : 0);

  let ready = 0; // when the pair has gone, or there's been time to see a new board, and Auto may go on
  const nextBoard = () => { const { board, path: way } = deal(); begin(board, way); ready = performance.now() + 700; };
  const auto = Playset.autoplay($("auto"), {
    rate,
    step() {
      const left = ready - performance.now();
      if (left > 0) return left * rate();
      if (editing || isOver()) return undefined;
      if (search || !path || !path.length) return search ? 60 : undefined;
      return best() * rate() + 160;
    },
    again: () => again && !editing && isOver(),
    restart: nextBoard,
    pause: 2400,
    onChange(on) {
      if (on && isOver()) {
        if (performance.now() >= ready) nextBoard();
        return;
      }
      picked = -1;
      wrong = null;
      render();
    },
  });

  /** A board of the player's choosing. */
  function start(board, way = null) {
    auto.stop();
    begin(board, way);
  }
  /** A new one, that Auto carries on with if it's on. */
  function another() {
    const on = auto.on;
    auto.stop();
    nextBoard();
    if (on) auto.start();
  }
  function begin(board, way = null) {
    stopMoving();
    editing = wrong = null;
    picked = -1;
    game = fresh(board);
    history = Playset.store.history(200);
    save();
    think(way);
    render();
  }

  /* ---------- drawing ---------- */

  let squares = [], shape = "";
  const boxEl = document.createElement("div"); // around the best pair, or one that can't go
  boxEl.className = "box";
  boxEl.hidden = true;
  const keys = Playset.grid.keys(boardEl, { cells: () => squares, cols: () => (editing ? editing.board : game.now).w });

  /** Put something over the box with a and b at its corners. */
  function cover(el, { w, h }, a, b) {
    const c1 = Math.min(a % w, b % w), c2 = Math.max(a % w, b % w), r1 = Math.min(Math.floor(a / w), Math.floor(b / w)), r2 = Math.max(Math.floor(a / w), Math.floor(b / w));
    Object.assign(el.style, { left: `${(c1 * 100) / w}%`, top: `${(r1 * 100) / h}%`, width: `${((c2 - c1 + 1) * 100) / w}%`, height: `${((r2 - r1 + 1) * 100) / h}%` });
  }

  let moving = [], extras = [];
  function stopMoving() {
    moving.forEach((m) => m.cancel());
    extras.forEach((el) => el.remove());
    moving = [];
    extras = [];
  }

  /** The two pegs slide through their empty box, meet in the middle and are gone. */
  function show(a, b, color) {
    stopMoving();
    if (still()) return 0;
    const { w } = game.now, time = 420 / rate();
    const add = (cls) => {
      const el = document.createElement("div");
      el.className = cls;
      el.dataset.c = color;
      boardEl.append(el);
      extras.push(el);
      return el;
    };
    const box = add("box gone");
    cover(box, game.now, a, b);
    moving.push(box.animate([{ opacity: 0 }, { opacity: 0.38, offset: 0.25 }, { opacity: 0.38, offset: 0.6 }, { opacity: 0 }], { duration: time, fill: "both" }));
    [[a, b], [b, a]].forEach(([from, to]) => {
      const el = add("ghost");
      el.innerHTML = `<span class="peg">${letters ? color.toUpperCase() : ""}</span>`;
      cover(el, game.now, from, from);
      const x = ((to % w) - (from % w)) * 50, y = (Math.floor(to / w) - Math.floor(from / w)) * 50;
      moving.push(el.animate([
        { transform: "none", easing: "ease-in" },
        { transform: `translate(${x * 0.86}%, ${y * 0.86}%)`, offset: 0.72, easing: "ease-out" },
        { transform: `translate(${x}%, ${y}%) scale(0)` },
      ], { duration: time, fill: "both" }));
    });
    const mine = extras;
    moving[0].onfinish = () => { if (extras === mine) stopMoving(); };
    return time;
  }

  /** Won: a wave of color runs over the empty squares. */
  function celebrate(after) {
    if (still()) return;
    const { w, h } = game.now;
    squares.forEach((el, k) => {
      const x = (k % w) - (w - 1) / 2, y = Math.floor(k / w) - (h - 1) / 2, color = getComputedStyle(boardEl).getPropertyValue(`--ps-piece-${NAMES[game.start.cells[k]] || "blue"}`);
      moving.push(el.firstElementChild.animate([{ transform: "none", backgroundColor: "transparent" }, { transform: "scale(2.2)", backgroundColor: color, offset: 0.4 }, { transform: "none", backgroundColor: "transparent" }], { duration: 750, delay: after + Math.hypot(x, y) * 90, easing: "ease-in-out" }));
    });
  }

  const count = (n, what) => `${n} ${what}${n === 1 ? "" : "s"}`;
  const place = (k, w) => `row ${Math.floor(k / w) + 1}, column ${(k % w) + 1}`;

  function render() {
    const board = editing ? editing.board : game.now, { w, h, cells } = board;
    if (shape !== `${w}x${h}`) {
      shape = `${w}x${h}`;
      squares = Array.from({ length: w * h }, (_, k) => {
        const el = document.createElement("button");
        el.type = "button";
        el.className = "square";
        el.dataset.k = k;
        el.innerHTML = '<span class="peg"></span>';
        return el;
      });
      boardEl.replaceChildren(...squares, boxEl);
      boardEl.parentElement.style.setProperty("--w", w);
      boardEl.parentElement.style.setProperty("--h", h);
    }
    const mates = !editing && picked >= 0 ? squares.map((_, k) => B.legal(board, picked, k)) : [];
    const blocks = wrong ? B.between(board, wrong.a, wrong.b).filter((k) => cells[k] !== ".") : [];
    const pair = !editing && !wrong && !auto.on && picked < 0 && path && path[0];
    squares.forEach((el, k) => {
      const c = cells[k];
      if (c === ".") delete el.dataset.c; else el.dataset.c = c;
      el.firstElementChild.textContent = letters && c !== "." ? c.toUpperCase() : "";
      el.disabled = !editing && c === ".";
      el.classList.toggle("picked", k === picked);
      el.classList.toggle("can", !!mates[k] && !wrong);
      el.classList.toggle("block", blocks.includes(k));
      el.classList.toggle("here", !!editing && k === editing.at);
      el.setAttribute("aria-label", `${c === "." ? "Empty" : NAMES[c][0].toUpperCase() + NAMES[c].slice(1)}, ${place(k, w)}`
        + (k === picked ? ", picked up" : mates[k] ? ", can go with it" : pair && pair.includes(k) ? ", in the best pair" : "") + (editing && k === editing.at ? ", next" : ""));
    });
    const shown = wrong ? [wrong.a, wrong.b] : pair;
    boxEl.hidden = !shown;
    boxEl.classList.toggle("no", !!wrong);
    if (shown) cover(boxEl, board, ...shown);
    $("playing").hidden = !!editing;
    $("entry").hidden = !editing;
    $("status").setAttribute("aria-live", auto.on ? "off" : "polite");
    if (editing) renderEntry(); else renderText();
    keys.keep();
  }

  function renderText() {
    const won = isWon(), over = isOver(), left = B.pegs(game.now.cells), move = path && path[0], ends = path ? left - path.length * 2 : 0;
    $("status").textContent = won ? "You cleared the board!" : over ? "No pairs left" : `${count(left / 2, "pair")} to go`;
    $("hint").textContent = won ? `All ${B.pegs(game.start.cells)} pegs are off.`
      : over ? `${left} pegs are stuck. Undo to go back, or start over.`
        : wrong ? "Those two can't go: there's something else in the box between them."
          : !path ? "Working it out…"
            : clears ? "The board can still be cleared."
              : `${proven ? "There's no way to clear the board from here" : "I can't find a way to clear the board from here"}. ${history.canUndo() ? "Undo to go back. " : ""}The best I can find leaves ${ends} pegs.`;
    if (clears && !history.canUndo() && !wrong && !over) $("hint").textContent = "The board can be cleared. Take two of a color with nothing else in the box between them.";
    $("best").textContent = won ? "Done" : over ? "No pairs left" : move ? `Take two ${NAMES[game.now.cells[move[0]]]} pegs` : "Thinking…";
    $("best").disabled = !move || auto.on;
    $("undo").disabled = !history.canUndo();
    $("restart").disabled = game.now.cells === game.start.cells;
    $("again").checked = again;
    $("letters").checked = letters;
    document.querySelectorAll("#colors [data-colors]").forEach((b) => b.setAttribute("aria-checked", String(+b.dataset.colors === colors)));
    document.querySelectorAll("#sizes [data-size]").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.size === size)));
  }

  function renderEntry() {
    const { board, at } = editing, odd = B.trouble(board), end = at >= board.cells.length;
    $("status").textContent = end ? "That's every square" : `Row ${Math.floor(at / board.w) + 1}, column ${(at % board.w) + 1}`;
    $("hint").textContent = odd === "empty" ? "Tap the colors in the order they lie, along each row. Tap a square to go to it."
      : odd ? `There's an odd number of ${[...odd].map((c) => NAMES[c]).join(" and ").replace(/ and (?=.* and )/g, ", ")} pegs. They come off in twos.` : `${count(B.pegs(board.cells), "peg")}, and every color has an even number.`;
    $("entry-done").disabled = !!odd;
    $("entry-back").disabled = !at;
    $("wide").textContent = board.w;
    $("high").textContent = board.h;
    $("inks").querySelectorAll("button").forEach((b) => { b.disabled = end; });
    document.querySelectorAll("[data-grow]").forEach((b) => {
      const n = board[b.dataset.grow] + +b.dataset.by;
      b.disabled = n < B.MIN || n > (b.dataset.grow === "w" ? B.MAX_W : B.MAX_H);
    });
  }

  /* ---------- events ---------- */

  boardEl.addEventListener("click", (e) => {
    const el = e.target.closest(".square");
    if (!el) return;
    const k = +el.dataset.k;
    if (editing) { editing.at = k; render(); return; }
    if (game.now.cells[k] === ".") return;
    auto.stop();
    if (picked === k) { picked = -1; wrong = null; }
    else if (picked >= 0 && B.legal(game.now, picked, k)) { play(picked, k); return; }
    else {
      wrong = picked >= 0 && game.now.cells[picked] === game.now.cells[k] ? { a: picked, b: k } : null;
      picked = k;
    }
    render();
  });
  document.addEventListener("keydown", (e) => {
    if (document.querySelector("dialog[open]") || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === "Escape" && picked >= 0) { picked = -1; wrong = null; render(); }
    if (!editing || e.target.closest("input")) return;
    if (e.key === "Backspace") { e.preventDefault(); back(); }
    else if (Object.hasOwn(NAMES, e.key.toLowerCase())) put(e.key.toLowerCase());
  });
  $("best").addEventListener("click", best);
  $("undo").addEventListener("click", () => {
    if (!history.canUndo()) return;
    auto.stop();
    stopMoving();
    game = history.undo();
    picked = -1;
    wrong = null;
    save();
    think();
    render();
  });
  $("restart").addEventListener("click", () => start(game.start));
  $("new").addEventListener("click", another);
  $("colors").addEventListener("click", (e) => {
    const b = e.target.closest("[data-colors]");
    if (b) { colors = +b.dataset.colors; another(); }
  });
  $("sizes").addEventListener("click", (e) => {
    const b = e.target.closest("[data-size]");
    if (b) { size = b.dataset.size; another(); }
  });
  $("again").addEventListener("change", (e) => { again = e.target.checked; save(); });
  $("letters").addEventListener("change", (e) => { letters = e.target.checked; save(); render(); });

  // Putting in a board from somewhere else.
  $("inks").innerHTML = [...B.COLORS].map((c) => `<button type="button" data-ink="${c}" data-c="${c}"><i></i>${NAMES[c][0].toUpperCase()}${NAMES[c].slice(1)}</button>`).join("") + '<button type="button" data-ink="." class="none">Empty square</button>';
  function put(c) {
    const { board, at } = editing;
    if (at >= board.cells.length) return;
    editing.board = { ...board, cells: board.cells.slice(0, at) + c + board.cells.slice(at + 1) };
    editing.at++;
    render();
  }
  function back() {
    if (!editing.at) return;
    editing.at--;
    put(".");
    editing.at--;
    render();
  }
  $("enter").addEventListener("click", () => {
    auto.stop();
    stopMoving();
    picked = -1;
    wrong = null;
    const { w, h } = game.now;
    editing = { board: { w, h, cells: ".".repeat(w * h) }, at: 0 };
    render();
  });
  $("inks").addEventListener("click", (e) => { const b = e.target.closest("[data-ink]"); if (b) put(b.dataset.ink); });
  $("entry").addEventListener("click", (e) => {
    const b = e.target.closest("[data-grow]");
    if (!b) return;
    // What's in already keeps its place.
    const { board, at } = editing, next = { ...board, [b.dataset.grow]: board[b.dataset.grow] + +b.dataset.by };
    next.cells = Array.from({ length: next.w * next.h }, (_, k) => { const c = k % next.w, r = Math.floor(k / next.w); return c < board.w && r < board.h ? board.cells[r * board.w + c] : "."; }).join("");
    const first = next.cells.indexOf(".");
    editing = { board: next, at: at && first >= 0 ? first : at ? next.cells.length : 0 };
    render();
  });
  $("entry-back").addEventListener("click", back);
  $("entry-cancel").addEventListener("click", () => { editing = null; render(); });
  $("entry-done").addEventListener("click", () => start(editing.board));

  window.BoxOffApp = { get game() { return game; }, get path() { return path; }, get clears() { return clears; }, start, best, play, auto };
  think(dealt && dealt.path);
  render();
})();
