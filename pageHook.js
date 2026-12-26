/* ChessVision — Chess.com board bridge (MAIN world).
   Uses the stable chessboard game API instead of piece images/CSS selectors.
   Native markings make hints survive board flips, resizing and theme changes. */
(() => {
  'use strict';

  if (window.__chessVisionPageCleanup) {
    try { window.__chessVisionPageCleanup(); } catch (_) {}
  }

  const CHANNEL = 'ChessVision';
  let timer = null;
  let lastSignature = '';
  let arrowKey = null;
  let arrowFen = '';

  function context() {
    const board = document.querySelector('wc-chess-board');
    const game = board && board.game;
    if (!game || typeof game.getFEN !== 'function') return null;
    return { board, game };
  }

  function liveGame() {
    return /^https:\/\/www\.chess\.com\/game\/\d+(?:[/?#]|$)/.test(location.href);
  }

  function clearArrow() {
    if (!arrowKey) return;
    const ctx = context();
    try {
      if (ctx && ctx.game.markings) ctx.game.markings.removeOne(arrowKey);
    } catch (_) {}
    arrowKey = null;
    arrowFen = '';
  }

  function drawArrow(data) {
    const ctx = context();
    if (!ctx || !liveGame()) return;
    let fen = '';
    try { fen = ctx.game.getFEN(); } catch (_) {}
    if (!fen || fen !== data.fen) return;
    const move = String(data.move || '');
    if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(move)) return;

    clearArrow();
    try {
      const marking = ctx.game.markings.factory.buildStandardArrow(
        move.slice(0, 2), move.slice(2, 4)
      );
      arrowKey = ctx.game.markings.addOne(marking);
      arrowFen = fen;
    } catch (_) {
      arrowKey = null;
      arrowFen = '';
    }
  }

  function onMessage(event) {
    if (event.source !== window) return;
    const data = event.data;
    if (!data || data.channel !== CHANNEL || data.from !== 'content') return;
    if (data.type === 'draw') drawArrow(data);
    else if (data.type === 'clear') clearArrow();
    else if (data.type === 'ping') {
      lastSignature = '';
      tick();
    }
  }

  function readState() {
    const ctx = context();
    if (!ctx) {
      return {
        channel: CHANNEL, from: 'page', type: 'state', ready: false,
        live: liveGame(), href: location.href,
      };
    }

    const game = ctx.game;
    let fen = '';
    let turn = 0;
    let playingAs = 0;
    let over = false;
    let legalMoves = [];
    try { fen = game.getFEN(); } catch (_) {}
    try { turn = Number(game.getTurn()) || 0; } catch (_) {}
    try { playingAs = Number(game.getPlayingAs()) || 0; } catch (_) {}
    try { over = !!game.isGameOver(); } catch (_) {}
    try { legalMoves = game.getLegalMoves() || []; } catch (_) {}

    return {
      channel: CHANNEL, from: 'page', type: 'state', ready: true,
      live: liveGame(), href: location.href,
      fen, turn, playingAs, over, legalMoves,
    };
  }

  function tick() {
    const state = readState();
    const signature = [
      state.ready, state.live, state.href, state.fen,
      state.turn, state.playingAs, state.over,
    ].join('|');

    // Never leave a hint on a different position, even if the engine/content
    // script is busy or the page navigated in the meantime.
    if (arrowFen && arrowFen !== state.fen) clearArrow();
    if (!state.live || state.over) clearArrow();

    if (signature === lastSignature) return;
    lastSignature = signature;
    try { window.postMessage(state, '*'); } catch (_) {}
  }

  window.addEventListener('message', onMessage);
  timer = setInterval(tick, 150);
  tick();

  window.__chessVisionPageCleanup = () => {
    if (timer) clearInterval(timer);
    timer = null;
    window.removeEventListener('message', onMessage);
    clearArrow();
  };
})();
