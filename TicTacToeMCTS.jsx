import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";



const WIN_LINES = [
  [0, 1, 2],[3, 4, 5],[6, 7, 8],
  [0, 3, 6],[1, 4, 7],[2, 5, 8],
  [0, 4, 8],[2, 4, 6],
];

function checkWinner(board) {
  for (const [a, b, c] of WIN_LINES) {
    if (board[a] && board[a] === board[b] && board[a] === board[c]) return board[a];
  }
  if (board.every((c) => c !== null)) return "draw";
  return null;
}

function availableMoves(board) {
  return board.map((v, i) => (v === null ? i : null)).filter((v) => v !== null);
}

function applyMove(board, index, player) {
  const newBoard = [...board];
  newBoard[index] = player;
  return newBoard;
}

function other(player) {
  return player === "X" ? "O" : "X";
}



function randomAI(board) {
  const moves = availableMoves(board);
  return moves[Math.floor(Math.random() * moves.length)];
}



function minimax(board, player) {
  const winner = checkWinner(board);
  if (winner === "O") return { score: 1, move: null };
  if (winner === "X") return { score: -1, move: null };
  if (winner === "draw") return { score: 0, move: null };

  let bestMove = null;

  if (player === "O") {
    let bestScore = -Infinity;
    for (const move of availableMoves(board)) {
      const newBoard = applyMove(board, move, player);
      const result = minimax(newBoard, other(player));
      if (result.score > bestScore) {
        bestScore = result.score;
        bestMove = move;
      }
    }
    return { score: bestScore, move: bestMove };
  } else {
    let bestScore = Infinity;
    for (const move of availableMoves(board)) {
      const newBoard = applyMove(board, move, player);
      const result = minimax(newBoard, other(player));
      if (result.score < bestScore) {
        bestScore = result.score;
        bestMove = move;
      }
    }
    return { score: bestScore, move: bestMove };
  }
}



class MCTSNode {
  constructor(board, player, move = null, parent = null) {
    this.board = board;
    this.player = player; // next to play
    this.move = move;
    this.parent = parent;
    this.children = [];
    this.untriedMoves = availableMoves(board);
    this.wins = 0;   // wins for ROOT PLAYER perspective
    this.visits = 0;
    this.isTerminal = checkWinner(board) !== null;
  }

  expand() {
    const move = this.untriedMoves.pop();
    const newBoard = applyMove(this.board, move, this.player);
    const child = new MCTSNode(newBoard, other(this.player), move, this);
    this.children.push(child);
    return child;
  }

  bestChild(c = Math.sqrt(2)) {
    let best = null;
    let bestScore = -Infinity;

    for (const child of this.children) {
      if (child.visits === 0) return child;

      const exploit = child.wins / child.visits;
      const explore = Math.sqrt(Math.log(this.visits) / child.visits);
      const score = exploit + c * explore;

      if (score > bestScore) {
        bestScore = score;
        best = child;
      }
    }
    return best;
  }
}

function randomPlayout(board, player) {
  let b = [...board];
  let p = player;

  while (true) {
    const w = checkWinner(b);
    if (w) return w;

    const moves = availableMoves(b);
    const move = moves[Math.floor(Math.random() * moves.length)];
    b = applyMove(b, move, p);
    p = other(p);
  }
}

// immediate win move if exists
function findWinningMove(board, p) {
  for (const m of availableMoves(board)) {
    const b2 = applyMove(board, m, p);
    if (checkWinner(b2) === p) return m;
  }
  return null;
}

function mcts(board, player, iterations) {
  const rootPlayer = player;
  const root = new MCTSNode(board, player);

  for (let i = 0; i < iterations; i++) {
    let node = root;

    // Selection
    while (node.untriedMoves.length === 0 && node.children.length > 0) {
      node = node.bestChild();
    }

    // Expansion
    if (node.untriedMoves.length > 0 && !node.isTerminal) {
      node = node.expand();
    }

    // Simulation
    const result = randomPlayout(node.board, node.player);

    // Backprop
    while (node) {
      node.visits++;
      if (result === rootPlayer) node.wins += 1;
      node = node.parent;
    }
  }

  if (root.children.length === 0) return null;
  const best = root.children.reduce((best, c) => (c.visits > best.visits ? c : best));
  return best.move;
}



