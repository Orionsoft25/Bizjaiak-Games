
//politicamenteIncorrectoGame.ts
import Phaser from "phaser";
import type { GamePlugin, GameSDK } from "../phaserRunner";

/** =========================
 * Políticamente incorrecto
 * - Phaser: cartas + carruseles + animaciones
 * - React overlay: HUD (prompt/turno/botones)
 * ========================= */

type HandCard = {
    id: string;
    text: string;
    lockedUntilRound: number;
};

type PlayedCard = {
    playId: string;
    authorId: string;
    text: string;
};

type PIState = {
    phase: "player" | "judge" | "reveal";
    round: number;

    // ✅ config aplicada desde pregame
    win: { kind: "free" | "points" | "rounds"; target: number };
    packIds: string[];

    // ✅ fin de partida (bloquea SIGUIENTE y fuerza RESET)
    gameOver: boolean;

    handRevealed: boolean; // controla si la mano activa está revelada este turno
    selectedCardId: string | null;
    awaitingContinue: boolean;  // tras jugar, hay que pulsar CONTINUAR
    continueEnabled: boolean;   // se activa cuando termina la animación

    prompt: string;
    promptId: string | null;

    // contenido cargado (id -> text)
    promptById: Record<string, string>;
    answerById: Record<string, string>;

    // mazos
    promptDeck: DeckState | null;
    answerDeck: DeckState | null;


    judgeId: string;
    activePlayerId: string | null;

    // manos privadas por jugador
    hands: Record<string, HandCard[]>;

    // jugadas de la ronda (para juez)
    plays: PlayedCard[];
    // selección del juez (no implementado aún)
    selectedPlayId: string | null;
    // winner (para UI React, especialmente en gameOver)
    winnerId: string | null;

    points: Record<string, number>;
};

type ContentItem = {
    id: string;
    text: string;
    categories?: string[];
    extra?: {
        enabled?: boolean;
        weight?: number;
        // deja abierto para el futuro:
        [k: string]: unknown;
    };
};

type PackJson = {
    version: number;
    tier?: string; // optional por si cambias nombres
    type?: "prompts" | "answers"; // ✅ opcional: tus JSON actuales no lo traen
    meta?: {
        title?: string;
        categoriesCatalog?: string[];
        [k: string]: unknown;
    };
    items: ContentItem[];
};


type DeckState = {
    order: string[];   // ids barajados
    cursor: number;    // siguiente a robar
    discard: string[]; // ids gastadas (para reshuffle)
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

/**
 * Roba 1 id. Si se acaba el deck, hace reshuffle con discard.
 * IMPORTANTE: esto asume que TODOS los ids robados se meten en discard (cartas gastadas).
 */
function drawId(
    deck: DeckState,
    rng: GameSDK["rng"],
    opts?: { discardOnDraw?: boolean }
): { deck: DeckState; id: string | null } {
    const discardOnDraw = opts?.discardOnDraw ?? false;

    // hay carta disponible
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

    // no hay más: reshuffle con discard
    if (!deck.discard.length) return { deck, id: null };

    const reshuffled = shuffleIds(deck.discard, rng);

    // tras reshuffle, el discard se vacía (ya vuelve a ser "mazo nuevo")
    const fresh: DeckState = { order: reshuffled, cursor: 0, discard: [] };

    // volvemos a robar desde el mazo nuevo, respetando discardOnDraw
    return drawId(fresh, rng, opts);
}

function discardId(deck: DeckState, id: string): DeckState {
    // evita duplicar por si llamas dos veces sin querer
    if (deck.discard.includes(id)) return deck;
    return { ...deck, discard: [...deck.discard, id] };
}


function nextNonJudge(ctxPlayers: { id: string }[], fromIndex: number, judgeId: string) {
    const n = ctxPlayers.length;
    for (let k = 1; k <= n; k++) {
        const i = (fromIndex + k) % n;
        if (ctxPlayers[i]?.id !== judgeId) return i;
    }
    return fromIndex;
}
function hash32(str: string) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
        h ^= str.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return h >>> 0;
}

type PIConfig = {
    win?: { kind: "free" | "points" | "rounds"; target: number };
    judge?: { kind: "random" | "manual"; judgeId: string | null };
    content?: { packIds: string[] };
};

type PendingHandAnim = {
    removeCardId: string;
    newCard: HandCard;
    round: number;
    idx: number;
};

type CardSelectHandler = (cardId: string) => void;
type PlaySelectHandler = (playId: string) => void;

function pickIndexFromSeed(seed: string, n: number, salt: string) {
    if (n <= 0) return 0;
    const h = hash32(`${seed}|${salt}`);
    return h % n;
}

