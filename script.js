document.addEventListener("DOMContentLoaded", () => {
    const squares = document.querySelectorAll(".chessboard div");
    const statusEl = document.getElementById("status");
    const modeSelect = document.getElementById("mode-select");
    const difficultySelect = document.getElementById("difficulty-select");
    const difficultyWrap = document.getElementById("difficulty-wrap");
    const newGameBtn = document.getElementById("new-game-btn");

    if (squares.length !== 64) return;

    /* =====================================================================
       ENGINE
       The board is a plain array of 64 strings ("" for empty), so the bot can
       try moves on copies without touching the page.
       The state object is { moved: [64 booleans], last: {from,to,piece} | null }
       and is used for castling and en passant.
       ===================================================================== */

    const WHITE = ["♔", "♕", "♖", "♗", "♘", "♙"];
    const BLACK = ["♚", "♛", "♜", "♝", "♞", "♟"];
    const TYPE = {
        "♙": "P", "♟": "P", "♘": "N", "♞": "N", "♗": "B", "♝": "B",
        "♖": "R", "♜": "R", "♕": "Q", "♛": "Q", "♔": "K", "♚": "K"
    };
    const VALUE = { P: 100, N: 320, B: 330, R: 500, Q: 900, K: 0 };

    function colorOf(piece) {
        if (WHITE.includes(piece)) return "white";
        if (BLACK.includes(piece)) return "black";
        return null;
    }

    function enemy(color) {
        return color === "white" ? "black" : "white";
    }

    function pathClear(b, from, to) {
        const fr = from >> 3, fc = from & 7, tr = to >> 3, tc = to & 7;
        const rs = Math.sign(tr - fr), cs = Math.sign(tc - fc);
        let r = fr + rs, c = fc + cs;
        while (r !== tr || c !== tc) {
            if (b[r * 8 + c] !== "") return false;
            r += rs;
            c += cs;
        }
        return true;
    }

    // Is this move allowed by the piece's movement rules? (ignores leaving your own king in check)
    function canMove(b, st, from, to) {
        if (from === to) return false;
        const piece = b[from], target = b[to];
        const color = colorOf(piece), tColor = colorOf(target);
        if (!color || color === tColor) return false;

        const fr = from >> 3, fc = from & 7, tr = to >> 3, tc = to & 7;
        const dr = tr - fr, dc = tc - fc;
        const ar = Math.abs(dr), ac = Math.abs(dc);

        switch (piece) {
            case "♙":
                if (dc === 0 && target === "") {
                    if (dr === -1) return true;
                    if (fr === 6 && dr === -2 && b[from - 8] === "") return true;
                }
                if (ac === 1 && dr === -1) {
                    if (tColor === "black") return true;
                    // En passant
                    if (target === "" && st.last && st.last.piece === "♟" &&
                        st.last.from === 8 + tc && st.last.to === 24 + tc && fr === 3) return true;
                }
                return false;

            case "♟":
                if (dc === 0 && target === "") {
                    if (dr === 1) return true;
                    if (fr === 1 && dr === 2 && b[from + 8] === "") return true;
                }
                if (ac === 1 && dr === 1) {
                    if (tColor === "white") return true;
                    // En passant
                    if (target === "" && st.last && st.last.piece === "♙" &&
                        st.last.from === 48 + tc && st.last.to === 32 + tc && fr === 4) return true;
                }
                return false;

            case "♖": case "♜":
                return (dr === 0 || dc === 0) && pathClear(b, from, to);

            case "♗": case "♝":
                return ar === ac && pathClear(b, from, to);

            case "♕": case "♛":
                return (dr === 0 || dc === 0 || ar === ac) && pathClear(b, from, to);

            case "♘": case "♞":
                return (ar === 2 && ac === 1) || (ar === 1 && ac === 2);

            case "♔": case "♚":
                if (ar <= 1 && ac <= 1) return true;
                // Castling
                if (ar === 0 && ac === 2 && !st.moved[from]) {
                    const rookIdx = fr * 8 + (tc > fc ? 7 : 0);
                    const rook = color === "white" ? "♖" : "♜";
                    if (b[rookIdx] === rook && !st.moved[rookIdx] && pathClear(b, from, rookIdx)) {
                        const pass = from + Math.sign(dc);
                        const foe = enemy(color);
                        // The king can't castle out of, through, or into check
                        if (!attacked(b, st, from, foe) && !attacked(b, st, pass, foe)) return true;
                    }
                }
                return false;

            default:
                return false;
        }
    }

    // Is this square attacked by the given colour?
    function attacked(b, st, idx, byColor) {
        const tr = idx >> 3, tc = idx & 7;
        for (let i = 0; i < 64; i++) {
            const piece = b[i];
            if (colorOf(piece) !== byColor) continue;
            const r = i >> 3, c = i & 7;

            // Pawns attack diagonally, even onto empty squares
            if (piece === "♙" || piece === "♟") {
                const dir = byColor === "white" ? -1 : 1;
                if (tr - r === dir && Math.abs(tc - c) === 1) return true;
                continue;
            }
            // Kings attack adjacent squares (avoids recursing into castling)
            if (piece === "♔" || piece === "♚") {
                if (Math.max(Math.abs(tr - r), Math.abs(tc - c)) === 1) return true;
                continue;
            }
            if (canMove(b, st, i, idx)) return true;
        }
        return false;
    }

    function findKing(b, color) {
        const king = color === "white" ? "♔" : "♚";
        return b.indexOf(king);
    }

    function inCheck(b, st, color) {
        const k = findKing(b, color);
        return k !== -1 && attacked(b, st, k, enemy(color));
    }

    // Returns a NEW board + state with the move played (handles en passant, castling, promotion)
    function applyMove(b, st, from, to) {
        const nb = b.slice();
        const piece = nb[from];
        const fr = from >> 3, fc = from & 7, tr = to >> 3, tc = to & 7;

        // En passant: remove the captured pawn
        if ((piece === "♙" || piece === "♟") && fc !== tc && nb[to] === "") {
            nb[fr * 8 + tc] = "";
        }
        // Castling: move the rook too
        if ((piece === "♔" || piece === "♚") && Math.abs(tc - fc) === 2) {
            const rookFrom = fr * 8 + (tc > fc ? 7 : 0);
            const rookTo = fr * 8 + (tc > fc ? tc - 1 : tc + 1);
            nb[rookTo] = nb[rookFrom];
            nb[rookFrom] = "";
        }

        nb[to] = piece;
        nb[from] = "";

        // Promotion (always to a queen)
        if (piece === "♙" && tr === 0) nb[to] = "♕";
        if (piece === "♟" && tr === 7) nb[to] = "♛";

        const moved = st.moved.slice();
        moved[from] = true;
        moved[to] = true;

        return { board: nb, state: { moved, last: { from, to, piece } } };
    }

    function isLegal(b, st, from, to, color) {
        if (colorOf(b[from]) !== color) return false;
        if (!canMove(b, st, from, to)) return false;
        const n = applyMove(b, st, from, to);
        return !inCheck(n.board, n.state, color);
    }

    function legalMoves(b, st, color) {
        const moves = [];
        for (let from = 0; from < 64; from++) {
            if (colorOf(b[from]) !== color) continue;
            for (let to = 0; to < 64; to++) {
                if (!canMove(b, st, from, to)) continue;
                const n = applyMove(b, st, from, to);
                if (!inCheck(n.board, n.state, color)) moves.push({ from, to });
            }
        }
        return moves;
    }

    /* =====================================================================
       BOT
       Easy   - plays a random legal move
       Medium - looks 2 moves ahead (its move + your reply), counts material
       Hard   - looks 4-5 moves ahead (alpha-beta search) and also values
                piece position (centre control, pawn advancement, king safety)
       ===================================================================== */

    function evaluate(b, positional) {
        let pieces = 0;
        for (let i = 0; i < 64; i++) if (b[i] !== "") pieces++;

        let score = 0;
        for (let i = 0; i < 64; i++) {
            const p = b[i];
            if (p === "") continue;
            const t = TYPE[p], c = colorOf(p);
            const r = i >> 3, col = i & 7;
            let v = VALUE[t];

            if (positional) {
                const dist = Math.max(Math.abs(r - 3.5), Math.abs(col - 3.5));
                if (t === "N" || t === "B") v += (3.5 - dist) * 8;
                else if (t === "Q") v += (3.5 - dist) * 2;
                else if (t === "P") {
                    const adv = c === "white" ? 6 - r : r - 1;
                    v += adv * 6 + (col >= 2 && col <= 5 ? (3.5 - dist) * 3 : 0);
                } else if (t === "K" && pieces > 12) {
                    // Early on, keep the king near its home row
                    const homeRow = c === "white" ? 7 : 0;
                    v -= Math.abs(r - homeRow) * 10;
                }
            }
            score += c === "white" ? v : -v;
        }
        return score;
    }

    function orderMoves(b, moves) {
        const rank = m => {
            let s = 0;
            if (b[m.to] !== "") s += 10 * VALUE[TYPE[b[m.to]]] - VALUE[TYPE[b[m.from]]] / 10;
            return s;
        };
        return moves.sort((a, c) => rank(c) - rank(a));
    }

    function negamax(b, st, depth, alpha, beta, color, positional) {
        if (depth === 0) {
            return (color === "white" ? 1 : -1) * evaluate(b, positional);
        }
        const moves = orderMoves(b, legalMoves(b, st, color));
        if (moves.length === 0) {
            return inCheck(b, st, color) ? -100000 - depth : 0; // mate (sooner is better) or stalemate
        }
        let best = -Infinity;
        for (const m of moves) {
            const n = applyMove(b, st, m.from, m.to);
            const score = -negamax(n.board, n.state, depth - 1, -beta, -alpha, enemy(color), positional);
            if (score > best) best = score;
            if (best > alpha) alpha = best;
            if (alpha >= beta) break;
        }
        return best;
    }

    function pickRandom(list) {
        return list[Math.floor(Math.random() * list.length)];
    }

    function chooseBotMove(b, st, color, difficulty) {
        const moves = legalMoves(b, st, color);
        if (moves.length === 0) return null;

        if (difficulty === "easy") return pickRandom(moves);

        let depth = 2, positional = false;
        if (difficulty === "hard") {
            positional = true;
            const pieces = b.filter(p => p !== "").length;
            depth = pieces <= 6 ? 5 : 4;
        }

        let best = -Infinity;
        let bestMoves = [];
        for (const m of orderMoves(b, moves)) {
            const n = applyMove(b, st, m.from, m.to);
            const alpha = best === -Infinity ? -Infinity : best - 1; // keeps ties exact so equal moves can be randomised
            const score = -negamax(n.board, n.state, depth - 1, -Infinity, -alpha, enemy(color), positional);
            if (score > best) {
                best = score;
                bestMoves = [m];
            } else if (score === best) {
                bestMoves.push(m);
            }
        }
        return pickRandom(bestMoves);
    }

    /* =====================================================================
       GAME / UI
       ===================================================================== */

    const INITIAL = Array.from(squares, sq => sq.textContent.trim());
    const PLAYER_COLOR = "white";
    const BOT_COLOR = "black";

    let board, state, turn, selected, lastMove, gameOver, botTimer;

    function vsBot() {
        return modeSelect ? modeSelect.value === "bot" : false;
    }

    function newGame() {
        clearTimeout(botTimer);
        board = INITIAL.slice();
        state = { moved: new Array(64).fill(false), last: null };
        turn = "white";
        selected = null;
        lastMove = null;
        gameOver = false;
        render();
        updateStatus();
    }

    function render() {
        const hints = new Set();
        if (selected !== null) {
            for (let to = 0; to < 64; to++) {
                if (isLegal(board, state, selected, to, turn)) hints.add(to);
            }
        }
        const kingInCheck = inCheck(board, state, turn) ? findKing(board, turn) : -1;

        squares.forEach((sq, i) => {
            if (sq.textContent !== board[i]) sq.textContent = board[i];
            sq.classList.toggle("selected", i === selected);
            sq.classList.toggle("move-hint", hints.has(i));
            sq.classList.toggle("last-move", lastMove !== null && (i === lastMove.from || i === lastMove.to));
            sq.classList.toggle("in-check", i === kingInCheck);
        });
    }

    function updateStatus() {
        const check = inCheck(board, state, turn);
        const hasMove = legalMoves(board, state, turn).length > 0;
        const name = turn === "white" ? "White" : "Black";

        if (!hasMove) {
            gameOver = true;
            if (check) {
                const winner = enemy(turn);
                if (vsBot()) {
                    statusEl.textContent = winner === PLAYER_COLOR ? "Checkmate! You win!" : "Checkmate! The bot wins.";
                } else {
                    statusEl.textContent = `Checkmate! ${winner === "white" ? "White" : "Black"} wins!`;
                }
            } else {
                statusEl.textContent = "Stalemate! The game is a draw.";
            }
            return;
        }

        let text;
        if (vsBot()) {
            text = turn === PLAYER_COLOR ? "Your turn (White)" : "Bot (Black) is thinking...";
        } else {
            text = `${name} to move`;
        }
        statusEl.textContent = check ? `${text} - Check!` : text;
    }

    function playMove(from, to) {
        const n = applyMove(board, state, from, to);
        board = n.board;
        state = n.state;
        lastMove = { from, to };
        turn = enemy(turn);
        selected = null;
        render();
        updateStatus();

        if (!gameOver && vsBot() && turn === BOT_COLOR) {
            // Short delay so the player's move is drawn before the bot starts thinking
            botTimer = setTimeout(() => {
                const move = chooseBotMove(board, state, BOT_COLOR, difficultySelect.value);
                if (move) playMove(move.from, move.to);
            }, 350);
        }
    }

    function handleSquareClick(index) {
        if (gameOver) return;
        if (vsBot() && turn !== PLAYER_COLOR) return; // wait for the bot

        // Clicking the selected piece again deselects it
        if (selected === index) {
            selected = null;
            render();
            return;
        }

        // Select one of your own pieces
        if (colorOf(board[index]) === turn) {
            selected = index;
            render();
            return;
        }

        // Try to move the selected piece here
        if (selected !== null && isLegal(board, state, selected, index, turn)) {
            playMove(selected, index);
        }
    }

    squares.forEach((square, index) => {
        square.addEventListener("click", () => handleSquareClick(index));
    });

    function syncModeUI() {
        if (difficultyWrap) difficultyWrap.hidden = !vsBot();
    }

    if (modeSelect) {
        modeSelect.addEventListener("change", () => {
            syncModeUI();
            newGame();
        });
    }
    if (newGameBtn) newGameBtn.addEventListener("click", newGame);

    syncModeUI();
    newGame();
});