function getAIMove(board, aiType, player, iterations) {
  if (aiType === "random") return randomAI(board);
  if (aiType === "minimax") return minimax(board, player).move;

  if (aiType === "mcts") {
    const winNow = findWinningMove(board, player);
    if (winNow !== null) return winNow;

    const block = findWinningMove(board, other(player));
    if (block !== null) return block;

    return mcts(board, player, iterations);
  }

  return null;
}



const GAMES_PER_POINT = 50;

function playOneGame({ aiX, aiO, iterations }) {
  let board = Array(9).fill(null);
  let player = "X";

  while (true) {
    const w = checkWinner(board);
    if (w) return w;

    const aiType = player === "X" ? aiX : aiO;

    const move =
      aiType === "random"
        ? randomAI(board)
        : aiType === "minimax"
        ? minimax(board, player).move
        : aiType === "mcts"
        ? getAIMove(board, "mcts", player, iterations)
        : randomAI(board); // "human" -> random in benchmark

    board = applyMove(board, move, player);
    player = other(player);
  }
}

function computeOWinRate({ aiX, aiO, iterations, games }) {
  let oWins = 0;
  for (let i = 0; i < games; i++) {
    const r = playOneGame({ aiX, aiO, iterations });
    if (r === "O") oWins++;
  }
  return (oWins / games) * 100;
}