function shufflePlaysStable(plays: PlayedCard[], seed: string, round: number) {
    const a = [...plays];
    const playsKey = plays.map(p => p.playId).sort().join(",");
    const rnd = new Phaser.Math.RandomDataGenerator([
        String(hash32(`${seed}|judge|r${round}|${playsKey}`)),
    ]);

    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(rnd.frac() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}

function emitUi(
    sdk: GameSDK,
    st: PIState,
    extra?: { splashActive?: boolean }
) {

    const players = sdk.ctx.players;
    const judgeName = players.find((p) => p.id === st.judgeId)?.name ?? "—";


    const winPlay = st.phase === "reveal"
        ? st.plays.find((p) => p.playId === st.selectedPlayId)
        : null;

    const winName = winPlay
        ? (players.find((p) => p.id === winPlay.authorId)?.name ?? "—")
        : "—";
    // ✅ Winner final: si hay gameOver, sale de la tabla de puntos (y puede haber empate)
    let winnerName = st.winnerId
        ? (players.find((p) => p.id === st.winnerId)?.name ?? "—")
        : winName;

    if (st.gameOver) {
        const rows = players.map((p) => ({
            id: p.id,
            name: p.name,
            pts: st.points?.[p.id] ?? 0,
        }));

        const maxPts = rows.reduce((m, r) => Math.max(m, r.pts), 0);
        const leaders = rows.filter((r) => r.pts === maxPts);

        if (leaders.length === 1) {
            winnerName = leaders[0]!.name;
        } else if (leaders.length > 1) {
            winnerName = `Empate: ${leaders.map((l) => l.name).join(" · ")}`;
        }
    }
    const helpText =
        st.phase === "player"
            ? st.awaitingContinue
                ? (st.continueEnabled
                    ? "Pulsa CONTINUAR para pasar al siguiente turno."
                    : "Aplicando jugada…")
                : !st.handRevealed
                    ? "Pulsa REVELAR para ver tus cartas."
                    : !st.selectedCardId
                        ? "Toca una carta para seleccionarla."
                        : "Pulsa JUGAR para enviarla."
            : st.phase === "judge"
                ? (st.selectedPlayId
                    ? "Pulsa CONFIRMAR para elegir la ganadora."
                    : `Juez (${judgeName}): arrastra y toca la mejor respuesta.`)
                : (winPlay
                    ? (st.gameOver
                        ? "" // ✅ el overlay hará la pantalla final
                        : `Ganó ${winName}. Pulsa SIGUIENTE para la nueva ronda.`)
                    : (st.gameOver ? "" : "Pulsa SIGUIENTE para continuar."));


    sdk.events.emit("ui:update", {
        game: "politicamenteIncorrecto",
        phase: st.phase,
        prompt: st.prompt,
        judgeId: st.judgeId,
        activePlayerId: st.activePlayerId,
        helpText,
        canConfirm: st.phase === "judge" && !!st.selectedPlayId,
        canNext: st.phase === "reveal" && !st.gameOver,

        handRevealed: st.handRevealed,
        awaitingContinue: st.awaitingContinue,
        continueEnabled: st.continueEnabled,
        canReveal: st.phase === "player" && !st.awaitingContinue && !st.handRevealed,
        selectedCardId: st.selectedCardId,
        canPlay: st.phase === "player" && !st.awaitingContinue && st.handRevealed && !!st.selectedCardId,
        canContinue: st.phase === "player" && st.awaitingContinue && st.continueEnabled,
        winnerId: st.winnerId,
        winnerName,
        // ✅ NUEVO
        points: st.points,
        objectiveText:
            st.win.kind === "free"
                ? "Libre"
                : st.win.kind === "points"
                    ? `A ${st.win.target} puntos`
                    : `A ${st.win.target} rondas`,
        gameOver: st.gameOver,
        round: st.round,
        // ✅ NUEVO: para que React pueda ocultar HUD mientras el splash está activo
        splashActive: !!extra?.splashActive,

    });


}

/** =========================
 * Helpers de ids / texto
 * ========================= */
let _id = 0;
function uid(prefix: string) {
    _id += 1;
    return `${prefix}_${_id}_${Math.random().toString(16).slice(2)}`;
}

function normalizeText(input: unknown, opts?: { capitalize?: boolean }) {
    let s = typeof input === "string" ? input : String(input ?? "");

    // normaliza saltos de línea
    s = s.replace(/\r\n?/g, "\n");

    // comillas “raras” a normales (sin inventar nada)
    s = s.replace(/[“”«»]/g, '"').replace(/[‘’]/g, "'");

    // trim general
    s = s.trim();

    // colapsa 3+ saltos a 2 (párrafos)
    s = s.replace(/\n{3,}/g, "\n\n");

    // un salto suelto -> espacio (evita cortes feos dentro de frases)
    // pero respeta párrafos dobles \n\n
    s = s.replace(/([^\n])\n([^\n])/g, "$1 $2");

    // múltiples espacios/tabs -> 1 espacio
    s = s.replace(/[ \t]{2,}/g, " ");

    // limpia espacios alrededor de párrafos
    s = s.replace(/ *\n\n */g, "\n\n");

    // Capitaliza SOLO si tiene sentido (sin cargarse acrónimos)
    const doCap = opts?.capitalize !== false;
    if (doCap) {
        // encuentra primera letra alfabética (ignora ¿¡" etc.)
        const idx = s.search(/[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/);
        if (idx >= 0) {
            const first = s[idx];
            const rest = s.slice(idx + 1);

            // si NO hay mayúsculas en el resto, y la primera es minúscula => capitaliza
            // (si hay siglas tipo "NASA" o "RE1", no toca)
            const hasUpperLater = /[A-ZÁÉÍÓÚÜÑ]/.test(rest);
            if (!hasUpperLater && /[a-záéíóúüñ]/.test(first)) {
                s = s.slice(0, idx) + first.toUpperCase() + s.slice(idx + 1);
            }
        }
    }

    return s;
}

function softWrapLongWords(text: string, maxChunk = 18) {
    return text.replace(/\S{20,}/g, (word) => {
        const parts: string[] = [];
        for (let i = 0; i < word.length; i += maxChunk) {
            parts.push(word.slice(i, i + maxChunk));
        }
        return parts.join("\u200B"); // zero-width space
    });
}

/** =========================
 * CardVisual
 * ========================= */
class CardVisual {
    scene: Phaser.Scene;
    container: Phaser.GameObjects.Container;

    private bg: Phaser.GameObjects.Graphics;
    private label: Phaser.GameObjects.Text;
    private winnerPanel: Phaser.GameObjects.Graphics;
    private winnerTag: Phaser.GameObjects.Text;
    private winnerName: Phaser.GameObjects.Text;
    private backWinnerName: string = "";


    private backImg: Phaser.GameObjects.Image;
    private backShade: Phaser.GameObjects.Graphics;





    private maskG!: Phaser.GameObjects.Graphics;

    private w: number;
    private h: number;
    private r: number;

    private revealed = false;

    private locked = false;
    private selected = false;

    // datos
    cardId: string | null = null;
    textValue: string = "";

    constructor(scene: Phaser.Scene, opts: { w: number; h: number; r: number }) {
        this.scene = scene;
        this.w = opts.w;
        this.h = opts.h;
        this.r = opts.r;

        this.container = scene.add.container(0, 0);
        this.bg = scene.add.graphics();
        this.backImg = scene.add.image(0, 0, "pi_cardBack");
        this.backImg.setOrigin(0.5);
        this.backShade = scene.add.graphics();


        // CardVisual -> constructor
        this.backImg.setDisplaySize(this.w, this.h);
        // Asegúrate de añadir esto para que no se vea "dentada"
        if (this.backImg.texture) {
            this.backImg.texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
        }


        this.label = scene.add
            .text(0, 0, "", {
                fontFamily: "Inter, Arial",
                fontSize: "14px",
                color: "#ffffff",
                align: "center",
                wordWrap: { width: this.w - 26, useAdvancedWrap: true },
            })
            .setOrigin(0.5);
        this.label.setResolution(window.devicePixelRatio || 2);

        this.winnerPanel = scene.add.graphics();

        this.winnerTag = scene.add
            .text(0, 0, "GANADOR/A", {
                fontFamily: "Inter, Arial",
                fontSize: "12px",
                color: "rgba(255,255,255,0.72)",
                align: "center",
            })
            .setOrigin(0.5);

        this.winnerName = scene.add
            .text(0, 0, "", {
                fontFamily: "Inter, Arial",
                fontSize: "16px",
                fontStyle: "600",
                color: "#ffffff",
                align: "center",
                wordWrap: { width: this.w - 40, useAdvancedWrap: true },
            })
            .setOrigin(0.5);

        // ✅ misma receta que label, pero aplicado al ganador
        this.winnerTag.setResolution(window.devicePixelRatio || 2);
        this.winnerName.setResolution(window.devicePixelRatio || 2);
        this.winnerName.setWordWrapWidth(this.w - 40, true);


        this.container.add([
            this.backImg,
            this.backShade,
            this.winnerPanel,
            this.winnerTag,
            this.winnerName,
            this.bg,
            this.label,
        ]);




        // MASK local tipo CardsSimple (FUERA del container, en coords de mundo)
        this.maskG = scene.add.graphics();
        // Dibujamos la máscara con una resolución mayor internamente
        this.maskG.fillStyle(0xffffff, 1);
        // Aumentamos ligeramente el radio o usamos un suavizado manual no es posible en Graphics, 
        // pero al activar antialias: true en la config general, esto se suavizará solo.
        this.maskG.fillRoundedRect(-this.w / 2, -this.h / 2, this.w, this.h, this.r);
        this.maskG.setPosition(this.container.x, this.container.y);
        this.maskG.setVisible(false);

        const mask = this.maskG.createGeometryMask();

        // 👇 aplicamos la máscara a CADA objeto visual

        this.bg.setMask(mask);
        this.label.setMask(mask);
        this.backShade.setMask(mask);
        this.backImg.setMask(mask);
        this.winnerPanel.setMask(mask);
        this.winnerTag.setMask(mask);
        this.winnerName.setMask(mask);





        this.draw();
    }

    setPosition(x: number, y: number) {
        this.container.setPosition(x, y);
        this.syncMask();
        return this;
    }

    syncMask() {
        const m = this.container.getWorldTransformMatrix();

        const a = m.a, b = m.b, c = m.c, d = m.d;

        const scaleX = Math.sqrt(a * a + b * b);
        const scaleY = Math.sqrt(c * c + d * d);
        const rot = Math.atan2(b, a);

        this.maskG.setPosition(m.tx, m.ty);
        this.maskG.setRotation(rot);
        this.maskG.setScale(scaleX, scaleY);
    }

    enterFrom(opts: { fromY?: number; delay?: number; ms?: number }) {
        const c = this.container;
        const fromY = opts.fromY ?? (c.y - 22);
        const delay = opts.delay ?? 0;
        const ms = opts.ms ?? 220;

        const targetY = c.y;

        // estado inicial
        c.y = fromY;
        c.alpha = 0;
        c.scale = 1;
        c.angle = 0;

        // caída + fade (aparece sí o sí)
        this.scene.tweens.add({
            targets: c,
            y: targetY,
            alpha: 1,
            duration: ms,
            delay,
            ease: "Quad.easeOut",
            onUpdate: () => this.syncMask(),
            onComplete: () => this.syncMask(),
        });


        // mini settle (micro rebote)
        this.scene.tweens.add({
            targets: c,
            y: targetY - 2,
            duration: Math.floor(ms * 0.45),
            delay: delay + ms,
            ease: "Quad.easeOut",
            yoyo: true,
            onUpdate: () => this.syncMask(),
            onComplete: () => this.syncMask(),
        });

    }


    setData(cardId: string, text: string) {
        let t = normalizeText(text);
        t = softWrapLongWords(t);

        this.cardId = cardId;
        this.textValue = t;

        this.label.setText(t);
        this.label.setWordWrapWidth(this.w - 26, true);

        return this;
    }

    setBackText(text: string) {
        this.backWinnerName = text ?? "";
        this.winnerName.setText(this.backWinnerName);
        this.draw();
        return this;
    }


    setSelected(v: boolean) {
        this.selected = v;
        this.draw();
        return this;
    }

    setLocked(v: boolean) {
        this.locked = v;
        if (v) this.revealed = false;
        this.draw();
        return this;
    }

    setRevealed(v: boolean) {
        if (this.locked) {
            this.revealed = false;
        } else {
            this.revealed = v;
        }
        this.draw();
        return this;
    }
    isRevealed() {
        return this.revealed && !this.locked;
    }

    flipTo(v: boolean, ms = 160) {
        if (this.locked) return;
        if (this.revealed === v) return;

        const c = this.container;

        this.scene.tweens.add({
            targets: c,
            scaleX: 0,
            duration: Math.floor(ms / 2),
            ease: "Quad.easeIn",
            onUpdate: () => this.syncMask(),
            onComplete: () => {
                this.syncMask();
                this.revealed = v;
                this.draw();

                this.scene.tweens.add({
                    targets: c,
                    scaleX: 1,
                    duration: Math.floor(ms / 2),
                    ease: "Quad.easeOut",
                    onUpdate: () => this.syncMask(),
                    onComplete: () => this.syncMask(),
                });
            },
        });
    }

    popOut(ms = 170) {
        const c = this.container;
        this.scene.tweens.add({
            targets: c,
            y: c.y - 10,
            alpha: 0,
            duration: ms,
            ease: "Quad.easeIn",
        });
    }

    destroy() {
        this.container.destroy(true);
        this.maskG.destroy(true);

    }

    private draw() {
        this.bg.clear();


        const front = 0x111c33;
        const stroke = 0xffffff;
        const accent = 0x00f5d4;

        const showBack = !this.revealed || this.locked;
        const showWinnerPlaque = showBack && !!this.backWinnerName;


        // ====== FILL (solo cuando es FRONT) ======
        if (!showBack) {
            const fill = front;
            const fillAlpha = this.locked ? 0.58 : 0.92;

            this.bg.fillStyle(fill, fillAlpha);
            this.bg.fillRoundedRect(-this.w / 2, -this.h / 2, this.w, this.h, this.r);
        } else {
            // back: opcional, un velo mínimo (si lo quieres)
            this.bg.fillStyle(0x0b1220, 0.0); // pon 0.0 si lo quieres totalmente limpio
            this.bg.fillRoundedRect(-this.w / 2, -this.h / 2, this.w, this.h, this.r);
        }


        const borderColor = this.selected ? accent : stroke;
        const borderAlpha = this.selected ? 0.9 : 0.18;
        const borderW = this.selected ? 2 : 1;

        this.bg.lineStyle(borderW, borderColor, borderAlpha);
        this.bg.strokeRoundedRect(-this.w / 2, -this.h / 2, this.w, this.h, this.r);


        // capa encima de la imagen para darle contraste (solo trasera)
        this.backShade.clear();

        if (showBack) {
            // un oscurecido suave; ajusta el alpha si quieres más/menos punch
            this.backShade.fillStyle(0x0b1220, 0.28);
            this.backShade.fillRoundedRect(-this.w / 2, -this.h / 2, this.w, this.h, this.r);
        }


        // ✅ El bg SIEMPRE visible: hace de carta redondeada (marco + borde)
        this.bg.setVisible(true);

        // La trasera se ve dentro del marco redondeado
        this.backImg.setVisible(showBack);
        this.backImg.setAlpha(1);
        this.backImg.clearTint();
        this.backShade.setVisible(showBack);


        // El texto solo en front
        this.label.setVisible(!showBack);

        this.label.setAlpha(this.locked ? 0.65 : 1);

        // ===== Winner plaque (solo en back, solo si hay nombre) =====
        this.winnerPanel.clear();

        if (showWinnerPlaque) {
            const pw = this.w * 0.82;
            const ph = this.h * 0.22;
            const pr = 14;

            // centro en el tercio inferior (70% del alto desde arriba)
            const centerY = -this.h / 2 + this.h * 0.70;

            const x = -pw / 2;
            const y = centerY - ph / 2;

            // base glass
            this.winnerPanel.fillStyle(0x07101f, 0.62);
            this.winnerPanel.fillRoundedRect(x, y, pw, ph, pr);

            // “degradado” fake: tapa mitad superior un poco más transparente
            this.winnerPanel.fillStyle(0x07101f, 0.45);
            this.winnerPanel.fillRoundedRect(x, y, pw, ph * 0.55, pr);

            // borde suave
            this.winnerPanel.lineStyle(1, 0xffffff, 0.18);
            this.winnerPanel.strokeRoundedRect(x, y, pw, ph, pr);

            // posiciones de textos
            this.winnerTag.setPosition(0, centerY - ph * 0.20);
            this.winnerName.setPosition(0, centerY + ph * 0.12);

            this.winnerPanel.setVisible(true);
            this.winnerTag.setVisible(true);
            this.winnerName.setVisible(true);
        } else {
            this.winnerPanel.setVisible(false);
            this.winnerTag.setVisible(false);
            this.winnerName.setVisible(false);
        }



    }
}


class HandGrid {

    scene: Phaser.Scene;

    root: Phaser.GameObjects.Container;
    cards: CardVisual[] = [];

    // scroll
    private scrollX = 0;
    private dragging = false;
    private moved = 0;

    // layout
    private cx = 0;
    private y = 0;
    private cardW = 0;
    private gap = 0;
    private maxScroll = 0;

    // guard to avoid double-taps during animation
    lockedInput = false;

    constructor(scene: Phaser.Scene) {
        this.scene = scene;
        this.root = scene.add.container(0, 0);


    }

    private cols = 3;
    private rows = 2;

    layout(width: number, height: number) {
        const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));

        this.cx = width / 2;

        // Padding interno del playArea (aire visual)
        const padTop = clamp(height * 0.04, 10, 18);
        const padBottom = clamp(height * 0.05, 12, 22);

        this.gap = 10;

        const cols = this.cols;
        const rows = this.rows;

        // Tamaño máximo por columnas (ancho)
        const maxWByCols = (width - 24 - (cols - 1) * this.gap) / cols;

        // Tamaño máximo por filas (alto real disponible)
        const usableH = Math.max(80, height - padTop - padBottom);
        const maxWByRows = ((usableH - (rows - 1) * this.gap) / rows) / 1.45;

        // 👇 baja el mínimo para pantallas apretadas
        this.cardW = clamp(Math.min(maxWByCols, maxWByRows), 92, 180);
        const cardH = this.cardW * 1.45;

        (this as any)._cardH = cardH;

        // Centro del grid dentro del alto usable
        const totalH = rows * cardH + (rows - 1) * this.gap;
        const startY = padTop + (usableH - totalH) / 2;

        // y = centro del grid
        this.y = startY + totalH / 2;

        this.applyPositions(false);
    }
    private animateEnter() {
        const baseDelay = 70; // ms
        const ms = 380;


        this.cards.forEach((card, i) => {
            card.enterFrom({
                fromY: card.container.y - 14,
                delay: i * baseDelay,
                ms,
            });
        });
    }


    setHand(
        hand: HandCard[],
        round: number,
        onSelect: (cardId: string) => void,
        opts?: { enter?: boolean; revealed?: boolean }
    ) {



        // destruir visuals anteriores
        for (const c of this.cards) c.destroy();
        this.cards = [];
        this.root.setAlpha(1);


        // reset scroll
        this.scrollX = 0;

        const r = 18;
        const cardH = (this as any)._cardH ?? 140;


        hand.forEach((hc) => {
            const v = new CardVisual(this.scene, { w: this.cardW, h: cardH, r });
            v.setData(hc.id, hc.text);

            const locked = hc.lockedUntilRound > round;
            v.setLocked(locked);

            const wantRevealed = opts?.revealed ?? false;
            // si está bloqueada, siempre boca abajo
            v.setRevealed(locked ? false : wantRevealed);



            // click: si el usuario estaba arrastrando, ignorar
            v.container.setInteractive(
                new Phaser.Geom.Rectangle(-this.cardW / 2, -cardH / 2, this.cardW, cardH),
                Phaser.Geom.Rectangle.Contains
            );

            v.container.on("pointerdown", () => {
                if (this.lockedInput) return;
                if (this.dragging) return;
                if (this.moved > 10) return; // fue drag

                // si está bloqueada, no se puede jugar
                if (locked) return;

                // ✅ hasta que no se revele, no se puede jugar
                if (!v.isRevealed()) return;

                onSelect(hc.id);


            });

            this.cards.push(v);
            this.root.add(v.container);
            // nota: mask fuera del root, pero se posiciona junto
        });

        this.applyPositions(false);
        if (opts?.enter) this.animateEnter();



    }

    animateRemoveAndRefill(opts: {
        removeCardId: string;
        newCard: HandCard;
        round: number;
        idx: number;      // 👈 slot objetivo
        onDone: () => void;
    }) {
        const idx = opts.idx;
        const byId = this.cards.findIndex((c) => c.cardId === opts.removeCardId);

        // si por lo que sea el índice no coincide, intenta por id
        const realIdx = idx >= 0 && idx < this.cards.length ? idx : byId;
        if (realIdx < 0) {
            opts.onDone();
            return;
        }


        this.lockedInput = true;

        const removed = this.cards[realIdx];


        // llevarla al frente visual
        this.root.bringToTop(removed.container);

        removed.setSelected(false);

        // anim “sale hacia delante”: sube un poco + escala + fade
        const c = removed.container;
        this.scene.tweens.add({
            targets: c,
            y: c.y - 26,
            scale: 1.08,
            angle: Phaser.Math.Between(-5, 5),
            duration: 170,
            ease: "Quad.easeOut",
            onUpdate: () => removed.syncMask(),
            onComplete: () => removed.syncMask(),
        });

        this.scene.tweens.add({
            targets: c,
            alpha: 0,
            duration: 180,
            ease: "Quad.easeIn",
            delay: 70,
            onUpdate: () => removed.syncMask(),
            onComplete: () => removed.syncMask(),
        });




        // quitamos del array (visual) tras anim
        this.scene.time.delayedCall(175, () => {
            // 1) destruimos la jugada y quitamos del array
            removed.destroy();
            this.cards.splice(realIdx, 1);

            // 2) creamos la nueva (boca abajo) y la insertamos EN EL MISMO ÍNDICE
            const cardH =
                (this as any)._cardH ??
                Math.max(120, Math.min(this.scene.scale.height * 0.18, 150));

            const v = new CardVisual(this.scene, { w: this.cardW, h: cardH, r: 18 });
            v.setData(opts.newCard.id, opts.newCard.text);

            const locked = opts.newCard.lockedUntilRound > opts.round;
            v.setLocked(locked);
            v.setRevealed(false);

            v.container.alpha = 0;
            v.container.scale = 0.92;

            // 👇 inserta en el hueco que acabamos de vaciar
            this.cards.splice(realIdx, 0, v);
            this.root.add(v.container);

            // 3) recalculamos posiciones
            this.computeBounds();

            // posición destino EXACTA del hueco idx
            const targetPos = this.getCardPos(realIdx);

            // ponemos la nueva un pelín fuera del hueco para que “entre”
            v.setPosition(targetPos.x + 70, targetPos.y + 18);
            v.syncMask();

            // 4) recolocamos todas (las demás se ajustan)
            this.applyPositions(true);

            // 5) entrada clara al mismo hueco
            this.scene.tweens.add({
                targets: v.container,
                x: targetPos.x,
                y: targetPos.y,
                scale: 1,
                alpha: 1,
                duration: 280,
                ease: "Back.easeOut",
                onUpdate: () => v.syncMask(),
                onComplete: () => v.syncMask(),
            });

            // 6) desbloqueo + done cuando termina de entrar
            this.scene.time.delayedCall(300, () => {
                this.lockedInput = false;
                opts.onDone();
            });
        });

    }

    /** marcar selección visual (por si luego quieres seleccionar antes de jugar) */
    setSelected(cardId: string | null) {
        for (const c of this.cards) c.setSelected(c.cardId === cardId);
    }

    private computeBounds() {
        const n = this.cards.length;
        const totalW = n * this.cardW + (n - 1) * this.gap;
        const visibleW = Math.max(10, this.scene.scale.width - 24);
        this.maxScroll = Math.max(0, totalW - visibleW);
        this.scrollX = this.clamp(this.scrollX, 0, this.maxScroll);
    }

    private getCardPos(i: number) {
        const cardH = (this as any)._cardH ?? 140;

        const row = Math.floor(i / this.cols);

        const colInRow = i % this.cols;

        const countInRow = row === 0 ? Math.min(this.cols, this.cards.length) : Math.max(0, this.cards.length - this.cols);

        const colsThisRow = row === 0 ? this.cols : Math.min(2, countInRow);

        const col = row === 0 ? colInRow : colInRow;

        const totalWRow = colsThisRow * this.cardW + (colsThisRow - 1) * this.gap;

        const totalH = this.rows * cardH + (this.rows - 1) * this.gap;

        const startX = this.cx - totalWRow / 2 + this.cardW / 2;

        const startY = this.y - totalH / 2 + cardH / 2;

        const x = startX + col * (this.cardW + this.gap);

        const y = startY + row * (cardH + this.gap);

        return { x, y };
    }


    private applyPositions(tween: boolean) {
        if (!this.cards.length) return;

        // por si cambia width/height
        this.computeBounds();

        this.cards.forEach((c, i) => {
            const pos = this.getCardPos(i);
            if (!tween) {
                c.setPosition(pos.x, pos.y);
            } else {
                this.scene.tweens.add({
                    targets: c.container,
                    x: pos.x,
                    y: pos.y,
                    duration: 140,
                    ease: "Quad.easeOut",
                    onUpdate: () => c.syncMask(),
                    onComplete: () => c.syncMask(),
                });


            }
        });
    }

    private clamp(n: number, a: number, b: number) {
        return Math.max(a, Math.min(b, n));
    }



    revealUnlocked(ms = 160) {
        if (!this.cards.length) return;
        this.lockedInput = true;

        for (const c of this.cards) {
            c.flipTo(true, ms); // flipTo ignora locked
        }

        this.scene.time.delayedCall(ms + 30, () => {
            this.lockedInput = false;
        });
    }

    hideAll() {
        for (const c of this.cards) c.setRevealed(false);
    }
    exitQuick(opts?: { flipMs?: number; fadeMs?: number; onDone?: () => void }) {
        const flipMs = opts?.flipMs ?? 180;
        const fadeMs = opts?.fadeMs ?? 180;

        if (!this.cards.length) {
            opts?.onDone?.();
            return;
        }

        this.lockedInput = true;

        // 1) flip todas a trasera (las locked ya están, flipTo las ignora)
        for (const c of this.cards) c.flipTo(false, flipMs);

        // 2) luego fade + mini slide
        this.scene.time.delayedCall(flipMs + 20, () => {
            const containers = this.cards.map((c) => c.container);

            this.scene.tweens.add({
                targets: containers,
                alpha: 0,
                y: "+=10",
                duration: fadeMs,
                ease: "Quad.easeIn",
                onUpdate: () => this.cards.forEach((c) => c.syncMask()),
                onComplete: () => {
                    this.lockedInput = false;
                    opts?.onDone?.();
                },
            });
        });
    }

}
/** =========================
 * JudgeCarousel (horizontal drag, sin flechas)
 * - muestra plays como cartas
 * - drag horizontal
 * - tap para seleccionar (marcado)
 * ========================= */
