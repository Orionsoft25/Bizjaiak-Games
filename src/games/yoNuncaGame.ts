//games/yoNuncaGame.ts
import Phaser from "phaser";
import type { GamePlugin, GameSDK } from "../phaserRunner";

type DeckState = {
  order: string[];
  cursor: number;
  discard: string[];
};

type PhraseItem = {
  id: string;
  text: string;
  categories?: string[];
  extra?: {
    enabled?: boolean;
    weight?: number;
    [k: string]: unknown;
  };
};

type PackJson = {
  version: number;
  tier?: string;
  meta?: {
    title?: string;
    categoriesCatalog?: string[];
    [k: string]: unknown;
  };
  items: PhraseItem[];
};

type YNConfig = {
  startLives?: 3 | 5 | 7 | 10;
  endGame?:
  | { kind: "lastAlive" }
  | { kind: "firstDown" }
  | { kind: "rounds"; target: number };
};

type YNState = {
  phase: "round" | "gameOver";
  round: number;

  startLives: number;
  endGame:
  | { kind: "lastAlive" }
  | { kind: "firstDown" }
  | { kind: "rounds"; target: number };

  gameOver: boolean;

  phrase: string;
  phraseId: string | null;
  phraseById: Record<string, string>;
  phraseDeck: DeckState | null;

  lives: Record<string, number>;
  selectedPlayerIds: string[];

  affectedPlayerIds: string[];
  eliminatedIds: string[];
  newlyEliminatedIds: string[];

  winnerIds: string[];
};

