// ==========================================================================
// WEDDING SUDOKU LOUNGE — Deterministic 500-Puzzle Engine & Game Controller
// 5 difficulty levels (1..5, 5 toughest) × 100 games per level
// ==========================================================================

(function () {
  'use strict';

  // ------------------------------------------------------------------------
  // 1. DETERMINISTIC PRNG & SUDOKU GENERATOR (Same seed => same puzzle everywhere)
  // ------------------------------------------------------------------------
  const LEVEL_INFO = {
    1: { name: 'Gentle', targetClues: 45, minClues: 45, maxClues: 47, symmetric: true, minTech: 1, maxTech: 1, minScore: 0, desc: '45 clues · 36 numbers to solve' },
    2: { name: 'Easy', targetClues: 39, minClues: 37, maxClues: 41, symmetric: true, minTech: 2, maxTech: 2, minScore: 45, desc: '39 clues · 42 numbers to solve' },
    3: { name: 'Medium', targetClues: 33, minClues: 33, maxClues: 35, symmetric: true, minTech: 2, maxTech: 3, minScore: 80, desc: '33 clues · 48 numbers to solve' },
    4: { name: 'Hard', targetClues: 29, minClues: 28, maxClues: 31, symmetric: false, minTech: 3, maxTech: 4, minScore: 120, desc: '29 clues · 52 numbers to solve' },
    5: { name: 'Expert', targetClues: 24, minClues: 22, maxClues: 26, symmetric: false, minTech: 4, maxTech: 4, minScore: 220, desc: '24–26 clues · 55–57 numbers to solve' }
  };

  function hashString(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(arr, rng) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  const BOX_INDEX = new Uint8Array(81);
  const ROW_INDEX = new Uint8Array(81);
  const COL_INDEX = new Uint8Array(81);
  for (let i = 0; i < 81; i++) {
    const r = (i / 9) | 0;
    const c = i % 9;
    ROW_INDEX[i] = r;
    COL_INDEX[i] = c;
    BOX_INDEX[i] = ((r / 3) | 0) * 3 + ((c / 3) | 0);
  }

  const DIGIT_BIT = [0, 1, 2, 4, 8, 16, 32, 64, 128, 256];
  const ALL_MASK = 511;

  function popcount(x) {
    x = x - ((x >>> 1) & 0x55555555);
    x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
    return (((x + (x >>> 4)) & 0x0F0F0F0F) * 0x01010101) >>> 24;
  }

  function bitToDigit(b) {
    return 32 - Math.clz32(b);
  }

  const UNITS = [];
  for (let r = 0; r < 9; r++) {
    const u = [];
    for (let c = 0; c < 9; c++) u.push(r * 9 + c);
    UNITS.push(u);
  }
  for (let c = 0; c < 9; c++) {
    const u = [];
    for (let r = 0; r < 9; r++) u.push(r * 9 + c);
    UNITS.push(u);
  }
  for (let b = 0; b < 9; b++) {
    const u = [];
    const br = ((b / 3) | 0) * 3;
    const bc = (b % 3) * 3;
    for (let dr = 0; dr < 3; dr++) {
      for (let dc = 0; dc < 3; dc++) {
        u.push((br + dr) * 9 + (bc + dc));
      }
    }
    UNITS.push(u);
  }

  function generateSolvedBoard(rng) {
    const board = new Uint8Array(81);
    const rowMask = new Uint16Array(9);
    const colMask = new Uint16Array(9);
    const boxMask = new Uint16Array(9);

    for (let box = 0; box < 9; box += 4) {
      const digits = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9], rng);
      const br = ((box / 3) | 0) * 3;
      const bc = (box % 3) * 3;
      let k = 0;
      for (let dr = 0; dr < 3; dr++) {
        for (let dc = 0; dc < 3; dc++) {
          const d = digits[k++];
          const idx = (br + dr) * 9 + (bc + dc);
          const bit = DIGIT_BIT[d];
          board[idx] = d;
          rowMask[br + dr] |= bit;
          colMask[bc + dc] |= bit;
          boxMask[box] |= bit;
        }
      }
    }

    function solve() {
      let bestIdx = -1;
      let bestMask = 0;
      let bestCount = 10;

      for (let i = 0; i < 81; i++) {
        if (board[i] !== 0) continue;
        const used = rowMask[ROW_INDEX[i]] | colMask[COL_INDEX[i]] | boxMask[BOX_INDEX[i]];
        const cand = ALL_MASK & ~used;
        const cnt = popcount(cand);
        if (cnt === 0) return false;
        if (cnt < bestCount) {
          bestCount = cnt;
          bestIdx = i;
          bestMask = cand;
          if (cnt === 1) break;
        }
      }

      if (bestIdx === -1) return true;

      const r = ROW_INDEX[bestIdx];
      const c = COL_INDEX[bestIdx];
      const b = BOX_INDEX[bestIdx];

      const cands = [];
      let m = bestMask;
      while (m) {
        const bit = m & -m;
        cands.push(bit);
        m ^= bit;
      }
      if (cands.length > 1) shuffle(cands, rng);

      for (let k = 0; k < cands.length; k++) {
        const bit = cands[k];
        board[bestIdx] = bitToDigit(bit);
        rowMask[r] |= bit;
        colMask[c] |= bit;
        boxMask[b] |= bit;
        if (solve()) return true;
        board[bestIdx] = 0;
        rowMask[r] ^= bit;
        colMask[c] ^= bit;
        boxMask[b] ^= bit;
      }
      return false;
    }

    solve();
    return board;
  }

  function countSolutions(puzzle, limit) {
    const maxSol = limit || 2;
    const board = new Uint8Array(puzzle);
    const rowMask = new Uint16Array(9);
    const colMask = new Uint16Array(9);
    const boxMask = new Uint16Array(9);

    for (let i = 0; i < 81; i++) {
      const d = board[i];
      if (d !== 0) {
        const bit = DIGIT_BIT[d];
        rowMask[ROW_INDEX[i]] |= bit;
        colMask[COL_INDEX[i]] |= bit;
        boxMask[BOX_INDEX[i]] |= bit;
      }
    }

    let solutions = 0;

    function dfs() {
      let bestIdx = -1;
      let bestMask = 0;
      let bestCount = 10;

      for (let i = 0; i < 81; i++) {
        if (board[i] !== 0) continue;
        const used = rowMask[ROW_INDEX[i]] | colMask[COL_INDEX[i]] | boxMask[BOX_INDEX[i]];
        const cand = ALL_MASK & ~used;
        const cnt = popcount(cand);
        if (cnt === 0) return;
        if (cnt < bestCount) {
          bestCount = cnt;
          bestIdx = i;
          bestMask = cand;
          if (cnt === 1) break;
        }
      }

      if (bestIdx === -1) {
        solutions++;
        return;
      }

      const r = ROW_INDEX[bestIdx];
      const c = COL_INDEX[bestIdx];
      const b = BOX_INDEX[bestIdx];
      let m = bestMask;

      while (m) {
        const bit = m & -m;
        m ^= bit;
        board[bestIdx] = bitToDigit(bit);
        rowMask[r] |= bit;
        colMask[c] |= bit;
        boxMask[b] |= bit;
        dfs();
        board[bestIdx] = 0;
        rowMask[r] ^= bit;
        colMask[c] ^= bit;
        boxMask[b] ^= bit;
        if (solutions >= maxSol) return;
      }
    }

    dfs();
    return solutions;
  }

  function gradePuzzle(puzzle) {
    const board = new Uint8Array(puzzle);
    const cands = new Uint16Array(81);
    let clues = 0;
    for (let i = 0; i < 81; i++) {
      if (board[i] !== 0) {
        clues++;
        cands[i] = 0;
      } else {
        cands[i] = ALL_MASK;
      }
    }

    function eliminatePeers(idx, bit) {
      const r = ROW_INDEX[idx];
      const c = COL_INDEX[idx];
      const br = ((r / 3) | 0) * 3;
      const bc = ((c / 3) | 0) * 3;
      for (let k = 0; k < 9; k++) {
        cands[r * 9 + k] &= ~bit;
        cands[k * 9 + c] &= ~bit;
      }
      for (let dr = 0; dr < 3; dr++) {
        for (let dc = 0; dc < 3; dc++) {
          cands[(br + dr) * 9 + (bc + dc)] &= ~bit;
        }
      }
    }

    for (let i = 0; i < 81; i++) {
      if (board[i] !== 0) eliminatePeers(i, DIGIT_BIT[board[i]]);
    }

    let maxTech = 1;
    let score = 0;
    let remaining = 81 - clues;

    while (remaining > 0) {
      let progress = false;

      let nakedCount = 0;
      for (let i = 0; i < 81; i++) {
        if (board[i] === 0 && popcount(cands[i]) === 1) {
          const bit = cands[i];
          board[i] = bitToDigit(bit);
          cands[i] = 0;
          eliminatePeers(i, bit);
          remaining--;
          nakedCount++;
          progress = true;
        }
      }
      if (progress) {
        score += nakedCount;
        continue;
      }

      for (let u = 0; u < 27 && !progress; u++) {
        const unit = UNITS[u];
        for (let d = 1; d <= 9; d++) {
          const bit = DIGIT_BIT[d];
          let count = 0;
          let lastIdx = -1;
          for (let k = 0; k < 9; k++) {
            const idx = unit[k];
            if (board[idx] === d) { count = 99; break; }
            if (board[idx] === 0 && (cands[idx] & bit)) {
              count++;
              lastIdx = idx;
            }
          }
          if (count === 1) {
            board[lastIdx] = d;
            cands[lastIdx] = 0;
            eliminatePeers(lastIdx, bit);
            remaining--;
            score += 5;
            if (maxTech < 2) maxTech = 2;
            progress = true;
            break;
          }
        }
      }
      if (progress) continue;

      for (let b = 0; b < 9 && !progress; b++) {
        const box = UNITS[18 + b];
        for (let d = 1; d <= 9; d++) {
          const bit = DIGIT_BIT[d];
          let rMask = 0, cMask = 0, cnt = 0;
          for (let k = 0; k < 9; k++) {
            const idx = box[k];
            if (board[idx] === 0 && (cands[idx] & bit)) {
              cnt++;
              rMask |= (1 << ROW_INDEX[idx]);
              cMask |= (1 << COL_INDEX[idx]);
            }
          }
          if (cnt >= 2) {
            if (popcount(rMask) === 1) {
              const row = 31 - Math.clz32(rMask);
              for (let c = 0; c < 9; c++) {
                const idx = row * 9 + c;
                if (BOX_INDEX[idx] !== b && (cands[idx] & bit)) {
                  cands[idx] &= ~bit;
                  progress = true;
                }
              }
            }
            if (popcount(cMask) === 1) {
              const col = 31 - Math.clz32(cMask);
              for (let r = 0; r < 9; r++) {
                const idx = r * 9 + col;
                if (BOX_INDEX[idx] !== b && (cands[idx] & bit)) {
                  cands[idx] &= ~bit;
                  progress = true;
                }
              }
            }
            if (progress) {
              score += 18;
              if (maxTech < 3) maxTech = 3;
              break;
            }
          }
        }
      }
      if (progress) continue;

      for (let u = 0; u < 27 && !progress; u++) {
        const unit = UNITS[u];
        const pairs = [];
        for (let k = 0; k < 9; k++) {
          const idx = unit[k];
          if (board[idx] === 0 && popcount(cands[idx]) === 2) pairs.push(idx);
        }
        for (let a = 0; a < pairs.length && !progress; a++) {
          for (let b = a + 1; b < pairs.length; b++) {
            if (cands[pairs[a]] === cands[pairs[b]]) {
              const mask = cands[pairs[a]];
              for (let k = 0; k < 9; k++) {
                const idx = unit[k];
                if (idx !== pairs[a] && idx !== pairs[b] && (cands[idx] & mask)) {
                  cands[idx] &= ~mask;
                  progress = true;
                }
              }
              if (progress) {
                score += 22;
                if (maxTech < 3) maxTech = 3;
                break;
              }
            }
          }
        }
      }
      if (progress) continue;

      break;
    }

    if (remaining > 0) {
      maxTech = 4;
      score += remaining * 8;
    }
    return { solved: remaining === 0, maxTech, score, clues };
  }

  const puzzleCache = new Map();

  function generatePuzzle(level, gameNumber) {
    const cacheKey = `${level}-${gameNumber}`;
    if (puzzleCache.has(cacheKey)) return puzzleCache.get(cacheKey);

    const cfg = LEVEL_INFO[level];
    const baseSeed = hashString(`wisa-sudoku-v1|L${level}|G${gameNumber}`);
    const rng = mulberry32(baseSeed);

    let bestCandidate = null;
    let bestDist = Infinity;
    const maxAttempts = level === 5 ? 30 : (level >= 3 ? 25 : 14);

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const solution = generateSolvedBoard(rng);
      const puzzle = new Uint8Array(solution);
      let clues = 81;

      if (cfg.symmetric) {
        const pairs = [];
        for (let i = 0; i < 40; i++) pairs.push(i);
        shuffle(pairs, rng);
        pairs.push(40);

        for (let k = 0; k < pairs.length && clues > cfg.targetClues; k++) {
          const i = pairs[k];
          const j = 80 - i;
          if (i === j) {
            if (puzzle[i] === 0) continue;
            const saved = puzzle[i];
            puzzle[i] = 0;
            if (countSolutions(puzzle, 2) !== 1) {
              puzzle[i] = saved;
            } else {
              clues--;
            }
          } else {
            if (clues - 2 < cfg.minClues) continue;
            const si = puzzle[i];
            const sj = puzzle[j];
            if (si === 0 && sj === 0) continue;
            puzzle[i] = 0;
            puzzle[j] = 0;
            if (countSolutions(puzzle, 2) !== 1) {
              puzzle[i] = si;
              puzzle[j] = sj;
            } else {
              clues -= 2;
            }
          }
        }
      } else {
        const order = [];
        for (let i = 0; i < 81; i++) order.push(i);
        shuffle(order, rng);
        for (let k = 0; k < 81 && clues > cfg.targetClues; k++) {
          const i = order[k];
          const saved = puzzle[i];
          puzzle[i] = 0;
          if (countSolutions(puzzle, 2) !== 1) {
            puzzle[i] = saved;
          } else {
            clues--;
          }
        }
      }

      const grade = gradePuzzle(puzzle);
      const clueOk = clues >= cfg.minClues && clues <= cfg.maxClues;
      const techOk = grade.maxTech >= cfg.minTech && grade.maxTech <= cfg.maxTech;
      const scoreOk = grade.score >= cfg.minScore;

      const candidate = {
        level,
        gameNumber,
        puzzle: Array.from(puzzle),
        solution: Array.from(solution),
        clues,
        totalToSolve: 81 - clues,
        grade
      };

      if (clueOk && techOk && scoreOk) {
        puzzleCache.set(cacheKey, candidate);
        return candidate;
      }

      const dist =
        Math.max(0, clues - cfg.maxClues) * 10 +
        Math.max(0, cfg.minClues - clues) * 10 +
        Math.max(0, cfg.minTech - grade.maxTech) * 50 +
        Math.max(0, grade.maxTech - cfg.maxTech) * 35 +
        Math.max(0, cfg.minScore - grade.score) * 0.5 +
        Math.abs(clues - cfg.targetClues) * 2;

      if (dist < bestDist) {
        bestDist = dist;
        bestCandidate = candidate;
      }
    }

    puzzleCache.set(cacheKey, bestCandidate);
    return bestCandidate;
  }

  // Expose engine for automated Node verification if imported via CommonJS
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { generatePuzzle, countSolutions, gradePuzzle, LEVEL_INFO };
    return;
  }

  // ------------------------------------------------------------------------
  // 2. LOCAL STORAGE HELPERS (Players, Saves & Attempts Leaderboard)
  // ------------------------------------------------------------------------
  const STORAGE_KEYS = {
    lastPlayer: 'wisa_sudoku_last_player_v1',
    recentPlayers: 'wisa_sudoku_recent_players_v1',
    saves: 'wisa_sudoku_saves_v1',
    results: 'wisa_sudoku_results_v1'
  };

  function readJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function writeJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (_) {}
  }

  function normalizeName(name) {
    return (name || '').trim().replace(/\s+/g, ' ').slice(0, 28);
  }

  function playerKey(name) {
    return normalizeName(name).toLowerCase();
  }

  function gameKey(level, num) {
    return `L${level}-G${num}`;
  }

  function getLastPlayer() {
    return readJson(STORAGE_KEYS.lastPlayer, '');
  }

  function savePlayerName(name) {
    const clean = normalizeName(name);
    if (!clean) return '';
    writeJson(STORAGE_KEYS.lastPlayer, clean);
    const recent = readJson(STORAGE_KEYS.recentPlayers, []);
    const filtered = recent.filter(n => n.toLowerCase() !== clean.toLowerCase());
    filtered.unshift(clean);
    writeJson(STORAGE_KEYS.recentPlayers, filtered.slice(0, 8));
    return clean;
  }

  function getRecentPlayers() {
    return readJson(STORAGE_KEYS.recentPlayers, []);
  }

  function getAllSaves() {
    return readJson(STORAGE_KEYS.saves, {});
  }

  function getSave(level, num, playerName) {
    const saves = getAllSaves();
    const bucket = saves[gameKey(level, num)];
    if (!bucket) return null;
    return bucket[playerKey(playerName)] || null;
  }

  function setSave(level, num, playerName, saveData) {
    const saves = getAllSaves();
    const gk = gameKey(level, num);
    if (!saves[gk]) saves[gk] = {};
    saves[gk][playerKey(playerName)] = saveData;
    writeJson(STORAGE_KEYS.saves, saves);
  }

  function removeSave(level, num, playerName) {
    const saves = getAllSaves();
    const gk = gameKey(level, num);
    if (saves[gk]) {
      delete saves[gk][playerKey(playerName)];
      if (Object.keys(saves[gk]).length === 0) delete saves[gk];
      writeJson(STORAGE_KEYS.saves, saves);
    }
  }

  function getAllResults() {
    return readJson(STORAGE_KEYS.results, {});
  }

  function getGameResults(level, num) {
    const all = getAllResults();
    return all[gameKey(level, num)] || [];
  }

  function recordResult(level, num, result) {
    const all = getAllResults();
    const gk = gameKey(level, num);
    if (!all[gk]) all[gk] = [];
    const prevBest = all[gk].reduce((min, r) => Math.min(min, r.elapsedSec), Infinity);
    all[gk].push(result);
    all[gk].sort((a, b) => a.elapsedSec - b.elapsedSec);
    // Keep top 25 records per puzzle to stay lightweight
    all[gk] = all[gk].slice(0, 25);
    writeJson(STORAGE_KEYS.results, all);
    return result.elapsedSec <= prevBest;
  }

  // ------------------------------------------------------------------------
  // 3. STATE & DOM REFERENCES
  // ------------------------------------------------------------------------
  const $ = id => document.getElementById(id);

  const state = {
    selectedLevel: 1,
    filter: 'all',
    currentPlayer: getLastPlayer() || '',
    pendingGame: null, // { level, gameNumber, puzzleData }
    activeGame: null,  // { level, gameNumber, puzzleData, board, notes, hinted, selectedIdx, history, elapsedMs, runStartedAt, paused, completed, mistakes, hintsUsed, notesMode, autoCheck }
    timerInterval: null
  };

  const els = {
    lobbyView: $('lobbyView'),
    gameView: $('gameView'),
    brandHomeBtn: $('brandHomeBtn'),
    headerPlayerBtn: $('headerPlayerBtn'),
    headerPlayerName: $('headerPlayerName'),
    levelHeading: $('levelHeading'),
    levelMeta: $('levelMeta'),
    jumpGameForm: $('jumpGameForm'),
    jumpGameInput: $('jumpGameInput'),
    gamesGrid: $('gamesGrid'),
    emptyFilterMsg: $('emptyFilterMsg'),
    countAll: $('countAll'),
    countUnsolved: $('countUnsolved'),
    countProgress: $('countProgress'),
    countSolved: $('countSolved'),
    lobbyPlayerLabel: $('lobbyPlayerLabel'),

    // Game view
    backToLobbyBtn: $('backToLobbyBtn'),
    gameLevelBadge: $('gameLevelBadge'),
    gameNumberBadge: $('gameNumberBadge'),
    copyLinkTopBtn: $('copyLinkTopBtn'),
    sudokuBoard: $('sudokuBoard'),
    pauseOverlay: $('pauseOverlay'),
    resumeBtn: $('resumeBtn'),
    undoBtn: $('undoBtn'),
    eraseBtn: $('eraseBtn'),
    notesBtn: $('notesBtn'),
    notesState: $('notesState'),
    hintBtn: $('hintBtn'),
    checkBtn: $('checkBtn'),
    checkState: $('checkState'),
    pauseBtn: $('pauseBtn'),
    numberPad: $('numberPad'),
    resetGameBtn: $('resetGameBtn'),

    // Sidebar / mobile stats
    mobilePlayerName: $('mobilePlayerName'),
    mobileProgressText: $('mobileProgressText'),
    mobileMistakesBox: $('mobileMistakesBox'),
    mobileMistakes: $('mobileMistakes'),
    mobileTimer: $('mobileTimer'),
    activePlayerName: $('activePlayerName'),
    activeGameLabel: $('activeGameLabel'),
    mistakesBox: $('mistakesBox'),
    gameMistakes: $('gameMistakes'),
    gameTimer: $('gameTimer'),
    progressSummary: $('progressSummary'),
    progressPercent: $('progressPercent'),
    progressBar: $('progressBar'),
    progressFill: $('progressFill'),
    progressDetail: $('progressDetail'),
    shareProgressBtn: $('shareProgressBtn'),
    switchPlayerBtn: $('switchPlayerBtn'),
    attemptsGameNum: $('attemptsGameNum'),
    attemptsList: $('attemptsList'),

    // Start modal
    startModal: $('startModal'),
    closeStartModal: $('closeStartModal'),
    startModalEyebrow: $('startModalEyebrow'),
    startModalTitle: $('startModalTitle'),
    startModalSub: $('startModalSub'),
    startGameForm: $('startGameForm'),
    playerNameInput: $('playerNameInput'),
    recentPlayersWrap: $('recentPlayersWrap'),
    recentPlayersChips: $('recentPlayersChips'),
    resumeChoiceWrap: $('resumeChoiceWrap'),
    resumeChoiceText: $('resumeChoiceText'),
    startGameBtn: $('startGameBtn'),
    startFreshBtn: $('startFreshBtn'),
    modalCopyLinkBtn: $('modalCopyLinkBtn'),

    // Win modal
    winModal: $('winModal'),
    closeWinModal: $('closeWinModal'),
    winModalEyebrow: $('winModalEyebrow'),
    winModalTitle: $('winModalTitle'),
    winPlayerLine: $('winPlayerLine'),
    winTime: $('winTime'),
    winSolved: $('winSolved'),
    winMistakes: $('winMistakes'),
    winHints: $('winHints'),
    winBestNote: $('winBestNote'),
    winShareBtn: $('winShareBtn'),
    winNextBtn: $('winNextBtn'),
    winSwitchBtn: $('winSwitchBtn'),
    winLobbyBtn: $('winLobbyBtn'),

    toast: $('sdkToast')
  };

  let toastTimer = null;
  function showToast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.remove('show'), 2600);
  }

  function formatTime(totalSec) {
    const s = Math.max(0, Math.floor(totalSec));
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const secs = s % 60;
    const pad = n => (n < 10 ? '0' + n : String(n));
    if (hrs > 0) return `${hrs}:${pad(mins)}:${pad(secs)}`;
    return `${pad(mins)}:${pad(secs)}`;
  }

  function buildShareUrl(level, num) {
    const url = new URL(window.location.href);
    url.search = '';
    url.searchParams.set('level', String(level));
    url.searchParams.set('game', String(num));
    return url.toString();
  }

  async function copyText(text, okMsg) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        showToast(okMsg || 'Copied!');
        return;
      }
    } catch (_) {}
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      showToast(okMsg || 'Copied!');
    } catch (_) {
      showToast('Copy failed — please copy the URL manually.');
    }
    ta.remove();
  }

  function triggerConfetti() {
    const emojis = ['🎉', '✨', '💖', '🏆', '🌸', '🎊', '🥳', '⭐'];
    for (let i = 0; i < 36; i++) {
      const el = document.createElement('div');
      el.className = 'sdk-confetti';
      el.textContent = emojis[Math.floor(Math.random() * emojis.length)];
      el.style.left = (Math.random() * 96 + 2) + 'vw';
      el.style.fontSize = (Math.random() * 18 + 18) + 'px';
      el.style.animationDuration = (Math.random() * 1.4 + 1.5) + 's';
      el.style.animationDelay = (Math.random() * 0.35) + 's';
      el.style.setProperty('--drift', ((Math.random() - 0.5) * 260) + 'px');
      el.style.setProperty('--rot', ((Math.random() - 0.5) * 360) + 'deg');
      document.body.appendChild(el);
      setTimeout(() => el.remove(), 3300);
    }
  }

  function updateHeaderPlayer() {
    els.headerPlayerName.textContent = state.currentPlayer || 'Set Name';
    els.lobbyPlayerLabel.textContent = state.currentPlayer ? state.currentPlayer : 'all players';
  }

  // ------------------------------------------------------------------------
  // 4. LOBBY VIEW (LEVEL 1–5, 100 GAMES)
  // ------------------------------------------------------------------------
  function renderLobby() {
    const lvl = state.selectedLevel;
    const info = LEVEL_INFO[lvl];

    document.querySelectorAll('.sdk-level-tab').forEach(btn => {
      const isActive = Number(btn.dataset.level) === lvl;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
    });

    els.levelHeading.textContent = `Level ${lvl} · ${info.name}`;
    els.levelMeta.textContent = `100 unique puzzles · ${info.desc}`;

    const saves = getAllSaves();
    const results = getAllResults();
    const pKey = state.currentPlayer ? playerKey(state.currentPlayer) : null;

    let countAll = 100;
    let countSolved = 0;
    let countProgress = 0;
    let countUnsolved = 0;

    const frag = document.createDocumentFragment();
    let visibleCount = 0;

    for (let num = 1; num <= 100; num++) {
      const gk = gameKey(lvl, num);
      const resList = results[gk] || [];
      const saveBucket = saves[gk] || {};

      // Determine status (prioritize current player if set, else any player)
      let solvedBest = null;
      let inProg = null;

      if (pKey) {
        const mine = resList.filter(r => playerKey(r.name) === pKey);
        if (mine.length > 0) solvedBest = mine[0];
        if (saveBucket[pKey] && !saveBucket[pKey].completed) inProg = saveBucket[pKey];
      } else {
        if (resList.length > 0) solvedBest = resList[0];
        const anySave = Object.values(saveBucket).find(s => !s.completed);
        if (anySave) inProg = anySave;
      }

      let status = 'unsolved';
      if (solvedBest) {
        status = 'solved';
        countSolved++;
      } else if (inProg && (inProg.correctCount > 0 || inProg.filledCount > 0)) {
        status = 'progress';
        countProgress++;
      } else {
        countUnsolved++;
      }

      if (state.filter !== 'all' && state.filter !== status) continue;

      const tile = document.createElement('button');
      tile.type = 'button';
      tile.className = 'sdk-game-tile';
      if (status === 'solved') tile.classList.add('is-solved');
      if (status === 'progress') tile.classList.add('is-progress');
      tile.dataset.num = String(num);

      let subText = '';
      if (status === 'solved') {
        subText = `✓ ${formatTime(solvedBest.elapsedSec)}`;
      } else if (status === 'progress') {
        const shown = inProg.autoCheck === false ? inProg.filledCount : inProg.correctCount;
        subText = `${shown}/${inProg.totalToSolve}`;
      } else {
        subText = `Play`;
      }

      tile.innerHTML = `<span class="tile-num">${num}</span><span class="tile-sub">${subText}</span>`;
      tile.addEventListener('click', () => openStartModal(lvl, num));
      frag.appendChild(tile);
      visibleCount++;
    }

    els.countAll.textContent = String(countAll);
    els.countUnsolved.textContent = String(countUnsolved);
    els.countProgress.textContent = String(countProgress);
    els.countSolved.textContent = String(countSolved);

    els.gamesGrid.innerHTML = '';
    els.gamesGrid.appendChild(frag);
    els.emptyFilterMsg.hidden = visibleCount > 0;
  }

  function showLobby() {
    persistCurrentGame();
    stopTimer();
    els.gameView.hidden = true;
    els.lobbyView.hidden = false;
    updateHeaderPlayer();
    renderLobby();
    // Keep URL clean when returning to lobby
    try {
      const url = new URL(window.location.href);
      url.search = '';
      window.history.replaceState({}, '', url.toString());
    } catch (_) {}
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // ------------------------------------------------------------------------
  // 5. PRE-GAME MODAL (USER NAME PROMPT & RESUME CHECK)
  // ------------------------------------------------------------------------
  function updateResumeBanner() {
    if (!state.pendingGame) return;
    const name = normalizeName(els.playerNameInput.value);
    const { level, gameNumber } = state.pendingGame;
    const existing = name ? getSave(level, gameNumber, name) : null;
    if (existing && !existing.completed) {
      els.resumeChoiceWrap.hidden = false;
      els.resumeChoiceText.textContent = `Welcome back, ${name}! Saved: ${existing.correctCount} of ${existing.totalToSolve} solved · ${formatTime(existing.elapsedMs / 1000)}`;
      els.startGameBtn.textContent = 'Resume Game';
      els.startFreshBtn.hidden = false;
    } else {
      els.resumeChoiceWrap.hidden = true;
      els.startGameBtn.textContent = 'Start Game';
      els.startFreshBtn.hidden = true;
    }
  }

  function renderRecentChips() {
    const recents = getRecentPlayers();
    if (recents.length === 0) {
      els.recentPlayersWrap.hidden = true;
      return;
    }
    els.recentPlayersWrap.hidden = false;
    els.recentPlayersChips.innerHTML = '';
    recents.forEach(name => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'recent-chip';
      chip.textContent = name;
      chip.addEventListener('click', () => {
        els.playerNameInput.value = name;
        updateResumeBanner();
        els.playerNameInput.focus();
      });
      els.recentPlayersChips.appendChild(chip);
    });
  }

  function openStartModal(level, gameNumber, forceEmptyName) {
    const puzzleData = generatePuzzle(level, gameNumber);
    state.pendingGame = { level, gameNumber, puzzleData };

    const info = LEVEL_INFO[level];
    els.startModalEyebrow.textContent = `Level ${level} · ${info.name}`;
    els.startModalTitle.textContent = `Game #${gameNumber}`;
    els.startModalSub.innerHTML = `${puzzleData.clues} starting clues · ${puzzleData.totalToSolve} numbers to solve.<br>Enter your name before the timer starts.`;

    els.playerNameInput.value = forceEmptyName ? '' : (state.currentPlayer || '');
    renderRecentChips();
    updateResumeBanner();
    els.startModal.hidden = false;
    setTimeout(() => els.playerNameInput.focus(), 40);
  }

  function closeStartModal() {
    els.startModal.hidden = true;
    state.pendingGame = null;
  }

  function startOrResumeGame(forceFresh) {
    if (!state.pendingGame) return;
    const rawName = normalizeName(els.playerNameInput.value);
    if (!rawName) {
      els.playerNameInput.focus();
      showToast('Please enter your name to start.');
      return;
    }

    const name = savePlayerName(rawName);
    state.currentPlayer = name;
    updateHeaderPlayer();

    const { level, gameNumber, puzzleData } = state.pendingGame;
    const existing = forceFresh ? null : getSave(level, gameNumber, name);

    if (forceFresh) removeSave(level, gameNumber, name);

    const g = {
      level,
      gameNumber,
      playerName: name,
      puzzleData,
      board: existing ? existing.board.slice() : puzzleData.puzzle.slice(),
      notes: existing && Array.isArray(existing.notes)
        ? existing.notes.map(arr => new Set(arr))
        : Array.from({ length: 81 }, () => new Set()),
      hinted: new Set(existing && Array.isArray(existing.hinted) ? existing.hinted : []),
      selectedIdx: findFirstEmpty(existing ? existing.board : puzzleData.puzzle),
      history: [],
      elapsedMs: existing ? existing.elapsedMs : 0,
      runStartedAt: Date.now(),
      paused: false,
      completed: false,
      mistakes: existing ? (existing.mistakes || 0) : 0,
      hintsUsed: existing ? (existing.hintsUsed || 0) : 0,
      notesMode: false,
      autoCheck: existing && typeof existing.autoCheck === 'boolean' ? existing.autoCheck : true
    };

    state.activeGame = g;
    closeStartModal();

    // Update URL so sharing/refreshing keeps exact same puzzle
    try {
      const url = buildShareUrl(level, gameNumber);
      window.history.replaceState({}, '', url);
    } catch (_) {}

    els.lobbyView.hidden = true;
    els.gameView.hidden = false;
    els.winModal.hidden = true;
    els.pauseOverlay.hidden = true;

    const info = LEVEL_INFO[level];
    els.gameLevelBadge.textContent = `Level ${level} · ${info.name}`;
    els.gameNumberBadge.textContent = `Game #${gameNumber}`;
    els.activePlayerName.textContent = name;
    els.mobilePlayerName.textContent = name;
    els.activeGameLabel.textContent = `Level ${level} · ${info.name} · Game #${gameNumber}`;
    els.attemptsGameNum.textContent = String(gameNumber);

    syncToolButtons();
    buildBoardDom();
    buildNumpadDom();
    renderGame();
    persistCurrentGame();
    startTimer();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function findFirstEmpty(board) {
    for (let i = 0; i < 81; i++) {
      if (board[i] === 0) return i;
    }
    return 0;
  }

  // ------------------------------------------------------------------------
  // 6. TIMER & PERSISTENCE
  // ------------------------------------------------------------------------
  function getCurrentElapsedMs() {
    const g = state.activeGame;
    if (!g) return 0;
    if (g.paused || g.completed || !g.runStartedAt) return g.elapsedMs;
    return g.elapsedMs + (Date.now() - g.runStartedAt);
  }

  function updateTimerDisplay() {
    const sec = getCurrentElapsedMs() / 1000;
    const txt = formatTime(sec);
    els.gameTimer.textContent = txt;
    els.mobileTimer.textContent = txt;
  }

  function startTimer() {
    stopTimer();
    const g = state.activeGame;
    if (!g || g.paused || g.completed) return;
    g.runStartedAt = Date.now();
    updateTimerDisplay();
    state.timerInterval = setInterval(() => {
      updateTimerDisplay();
      // Periodic auto-save every ~5 seconds
      const sec = Math.floor(getCurrentElapsedMs() / 1000);
      if (sec > 0 && sec % 5 === 0) {
        persistCurrentGame();
        renderAttemptsList();
      }
    }, 1000);
  }

  function stopTimer() {
    if (state.timerInterval) {
      clearInterval(state.timerInterval);
      state.timerInterval = null;
    }
    const g = state.activeGame;
    if (g && g.runStartedAt && !g.paused && !g.completed) {
      g.elapsedMs += Date.now() - g.runStartedAt;
      g.runStartedAt = null;
    }
  }

  function countProgress(g) {
    const { puzzle, solution, totalToSolve } = g.puzzleData;
    let correct = 0;
    let filled = 0;
    let wrong = 0;
    for (let i = 0; i < 81; i++) {
      if (puzzle[i] !== 0) continue;
      const val = g.board[i];
      if (val !== 0) {
        filled++;
        if (val === solution[i]) correct++;
        else wrong++;
      }
    }
    return { correct, filled, wrong, total: totalToSolve };
  }

  function persistCurrentGame() {
    const g = state.activeGame;
    if (!g || g.completed) return;
    const prog = countProgress(g);
    setSave(g.level, g.gameNumber, g.playerName, {
      name: g.playerName,
      board: g.board.slice(),
      notes: g.notes.map(s => Array.from(s)),
      hinted: Array.from(g.hinted),
      elapsedMs: getCurrentElapsedMs(),
      mistakes: g.mistakes,
      hintsUsed: g.hintsUsed,
      autoCheck: g.autoCheck,
      correctCount: prog.correct,
      filledCount: prog.filled,
      totalToSolve: prog.total,
      completed: false,
      updatedAt: Date.now()
    });
  }

  // ------------------------------------------------------------------------
  // 7. BOARD RENDERING & GAMEPLAY LOGIC
  // ------------------------------------------------------------------------
  function buildBoardDom() {
    els.sudokuBoard.innerHTML = '';
    const frag = document.createDocumentFragment();
    for (let i = 0; i < 81; i++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sdk-cell';
      btn.dataset.idx = String(i);
      btn.dataset.row = String(ROW_INDEX[i]);
      btn.dataset.col = String(COL_INDEX[i]);
      btn.setAttribute('role', 'gridcell');
      btn.setAttribute('aria-label', `Row ${ROW_INDEX[i] + 1}, Column ${COL_INDEX[i] + 1}`);
      btn.addEventListener('click', () => selectCell(i));
      frag.appendChild(btn);
    }
    els.sudokuBoard.appendChild(frag);
  }

  function buildNumpadDom() {
    els.numberPad.innerHTML = '';
    const frag = document.createDocumentFragment();
    for (let d = 1; d <= 9; d++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sdk-num-btn';
      btn.dataset.digit = String(d);
      btn.innerHTML = `<span class="np-digit">${d}</span><span class="np-rem" id="npRem${d}">9</span>`;
      btn.addEventListener('click', () => handleDigitInput(d));
      frag.appendChild(btn);
    }
    els.numberPad.appendChild(frag);
  }

  function getConflictIndices(board) {
    const conflicts = new Set();
    for (let u = 0; u < 27; u++) {
      const unit = UNITS[u];
      const seen = {};
      for (let k = 0; k < 9; k++) {
        const idx = unit[k];
        const val = board[idx];
        if (val === 0) continue;
        if (seen[val] !== undefined) {
          conflicts.add(idx);
          conflicts.add(seen[val]);
        } else {
          seen[val] = idx;
        }
      }
    }
    return conflicts;
  }

  function renderGame() {
    const g = state.activeGame;
    if (!g) return;

    const { puzzle, solution } = g.puzzleData;
    const sel = g.selectedIdx;
    const selRow = sel >= 0 ? ROW_INDEX[sel] : -1;
    const selCol = sel >= 0 ? COL_INDEX[sel] : -1;
    const selBox = sel >= 0 ? BOX_INDEX[sel] : -1;
    const selVal = sel >= 0 ? g.board[sel] : 0;

    const conflicts = getConflictIndices(g.board);
    const cells = els.sudokuBoard.children;

    for (let i = 0; i < 81; i++) {
      const cell = cells[i];
      const val = g.board[i];
      const isGiven = puzzle[i] !== 0;
      const isHinted = !isGiven && g.hinted.has(i);

      cell.className = 'sdk-cell';
      if (isGiven) {
        cell.classList.add('is-given');
      } else if (isHinted) {
        cell.classList.add('is-hinted');
      } else if (val !== 0) {
        cell.classList.add('is-player');
      }

      const r = ROW_INDEX[i];
      const c = COL_INDEX[i];
      const b = BOX_INDEX[i];
      if (i === sel) {
        cell.classList.add('is-selected');
      } else if (sel >= 0 && (r === selRow || c === selCol || b === selBox)) {
        cell.classList.add('is-peer');
      }
      if (selVal !== 0 && val === selVal && i !== sel) {
        cell.classList.add('is-same');
      }

      let cellStateNote = '';
      if (val !== 0 && !isGiven && !isHinted) {
        if (g.autoCheck) {
          if (val !== solution[i]) {
            cell.classList.add('is-wrong');
            cellStateNote = ', your mistake — press Erase to delete';
          } else {
            cellStateNote = ', your entry';
          }
        } else if (conflicts.has(i)) {
          cell.classList.add('is-conflict');
          cellStateNote = ', duplicate entry';
        } else {
          cellStateNote = ', your entry';
        }
      } else if (isGiven) {
        cellStateNote = ', fixed game clue (locked)';
      } else if (isHinted) {
        cellStateNote = ', computer hint (locked)';
      }

      cell.setAttribute(
        'aria-label',
        `Row ${r + 1}, Column ${c + 1}${val !== 0 ? ', value ' + val + cellStateNote : ', empty'}`
      );

      if (val !== 0) {
        cell.textContent = String(val);
      } else if (g.notes[i].size > 0) {
        let html = '<div class="sdk-notes-grid">';
        for (let d = 1; d <= 9; d++) {
          const has = g.notes[i].has(d);
          const hl = has && selVal === d ? ' is-hl' : '';
          html += `<span class="sdk-note-digit${hl}">${has ? d : ''}</span>`;
        }
        html += '</div>';
        cell.innerHTML = html;
      } else {
        cell.textContent = '';
      }
    }

    // Number pad remaining counts
    const counts = new Array(10).fill(0);
    for (let i = 0; i < 81; i++) {
      if (g.board[i] !== 0) counts[g.board[i]]++;
    }
    for (let d = 1; d <= 9; d++) {
      const rem = Math.max(0, 9 - counts[d]);
      const remEl = $(`npRem${d}`);
      const btn = els.numberPad.querySelector(`[data-digit="${d}"]`);
      if (remEl) remEl.textContent = rem === 0 ? '✓' : String(rem);
      if (btn) btn.classList.toggle('is-done', rem === 0);
    }

    // Progress display
    const prog = countProgress(g);
    const shownCount = g.autoCheck ? prog.correct : prog.filled;
    const shownLabel = g.autoCheck
      ? `${shownCount} of ${prog.total} numbers solved`
      : `${shownCount} of ${prog.total} filled`;
    const pct = Math.round((shownCount / prog.total) * 100);

    els.progressSummary.textContent = shownLabel;
    els.mobileProgressText.textContent = shownLabel;
    els.progressPercent.textContent = `${pct}%`;
    els.progressFill.style.width = `${pct}%`;
    els.progressBar.setAttribute('aria-valuenow', String(pct));

    const mistakeCount = g.mistakes || 0;
    els.gameMistakes.textContent = String(mistakeCount);
    els.mobileMistakes.textContent = String(mistakeCount);
    els.mistakesBox.classList.toggle('has-mistakes', mistakeCount > 0);
    els.mobileMistakesBox.classList.toggle('has-mistakes', mistakeCount > 0);

    const detailParts = [`${g.puzzleData.clues} starting clues`];
    if (g.autoCheck && prog.wrong > 0) detailParts.push(`${prog.wrong} to delete`);
    else if (!g.autoCheck && conflicts.size > 0) detailParts.push(`conflict on board`);
    detailParts.push(`${g.hintsUsed} hint${g.hintsUsed === 1 ? '' : 's'}`);
    if (!g.autoCheck) detailParts.push('auto-check off');
    els.progressDetail.textContent = detailParts.join(' · ');

    els.undoBtn.disabled = g.history.length === 0 || g.completed || g.paused;
    els.eraseBtn.disabled = (
      g.completed ||
      g.paused ||
      g.selectedIdx < 0 ||
      isLockedCell(g, g.selectedIdx) ||
      (g.board[g.selectedIdx] === 0 && g.notes[g.selectedIdx].size === 0)
    );

    updateTimerDisplay();
    renderAttemptsList();
  }

  function renderAttemptsList() {
    const g = state.activeGame;
    if (!g) return;

    const saves = getAllSaves()[gameKey(g.level, g.gameNumber)] || {};
    const results = getGameResults(g.level, g.gameNumber);

    const rows = [];

    // Solved attempts
    results.forEach(r => {
      const m = r.mistakes || 0;
      const meta = [];
      if (m > 0) meta.push(`${m} mistake${m === 1 ? '' : 's'}`);
      if (r.hintsUsed > 0) meta.push(`${r.hintsUsed} hint${r.hintsUsed === 1 ? '' : 's'}`);
      rows.push({
        type: 'solved',
        name: r.name,
        text: `${r.totalToSolve} of ${r.totalToSolve} solved${meta.length ? ' · ' + meta.join(' · ') : ''}`,
        timeSec: r.elapsedSec,
        isCurrent: false,
        badge: 'Solved'
      });
    });

    // In-progress players saved on this device
    Object.values(saves).forEach(s => {
      if (s.completed) return;
      const isCurr = playerKey(s.name) === playerKey(g.playerName);
      if (isCurr) return; // current player added live below
      const m = s.mistakes || 0;
      rows.push({
        type: 'progress',
        name: s.name,
        text: `${s.correctCount} of ${s.totalToSolve} solved · ${m} mistake${m === 1 ? '' : 's'}`,
        correctCount: s.correctCount || 0,
        timeSec: s.elapsedMs / 1000,
        isCurrent: false,
        badge: 'In Progress'
      });
    });

    // Current live player (if not yet solved)
    if (!g.completed) {
      const prog = countProgress(g);
      const m = g.mistakes || 0;
      rows.push({
        type: 'current',
        name: g.playerName,
        text: g.autoCheck
          ? `${prog.correct} of ${prog.total} solved · ${m} mistake${m === 1 ? '' : 's'}`
          : `${prog.filled} of ${prog.total} filled · ${m} mistake${m === 1 ? '' : 's'}`,
        correctCount: g.autoCheck ? prog.correct : prog.filled,
        timeSec: getCurrentElapsedMs() / 1000,
        isCurrent: true,
        badge: 'Playing'
      });
    }

    // Sort: solved first (fastest time), then current, then other in-progress (most solved, fastest time)
    rows.sort((a, b) => {
      const rank = r => (r.type === 'solved' ? 0 : (r.isCurrent ? 1 : 2));
      if (rank(a) !== rank(b)) return rank(a) - rank(b);
      if (a.type === 'solved') return a.timeSec - b.timeSec;
      if ((b.correctCount || 0) !== (a.correctCount || 0)) {
        return (b.correctCount || 0) - (a.correctCount || 0);
      }
      return a.timeSec - b.timeSec;
    });

    els.attemptsList.innerHTML = '';
    if (rows.length === 0) {
      els.attemptsList.innerHTML = '<li class="sdk-attempt-empty">Be the first to finish this puzzle!</li>';
      return;
    }

    rows.slice(0, 12).forEach((row, idx) => {
      const li = document.createElement('li');
      li.className = 'sdk-attempt-item';
      if (row.type === 'solved') li.classList.add('is-solved');
      if (row.isCurrent) li.classList.add('is-current');
      const prefix = row.type === 'solved' && idx === 0 ? '🏆 ' : '';
      li.innerHTML = `
        <div class="att-left">
          <div class="att-name">${prefix}${escapeHtml(row.name)}</div>
          <div class="att-prog">${escapeHtml(row.text)}</div>
        </div>
        <div class="att-right">
          <div class="att-time">${formatTime(row.timeSec)}</div>
          <span class="att-badge">${escapeHtml(row.badge)}</span>
        </div>
      `;
      els.attemptsList.appendChild(li);
    });
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, ch => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[ch]));
  }

  function selectCell(idx) {
    const g = state.activeGame;
    if (!g || g.paused) return;
    g.selectedIdx = idx;
    renderGame();
  }

  function pushHistory(g, idx) {
    g.history.push({
      idx,
      val: g.board[idx],
      notes: Array.from(g.notes[idx]),
      hinted: g.hinted.has(idx)
    });
    if (g.history.length > 200) g.history.shift();
  }

  function clearPeerNotes(g, idx, digit) {
    const r = ROW_INDEX[idx];
    const c = COL_INDEX[idx];
    const br = ((r / 3) | 0) * 3;
    const bc = ((c / 3) | 0) * 3;
    for (let k = 0; k < 9; k++) {
      g.notes[r * 9 + k].delete(digit);
      g.notes[k * 9 + c].delete(digit);
    }
    for (let dr = 0; dr < 3; dr++) {
      for (let dc = 0; dc < 3; dc++) {
        g.notes[(br + dr) * 9 + (bc + dc)].delete(digit);
      }
    }
  }

  function isLockedCell(g, idx) {
    return idx >= 0 && (g.puzzleData.puzzle[idx] !== 0 || g.hinted.has(idx));
  }

  function handleDigitInput(digit) {
    const g = state.activeGame;
    if (!g || g.paused || g.completed) return;
    const idx = g.selectedIdx;
    if (idx < 0) return;
    if (isLockedCell(g, idx)) {
      showToast(g.puzzleData.puzzle[idx] !== 0
        ? 'Given clue is locked and cannot be changed.'
        : 'Hinted number is locked and cannot be changed.');
      return;
    }

    if (g.notesMode) {
      if (g.board[idx] !== 0) {
        pushHistory(g, idx);
        g.board[idx] = 0;
      } else {
        pushHistory(g, idx);
      }
      if (g.notes[idx].has(digit)) g.notes[idx].delete(digit);
      else g.notes[idx].add(digit);
      renderGame();
      persistCurrentGame();
      return;
    }

    pushHistory(g, idx);
    if (g.board[idx] === digit) {
      g.board[idx] = 0;
    } else {
      g.board[idx] = digit;
      g.notes[idx].clear();
      if (digit !== g.puzzleData.solution[idx]) {
        g.mistakes++;
      } else {
        clearPeerNotes(g, idx, digit);
      }
    }

    renderGame();
    persistCurrentGame();
    checkWin();
  }

  function handleErase() {
    const g = state.activeGame;
    if (!g || g.paused || g.completed) return;
    const idx = g.selectedIdx;
    if (idx < 0) return;
    if (isLockedCell(g, idx)) {
      showToast(g.puzzleData.puzzle[idx] !== 0
        ? 'Given clue is locked and cannot be deleted.'
        : 'Hinted number is locked and cannot be deleted.');
      return;
    }
    if (g.board[idx] === 0 && g.notes[idx].size === 0) return;

    pushHistory(g, idx);
    g.board[idx] = 0;
    g.notes[idx].clear();
    renderGame();
    persistCurrentGame();
  }

  function handleUndo() {
    const g = state.activeGame;
    if (!g || g.paused || g.completed || g.history.length === 0) return;
    // Skip any history entries touching locked (given or hinted) cells
    while (g.history.length > 0 && isLockedCell(g, g.history[g.history.length - 1].idx)) {
      g.history.pop();
    }
    if (g.history.length === 0) {
      renderGame();
      return;
    }
    const last = g.history.pop();
    g.board[last.idx] = last.val;
    g.notes[last.idx] = new Set(last.notes);
    g.selectedIdx = last.idx;
    renderGame();
    persistCurrentGame();
  }

  function handleHint() {
    const g = state.activeGame;
    if (!g || g.paused || g.completed) return;
    const { puzzle, solution } = g.puzzleData;

    let target = -1;
    if (g.selectedIdx >= 0 && puzzle[g.selectedIdx] === 0 && !g.hinted.has(g.selectedIdx) && g.board[g.selectedIdx] !== solution[g.selectedIdx]) {
      target = g.selectedIdx;
    } else {
      const candidates = [];
      for (let i = 0; i < 81; i++) {
        if (puzzle[i] === 0 && !g.hinted.has(i) && g.board[i] !== solution[i]) candidates.push(i);
      }
      if (candidates.length === 0) return;
      target = candidates[Math.floor(Math.random() * candidates.length)];
    }

    const val = solution[target];
    g.board[target] = val;
    g.notes[target].clear();
    g.hinted.add(target);
    g.hintsUsed++;
    g.selectedIdx = target;
    // Remove earlier undo entries targeting this now-locked hint cell
    g.history = g.history.filter(h => h.idx !== target);
    clearPeerNotes(g, target, val);

    renderGame();
    persistCurrentGame();
    checkWin();
  }

  function syncToolButtons() {
    const g = state.activeGame;
    if (!g) return;
    els.notesBtn.classList.toggle('active', g.notesMode);
    els.notesBtn.setAttribute('aria-pressed', g.notesMode ? 'true' : 'false');
    els.notesState.textContent = g.notesMode ? 'On' : 'Off';

    els.checkBtn.classList.toggle('active', g.autoCheck);
    els.checkBtn.setAttribute('aria-pressed', g.autoCheck ? 'true' : 'false');
    els.checkState.textContent = g.autoCheck ? 'On' : 'Off';
  }

  function toggleNotes() {
    const g = state.activeGame;
    if (!g || g.paused || g.completed) return;
    g.notesMode = !g.notesMode;
    syncToolButtons();
  }

  function toggleAutoCheck() {
    const g = state.activeGame;
    if (!g) return;
    g.autoCheck = !g.autoCheck;
    syncToolButtons();
    renderGame();
    persistCurrentGame();
  }

  function togglePause() {
    const g = state.activeGame;
    if (!g || g.completed) return;
    if (g.paused) {
      g.paused = false;
      els.pauseOverlay.hidden = true;
      els.pauseBtn.querySelector('span:last-child').textContent = 'Pause';
      startTimer();
    } else {
      stopTimer();
      g.paused = true;
      els.pauseOverlay.hidden = false;
      els.pauseBtn.querySelector('span:last-child').textContent = 'Resume';
      persistCurrentGame();
    }
  }

  function handleResetPuzzle() {
    const g = state.activeGame;
    if (!g) return;
    if (!window.confirm('Reset this puzzle board and timer? Your solved records stay safe.')) return;
    stopTimer();
    g.board = g.puzzleData.puzzle.slice();
    g.notes = Array.from({ length: 81 }, () => new Set());
    g.hinted = new Set();
    g.history = [];
    g.elapsedMs = 0;
    g.mistakes = 0;
    g.hintsUsed = 0;
    g.paused = false;
    g.completed = false;
    g.selectedIdx = findFirstEmpty(g.board);
    els.pauseOverlay.hidden = true;
    els.pauseBtn.querySelector('span:last-child').textContent = 'Pause';
    renderGame();
    persistCurrentGame();
    startTimer();
    showToast('Puzzle reset.');
  }

  function checkWin() {
    const g = state.activeGame;
    if (!g || g.completed) return;
    const prog = countProgress(g);
    if (prog.correct !== prog.total) return;

    stopTimer();
    g.completed = true;
    const finalSec = Math.max(1, Math.round(g.elapsedMs / 1000));
    removeSave(g.level, g.gameNumber, g.playerName);

    const isBest = recordResult(g.level, g.gameNumber, {
      name: g.playerName,
      elapsedSec: finalSec,
      hintsUsed: g.hintsUsed,
      mistakes: g.mistakes,
      totalToSolve: prog.total,
      completedAt: new Date().toISOString()
    });

    renderGame();
    triggerConfetti();

    const info = LEVEL_INFO[g.level];
    els.winModalEyebrow.textContent = `Level ${g.level} · ${info.name} · Game #${g.gameNumber}`;
    els.winPlayerLine.textContent = `Wonderful job, ${g.playerName}!`;
    els.winTime.textContent = formatTime(finalSec);
    els.winSolved.textContent = `${prog.total} / ${prog.total}`;
    els.winMistakes.textContent = String(g.mistakes || 0);
    els.winHints.textContent = String(g.hintsUsed);
    els.winBestNote.hidden = !isBest;
    els.winNextBtn.hidden = g.gameNumber >= 100;
    els.winModal.hidden = false;
  }

  // ------------------------------------------------------------------------
  // 8. EVENT LISTENERS
  // ------------------------------------------------------------------------
  document.querySelectorAll('.sdk-level-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      state.selectedLevel = Number(tab.dataset.level);
      renderLobby();
    });
  });

  document.querySelectorAll('.sdk-filter-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      state.filter = chip.dataset.filter;
      document.querySelectorAll('.sdk-filter-chip').forEach(c => c.classList.toggle('active', c === chip));
      renderLobby();
    });
  });

  els.jumpGameForm.addEventListener('submit', e => {
    e.preventDefault();
    const num = Number(els.jumpGameInput.value);
    if (!Number.isInteger(num) || num < 1 || num > 100) {
      showToast('Enter a game number from 1 to 100.');
      return;
    }
    els.jumpGameInput.value = '';
    openStartModal(state.selectedLevel, num);
  });

  els.brandHomeBtn.addEventListener('click', showLobby);
  els.backToLobbyBtn.addEventListener('click', showLobby);

  els.headerPlayerBtn.addEventListener('click', () => {
    if (state.activeGame && !els.gameView.hidden) {
      persistCurrentGame();
      stopTimer();
      openStartModal(state.activeGame.level, state.activeGame.gameNumber, true);
    } else {
      const next = window.prompt('Enter your player name:', state.currentPlayer || '');
      if (next !== null) {
        const clean = savePlayerName(next);
        if (clean) {
          state.currentPlayer = clean;
          updateHeaderPlayer();
          renderLobby();
          showToast(`Playing as ${clean}`);
        }
      }
    }
  });

  els.switchPlayerBtn.addEventListener('click', () => {
    const g = state.activeGame;
    if (!g) return;
    persistCurrentGame();
    stopTimer();
    openStartModal(g.level, g.gameNumber, true);
  });

  els.copyLinkTopBtn.addEventListener('click', () => {
    const g = state.activeGame;
    if (!g) return;
    const link = buildShareUrl(g.level, g.gameNumber);
    copyText(link, `Copied link for Level ${g.level} · Game #${g.gameNumber}!`);
  });

  els.shareProgressBtn.addEventListener('click', () => {
    const g = state.activeGame;
    if (!g) return;
    const prog = countProgress(g);
    const link = buildShareUrl(g.level, g.gameNumber);
    const status = g.completed
      ? `solved all ${prog.total}/${prog.total} numbers in ${formatTime(g.elapsedMs / 1000)} with ${g.mistakes || 0} mistake${(g.mistakes || 0) === 1 ? '' : 's'}`
      : `is at ${prog.correct} of ${prog.total} numbers solved (${formatTime(getCurrentElapsedMs() / 1000)}, ${g.mistakes || 0} mistake${(g.mistakes || 0) === 1 ? '' : 's'})`;
    const msg = `Sudoku Challenge! ${g.playerName} ${status} on Level ${g.level} (${LEVEL_INFO[g.level].name}) · Game #${g.gameNumber}. Play the exact same puzzle: ${link}`;
    copyText(msg, 'Progress & challenge link copied!');
  });

  els.undoBtn.addEventListener('click', handleUndo);
  els.eraseBtn.addEventListener('click', handleErase);
  els.notesBtn.addEventListener('click', toggleNotes);
  els.hintBtn.addEventListener('click', handleHint);
  els.checkBtn.addEventListener('click', toggleAutoCheck);
  els.pauseBtn.addEventListener('click', togglePause);
  els.resumeBtn.addEventListener('click', togglePause);
  els.resetGameBtn.addEventListener('click', handleResetPuzzle);

  // Start modal events
  els.closeStartModal.addEventListener('click', () => {
    const wasInGame = state.activeGame && !els.gameView.hidden && !state.activeGame.completed;
    closeStartModal();
    if (wasInGame && !state.activeGame.paused) startTimer();
  });
  els.playerNameInput.addEventListener('input', updateResumeBanner);
  els.startGameForm.addEventListener('submit', e => {
    e.preventDefault();
    startOrResumeGame(false);
  });
  els.startFreshBtn.addEventListener('click', () => startOrResumeGame(true));
  els.modalCopyLinkBtn.addEventListener('click', () => {
    if (!state.pendingGame) return;
    const link = buildShareUrl(state.pendingGame.level, state.pendingGame.gameNumber);
    copyText(link, `Copied link for Level ${state.pendingGame.level} · Game #${state.pendingGame.gameNumber}!`);
  });

  // Win modal events
  els.closeWinModal.addEventListener('click', () => { els.winModal.hidden = true; });
  els.winShareBtn.addEventListener('click', () => {
    const g = state.activeGame;
    if (!g) return;
    const link = buildShareUrl(g.level, g.gameNumber);
    const msg = `🏆 ${g.playerName} solved Sudoku Level ${g.level} (${LEVEL_INFO[g.level].name}) · Game #${g.gameNumber} in ${formatTime(g.elapsedMs / 1000)} (${g.puzzleData.totalToSolve}/${g.puzzleData.totalToSolve} numbers, ${g.mistakes || 0} mistake${(g.mistakes || 0) === 1 ? '' : 's'})! Try the same puzzle: ${link}`;
    copyText(msg, 'Result copied! Ready to share.');
  });
  els.winNextBtn.addEventListener('click', () => {
    const g = state.activeGame;
    if (!g || g.gameNumber >= 100) return;
    els.winModal.hidden = true;
    openStartModal(g.level, g.gameNumber + 1, false);
  });
  els.winSwitchBtn.addEventListener('click', () => {
    const g = state.activeGame;
    if (!g) return;
    els.winModal.hidden = true;
    openStartModal(g.level, g.gameNumber, true);
  });
  els.winLobbyBtn.addEventListener('click', () => {
    els.winModal.hidden = true;
    showLobby();
  });

  // Keyboard support
  document.addEventListener('keydown', e => {
    if (!els.startModal.hidden || !els.winModal.hidden || els.gameView.hidden) return;
    const g = state.activeGame;
    if (!g) return;

    if (e.key === 'p' || e.key === 'P') {
      togglePause();
      return;
    }
    if (g.paused || g.completed) return;

    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      handleUndo();
      return;
    }

    if (e.key >= '1' && e.key <= '9') {
      e.preventDefault();
      handleDigitInput(Number(e.key));
      return;
    }

    if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') {
      e.preventDefault();
      handleErase();
      return;
    }

    if (e.key === 'n' || e.key === 'N') {
      e.preventDefault();
      toggleNotes();
      return;
    }

    const move = { ArrowUp: -9, ArrowDown: 9, ArrowLeft: -1, ArrowRight: 1, w: -9, s: 9, a: -1, d: 1 }[e.key];
    if (move !== undefined) {
      e.preventDefault();
      const idx = g.selectedIdx < 0 ? 0 : g.selectedIdx;
      const r = ROW_INDEX[idx];
      const c = COL_INDEX[idx];
      let nr = r, nc = c;
      if (move === -9) nr = (r + 8) % 9;
      if (move === 9) nr = (r + 1) % 9;
      if (move === -1) nc = (c + 8) % 9;
      if (move === 1) nc = (c + 1) % 9;
      g.selectedIdx = nr * 9 + nc;
      renderGame();
    }
  });

  // Auto-save when closing/switching tabs
  window.addEventListener('beforeunload', persistCurrentGame);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) persistCurrentGame();
  });

  // ------------------------------------------------------------------------
  // 9. INITIALIZE FROM URL PARAMS (Direct friend challenge link support)
  // ------------------------------------------------------------------------
  function init() {
    updateHeaderPlayer();
    const params = new URLSearchParams(window.location.search);
    const paramLevel = Number(params.get('level'));
    const paramGame = Number(params.get('game'));

    if (paramLevel >= 1 && paramLevel <= 5) {
      state.selectedLevel = paramLevel;
    }
    renderLobby();

    if (
      Number.isInteger(paramLevel) && paramLevel >= 1 && paramLevel <= 5 &&
      Number.isInteger(paramGame) && paramGame >= 1 && paramGame <= 100
    ) {
      openStartModal(paramLevel, paramGame, false);
    }
  }

  init();
})();