class JudgeCarousel {
    scene: Phaser.Scene;
    root: Phaser.GameObjects.Container;
    cards: CardVisual[] = [];

    private cardW = 0;
    private cardH = 0;
    private gap = 0;
    private y = 0;

    private scrollX = 0;
    private maxScroll = 0;
    private dragging = false;
    private dragStartX = 0;
    private scrollStartX = 0;
    private moved = 0;
    private pointerDown = false;
    private dragThreshold = 7;

    lockedInput = false;
    private playTop: number | null = null;
    private playBottom: number | null = null;

    setPlayArea(top: number, bottom: number) {
        this.playTop = top;
        this.playBottom = bottom;
    }

    constructor(scene: Phaser.Scene) {
        this.scene = scene;
        this.root = scene.add.container(0, 0);

        // Usamos funciones de flecha para asegurar el 'this' y evitar errores de 'p' undefined
        scene.input.on("pointerdown", (p: Phaser.Input.Pointer) => {
            if (p) this.onDown(p);
        });
        scene.input.on("pointermove", (p: Phaser.Input.Pointer) => {
            if (p) this.onMove(p);
        });
        scene.input.on("pointerup", () => {
            this.onUp();
        });
    }

    destroy() {
        this.scene.input.off("pointerdown");
        this.scene.input.off("pointermove");
        this.scene.input.off("pointerup");
        for (const c of this.cards) c.destroy();
        this.cards = [];
        this.root.destroy(true);
    }