function shuffleIds(ids: string[], rng: GameSDK["rng"]) {
  const a = [...ids];
  for (let i = a.length - 1; i > 0; i--) {
    const j = rng.int(0, i);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}



function makeDeck(ids: string[], rng: GameSDK["rng"]): DeckState {
  return { order: shuffleIds(ids, rng), cursor: 0, discard: [] };
}

function drawId(
  deck: DeckState,
  rng: GameSDK["rng"],
  opts?: { discardOnDraw?: boolean }
): { deck: DeckState; id: string | null } {
  const discardOnDraw = opts?.discardOnDraw ?? false;

  if (deck.cursor < deck.order.length) {
    const id = deck.order[deck.cursor]!;
    return {
      deck: {
        ...deck,
        cursor: deck.cursor + 1,
        discard: discardOnDraw ? [...deck.discard, id] : deck.discard,
      },
      id,
    };
  }

  if (!deck.discard.length) return { deck, id: null };

  const fresh: DeckState = {
    order: shuffleIds(deck.discard, rng),
    cursor: 0,
    discard: [],
  };

  return drawId(fresh, rng, opts);
}

function normalizeText(input: unknown, opts?: { capitalize?: boolean }) {
  let s = typeof input === "string" ? input : String(input ?? "");

  s = s.replace(/\r\n?/g, "\n");
  s = s.replace(/[“”«»]/g, '"').replace(/[‘’]/g, "'");
  s = s.trim();
  s = s.replace(/\n{3,}/g, "\n\n");
  s = s.replace(/([^\n])\n([^\n])/g, "$1 $2");
  s = s.replace(/[ \t]{2,}/g, " ");
  s = s.replace(/ *\n\n */g, "\n\n");

  const doCap = opts?.capitalize !== false;
  if (doCap) {
    const idx = s.search(/[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/);
    if (idx >= 0) {
      const first = s[idx];
      const rest = s.slice(idx + 1);
      const hasUpperLater = /[A-ZÁÉÍÓÚÜÑ]/.test(rest);
      if (!hasUpperLater && /[a-záéíóúüñ]/.test(first)) {
        s = s.slice(0, idx) + first.toUpperCase() + s.slice(idx + 1);
      }
    }
  }

  return s;
}
function isValidDeckState(value: unknown): value is DeckState {
  if (!value || typeof value !== "object") return false;
  const v = value as DeckState;

  if (!Array.isArray(v.order)) return false;
  if (!Array.isArray(v.discard)) return false;
  if (typeof v.cursor !== "number" || !Number.isFinite(v.cursor)) return false;
  if (v.cursor < 0) return false;
  if (v.cursor > v.order.length) return false;

  if (v.order.some((x) => typeof x !== "string" || !x)) return false;
  if (v.discard.some((x) => typeof x !== "string" || !x)) return false;

  return true;
}

function sanitizeSelectedIds(ids: unknown, validIds: Set<string>, lives: Record<string, number>) {
  if (!Array.isArray(ids)) return [];
  return ids.filter(
    (id): id is string =>
      typeof id === "string" &&
      validIds.has(id) &&
      (lives[id] ?? 0) > 0
  );
}

function hasUsableHydratedState(st: YNState, playerIds: Set<string>) {
  if (!st) return false;
  if (!st.phrase || typeof st.phrase !== "string") return false;
  if (!st.phraseById || typeof st.phraseById !== "object") return false;

  const phraseKeys = Object.keys(st.phraseById);
  if (!phraseKeys.length) return false;

  if (!isValidDeckState(st.phraseDeck)) return false;

  for (const id of phraseKeys) {
    if (typeof st.phraseById[id] !== "string") return false;
  }

  if (!st.lives || typeof st.lives !== "object") return false;

  for (const pid of playerIds) {
    const lives = st.lives[pid];
    if (typeof lives !== "number" || !Number.isFinite(lives) || lives < 0) return false;
  }

  if (st.phraseId != null) {
    if (typeof st.phraseId !== "string") return false;
    if (!(st.phraseId in st.phraseById)) return false;
  }

  return true;
}
function emitUi(sdk: GameSDK, st: YNState) {
  const aliveIds = sdk.ctx.players
    .filter((p) => (st.lives[p.id] ?? 0) > 0)
    .map((p) => p.id);

  const helpText =
    st.phase === "gameOver"
      ? st.winnerIds.length > 1
        ? "Empate final."
        : "Tenemos ganador."
      : !aliveIds.length
        ? "Todos han caído."
        : st.endGame.kind === "firstDown"
          ? "La partida termina en cuanto caiga alguien."
          : "Toca a quienes sí lo han hecho y pulsa CONFIRMAR.";

  sdk.events.emit("ui:update", {
    game: "yoNunca",
    phase: st.phase,
    round: st.round,

    phrase: st.phrase,

    startLives: st.startLives,
    endGame: st.endGame,

    lives: st.lives,
    selectedPlayerIds: st.selectedPlayerIds,

    affectedPlayerIds: st.affectedPlayerIds,
    eliminatedIds: st.eliminatedIds,
    newlyEliminatedIds: st.newlyEliminatedIds,

    winnerIds: st.winnerIds,
    gameOver: st.gameOver,

    helpText,
    canConfirm: st.phase === "round",
  });
}

type PlayerNode = {
  id: string;
  root: Phaser.GameObjects.Container;
  hit: Phaser.GameObjects.Zone;
  bg: Phaser.GameObjects.Graphics;
  ring: Phaser.GameObjects.Graphics;
  pulse: Phaser.GameObjects.Graphics;
  nameText: Phaser.GameObjects.Text;
  heartIcon: Phaser.GameObjects.Text;
  heartsText: Phaser.GameObjects.Text;
};

export const YoNunca: GamePlugin = {
  id: "yoNunca",
  title: "Yo Nunca",
  minPlayers: 2,

  createInitialState(ctx) {
    const cfg = (ctx.settings ?? {}) as YNConfig;
    const startLives = cfg.startLives ?? 5;
    const endGame = cfg.endGame ?? { kind: "lastAlive" as const };

    const lives: Record<string, number> = {};
    for (const p of ctx.players) lives[p.id] = startLives;

    return {
      phase: "round",
      round: 1,

      startLives,
      endGame,

      gameOver: false,

      phrase: "Cargando frases…",
      phraseId: null,
      phraseById: {},
      phraseDeck: null,

      lives,
      selectedPlayerIds: [],

      affectedPlayerIds: [],
      eliminatedIds: [],
      newlyEliminatedIds: [],

      winnerIds: [],
    } satisfies YNState;
  },

  createScene: (sdk: GameSDK) =>
    new (class extends Phaser.Scene {
      private tableRoot!: Phaser.GameObjects.Container;
      private phraseText!: Phaser.GameObjects.Text;
      private playerNodes: PlayerNode[] = [];
      private layoutW = 0;
      private resolving = false;

      private _playCssTop: number | null = null;
      private _playCssBottom: number | null = null;
      private _playTopG: number | null = null;
      private _playBottomG: number | null = null;
      private _playAreaLockKey: string | null = null;
      private _playAreaLockedTopG: number | null = null;
      private _playAreaLockedBottomG: number | null = null;
      private _lastPhraseKey: string | null = null;
      private _phraseTweenKey: string | null = null;
      private _phraseBaseY = 0;
      private _phraseWrapWidth = 0;

      preload() {
        // Ajusta esta ruta si tu JSON real vive en otra carpeta.
        this.load.json("yo_nunca_phrases", "/yo-nunca/frases.json");
      }

      create() {
        const W = this.scale.width;
        const H = this.scale.height;
        this.layoutW = W;

        this.add.rectangle(W / 2, H / 2, W, H, 0x0b1220, 0.001);

        this.tableRoot = this.add.container(0, 0);
        this.tableRoot.setDepth(2);
        this.tableRoot.setVisible(false);

        this.phraseText = this.add
          .text(W / 2, 0, "", {
            fontFamily: "Inter, Arial",
            fontSize: "26px",
            fontStyle: "700",
            color: "#ffffff",
            align: "center",
            wordWrap: { width: Math.min(620, W - 32), useAdvancedWrap: true },
            lineSpacing: 4,
          })
          .setOrigin(0.5, 0.5);

        this.tableRoot.add([this.phraseText]);

        this.buildPlayers();
        this.scale.on("resize", this.onResize, this);

        const onLayoutEvt = (ev: any) => {
          const d = ev?.detail;
          const top = Number(d?.top);
          const bottom = Number(d?.bottom);

          if (!Number.isFinite(top) || !Number.isFinite(bottom)) return;
          if (bottom <= top + 40) return;

          const hadPlayArea = this._playTopG != null && this._playBottomG != null;

          this._playCssTop = top;
          this._playCssBottom = bottom;

          this.applyTableTransform();

          if (!hadPlayArea && this._playTopG != null && this._playBottomG != null) {
            this.renderFromState(sdk.getState<YNState>());
            return;
          }

          if (this._playTopG != null && this._playBottomG != null) {
            this.renderFromState(sdk.getState<YNState>());
          }
        };

        window.addEventListener("yn:layout:ready", onLayoutEvt);

        const setState = (fn: (s: YNState) => YNState) => {
          const next = fn(sdk.getState<YNState>());
          sdk.setState(next);
          emitUi(sdk, next);
          this.renderFromState(next);
        };

        const hydrateIfNeeded = () => {
          const st = sdk.getState<YNState>();
          const playerIds = new Set(sdk.ctx.players.map((p) => p.id));

          if (hasUsableHydratedState(st, playerIds)) {
            const selectedPlayerIds = sanitizeSelectedIds(st.selectedPlayerIds, playerIds, st.lives);
            const eliminatedIds = sdk.ctx.players
              .filter((p) => (st.lives[p.id] ?? 0) <= 0)
              .map((p) => p.id);

            const next: YNState = {
              ...st,
              selectedPlayerIds,
              affectedPlayerIds: Array.isArray(st.affectedPlayerIds)
                ? st.affectedPlayerIds.filter((id) => playerIds.has(id))
                : [],
              eliminatedIds,
              newlyEliminatedIds: Array.isArray(st.newlyEliminatedIds)
                ? st.newlyEliminatedIds.filter((id) => playerIds.has(id))
                : [],
              winnerIds: Array.isArray(st.winnerIds)
                ? st.winnerIds.filter((id) => playerIds.has(id))
                : [],
            };

            sdk.setState(next);
            return;
          }

          const json = this.cache.json.get("yo_nunca_phrases") as PackJson | undefined;
          const rawItems = json?.items ?? [];
          const items = rawItems.filter(
            (it) =>
              !!it &&
              typeof it.id === "string" &&
              !!it.id &&
              typeof it.text === "string" &&
              !!it.text.trim() &&
              it.extra?.enabled !== false
          );

          const phraseById: Record<string, string> = {};
          for (const it of items) phraseById[it.id] = normalizeText(it.text);

          let phraseDeck = makeDeck(items.map((x) => x.id), sdk.rng);
          const first = drawId(phraseDeck, sdk.rng, { discardOnDraw: true });
          phraseDeck = first.deck;

          const phraseId = first.id ?? null;
          const phrase = phraseId ? phraseById[phraseId] ?? "—" : "—";

          const safeLives: Record<string, number> = {};
          for (const p of sdk.ctx.players) {
            const raw = st.lives?.[p.id];
            safeLives[p.id] =
              typeof raw === "number" && Number.isFinite(raw) && raw >= 0
                ? Math.min(st.startLives, Math.max(0, raw))
                : st.startLives;
          }

          const next: YNState = {
            phase: "round",
            round: 1,

            startLives: st.startLives,
            endGame: st.endGame,

            gameOver: false,

            phraseById,
            phraseDeck,
            phraseId,
            phrase,

            lives: safeLives,
            selectedPlayerIds: [],

            affectedPlayerIds: [],
            eliminatedIds: sdk.ctx.players
              .filter((p) => (safeLives[p.id] ?? 0) <= 0)
              .map((p) => p.id),
            newlyEliminatedIds: [],

            winnerIds: [],
          };

          sdk.setState(next);
        };

        const hardReset = () => {
          sdk.clearSavedState();
          this.resolving = false;

          const base = sdk.getState<YNState>();
          const fresh: YNState = {
            ...base,
            selectedPlayerIds: [],
            affectedPlayerIds: [],
            newlyEliminatedIds: [],
            winnerIds: [],
            gameOver: false,
            phase: "round",
            round: 1,
          };

          sdk.setState(fresh);
          hydrateIfNeeded();

          const next = sdk.getState<YNState>();
          emitUi(sdk, next);
          this.renderFromState(next);
        };

        const onTogglePlayer = (payload: { playerId: string }) => {
          if (this.resolving) return;

          setState((s) => {
            if (s.phase !== "round") return s;

            const playerId = payload?.playerId;
            if (!playerId) return s;
            if ((s.lives[playerId] ?? 0) <= 0) return s;

            const cleanSelected = s.selectedPlayerIds.filter(
              (id) => (s.lives[id] ?? 0) > 0 && sdk.ctx.players.some((p) => p.id === id)
            );

            const already = cleanSelected.includes(playerId);
            return {
              ...s,
              selectedPlayerIds: already
                ? cleanSelected.filter((id) => id !== playerId)
                : [...cleanSelected, playerId],
            };
          });
        };

        const onConfirm = () => {
          const st = sdk.getState<YNState>();
          if (st.phase !== "round") return;
          if (this.resolving) return;

          this.resolving = true;

          const validPlayerIds = new Set(sdk.ctx.players.map((p) => p.id));
          const affected = st.selectedPlayerIds.filter(
            (id) => validPlayerIds.has(id) && (st.lives[id] ?? 0) > 0
          );
          const lives = { ...st.lives };

          for (const id of affected) {
            lives[id] = Math.max(0, (lives[id] ?? 0) - 1);
          }

          const eliminatedIds = sdk.ctx.players
            .filter((p) => (lives[p.id] ?? 0) <= 0)
            .map((p) => p.id);

          const prevAlive = sdk.ctx.players
            .filter((p) => (st.lives[p.id] ?? 0) > 0)
            .map((p) => p.id);

          const nextAlive = sdk.ctx.players
            .filter((p) => (lives[p.id] ?? 0) > 0)
            .map((p) => p.id);

          const newlyEliminatedIds = prevAlive.filter((id) => !nextAlive.includes(id));

          const afterDamage: YNState = {
            ...st,
            lives,
            affectedPlayerIds: affected,
            eliminatedIds,
            newlyEliminatedIds,
          };

          sdk.setState(afterDamage);
          emitUi(sdk, afterDamage);
          this.renderFromState(afterDamage);

          this.time.delayedCall(520, () => {
            const cur = sdk.getState<YNState>();

            let winnerIds: string[] = [];
            let gameOver = false;

            if (cur.endGame.kind === "lastAlive") {
              if (nextAlive.length <= 1) {
                gameOver = true;
                winnerIds = nextAlive;
              } else if (nextAlive.length === 0) {
                gameOver = true;
                winnerIds = [];
              }
            } else if (cur.endGame.kind === "firstDown") {
              if (newlyEliminatedIds.length > 0) {
                gameOver = true;
                const maxLives = sdk.ctx.players.reduce(
                  (m, p) => Math.max(m, cur.lives[p.id] ?? 0),
                  0
                );
                winnerIds = sdk.ctx.players
                  .filter((p) => (cur.lives[p.id] ?? 0) === maxLives)
                  .map((p) => p.id);
              }
            } else {
              const reachedRounds = cur.round >= cur.endGame.target;
              const survivalEnded = nextAlive.length <= 1;

              if (reachedRounds || survivalEnded) {
                gameOver = true;

                if (nextAlive.length === 1) {
                  winnerIds = nextAlive;
                } else if (nextAlive.length === 0) {
                  const maxLives = sdk.ctx.players.reduce(
                    (m, p) => Math.max(m, cur.lives[p.id] ?? 0),
                    0
                  );
                  winnerIds = sdk.ctx.players
                    .filter((p) => (cur.lives[p.id] ?? 0) === maxLives)
                    .map((p) => p.id);
                } else {
                  const maxLives = sdk.ctx.players.reduce(
                    (m, p) => Math.max(m, cur.lives[p.id] ?? 0),
                    0
                  );
                  winnerIds = sdk.ctx.players
                    .filter((p) => (cur.lives[p.id] ?? 0) === maxLives)
                    .map((p) => p.id);
                }
              }
            }

            if (gameOver) {
              const next: YNState = {
                ...cur,
                phase: "gameOver",
                gameOver: true,
                winnerIds,
                selectedPlayerIds: [],
              };
              sdk.setState(next);
              emitUi(sdk, next);
              this.renderFromState(next);
              this.resolving = false;
              return;
            }

            let phraseDeck = cur.phraseDeck;
            let phraseId = cur.phraseId;
            let phrase = cur.phrase;

            if (phraseDeck) {
              const d = drawId(phraseDeck, sdk.rng, { discardOnDraw: true });
              phraseDeck = d.deck;
              phraseId = d.id ?? null;
              phrase = phraseId ? cur.phraseById[phraseId] ?? "—" : "—";
            }

            const next: YNState = {
              ...cur,
              round: cur.round + 1,
              phraseDeck,
              phraseId,
              phrase,
              selectedPlayerIds: [],
              affectedPlayerIds: [],
              newlyEliminatedIds: [],
            };

            this.resolving = false;
            sdk.setState(next);
            emitUi(sdk, next);
            this.renderFromState(next);
          });
        };

        sdk.events.on("yoNunca:togglePlayer", onTogglePlayer);
        sdk.events.on("yoNunca:confirm", onConfirm);
        sdk.events.on("yoNunca:reset", hardReset);

        this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
          sdk.events.off("yoNunca:togglePlayer", onTogglePlayer);
          sdk.events.off("yoNunca:confirm", onConfirm);
          sdk.events.off("yoNunca:reset", hardReset);
          this.scale.off("resize", this.onResize, this);
          window.removeEventListener("yn:layout:ready", onLayoutEvt);
        });

        hydrateIfNeeded();
        const st0 = sdk.getState<YNState>();
        emitUi(sdk, st0);
        this.renderFromState(st0);
      }

      private onResize(gameSize: Phaser.Structs.Size) {
        this.layoutW = gameSize.width;
        this.phraseText.setWordWrapWidth(Math.min(620, this.layoutW - 32), true);

        this._playAreaLockKey = null;
        this._playAreaLockedTopG = null;
        this._playAreaLockedBottomG = null;

        this.applyTableTransform();

        if (this._playTopG == null || this._playBottomG == null) return;
        this.renderFromState(sdk.getState<YNState>());
      }

      private buildPlayers() {
        for (const node of this.playerNodes) {
          node.hit.destroy(true);
          node.root.destroy(true);
        }
        this.playerNodes = [];

        for (const p of sdk.ctx.players) {
          const bg = this.add.graphics();
          const ring = this.add.graphics();
          const pulse = this.add.graphics();

          const dpr = Math.min(window.devicePixelRatio || 1, 2);

          const nameText = this.add
            .text(0, -10, p.name, {
              fontFamily: "Inter, Arial",
              fontSize: "15px",
              fontStyle: "700",
              color: "#ffffff",
              align: "center",
              wordWrap: { width: 132, useAdvancedWrap: true },
            })
            .setOrigin(0.5)
            .setResolution(dpr);

          const heartIcon = this.add
            .text(-4, 16, "♥", {
              fontFamily: "Inter, Arial",
              fontSize: "20px",
              fontStyle: "700",
              color: "#ffffff",
            })
            .setOrigin(1, 0.5)
            .setResolution(dpr);

          const heartsText = this.add
            .text(2, 16, "", {
              fontFamily: "Inter, Arial",
              fontSize: "18px",
              fontStyle: "700",
              color: "#ffffff",
            })
            .setOrigin(0, 0.5)
            .setResolution(dpr);

          const root = this.add.container(0, 0, [pulse, ring, bg, nameText, heartIcon, heartsText]);

          const W = 148;
          const H = 74;

          root.setSize(W, H);

          const hit = this.add.zone(0, 0, W, H);
          hit.setOrigin(0.5);
          hit.setInteractive({ useHandCursor: true });

          hit.on("pointerup", () => {
            sdk.events.emit("yoNunca:togglePlayer", { playerId: p.id });
          });

          this.playerNodes.push({
            id: p.id,
            root,
            hit,
            bg,
            ring,
            pulse,
            nameText,
            heartIcon,
            heartsText,
          });
        }

        this.tableRoot.add(this.playerNodes.flatMap((n) => [n.hit, n.root]));
        this.relayoutPlayers();
      }

      private relayoutPlayers() {
        if (this._playTopG == null || this._playBottomG == null) return;

        const W = this.layoutW;
        const H = Math.max(80, this._playBottomG - this._playTopG);

        const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));

        const sidePad = clamp(W * 0.05, 14, 24);

        /* 🔹 Dividimos el playArea en dos zonas estables */
        const phraseZoneH = clamp(H * 0.22, 60, 120);
        const gridZoneTop = phraseZoneH;
        const gridZoneBottom = H;

        const gridTop = gridZoneTop + clamp(H * 0.02, 8, 14);
        const gridBottom = gridZoneBottom - clamp(H * 0.03, 10, 18);
        const gridH = Math.max(80, gridBottom - gridTop);

        /* 🔹 caja fija de frase: guardamos base, pero no recolocamos el text aquí */
        this._phraseWrapWidth = Math.min(620, W - sidePad * 2);
        this._phraseBaseY = phraseZoneH * 0.5;

        const count = this.playerNodes.length;

        const cols = Math.ceil(Math.sqrt(count));

        const rows = Math.ceil(count / cols);

        const cardH = 60;
        const gapXBase = cols >= 5 ? 10 : cols === 4 ? 12 : 14;

        const maxRowSlots = Math.min(cols, count);
        const usableW = Math.max(120, W - sidePad * 2);
        const rawCardW = Math.floor(
          clamp(
            (usableW - (maxRowSlots - 1) * gapXBase) / Math.max(1, maxRowSlots),
            cols >= 5 ? 96 : cols === 4 ? 108 : 118,
            148
          )
        );

        const cardW = Math.max(
          cols >= 5 ? 94 : cols === 4 ? 106 : 116,
          rawCardW - 6
        );

        const gapX = Math.floor(
          clamp(
            (usableW - maxRowSlots * cardW) / Math.max(1, maxRowSlots - 1),
            6,
            gapXBase
          )
        );

        const gapY = Math.floor(
          clamp(
            rows >= 4 ? 38 : rows === 3 ? 52 : 72,
            34,
            80
          )
        );

        const nameSize = Phaser.Math.Clamp(Math.round(cardW * 0.12), 11, 16);
        const lifeSize = Phaser.Math.Clamp(Math.round(cardW * 0.14), 12, 18);

        this.playerNodes.forEach((node) => {
          node.nameText.setFontSize(nameSize);
          node.nameText.setWordWrapWidth(cardW - 16, true);

          node.heartIcon.setFontSize(lifeSize);
          node.heartsText.setFontSize(lifeSize);

          node.root.setSize(cardW, cardH);
          node.hit.setSize(cardW, cardH);
        });

        this.playerNodes.forEach((node, i) => {
          const row = Math.floor(i / cols);
          const col = i % cols;

          const countInRow =
            row === rows - 1 ? count - row * cols : cols;

          const rowWidth = countInRow * cardW + Math.max(0, countInRow - 1) * gapX;
          const x = W / 2 - rowWidth / 2 + cardW / 2 + col * (cardW + gapX);

          const totalH = rows * cardH + Math.max(0, rows - 1) * gapY;
          const startY = gridTop + Math.max(0, (gridH - totalH) / 2) + cardH / 2;
          const y = startY + row * (cardH + gapY);

          node.root.setPosition(Math.round(x), Math.round(y));
          node.hit.setPosition(Math.round(x), Math.round(y));
        });
      }

      private applyTableTransform() {
        if (!this.tableRoot) return;

        if (this._playCssTop == null || this._playCssBottom == null) {
          this._playTopG = null;
          this._playBottomG = null;
          this.tableRoot.setVisible(false);
          return;
        }

        const canvas = this.game.canvas as HTMLCanvasElement;
        const rect = canvas.getBoundingClientRect();

        if (!rect.height || !Number.isFinite(rect.height)) {
          this._playTopG = null;
          this._playBottomG = null;
          this.tableRoot.setVisible(false);
          return;
        }

        const ratioY = this.scale.height / rect.height;

        let topG = (this._playCssTop - rect.top) * ratioY;
        let bottomG = (this._playCssBottom - rect.top) * ratioY;

        topG = Phaser.Math.Clamp(topG, 0, this.scale.height);
        bottomG = Phaser.Math.Clamp(bottomG, 0, this.scale.height);

        if (bottomG <= topG + 60) {
          this._playTopG = null;
          this._playBottomG = null;
          this.tableRoot.setVisible(false);
          return;
        }

        const st = sdk.getState<YNState>();
        const lockKey = `r${st.round}|p${st.phase}`;
        const EPS = 10;

        if (this._playAreaLockKey !== lockKey) {
          this._playAreaLockKey = lockKey;
          this._playAreaLockedTopG = topG;
          this._playAreaLockedBottomG = bottomG;
        } else {
          if (this._playAreaLockedTopG != null) {
            if (topG < this._playAreaLockedTopG - EPS) topG = this._playAreaLockedTopG;
            else if (topG > this._playAreaLockedTopG + EPS) this._playAreaLockedTopG = topG;
            else topG = this._playAreaLockedTopG;
          }

          if (this._playAreaLockedBottomG != null) {
            if (bottomG > this._playAreaLockedBottomG + EPS) bottomG = this._playAreaLockedBottomG;
            else if (bottomG < this._playAreaLockedBottomG - EPS) this._playAreaLockedBottomG = bottomG;
            else bottomG = this._playAreaLockedBottomG;
          }
        }

        topG = Math.round(topG);
        bottomG = Math.round(bottomG);

        this._playTopG = topG;
        this._playBottomG = bottomG;

        this.tableRoot.setPosition(0, topG);
        this.tableRoot.setVisible(true);

        this.relayoutPlayers();
      }


      private renderPhrase(st: YNState) {
        const nextPhrase =
          typeof st.phrase === "string" && st.phrase.trim().length
            ? st.phrase
            : "—";

        const nextKey = st.phraseId ?? `txt:${nextPhrase}`;
        const targetAlpha = st.phase === "gameOver" ? 0.82 : 1;
        const baseY = this._phraseBaseY || this.phraseText.y || 0;
        const wrapW = this._phraseWrapWidth || Math.min(620, this.layoutW - 32);

        this.phraseText.setWordWrapWidth(wrapW, true);
        this.phraseText.setX(this.layoutW / 2);

        // Primera frase: entrada clara
        if (this._lastPhraseKey == null) {
          this._lastPhraseKey = nextKey;
          this._phraseTweenKey = nextKey;

          this.tweens.killTweensOf(this.phraseText);
          this.phraseText.setText(nextPhrase);
          this.phraseText.setY(baseY + 18);
          this.phraseText.setAlpha(0);

          this.tweens.add({
            targets: this.phraseText,
            alpha: targetAlpha,
            y: baseY,
            duration: 240,
            ease: "Cubic.easeOut",
            onComplete: () => {
              if (this._phraseTweenKey === nextKey) this._phraseTweenKey = null;
            },
          });
          return;
        }

        // Si es la misma frase y ya está animándose, no la tocamos
        if (this._lastPhraseKey === nextKey && this._phraseTweenKey === nextKey) {
          return;
        }

        // Misma frase: solo sincronizamos con su ancla fija
        if (this._lastPhraseKey === nextKey) {
          this.phraseText.setText(nextPhrase);
          this.phraseText.setWordWrapWidth(wrapW, true);
          this.phraseText.setX(this.layoutW / 2);
          this.phraseText.setY(baseY);
          this.phraseText.setAlpha(targetAlpha);
          return;
        }

        // Frase nueva: salida + entrada
        this._lastPhraseKey = nextKey;
        this._phraseTweenKey = nextKey;

        this.tweens.killTweensOf(this.phraseText);

        this.tweens.add({
          targets: this.phraseText,
          alpha: 0,
          y: baseY - 18,
          duration: 140,
          ease: "Cubic.easeIn",
          onComplete: () => {
            this.phraseText.setText(nextPhrase);
            this.phraseText.setWordWrapWidth(wrapW, true);
            this.phraseText.setX(this.layoutW / 2);
            this.phraseText.setY(baseY + 18);
            this.phraseText.setAlpha(0);

            this.tweens.add({
              targets: this.phraseText,
              alpha: targetAlpha,
              y: baseY,
              duration: 240,
              ease: "Cubic.easeOut",
              onComplete: () => {
                if (this._phraseTweenKey === nextKey) this._phraseTweenKey = null;
              },
            });
          },
        });
      }
      private renderFromState(st: YNState) {
        this.applyTableTransform();

        if (this._playTopG == null || this._playBottomG == null) {
          this.tableRoot.setVisible(false);
          return;
        }

        this.tableRoot.setVisible(true);

        this.renderPhrase(st);

        this.relayoutPlayers();
        const playersById = new Map(sdk.ctx.players.map((p) => [p.id, p]));
        const winnerSet = new Set(st.winnerIds);
        const selectedSet = new Set(st.selectedPlayerIds);
        const affectedSet = new Set(st.affectedPlayerIds);
        const newlyEliminatedSet = new Set(st.newlyEliminatedIds);

        for (const node of this.playerNodes) {
          const p = playersById.get(node.id)!;
          node.heartIcon.setColor(p.color ?? "#ffffff");
          const color = Phaser.Display.Color.HexStringToColor(p.color ?? "#00f5d4").color;
          const lives = st.lives[node.id] ?? 0;
          const dead = lives <= 0;
          const selected = selectedSet.has(node.id);
          const affected = affectedSet.has(node.id);
          const newlyEliminated = newlyEliminatedSet.has(node.id);
          const winner = winnerSet.has(node.id);

          node.bg.clear();
          node.ring.clear();
          node.pulse.clear();

          const cardW = node.hit.width || 148;
          const halfW = cardW / 2;

          // borde "fake" más grande (nítido)
          node.bg.fillStyle(0xffffff, dead ? 0.06 : 0.10);
          node.bg.fillRoundedRect(-halfW - 1, -38, cardW + 2, 76, 18);

          // relleno encima
          node.bg.fillStyle(dead ? 0x1a2030 : 0x101a31, dead ? 0.44 : 0.88);
          node.bg.fillRoundedRect(-halfW, -37, cardW, 74, 18);

          //node.bg.lineStyle(1, 0xffffff, dead ? 0.08 : 0.14);
          //node.bg.strokeRoundedRect(-halfW, -37, cardW, 74, 18);

          if (selected) {
            node.ring.fillStyle(color, 0.96);
            node.ring.fillRoundedRect(-halfW - 3, -40, cardW + 6, 80, 20);
          } else if (winner) {
            node.ring.fillStyle(0xffd166, 0.96);
            node.ring.fillRoundedRect(-halfW - 3, -40, cardW + 6, 80, 20);
          }

          node.nameText.setColor(dead ? "rgba(255,255,255,0.42)" : "#ffffff");
          node.heartsText.setColor(dead ? "rgba(255,255,255,0.34)" : "#ffffff");

          if (st.phase === "gameOver") {
            if (winnerSet.size === 0) {
              node.heartIcon.setVisible(!dead);
              node.heartsText.setOrigin(dead ? 0.5 : 0, 0.5);
              node.heartsText.setX(dead ? 0 : 2);
              node.heartsText.setText(dead ? "FUERA" : "EMPATE");
            } else if (winner) {
              node.heartIcon.setVisible(false);
              node.heartsText.setOrigin(0.5, 0.5);
              node.heartsText.setX(0);
              node.heartsText.setText("GANADOR");
            } else {
              node.heartIcon.setVisible(true);
              node.heartsText.setOrigin(0, 0.5);
              node.heartsText.setX(2);
              node.heartsText.setText(`${lives}`);
            }
          } else {
            if (dead) {
              node.heartIcon.setVisible(false);
              node.heartsText.setText("FUERA");
              node.heartsText.setOrigin(0.5, 0.5);
              node.heartsText.setX(0);
            } else {
              node.heartIcon.setVisible(true);
              node.heartsText.setOrigin(0, 0.5);
              node.heartsText.setX(2);
              node.heartsText.setText(`${lives}`);
            }
          }

          this.tweens.killTweensOf(node.root);
          this.tweens.killTweensOf(node.bg);
          this.tweens.killTweensOf(node.heartsText);

          node.root.setAlpha(dead ? 0.66 : 1);
          node.root.setScale(selected ? 1.03 : 1);
          node.root.setAngle(0);

          if (affected) {
            this.tweens.add({
              targets: node.root,
              y: node.root.y - 8,
              duration: 90,
              yoyo: true,
              repeat: 1,
              ease: "Quad.easeOut",
            });

            this.tweens.add({
              targets: node.root,
              scale: 1.05,
              duration: 90,
              yoyo: true,
              repeat: 1,
              ease: "Quad.easeOut",
            });
          }

          if (newlyEliminated) {
            this.tweens.add({
              targets: node.root,
              angle: { from: -3, to: 3 },
              duration: 80,
              yoyo: true,
              repeat: 2,
            });
          }
        }
      }
    })("GAME"),
};