export default function TicTacToeMCTS() {
  const [board, setBoard] = useState(Array(9).fill(null));
  const [player, setPlayer] = useState("X");
  const [status, setStatus] = useState("Your turn (X)");

  const [aiX, setAiX] = useState("human");
  const [aiO, setAiO] = useState("mcts");
  const [iterations, setIterations] = useState(300);

  // Chart/Table
  const [chartData, setChartData] = useState([]);
  const [benchmarkRunning, setBenchmarkRunning] = useState(false);

  const ITER_POINTS = useMemo(() => [100, 300, 1000, 5000, 10000], []);
  const benchmarkRanForThisEnd = useRef(false);

  useEffect(() => {
    const winner = checkWinner(board);

    if (winner) {
      setStatus(winner === "draw" ? "Draw!" : `Winner: ${winner}`);
      return;
    }

    const aiType = player === "X" ? aiX : aiO;

    if (aiType !== "human") {
      setStatus("AI is thinking...");
      const t = setTimeout(() => {
        const move = getAIMove(board, aiType, player, iterations);
        if (move === null || move === undefined) return;

        setBoard((prev) => applyMove(prev, move, player));
        setPlayer((prev) => other(prev));
      }, 150);

      return () => clearTimeout(t);
    } else {
      setStatus(`Your turn (${player})`);
    }
  }, [board, player, aiX, aiO, iterations]);

  // Auto-run benchmark when the game ends
  useEffect(() => {
    const winner = checkWinner(board);
    if (!winner) {
      benchmarkRanForThisEnd.current = false; // new game started / ongoing
      return;
    }
    if (benchmarkRanForThisEnd.current) return;

    benchmarkRanForThisEnd.current = true;
    autoBenchmark();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [board]);

  function handleClick(i) {
    if (board[i] || checkWinner(board)) return;
    if ((player === "X" && aiX !== "human") || (player === "O" && aiO !== "human")) return;

    setBoard(applyMove(board, i, player));
    setPlayer(other(player));
  }

  function restart() {
    setBoard(Array(9).fill(null));
    setPlayer("X");
    setStatus("Your turn (X)");
    setChartData([]);
    setBenchmarkRunning(false);
    benchmarkRanForThisEnd.current = false;
  }

  async function autoBenchmark() {
    setBenchmarkRunning(true);
    setChartData([]);

    // Senaryo: X = Random sabit rakip
    const baseRandomO = computeOWinRate({
      aiX: "random",
      aiO: "random",
      iterations: 0,
      games: GAMES_PER_POINT,
    });

    const baseMinimaxO = computeOWinRate({
      aiX: "random",
      aiO: "minimax",
      iterations: 0,
      games: GAMES_PER_POINT,
    });

    const data = [];
    for (const it of ITER_POINTS) {
      // UI kilitlenmesin
      await new Promise((r) => setTimeout(r, 0));

      const mctsO = computeOWinRate({
        aiX: "random",
        aiO: "mcts",
        iterations: it,
        games: GAMES_PER_POINT,
      });

      data.push({
        iteration: it,
        random: Number(baseRandomO.toFixed(1)),
        minimax: Number(baseMinimaxO.toFixed(1)),
        mcts: Number(mctsO.toFixed(1)),
      });

      setChartData([...data]);
    }

    setBenchmarkRunning(false);
  }

  return (
    <div style={{ textAlign: "center", marginTop: 30, fontFamily: "Arial" }}>
      <h1>Tic Tac Toe — AI Comparison</h1>

      <div>
        X:
        <select onChange={(e) => setAiX(e.target.value)} value={aiX} style={{ marginLeft: 6 }}>
          <option value="human">Human</option>
          <option value="random">Random</option>
          <option value="minimax">Minimax</option>
          <option value="mcts">MCTS</option>
        </select>

        <span style={{ marginLeft: 14 }}>O:</span>
        <select onChange={(e) => setAiO(e.target.value)} value={aiO} style={{ marginLeft: 6 }}>
          <option value="random">Random</option>
          <option value="minimax">Minimax</option>
          <option value="mcts">MCTS</option>
        </select>
      </div>

      <div style={{ marginTop: 10 }}>
        MCTS Iterations (in-game):
        <input
          type="number"
          value={iterations}
          onChange={(e) => setIterations(+e.target.value)}
          style={{ width: 140, marginLeft: 8 }}
          min={1}
        />
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(3,100px)",
          gap: 10,
          justifyContent: "center",
          marginTop: 20,
        }}
      >
        {board.map((cell, i) => (
          <button
            key={i}
            onClick={() => handleClick(i)}
            style={{
              width: 100,
              height: 100,
              fontSize: 36,
              borderRadius: 10,
              border: "2px solid #ccc",
              background: "#f5f5f5",
              color: cell === "X" ? "#e63946" : "#1d3557",
              cursor: "pointer",
            }}
          >
            {cell}
          </button>
        ))}
      </div>

      <h2>{status}</h2>

      <button
        onClick={restart}
        style={{
          padding: "10px 20px",
          borderRadius: 8,
          background: "#457b9d",
          color: "white",
          border: "none",
          cursor: "pointer",
        }}
      >
        Restart
      </button>

      {/* AUTO GRAPH + TABLE  */}
      <div style={{ width: "90%", maxWidth: 900, margin: "30px auto" }}>
        <h2>Benchmark (auto after game ends)</h2>
        <div style={{ fontSize: 13, opacity: 0.85, marginBottom: 10 }}>
          Each point = {GAMES_PER_POINT} simulated games. Scenario: X=Random, O=Random/Minimax/MCTS
        </div>

        <div style={{ height: 340, background: "white", borderRadius: 12, padding: 10 }}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="iteration" />
              <YAxis domain={[0, 100]} />
              <Tooltip />
              <Legend />
              <Line
                type="monotone"
                dataKey="random"
                name="Random (O win %)"
                stroke="#f4a261"
                strokeWidth={2}
                dot={false}
              />
              <Line
                type="monotone"
                dataKey="minimax"
                name="Minimax (O win %)"
                stroke="#2a9d8f"
                strokeWidth={2}
                dot={false}
              />
              <Line
                type="monotone"
                dataKey="mcts"
                name="MCTS (O win %)"
                stroke="#264653"
                strokeWidth={3}
                dot
              />
            </LineChart>
          </ResponsiveContainer>
        </div>

        <div style={{ marginTop: 12, textAlign: "left" }}>
          {benchmarkRunning && (
            <div style={{ marginBottom: 8, fontSize: 13 }}>
              Benchmark running...
            </div>
          )}

          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr>
                <th style={{ borderBottom: "1px solid #ddd", padding: 8 }}>Iteration</th>
                <th style={{ borderBottom: "1px solid #ddd", padding: 8 }}>Random O Win (%)</th>
                <th style={{ borderBottom: "1px solid #ddd", padding: 8 }}>Minimax O Win (%)</th>
                <th style={{ borderBottom: "1px solid #ddd", padding: 8 }}>MCTS O Win (%)</th>
              </tr>
            </thead>
            <tbody>
              {chartData.map((row) => (
                <tr key={row.iteration}>
                  <td style={{ borderBottom: "1px solid #eee", padding: 8 }}>{row.iteration}</td>
                  <td style={{ borderBottom: "1px solid #eee", padding: 8 }}>{row.random}</td>
                  <td style={{ borderBottom: "1px solid #eee", padding: 8 }}>{row.minimax}</td>
                  <td style={{ borderBottom: "1px solid #eee", padding: 8 }}>{row.mcts}</td>
                </tr>
              ))}
              {chartData.length === 0 && (
                <tr>
                  <td colSpan={4} style={{ padding: 10, opacity: 0.7 }}>
                    Finish a game to see auto benchmark results.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}