    layout(width: number, height: number) {
        const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));

        // ✅ mismo enfoque que HandGrid: padding + centro en la zona usable
        const padTop = clamp(height * 0.06, 12, 22);
        const padBottom = clamp(height * 0.08, 14, 26);

        const usableH = Math.max(80, height - padTop - padBottom);

        // 1) tamaño base por ancho
        let cardW = clamp(Math.min(width * 0.45, 200), 140, 220);
        let cardH = cardW * 1.45;

        // 2) pero SIEMPRE respetando altura del playArea (sin invadir)
        const maxH = usableH * 0.92;
        if (cardH > maxH) {
            cardH = maxH;
            cardW = cardH / 1.45;
        }

        this.cardW = Math.floor(cardW);
        this.cardH = Math.floor(cardH);
        this.gap = clamp(width * 0.045, 14, 22);

        // centro real dentro del playArea (coords LOCALES del tableRoot)
        this.y = padTop + usableH / 2;

        this.applyPositions(false, width, height);
    }

    private animateEnter() {
        const baseDelay = 70; // ms
        const ms = 380;

        this.cards.forEach((card, i) => {
            card.enterFrom({
                fromY: card.container.y - 14,
                delay: i * baseDelay,
                ms,
            });
        });
    }
    setPlays(plays: PlayedCard[], onSelect: (playId: string) => void, _opts?: { enter?: boolean }) {
        for (const c of this.cards) c.destroy();
        this.cards = [];
        this.scrollX = 0;
        this.lockedInput = false;
        this.pointerDown = false;
        this.dragging = false;

        const r = 22;
        plays.forEach((p) => {
            const v = new CardVisual(this.scene, { w: this.cardW, h: this.cardH, r });
            v.setData(p.playId, p.text);
            v.setLocked(false);
            v.setRevealed(true);

            v.container.setInteractive(
                new Phaser.Geom.Rectangle(-this.cardW / 2, -this.cardH / 2, this.cardW, this.cardH),
                Phaser.Geom.Rectangle.Contains
            );

            v.container.on("pointerup", () => {
                if (this.lockedInput || this.dragging || this.moved >= this.dragThreshold) return;
                onSelect(p.playId);
            });

            this.cards.push(v);
            this.root.add(v.container);
        });

        this.applyPositions(false, this.scene.scale.width, this.scene.scale.height);
        if (_opts?.enter) this.animateEnter();
    }

    applyPositions(animate: boolean, width: number, _height: number) {
        if (this.cards.length === 0) return;

        const totalW = this.cards.length * this.cardW + (this.cards.length - 1) * this.gap;
        this.maxScroll = Math.max(0, totalW - (width - Math.max(16, Math.min(28, width * 0.06)) * 2));

        const startX = Math.max(16, Math.min(28, width * 0.06)) + (this.cardW / 2) + this.scrollX;

        this.cards.forEach((card, i) => {
            const tx = startX + i * (this.cardW + this.gap);
            if (animate) {
                this.scene.tweens.add({
                    targets: card.container,
                    x: tx,
                    y: this.y,
                    duration: 250,
                    ease: "Quad.easeOut",
                    onUpdate: () => card.syncMask(),
                    onComplete: () => card.syncMask(),
                });
            } else {
                card.container.setPosition(tx, this.y);
            }
            card.syncMask();
        });
    }

    setSelected(playId: string | null) {
        for (const c of this.cards) c.setSelected(c.cardId === playId);
    }

    setVisible(v: boolean) {
        this.root.setVisible(v);
    }

    private onDown(p: Phaser.Input.Pointer) {
        if (!this.root.visible || this.lockedInput) return;

        const top = this.playTop ?? 0;
        const bottom = this.playBottom ?? this.scene.scale.height;

        if (bottom - top < 40) return;
        if (p.y < top || p.y > bottom) return;

        this.pointerDown = true;
        this.dragStartX = p.x;
        this.scrollStartX = this.scrollX;
        this.moved = 0;
    }

    private onMove(p: Phaser.Input.Pointer) {
        if (!this.pointerDown) return;

        const diffX = p.x - this.dragStartX;
        this.moved = Math.abs(diffX);

        if (this.moved > this.dragThreshold) {
            this.dragging = true;
        }

        if (this.dragging) {
            this.scrollX = this.scrollStartX + diffX;

            // ✅ Left-aligned: start = 0, end = -maxScroll
            // Pequeña “goma” opcional para feeling, pero sin pasarse
            const overscroll = 60;
            this.scrollX = Phaser.Math.Clamp(this.scrollX, -this.maxScroll - overscroll, 0 + overscroll);

            this.applyPositions(false, this.scene.scale.width, this.scene.scale.height);
        }
    }

    private onUp() {
        this.pointerDown = false;
        // Pequeño retardo para evitar que el click de la carta se dispare justo al soltar el drag
        this.scene.time.delayedCall(20, () => {
            this.dragging = false;
        });
    }
}

/** =========================
 * RoundSplash (Ronda X + Juez)
 * ========================= */
class RoundSplash {
    scene: Phaser.Scene;
    root: Phaser.GameObjects.Container;
    private panel: Phaser.GameObjects.Graphics;
    private title: Phaser.GameObjects.Text;
    private subtitle: Phaser.GameObjects.Text;

    private w = 0;
    private h = 0;

    constructor(scene: Phaser.Scene) {
        this.scene = scene;

        this.panel = scene.add.graphics();
        this.title = scene.add.text(0, 0, "", {
            fontFamily: "Inter, Arial",
            fontSize: "26px",
            fontStyle: "700",
            color: "#ffffff",
            align: "center",
        }).setOrigin(0.5);

        this.subtitle = scene.add.text(0, 0, "", {
            fontFamily: "Inter, Arial",
            fontSize: "16px",
            color: "rgba(255,255,255,0.78)",
            align: "center",
        }).setOrigin(0.5);

        this.root = scene.add.container(0, 0, [this.panel, this.title, this.subtitle]);
        this.root.setDepth(10_000); // siempre arriba
        this.root.setVisible(false);
    }

    destroy() {
        this.root.destroy(true);
    }

    layout(width: number, height: number) {
        this.w = width;
        this.h = height;

        const cx = this.w / 2;

        const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));
        const bottomSafe = clamp(this.h * 0.18, 120, 175);
        const topSafe = clamp(this.h * 0.30, 190, 270);
        const midY = topSafe + (this.h - topSafe - bottomSafe) * 0.42;

        this.root.setPosition(cx, midY);

        this.panel.clear();
        const pw = Math.min(this.w * 0.88, 520);
        const ph = 150;
        const r = 22;

        this.panel.fillStyle(0x07101f, 0.78);
        this.panel.fillRoundedRect(-pw / 2, -ph / 2, pw, ph, r);

        this.panel.lineStyle(1, 0xffffff, 0.14);
        this.panel.strokeRoundedRect(-pw / 2, -ph / 2, pw, ph, r);

        this.panel.fillStyle(0x07101f, 0.45);
        this.panel.fillRoundedRect(-pw / 2, -ph / 2, pw, ph * 0.55, r);

        this.title.setPosition(0, -18);
        this.subtitle.setPosition(0, 28);
    }


    show(
        opts: { round: number; judgeName: string; judgeColor?: string },
        onDone: () => void
    ) {
        this.title.setText(`RONDA ${opts.round}`);
        this.subtitle.setText(`Juez: ${opts.judgeName}`);

        const judgeTint = Phaser.Display.Color.HexStringToColor(opts.judgeColor ?? "#00f5d4").color;


        this.root.setVisible(true);
        this.root.alpha = 0;
        this.root.scale = 0.96;

        // ✅ repinta panel con acento del juez
        this.panel.clear();

        const pw = Math.min(this.w * 0.88, 520);
        const ph = 150;
        const r = 22;

        // base
        this.panel.fillStyle(0x07101f, 0.80);
        this.panel.fillRoundedRect(-pw / 2, -ph / 2, pw, ph, r);

        // brillo/acento (borde)
        this.panel.lineStyle(2, judgeTint, 0.55);
        this.panel.strokeRoundedRect(-pw / 2, -ph / 2, pw, ph, r);

        // borde soft encima (blanco sutil)
        this.panel.lineStyle(1, 0xffffff, 0.12);
        this.panel.strokeRoundedRect(-pw / 2, -ph / 2, pw, ph, r);

        // “highlight” superior
        this.panel.fillStyle(judgeTint, 0.10);
        this.panel.fillRoundedRect(-pw / 2, -ph / 2, pw, ph * 0.55, r);

        // posiciones texto (igual que layout)
        this.title.setPosition(0, -18);
        this.subtitle.setPosition(0, 28);

        // ✅ DURACIONES (más largo)
        const inMs = 360;
        const holdMs = 1100;
        const outMs = 360;

        // entrada
        this.scene.tweens.add({
            targets: this.root,
            alpha: 1,
            scale: 1,
            duration: inMs,
            ease: "Quad.easeOut",
        });

        // pausa para “leer”
        this.scene.time.delayedCall(holdMs, () => {
            // salida
            this.scene.tweens.add({
                targets: this.root,
                y: this.root.y - 18,
                alpha: 0,
                duration: outMs,
                ease: "Quad.easeIn",
                onComplete: () => {
                    this.root.setVisible(false);
                    this.root.y = this.root.y + 18;
                    onDone();
                },
            });
        });
    }

}

/** =========================
 * Plugin
 * ========================= */
export const PoliticamenteIncorrecto: GamePlugin = {
    id: "politicamenteIncorrecto",
    title: "Políticamente incorrecto",
    minPlayers: 3,

    createInitialState(ctx) {
        const cfg = (ctx.settings ?? {}) as PIConfig;

        // juez inicial según config
        let judgeId = "none";

        if (cfg.judge?.kind === "manual" && cfg.judge.judgeId) {
            judgeId = cfg.judge.judgeId;
        } else {
            const judgeIndex = pickIndexFromSeed(ctx.seed, ctx.players.length, "pi:judge0");
            judgeId = ctx.players[judgeIndex]?.id ?? "none";
        }


        const judgeIndex0 = Math.max(0, ctx.players.findIndex(p => p.id === judgeId));
        const activeIndex = nextNonJudge(ctx.players, judgeIndex0, judgeId);


        const activePlayerId = ctx.players[activeIndex]?.id ?? null;

        // manos iniciales (vacías; se hidratan en Scene al cargar JSON)
        const hands: Record<string, HandCard[]> = {};
        for (const p of ctx.players) hands[p.id] = [];


        const points: Record<string, number> = {};
        for (const p of ctx.players) points[p.id] = 0;

        return {
            phase: "player",
            round: 1,
            // ✅ config inicial (para UI)
            win: cfg.win ?? { kind: "points", target: 5 },
            packIds: cfg.content?.packIds ?? ["default"],
            gameOver: false,

            handRevealed: false,
            selectedCardId: null,

            prompt: "Cargando cartas…",
            promptId: null,

            promptById: {},
            answerById: {},

            promptDeck: null,
            answerDeck: null,

            judgeId,
            activePlayerId,
            hands,
            awaitingContinue: false,
            continueEnabled: false,


            plays: [],
            selectedPlayId: null,
            winnerId: null,
            points,
        } satisfies PIState;
    },

    createScene: (sdk: GameSDK) =>
        new (class extends Phaser.Scene {
            hand!: HandGrid;
            roundSplash!: RoundSplash;
            private _forceEnterAfterSplash = false;
            tableRoot!: Phaser.GameObjects.Container;
            private _playCssTop: number | null = null;
            private _playCssBottom: number | null = null;
            private _playTopG: number | null = null;
            private _playBottomG: number | null = null;
            private _deferredLayout: { availH: number } | null = null;
            // ✅ anti-salto: lock del playArea por ronda+fase
            private _playAreaLockKey: string | null = null;
            private _playAreaLockedTopG: number | null = null;
            private _playAreaLockedBottomG: number | null = null;

            private _roundSplashActive = false;
            private _roundSplashKeyShown: string | null = null;
            private _uiSplashActive: boolean = false;


            private _lastHandKey: string | null = null;
            private _lastHandOwner: string | null = null;

            private _queuedNext: null | { phase: PIState["phase"]; activePlayerId: string | null } = null;
            private _pendingAnim: PendingHandAnim | null = null;
            private _winnerFromCarousel = false;
            private _selectCardHandler: CardSelectHandler = () => { };
            private _selectPlayHandler: PlaySelectHandler = () => { };

            judgeCarousel!: JudgeCarousel;
            private _lastPlaysKey: string | null = null;

            private _judgeEnterKey: string | null = null;
            private _shuffledPlaysKey: string | null = null;
            private _shuffledPlays: PlayedCard[] = [];

            winnerCard?: CardVisual;


            preload() {
                this.load.image("pi_cardBack", "/card-bg.png");
                this.load.json("pi_prompts", "/pi/prompts.json");
                this.load.json("pi_answers", "/pi/respuestas.json");;

                this.textures.once(Phaser.Textures.Events.ADD, (key: string) => {
                    if (key === "pi_cardBack") {
                        const t = this.textures.get("pi_cardBack");
                        t.setFilter(Phaser.Textures.FilterMode.LINEAR);
                    }
                });


            }

            create() {
                // Root de la “mesa” (todo lo interactivo de Phaser)
                this.tableRoot = this.add.container(0, 0);
                this.tableRoot.setDepth(1);

                this.hand = new HandGrid(this);
                this.hand.layout(this.scale.width, this.scale.height);

                this.judgeCarousel = new JudgeCarousel(this);
                this.judgeCarousel.layout(this.scale.width, this.scale.height);
                this.judgeCarousel.setVisible(false);

                // ✅ la mesa contiene ambos
                this.tableRoot.add(this.hand.root);
                this.tableRoot.add(this.judgeCarousel.root);

                this.roundSplash = new RoundSplash(this);
                this.roundSplash.layout(this.scale.width, this.scale.height);

                this.scale.on("resize", () => {
                    this.roundSplash?.layout(this.scale.width, this.scale.height);
                    this.applyTableTransform();
                    this._playAreaLockKey = null;
                    this._playAreaLockedTopG = null;
                    this._playAreaLockedBottomG = null;

                    if (this.winnerCard) {
                        this.winnerCard.syncMask();
                    }
                });

                // ✅ Recibe medidas reales del HUD desde React (CSS px viewport)
                const onLayoutEvt = (ev: any) => {
                    const d = ev?.detail;
                    const top = Number(d?.top);
                    const bottom = Number(d?.bottom);

                    if (!Number.isFinite(top) || !Number.isFinite(bottom)) return;
                    if (bottom <= top + 20) return;

                    this._playCssTop = top;
                    this._playCssBottom = bottom;

                    this.applyTableTransform();
                };

                window.addEventListener("pi:layout:ready", onLayoutEvt);

                this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
                    window.removeEventListener("pi:layout:ready", onLayoutEvt);
                });
                const setState = (fn: (s: PIState) => PIState) => {
                    const next = fn(sdk.getState<PIState>());
                    sdk.setState(next);
                    emitUi(sdk, next);
                    this.renderFromState(next);
                };

                const buildFreshState = (prev: PIState): PIState => {
                    const cfg = (sdk.ctx.settings ?? {}) as PIConfig;

                    // juez inicial según config
                    let judgeId = "none";
                    if (cfg.judge?.kind === "manual" && cfg.judge.judgeId) {
                        judgeId = cfg.judge.judgeId;
                    } else {
                        const judgeIndex = pickIndexFromSeed(sdk.ctx.seed, sdk.ctx.players.length, "pi:judge0");
                        judgeId = sdk.ctx.players[judgeIndex]?.id ?? "none";
                    }

                    const judgeIndex0 = Math.max(0, sdk.ctx.players.findIndex(p => p.id === judgeId));
                    const activeIndex = nextNonJudge(sdk.ctx.players, judgeIndex0, judgeId);
                    const activePlayerId = sdk.ctx.players[activeIndex]?.id ?? null;

                    // Si no hay contenido hidratado aún, volvemos a “Cargando…”
                    const promptIds = Object.keys(prev.promptById ?? {});
                    const answerIds = Object.keys(prev.answerById ?? {});

                    let promptById = prev.promptById ?? {};
                    let answerById = prev.answerById ?? {};

                    let promptDeck: DeckState | null = null;
                    let answerDeck: DeckState | null = null;
                    let promptId: string | null = null;
                    let prompt = "Cargando cartas…";

                    const hands: Record<string, HandCard[]> = {};
                    for (const p of sdk.ctx.players) hands[p.id] = [];

                    if (promptIds.length && answerIds.length) {
                        promptDeck = makeDeck(promptIds, sdk.rng);
                        answerDeck = makeDeck(answerIds, sdk.rng);

                        const drawP = drawId(promptDeck, sdk.rng, { discardOnDraw: true });
                        promptDeck = drawP.deck;
                        promptId = drawP.id ?? null;
                        prompt = promptId ? (promptById[promptId] ?? "—") : "—";

                        // manos iniciales 5
                        for (const pl of sdk.ctx.players) {
                            const cards: HandCard[] = [];
                            for (let i = 0; i < 5; i++) {
                                const d = drawId(answerDeck, sdk.rng, { discardOnDraw: false });
                                answerDeck = d.deck;
                                const id = d.id;
                                if (!id) break;
                                cards.push({ id, text: answerById[id] ?? "—", lockedUntilRound: 0 });
                            }
                            hands[pl.id] = cards;
                        }
                    }

                    const points: Record<string, number> = {};
                    for (const p of sdk.ctx.players) points[p.id] = 0;

                    return {
                        phase: "player",
                        round: 1,

                        win: cfg.win ?? { kind: "points", target: 5 },
                        packIds: cfg.content?.packIds ?? ["default"],

                        gameOver: false,

                        handRevealed: false,
                        selectedCardId: null,
                        awaitingContinue: false,
                        continueEnabled: false,

                        prompt,
                        promptId,

                        promptById,
                        answerById,

                        promptDeck,
                        answerDeck,

                        judgeId,
                        activePlayerId,

                        hands,
                        plays: [],
                        selectedPlayId: null,
                        winnerId: null,

                        points,
                    } satisfies PIState;
                };

                const hardReset = () => {
                    sdk.clearSavedState();

                    // limpia flags internos de render/anim para no quedarte en estados raros
                    this._forceEnterAfterSplash = false;
                    this._roundSplashActive = false;
                    this._roundSplashKeyShown = null;
                    this._uiSplashActive = false;

                    this._lastHandKey = null;
                    this._lastHandOwner = null;
                    this._queuedNext = null;
                    this._pendingAnim = null;

                    this._lastPlaysKey = null;
                    this._judgeEnterKey = null;
                    this._shuffledPlaysKey = null;
                    this._shuffledPlays = [];

                    this._winnerFromCarousel = false;

                    if (this.winnerCard) {
                        this.winnerCard.destroy();
                        this.winnerCard = undefined;
                    }
                    const fresh = buildFreshState(sdk.getState<PIState>());
                    sdk.setState(fresh);
                    emitUi(sdk, fresh);
                    this.renderFromState(fresh);
                };

                const onConfirm = () => {
                    const st = sdk.getState<PIState>();
                    if (st.phase !== "judge") return;
                    if (!st.selectedPlayId) return;

                    const winPlay = st.plays.find(p => p.playId === st.selectedPlayId);
                    if (!winPlay) return;

                    const players = sdk.ctx.players;
                    const winName = players.find(p => p.id === winPlay.authorId)?.name ?? "—";

                    // puntos (se aplican cuando terminemos la anim)
                    const nextPoints = { ...st.points };
                    nextPoints[winPlay.authorId] = (nextPoints[winPlay.authorId] ?? 0) + 1;
                    // ✅ condición fin de partida según config
                    const reachedPoints =
                        st.win.kind === "points" &&
                        (nextPoints[winPlay.authorId] ?? 0) >= st.win.target;

                    const reachedRounds =
                        st.win.kind === "rounds" &&
                        st.round >= st.win.target;

                    // "free" nunca termina solo
                    const willGameOver = reachedPoints || reachedRounds;
                    let winnerId: string | null = winPlay.authorId;

                    // ✅ Si la partida termina aquí, decide ganador final por puntos (puede empatar)
                    if (willGameOver) {
                        const rows = sdk.ctx.players.map((p) => ({
                            id: p.id,
                            pts: nextPoints[p.id] ?? 0,
                        }));
                        const maxPts = rows.reduce((m, r) => Math.max(m, r.pts), 0);
                        const leaders = rows.filter((r) => r.pts === maxPts);

                        winnerId = leaders.length === 1 ? leaders[0]!.id : null;
                    }
                    // carta elegida en el carrusel
                    const chosen = this.judgeCarousel.cards.find(c => c.cardId === st.selectedPlayId);
                    if (!chosen) {
                        // fallback: sin anim
                        setState(s => ({
                            ...s,
                            phase: "reveal",
                            points: nextPoints,
                            gameOver: willGameOver,
                            winnerId,
                        }));
                        return;
                    }

                    this.judgeCarousel.lockedInput = true;

                    // 1) desvanece las demás rápido
                    const others = this.judgeCarousel.cards.filter(c => c !== chosen).map(c => c.container);
                    this.tweens.add({
                        targets: others,
                        alpha: 0,
                        duration: 160,
                        ease: "Quad.easeOut",
                    });

                    // 2) centra la elegida (un pelín más lento)
                    const H = Math.max(40, (this._playBottomG ?? this.scale.height) - (this._playTopG ?? 0));

                    // ✅ MISMO centro que en REVEAL (evita salto)
                    const midY = H / 2; // o H * 0.48 si lo quieres un pelín más arriba
                    this.judgeCarousel.root.bringToTop(chosen.container);

                    this.tweens.add({
                        targets: chosen.container,
                        x: this.scale.width / 2,
                        y: midY,
                        duration: 420,
                        ease: "Quad.easeInOut",
                        onUpdate: () => chosen.syncMask(),
                        onComplete: () => {
                            chosen.syncMask();

                            // 3) prepara el texto de la trasera (dueño) y FLIP a trasera
                            chosen.setBackText(winName);
                            chosen.flipTo(false, 420); // <- flip lento, pero no eterno

                            // 4) cuando acabe el flip, pasamos a reveal
                            this.time.delayedCall(900, () => {
                                // marca que ya tenemos winner desde carrusel, para que renderFromState NO lo machaque
                                this._winnerFromCarousel = true;
                                this.winnerCard = chosen;

                                this.judgeCarousel.root.remove(chosen.container);

                                // ✅ que herede el mismo transform de mesa (scale/pos)
                                this.tableRoot.add(chosen.container);
                                chosen.container.setPosition(this.scale.width / 2, H / 2);
                                chosen.syncMask();

                                // ocultamos carrusel ya
                                this.judgeCarousel.setVisible(false);

                                setState(s => ({
                                    ...s,
                                    phase: "reveal",
                                    points: nextPoints,
                                    gameOver: willGameOver,
                                    winnerId,
                                }));
                            });
                        },
                    });
                };


                const onContinue = () => {
                    const st = sdk.getState<PIState>();
                    if (st.phase !== "player") return;
                    if (!st.awaitingContinue || !st.continueEnabled) return;
                    if (!this._queuedNext) return;

                    const next = this._queuedNext;
                    this._queuedNext = null;

                    // ✅ salida rápida de la mano actual antes de cambiar de turno/fase
                    this.hand.exitQuick({
                        flipMs: 120,
                        fadeMs: 120,
                        onDone: () => {
                            setState((s) => ({
                                ...s,
                                phase: next.phase,
                                activePlayerId: next.activePlayerId,
                                handRevealed: false,
                                selectedCardId: null,
                                awaitingContinue: false,
                                continueEnabled: false,
                            }));
                        },
                    });
                };

                const onAnimDone = () => {
                    setState((s) =>
                        s.awaitingContinue
                            ? { ...s, continueEnabled: true }
                            : s
                    );
                };

                sdk.events.on("politicamenteIncorrecto:animDone", onAnimDone);

                const onNext = () => {
                    setState((s) => {
                        if (s.phase !== "reveal") return s;
                        if (s.gameOver) return s;
                        this._winnerFromCarousel = false;

                        const winPlay = s.plays.find(p => p.playId === s.selectedPlayId);

                        const nextJudgeId = winPlay?.authorId ?? s.judgeId;

                        const players = sdk.ctx.players;
                        const judgeIndex = Math.max(0, players.findIndex(p => p.id === nextJudgeId));
                        const activeIndex = nextNonJudge(players, judgeIndex, nextJudgeId);
                        const activePlayerId = players[activeIndex]?.id ?? null;
                        let promptDeck = s.promptDeck;
                        let promptId = s.promptId;
                        let prompt = s.prompt;

                        if (promptDeck) {
                            const d = drawId(promptDeck, sdk.rng, { discardOnDraw: true });

                            promptDeck = d.deck;
                            promptId = d.id ?? null;
                            prompt = promptId ? (s.promptById[promptId] ?? "—") : "—";
                        }


                        return {
                            ...s,
                            phase: "player",
                            round: s.round + 1,
                            gameOver: false,

                            judgeId: nextJudgeId,
                            activePlayerId,

                            promptDeck,
                            promptId,
                            prompt,

                            // reset ronda
                            plays: [],
                            selectedPlayId: null,
                            winnerId: null,

                            // reset UI turno
                            handRevealed: false,
                            selectedCardId: null,
                            awaitingContinue: false,
                            continueEnabled: false,
                        };
                    });
                };


                sdk.events.on("politicamenteIncorrecto:reset", hardReset);
                sdk.events.on("politicamenteIncorrecto:confirm", onConfirm);
                sdk.events.on("politicamenteIncorrecto:next", onNext);

                const onRevealHand = () => {
                    // solo en fase player
                    const st = sdk.getState<PIState>();
                    if (st.phase !== "player") return;
                    if (st.handRevealed) return;

                    // 1) estado
                    const next = { ...st, handRevealed: true };
                    sdk.setState(next);
                    emitUi(sdk, next);



                    // 2) flip Phaser (solo desbloqueadas; flipTo ya ignora locked)
                    this.hand.revealUnlocked(160);
                };
                const onPlaySelected = () => {
                    const st = sdk.getState<PIState>();
                    if (st.phase !== "player") return;
                    if (!st.activePlayerId) return;
                    if (!st.handRevealed) return;
                    if (st.awaitingContinue) return;
                    if (!st.selectedCardId) return;

                    const pid = st.activePlayerId;

                    const hand = st.hands[pid] ?? [];
                    const idx = hand.findIndex((c) => c.id === st.selectedCardId);
                    if (idx < 0) return;

                    const card = hand[idx]!;
                    if (card.lockedUntilRound > st.round) return;

                    // registrar jugada
                    const playId = uid("play");
                    const plays = [...st.plays, { playId, authorId: pid, text: card.text }];

                    // refill bloqueada hasta siguiente ronda (del mazo)
                    let answerDeck = st.answerDeck;
                    if (!answerDeck) return;
                    answerDeck = discardId(answerDeck, card.id)

                    const d = drawId(answerDeck, sdk.rng, { discardOnDraw: false });

                    answerDeck = d.deck;

                    const newId = d.id;
                    const newCard: HandCard = {
                        id: newId ?? uid("a_fallback"),
                        text: newId ? (st.answerById[newId] ?? "—") : "Mazo agotado",
                        lockedUntilRound: st.round + 1,
                    };

                    const nextHand = [...hand];
                    // ✅ mantener orden: reemplaza en el mismo índice
                    nextHand[idx] = newCard;

                    const hands = { ...st.hands, [pid]: nextHand };


                    // calcular siguiente jugador/fase (pero NO aplicarlo aún)
                    const players = sdk.ctx.players;
                    const curIndex = Math.max(0, players.findIndex((p) => p.id === pid));
                    const nextIndex = nextNonJudge(players, curIndex, st.judgeId);
                    const nextPid = players[nextIndex]?.id ?? null;

                    const needed = players.filter((p) => p.id !== st.judgeId).length;
                    const done = plays.length >= needed;
                    const nextPhase: PIState["phase"] = done ? "judge" : "player";

                    // guardamos el “paso” para CONTINUAR
                    this._queuedNext = { phase: nextPhase, activePlayerId: done ? null : nextPid };

                    // marcamos anim pendiente
                    this._pendingAnim = { removeCardId: card.id, newCard, round: st.round, idx };


                    // aplicamos YA los datos (plays/hands) y ponemos CONTINUAR (desactivado hasta fin anim)
                    setState((s) => ({
                        ...s,
                        plays,
                        hands,
                        answerDeck,

                        selectedCardId: null,
                        awaitingContinue: true,
                        continueEnabled: false,
                        // mantenemos activePlayerId = pid para que NO cambie el turno visual aún
                        activePlayerId: pid,
                    }));
                };


                sdk.events.on("politicamenteIncorrecto:revealHand", onRevealHand);
                sdk.events.on("politicamenteIncorrecto:playSelected", onPlaySelected);
                sdk.events.on("politicamenteIncorrecto:continue", onContinue);


                this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
                    sdk.events.off("politicamenteIncorrecto:reset", hardReset);
                    sdk.events.off("politicamenteIncorrecto:confirm", onConfirm);
                    sdk.events.off("politicamenteIncorrecto:next", onNext);
                    sdk.events.off("politicamenteIncorrecto:revealHand", onRevealHand);
                    sdk.events.off("politicamenteIncorrecto:playSelected", onPlaySelected);
                    sdk.events.off("politicamenteIncorrecto:continue", onContinue);
                    sdk.events.off("politicamenteIncorrecto:animDone", onAnimDone);
                    this.judgeCarousel?.destroy();
                    this.winnerCard?.destroy();
                    this.winnerCard = undefined;
                    this.roundSplash?.destroy();
                });

                const selectCard = (cardId: string) => {
                    setState((s) => {
                        if (s.phase !== "player") return s;
                        if (!s.activePlayerId) return s;

                        // hasta que no revele, no se puede seleccionar
                        if (!s.handRevealed) return s;

                        // toggle: tocar la misma deselecciona
                        const nextSelected = s.selectedCardId === cardId ? null : cardId;

                        return { ...s, selectedCardId: nextSelected };
                    });
                };


                // handlers internos de selección usados por renderFromState
                this._selectCardHandler = selectCard;
                const selectPlay = (playId: string) => {
                    setState((s) => {
                        if (s.phase !== "judge") return s;

                        // toggle
                        const nextSelected = s.selectedPlayId === playId ? null : playId;
                        return { ...s, selectedPlayId: nextSelected };
                    });
                };

                this._selectPlayHandler = selectPlay;
                // =========================
                // HYDRATE content + decks (una sola vez)
                // =========================
                {
                    const st = sdk.getState<PIState>();

                    if (!st.promptDeck || !st.answerDeck) {
                        const pJson = this.cache.json.get("pi_prompts") as PackJson | undefined;
                        const aJson = this.cache.json.get("pi_answers") as PackJson | undefined;

                        const rawPrompts = pJson?.items ?? [];
                        const rawAnswers = aJson?.items ?? [];

                        // ✅ enabled por defecto true
                        const prompts = rawPrompts.filter(it => it.extra?.enabled !== false);
                        const answers = rawAnswers.filter(it => it.extra?.enabled !== false);
                        // ---- Normalizar categorías ----
                        const normCats = (cats?: string[]) =>
                            (cats ?? [])
                                .map(x => String(x).trim())
                                .filter(Boolean);

                        for (const it of prompts) {
                            it.categories = normCats(it.categories);
                        }

                        for (const it of answers) {
                            it.categories = normCats(it.categories);
                        }


                        if (!prompts.length || !answers.length) {
                            console.warn("[PI] Bronze JSON missing/empty. Check /public/pi/*.json");
                        } else {
                            const promptById: Record<string, string> = {};
                            for (const it of prompts) promptById[it.id] = normalizeText(it.text);

                            const answerById: Record<string, string> = {};
                            for (const it of answers) answerById[it.id] = normalizeText(it.text);

                            let promptDeck = makeDeck(prompts.map((x) => x.id), sdk.rng);
                            let answerDeck = makeDeck(answers.map((x) => x.id), sdk.rng);

                            // roba 1 prompt inicial
                            const drawP = drawId(promptDeck, sdk.rng, { discardOnDraw: true });

                            promptDeck = drawP.deck;
                            const promptId = drawP.id;
                            const promptText = promptId ? (promptById[promptId] ?? "—") : "—";

                            // manos iniciales: 5 por jugador (gastadas al entrar en mano)
                            const hands: Record<string, HandCard[]> = {};
                            for (const pl of sdk.ctx.players) {
                                const cards: HandCard[] = [];
                                for (let i = 0; i < 5; i++) {
                                    const d = drawId(answerDeck, sdk.rng, { discardOnDraw: false });

                                    answerDeck = d.deck;
                                    const id = d.id;
                                    if (!id) break;
                                    cards.push({ id, text: answerById[id] ?? "—", lockedUntilRound: 0 });
                                }
                                hands[pl.id] = cards;
                            }

                            const next: PIState = {
                                ...st,
                                promptById,
                                answerById,
                                promptDeck,
                                answerDeck,
                                promptId: promptId ?? null,
                                prompt: promptText,
                                hands,
                            };

                            sdk.setState(next);
                            emitUi(sdk, next);
                            this.renderFromState(next);
                            // ⚠️ importante: salimos para no renderizar el st viejo
                            return;
                        }
                    }
                }

                const st0 = sdk.getState<PIState>();
                emitUi(sdk, st0);
                this.renderFromState(st0);
            }
            private setSplashUi(active: boolean) {
                if (this._uiSplashActive === active) return;
                this._uiSplashActive = active;
                emitUi(sdk, sdk.getState<PIState>(), { splashActive: active });
            }

            private renderFromState(st: PIState) {
                // =========================
                // Round Splash (1 vez por ronda+juez al entrar en player)
                // =========================
                const judgePlayer = sdk.ctx.players.find(p => p.id === st.judgeId);
                const judgeName = judgePlayer?.name ?? "—";
                const judgeColor = judgePlayer?.color ?? "#00f5d4";


                const splashKey = `r${st.round}|j${st.judgeId}`;

                // Si el splash está activo: NO renderizamos nada más
                if (this._roundSplashActive) {
                    this.setSplashUi(true);

                    this.hand?.root?.setVisible(false);
                    this.judgeCarousel?.setVisible(false);
                    if (this.winnerCard) this.winnerCard.container.setVisible(false);
                    return;
                }

                // Mostrar splash al entrar en fase player de ronda nueva
                // (no durante awaitingContinue para no interrumpir el flujo)
                if (
                    st.phase === "player" &&
                    !st.awaitingContinue &&
                    this._roundSplashKeyShown !== splashKey
                ) {
                    this._roundSplashKeyShown = splashKey;
                    this._roundSplashActive = true;
                    this.setSplashUi(true);


                    // ocultamos lo demás mientras
                    this.hand?.root?.setVisible(false);
                    this.judgeCarousel?.setVisible(false);
                    if (this.winnerCard) this.winnerCard.container.setVisible(false);
                    this._forceEnterAfterSplash = true;

                    this.roundSplash.show({ round: st.round, judgeName, judgeColor }, () => {

                        this._roundSplashActive = false;
                        this.setSplashUi(false);

                        // re-render con el estado actual (por si cambió algo)
                        const cur = sdk.getState<PIState>();
                        this.renderFromState(cur);
                    });

                    return;
                }
                // ✅ si no estamos en splash, garantizamos que React no se quede “tapado”
                this.setSplashUi(false);
                // ✅ Gate: hasta que React no mida el playArea, no montamos mano/carrusel.
                // Evita que el primer setHand nazca con tamaños de "pantalla completa".
                if (this._playTopG == null || this._playBottomG == null) {
                    this.hand?.root?.setVisible(false);
                    this.judgeCarousel?.setVisible(false);
                    if (this.winnerCard) this.winnerCard.container.setVisible(false);
                    return;
                }
                // ✅ por defecto, winner UI fuera (si estamos en reveal lo reactivamos luego)
                // winner UI fuera salvo en reveal
                if (st.phase !== "reveal") {
                    if (this.winnerCard) this.winnerCard.container.setVisible(false);
                    this._winnerFromCarousel = false; // opcional pero recomendado
                }


                // ===== PLAYER =====
                if (st.phase === "player" && st.activePlayerId) {
                    this.judgeCarousel.setVisible(false);
                    this.hand.root.setVisible(true);

                    const hand = st.hands[st.activePlayerId] ?? [];
                    const handKey =
                        `${st.activePlayerId}|r${st.round}|` +
                        hand.map((c) => c.id).join(",");

                    const pending = this._pendingAnim;

                    // ⛔️ Freeze PERO dejando que pending corra
                    if (st.awaitingContinue && !pending) {
                        this.hand.setSelected(null);
                        return;
                    }

                    const onSelect = this._selectCardHandler;

                    // ✅ PRIORIDAD ABSOLUTA: si hay animación pendiente, NO reconstruimos la mano.
                    if (pending) {
                        this.hand.animateRemoveAndRefill({
                            removeCardId: pending.removeCardId,
                            newCard: pending.newCard,
                            round: pending.round,
                            idx: pending.idx,
                            onDone: () => {
                                this._pendingAnim = null;

                                const cur = sdk.getState<PIState>();
                                if (cur.awaitingContinue && !cur.continueEnabled) {
                                    const next = { ...cur, continueEnabled: true };
                                    sdk.setState(next);
                                    emitUi(sdk, next);
                                    this.renderFromState(next);
                                }

                                // ✅ aplica el layout si React lo pidió durante la animación
                                if (this._deferredLayout) {
                                    const { availH } = this._deferredLayout;
                                    this._deferredLayout = null;
                                    this.hand?.layout(this.scale.width, availH);
                                    this.judgeCarousel?.layout(this.scale.width, availH);
                                }
                            },
                        });
                        return;
                    }

                    // 1) primer render / mano nueva
                    if (!this.hand.cards.length || this._lastHandKey !== handKey) {
                        this._lastHandKey = handKey;

                        const shouldEnter =
                            this._forceEnterAfterSplash || this._lastHandOwner !== st.activePlayerId;


                        this.hand.setHand(hand, st.round, onSelect, {
                            enter: shouldEnter,
                            revealed: st.handRevealed,
                        });
                        this._forceEnterAfterSplash = false;

                        this._lastHandOwner = st.activePlayerId;


                        this.hand.setSelected(st.selectedCardId);
                        if (!st.handRevealed) this.hand.hideAll();
                        return;
                    }

                    // 3) selección visual normal
                    this.hand.setSelected(st.selectedCardId);
                    return;
                }

                // ===== JUDGE =====
                if (st.phase === "judge") {
                    this.hand.root.setVisible(false);
                    this.judgeCarousel.setVisible(true);
                    this.judgeCarousel.lockedInput = false;

                    // ✅ playsKey estable aunque cambie el orden del array
                    const playsKey =
                        `r${st.round}|` + st.plays.map((p) => p.playId).sort().join(",");

                    const onSelectPlay = this._selectPlayHandler;

                    // ✅ baraja estable por ronda (no toca sdk.rng)
                    if (this._shuffledPlaysKey !== playsKey) {
                        this._shuffledPlaysKey = playsKey;
                        this._shuffledPlays = shufflePlaysStable(st.plays, sdk.ctx.seed, st.round);
                    }

                    // ✅ animar 1 vez al entrar en judge para ese playsKey
                    const shouldEnter = this._judgeEnterKey !== playsKey;
                    this._judgeEnterKey = playsKey;

                    if (!this.judgeCarousel.cards.length || this._lastPlaysKey !== playsKey) {
                        this._lastPlaysKey = playsKey;

                        this.judgeCarousel.setPlays(this._shuffledPlays, onSelectPlay, { enter: shouldEnter });
                        this.judgeCarousel.setSelected(st.selectedPlayId);
                        return;
                    }

                    this.judgeCarousel.setSelected(st.selectedPlayId);
                    return;
                }


                // ===== REVEAL =====
                if (st.phase === "reveal") {
                    // en reveal, ocultamos todo lo demás
                    this.hand.root.setVisible(false);
                    this.judgeCarousel.setVisible(false);

                    const fromCarousel = this._winnerFromCarousel;

                    // si venimos del carrusel, solo recolocamos y mostramos la misma carta
                    if (fromCarousel && this.winnerCard) {
                        const H = Math.max(40, (this._playBottomG ?? this.scale.height) - (this._playTopG ?? 0));


                        // ✅ reveal siempre centrado en el playArea real (simple y estable)
                        const midY = H / 2;
                        this.winnerCard.setPosition(this.scale.width / 2, midY);
                        this.winnerCard.syncMask();
                        this.winnerCard.container.setVisible(true);
                        return;
                    }

                    // (si NO venimos del carrusel, aquí iría tu reveal “normal” si algún día lo implementas)
                    // por ahora no hay nada más que renderizar en reveal
                    return;
                }


                // ===== OTROS =====
                this.hand.root.setVisible(false);
                this.judgeCarousel.setVisible(false);

                // ocultar winner UI si no estamos en reveal
                if (this.winnerCard) this.winnerCard.container.setVisible(false);

            }

            private applyTableTransform() {
                if (!this.tableRoot) return;

                // ✅ Modo A: no hacemos NADA hasta tener layout real (ready)
                if (this._playCssTop == null || this._playCssBottom == null) return;

                let topG = 0;
                let bottomG = this.scale.height;

                const canvas = this.game.canvas as HTMLCanvasElement;
                const rect = canvas.getBoundingClientRect();

                // CSS px -> coords de juego (Y)
                const ratioY = this.scale.height / rect.height;

                topG = (this._playCssTop - rect.top) * ratioY;
                bottomG = (this._playCssBottom - rect.top) * ratioY;

                topG = Phaser.Math.Clamp(topG, 0, this.scale.height);
                bottomG = Phaser.Math.Clamp(bottomG, 0, this.scale.height);

                if (bottomG <= topG + 40) return;

                // ✅ anti-salto: lock por ronda+fase
                const st = sdk.getState<PIState>();
                const lockKey = `r${st.round}|p${st.phase}`;

                // umbral anti-subpixel (opcional pero recomendado)
                const EPS = 10;

                if (this._playAreaLockKey !== lockKey) {
                    this._playAreaLockKey = lockKey;
                    this._playAreaLockedTopG = topG;
                    this._playAreaLockedBottomG = bottomG;
                } else {
                    // Si el HUD “crece” (topG sube o bottomG baja), lo aceptamos.
                    // Si el HUD “encoge” (topG baja o bottomG sube), NO dejamos que libere espacio.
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

                const availH = Math.max(40, bottomG - topG);

                // guardamos playArea en coords de juego para otros cálculos
                const hadPlayArea = (this._playTopG != null && this._playBottomG != null);

                this._playTopG = topG;
                this._playBottomG = bottomG;

                // ✅ NO escalamos: movemos la mesa al playArea
                this.tableRoot.setScale(1);
                this.tableRoot.setPosition(0, topG);

                // gate de input del carrusel en coords de juego (absolutas)
                this.judgeCarousel?.setPlayArea(topG, bottomG);

                // ✅ si hay animación pendiente, defer relayout
                const hasPendingAnim = !!this._pendingAnim;
                const handBusy = !!this.hand?.lockedInput;
                const judgeBusy = !!this.judgeCarousel?.lockedInput; // ✅ confirm anim

                if (handBusy || hasPendingAnim || judgeBusy) {
                    this._deferredLayout = { availH };
                    return;
                }

                this._deferredLayout = null;

                // layout dentro del alto disponible (coords locales del tableRoot)
                this.hand?.layout(this.scale.width, availH);
                this.judgeCarousel?.layout(this.scale.width, availH);

                // ✅ Si es la primera vez que tenemos playArea real, forzamos render con tamaños correctos
                if (!hadPlayArea) {
                    this._lastHandKey = null;
                    this._lastPlaysKey = null;
                    this.renderFromState(sdk.getState<PIState>());
                }
            }
        })("GAME"),
};
