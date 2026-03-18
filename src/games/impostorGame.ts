import Phaser from "phaser";
import type { GamePlugin, GameSDK } from "../phaserRunner";

type DeckState = {
    order: string[];
    cursor: number;
    discard: string[];
};

type WordItem = {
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
    items: WordItem[];
};

type ImpostorConfig = {
    impostorCount?: number;
    showCategory?: boolean;
    accusationMode?: "suddenDeath" | "progressiveElimination";
};

type WinnerState =
    | { kind: "impostor"; playerIds: string[] }
    | { kind: "group"; playerIds: string[] }
    | null;

type ImpostorState = {
    phase:
    | "reveal"
    | "clueRound"
    | "roundDecision"
    | "accusation"
    | "finalGuessCheck"
    | "roundResult"
    | "gameOver";
    step:
    | "handoff"
    | "showRole"
    | "hide"
    | "turnIntro"
    | "turnActive"
    | "turnDone"
    | "idle"
    | "selectPlayer"
    | "showResult"
    | "show"
    | "guessTurn"
    | "groupDecision";

    round: number;
    gameOver: boolean;

    impostorCount: number;
    showCategory: boolean;
    accusationMode: "suddenDeath" | "progressiveElimination";

    wordId: string | null;
    wordText: string;

    categoryText: string | null;
    wordById: Record<string, { text: string; categories: string[] }>;
    wordDeck: DeckState | null;

    impostorIds: string[];
    alivePlayerIds: string[];
    eliminatedPlayerIds: string[];

    revealOrder: string[];
    revealCursor: number;
    currentRevealPlayerId: string | null;
    revealedPlayerIds: string[];

    clueOrder: string[];
    clueCursor: number;
    currentCluePlayerId: string | null;

    selectedAccusedId: string | null;
    accusationResult: null | { accusedId: string; wasImpostor: boolean };

    finalGuessCorrect: boolean | null;
    winners: WinnerState;
};

type PlayerNode = {
    id: string;
    root: Phaser.GameObjects.Container;
    hit: Phaser.GameObjects.Zone;
    bg: Phaser.GameObjects.Graphics;
    ring: Phaser.GameObjects.Graphics;
    pulse: Phaser.GameObjects.Graphics;
    accent: Phaser.GameObjects.Graphics;
    nameText: Phaser.GameObjects.Text;
    statusText: Phaser.GameObjects.Text;
};

type PlayerVisualState =
    | "idle"
    | "pending"
    | "active"
    | "done"
    | "selected"
    | "winner"
    | "eliminated";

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



function buildClueOrder(alivePlayerIds: string[], rng: GameSDK["rng"]) {
    return shuffleIds(alivePlayerIds, rng);
}

function getAliveImpostorIds(st: ImpostorState) {
    return st.impostorIds.filter((id) => st.alivePlayerIds.includes(id));
}


function getNextId(order: string[], cursor: number) {
    return order[cursor] ?? null;
}

function resolvePrompt(sdk: GameSDK, st: ImpostorState) {
    const playersById = new Map(sdk.ctx.players.map((p) => [p.id, p]));

    if (st.phase === "reveal") {
        const playerName = st.currentRevealPlayerId
            ? playersById.get(st.currentRevealPlayerId)?.name ?? "—"
            : "—";

        return `Turno de ${playerName}`;
    }

    if (st.phase === "clueRound") {
        const playerName = st.currentCluePlayerId
            ? playersById.get(st.currentCluePlayerId)?.name ?? "—"
            : "—";

        return `Turno de ${playerName}`;
    }

    if (st.phase === "roundDecision") {
        return st.selectedAccusedId
            ? `Acusado: ${playersById.get(st.selectedAccusedId)?.name ?? "—"}`
            : "Decisión del grupo";
    }
    if (st.phase === "accusation") {
        return st.selectedAccusedId
            ? `Acusado: ${playersById.get(st.selectedAccusedId)?.name ?? "—"}`
            : "Seleccionad a quién acusáis";
    }
    if (st.phase === "finalGuessCheck") {
        if (st.step === "guessTurn") {
            return st.impostorIds.length > 1
                ? "Turno de los impostores"
                : (() => {
                    const accusedName = st.accusationResult?.accusedId
                        ? playersById.get(st.accusationResult.accusedId)?.name ?? "—"
                        : "—";
                    return `Turno de ${accusedName}`;
                })();
        }

        return "Decisión del grupo";
    }
    if (st.phase === "roundResult") {
        if (!st.accusationResult) return "Resultado de la ronda";

        if (st.accusationResult.wasImpostor) {
            const aliveImpostors = getAliveImpostorIds(st);
            return aliveImpostors.length > 0
                ? "Habéis encontrado a un impostor"
                : "Habéis encontrado al último impostor";
        }

        return "Habéis acusado a un inocente";
    }
    if (st.phase === "gameOver") {
        return st.winners?.kind === "impostor" ? "Ganó el impostor" : "Ganó el grupo";
    }

    return "El Impostor";
}

function resolveHelpText(sdk: GameSDK, st: ImpostorState) {
    const playersById = new Map(sdk.ctx.players.map((p) => [p.id, p]));

    if (st.phase === "reveal") {
        if (st.step === "handoff") return "Toca la tarjeta para revelar la palabra.";
        return "Cuando termines, pulsa SIGUIENTE y pasa el móvil.";
    }

    if (st.phase === "clueRound") {
        const playerName = st.currentCluePlayerId
            ? playersById.get(st.currentCluePlayerId)?.name ?? "—"
            : "—";

        return `${playerName}, da una pista.`;
    }

    if (st.phase === "roundDecision") {
        return st.selectedAccusedId
            ? "Podéis acusar ya o hacer otra ronda."
            : "Seleccionad a alguien o haced otra ronda.";
    }
    if (st.phase === "accusation") return "Tocad a un jugador vivo en la mesa y confirmad.";
    if (st.phase === "finalGuessCheck") {
        if (st.step === "guessTurn") {
            return st.impostorIds.length > 1
                ? "Última oportunidad. Los impostores deben decidir la palabra y pulsar siguiente."
                : "Última oportunidad. Intenta adivinar la palabra y pulsa siguiente.";
        }

        return st.impostorIds.length > 1
            ? "¿Los impostores la acertaron o no?"
            : "¿La acertó o no la acertó?";
    }

    if (st.phase === "roundResult") {
        if (!st.accusationResult) return "La ronda ha terminado.";

        if (st.accusationResult.wasImpostor) {
            const aliveImpostors = getAliveImpostorIds(st);
            return aliveImpostors.length > 0
                ? "Era impostor. Queda eliminado y la partida continúa."
                : "Ya están todos descubiertos. Los impostores deben decidir la palabra.";
        }

        return st.accusationMode === "suddenDeath"
            ? "Habéis acusado a un inocente. Gana el impostor."
            : "Habéis acusado a un inocente.";
    }

    if (st.phase === "gameOver") {
        return st.winners?.kind === "impostor"
            ? "Los impostores se salen con la suya."
            : "El grupo ha desenmascarado al impostor.";
    }

    return "";
}

function emitUi(
    sdk: GameSDK,
    st: ImpostorState,
    extra?: { splashActive?: boolean }
) {
    sdk.events.emit("ui:update", {
        game: "impostor",
        phase: st.phase,
        step: st.step,
        round: st.round,
        prompt: resolvePrompt(sdk, st),
        helpText: resolveHelpText(sdk, st),

        gameOver: st.gameOver,

        alivePlayerIds: st.alivePlayerIds,
        eliminatedPlayerIds: st.eliminatedPlayerIds,

        currentRevealPlayerId: st.currentRevealPlayerId,
        currentCluePlayerId: st.currentCluePlayerId,
        selectedAccusedId: st.selectedAccusedId,
        accusationResult: st.accusationResult,

        impostorCount: st.impostorCount,
        showCategory: st.showCategory,
        accusationMode: st.accusationMode,
        wordText: st.wordText,
        finalGuessTeamMode: st.impostorIds.length > 1,

        canContinue:
            (st.phase === "reveal" && st.step === "showRole") ||
            st.phase === "clueRound" ||
            st.phase === "roundResult",
        canChooseAnotherRound: st.phase === "roundDecision",
        canChooseAccuse: st.phase === "roundDecision",
        canConfirmAccusation: st.phase === "accusation" && !!st.selectedAccusedId,
        canSetGuessResult: st.phase === "finalGuessCheck",

        winnerIds: st.winners?.playerIds ?? [],
        winnerKind: st.winners?.kind ?? null,
        splashActive: !!extra?.splashActive,
    });
}
class RoleCardVisual {
    scene: Phaser.Scene;
    root: Phaser.GameObjects.Container;

    private back!: Phaser.GameObjects.Image;
    private backShade!: Phaser.GameObjects.Graphics;

    private front!: Phaser.GameObjects.Graphics;
    private title!: Phaser.GameObjects.Text;
    private body!: Phaser.GameObjects.Text;
    private meta!: Phaser.GameObjects.Text;

    private maskG!: Phaser.GameObjects.Graphics;

    private w = 320;
    private h = 200;
    private r = 24;

    private showingBack = true;
    private busy = false;

    constructor(scene: Phaser.Scene, textureKey: string) {
        this.scene = scene;

        this.back = scene.add.image(0, 0, textureKey).setOrigin(0.5);
        this.backShade = scene.add.graphics();

        this.front = scene.add.graphics();

        this.title = scene.add.text(0, 0, "", {
            fontFamily: "Inter, Arial",
            fontSize: "24px",
            fontStyle: "700",
            color: "#ffffff",
            align: "center",
            wordWrap: { width: 260, useAdvancedWrap: true },
        }).setOrigin(0.5);

        this.body = scene.add.text(0, 0, "", {
            fontFamily: "Inter, Arial",
            fontSize: "18px",
            color: "rgba(255,255,255,0.94)",
            align: "center",
            wordWrap: { width: 260, useAdvancedWrap: true },
            lineSpacing: 8,
        }).setOrigin(0.5);

        this.meta = scene.add.text(0, 0, "", {
            fontFamily: "Inter, Arial",
            fontSize: "12px",
            fontStyle: "600",
            color: "rgba(255,255,255,0.56)",
            align: "center",
            wordWrap: { width: 260, useAdvancedWrap: true },
            lineSpacing: 4,
        }).setOrigin(0.5);

        this.root = scene.add.container(0, 0, [
            this.back,
            this.backShade,
            this.front,
            this.title,
            this.body,
            this.meta,
        ]);

        this.maskG = scene.add.graphics();
        this.maskG.setVisible(false);

        const mask = this.maskG.createGeometryMask();
        this.back.setMask(mask);
        this.backShade.setMask(mask);

        this.root.setAlpha(1);
        this.root.setScale(1, 1);

        this.showBack();
    }

    setDepth(depth: number) {
        this.root.setDepth(depth);
        return this;
    }

    setPosition(x: number, y: number) {
        this.root.setPosition(x, y);
        return this;
    }

    setSize(w: number, h: number, r = 24) {
        this.w = w;
        this.h = h;
        this.r = r;

        this.back.setDisplaySize(w, h);
        this.title.setWordWrapWidth(w - 34, true);
        this.body.setWordWrapWidth(w - 42, true);
        this.meta.setWordWrapWidth(w - 42, true);

        this.redraw();
        return this;
    }

    isBusy() {
        return this.busy;
    }

    showBack() {
        this.showingBack = true;
        this.title.setText("");
        this.body.setText("");
        this.redraw();
    }

    showFront(content: {
        title?: string;
        body: string;
        meta?: string;
        accent?: number;
        bodyLarge?: boolean;
    }) {
        this.showingBack = false;

        this.title.setText(content.title ?? "");
        this.body.setText(content.body);
        this.meta.setText(content.meta ?? "");

        this.title.setStyle({
            fontFamily: "Inter, Arial",
            fontSize: "16px",
            fontStyle: "700",
            color: "rgba(255,255,255,0.82)",
            align: "center",
            wordWrap: { width: this.w - 34, useAdvancedWrap: true },
        });

        this.body.setStyle({
            fontFamily: "Inter, Arial",
            fontSize: content.bodyLarge ? "30px" : "18px",
            fontStyle: content.bodyLarge ? "800" : "600",
            color: content.accent ? "#ff4d4f" : "rgba(255,255,255,0.96)",
            align: "center",
            wordWrap: { width: this.w - 42, useAdvancedWrap: true },
            lineSpacing: content.bodyLarge ? 10 : 8,
        });

        this.meta.setStyle({
            fontFamily: "Inter, Arial",
            fontSize: "12px",
            fontStyle: "600",
            color: "rgba(255,255,255,0.56)",
            align: "center",
            wordWrap: { width: this.w - 42, useAdvancedWrap: true },
            lineSpacing: 4,
        });

        this.redraw();
    }

    enter(ms = 220) {
        this.scene.tweens.killTweensOf(this.root);

        this.root.setAlpha(0);
        this.root.setScale(0.96, 0.96);
        this.root.setY(this.root.y + 10);

        this.scene.tweens.add({
            targets: this.root,
            alpha: 1,
            scaleX: 1,
            scaleY: 1,
            y: this.root.y - 10,
            duration: ms,
            ease: "Quad.easeOut",
        });
    }

    flipToFront(content: {
        title: string;
        body: string;
        accent?: number;
        bodyLarge?: boolean;
    }, ms = 260) {
        if (this.busy) return;
        this.busy = true;

        this.scene.tweens.killTweensOf(this.root);
        this.root.setAlpha(1);
        this.root.setScale(1, 1);

        this.scene.tweens.add({
            targets: this.root,
            scaleX: 0.02,
            duration: Math.floor(ms / 2),
            ease: "Cubic.easeIn",
            onComplete: () => {
                this.showFront(content);
                this.root.setScale(0.02, 1);

                this.scene.tweens.add({
                    targets: this.root,
                    scaleX: 1,
                    duration: Math.ceil(ms / 2),
                    ease: "Cubic.easeOut",
                    onComplete: () => {
                        this.busy = false;
                    },
                });
            },
        });
    }

    transitionToBack(ms = 240, onMid?: () => void, onDone?: () => void) {
        if (this.busy) return;
        this.busy = true;

        this.scene.tweens.killTweensOf(this.root);
        this.root.setAlpha(1);
        this.root.setScale(1, 1);

        this.scene.tweens.add({
            targets: this.root,
            scaleX: 0.02,
            duration: Math.floor(ms * 0.38),
            ease: "Cubic.easeIn",
            onComplete: () => {
                this.showBack();
                onMid?.();

                this.root.setAlpha(0);
                this.root.setScale(0.96, 0.96);
                this.root.setY(this.root.y + 10);

                this.scene.tweens.add({
                    targets: this.root,
                    alpha: 1,
                    scaleX: 1,
                    scaleY: 1,
                    y: this.root.y - 10,
                    duration: Math.ceil(ms * 0.62),
                    ease: "Cubic.easeOut",
                    onComplete: () => {
                        this.busy = false;
                        onDone?.();
                    },
                });
            },
        });
    }

    private redraw() {
        this.front.clear();
        this.backShade.clear();

        if (this.showingBack) {
            this.back.setVisible(true);
            this.backShade.setVisible(true);
            this.front.setVisible(false);
            this.title.setVisible(false);
            this.body.setVisible(false);
            this.meta.setVisible(false);

            this.backShade.fillStyle(0x07101f, 0.10);
            this.backShade.fillRoundedRect(-this.w / 2, -this.h / 2, this.w, this.h, this.r);

            // borde interior
            this.backShade.lineStyle(2, 0xffffff, 0.14);
            this.backShade.strokeRoundedRect(
                -this.w / 2 + 2,
                -this.h / 2 + 2,
                this.w - 4,
                this.h - 4,
                this.r - 2
            );

            // brillo suave
            this.backShade.lineStyle(1, 0xffffff, 0.05);
            this.backShade.strokeRoundedRect(
                -this.w / 2 + 6,
                -this.h / 2 + 6,
                this.w - 12,
                this.h - 12,
                this.r - 6
            );
            return;
        }

        this.back.setVisible(false);
        this.backShade.setVisible(false);
        this.front.setVisible(true);
        this.title.setVisible(!!this.title.text);
        this.body.setVisible(true);
        this.meta.setVisible(!!this.meta.text);

        this.front.fillStyle(0x101a31, 0.96);
        this.front.fillRoundedRect(-this.w / 2, -this.h / 2, this.w, this.h, this.r);
        this.front.lineStyle(1, 0xffffff, 0.14);
        this.front.strokeRoundedRect(-this.w / 2, -this.h / 2, this.w, this.h, this.r);

        this.title.setPosition(0, -this.h * 0.30);
        this.body.setPosition(0, -this.h * 0.02);
        this.meta.setPosition(0, this.h * 0.27);
    }

    redrawMask() {
        const m = this.root.getWorldTransformMatrix();

        this.maskG.clear();
        this.maskG.fillStyle(0xffffff, 1);
        this.maskG.fillRoundedRect(
            m.tx - this.w / 2,
            m.ty - this.h / 2,
            this.w,
            this.h,
            this.r
        );
    }

    destroy() {
        this.root.destroy(true);
        this.maskG.destroy(true);
    }
}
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
        this.root.setDepth(10_000);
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
        opts: { title: string; subtitle: string; accentColor?: string },
        onDone: () => void
    ) {
        this.title.setText(opts.title);
        this.subtitle.setText(opts.subtitle);

        const tint = Phaser.Display.Color.HexStringToColor(opts.accentColor ?? "#8b95a7").color;

        this.root.setVisible(true);
        this.root.alpha = 0;
        this.root.scale = 0.96;

        this.panel.clear();

        const pw = Math.min(this.w * 0.88, 520);
        const ph = 150;
        const r = 22;

        this.panel.fillStyle(0x07101f, 0.80);
        this.panel.fillRoundedRect(-pw / 2, -ph / 2, pw, ph, r);

        this.panel.lineStyle(2, tint, 0.45);
        this.panel.strokeRoundedRect(-pw / 2, -ph / 2, pw, ph, r);

        this.panel.lineStyle(1, 0xffffff, 0.12);
        this.panel.strokeRoundedRect(-pw / 2, -ph / 2, pw, ph, r);

        this.panel.fillStyle(tint, 0.08);
        this.panel.fillRoundedRect(-pw / 2, -ph / 2, pw, ph * 0.55, r);

        this.title.setPosition(0, -18);
        this.subtitle.setPosition(0, 28);

        const inMs = 360;
        const holdMs = 1100;
        const outMs = 360;

        this.scene.tweens.add({
            targets: this.root,
            alpha: 1,
            scale: 1,
            duration: inMs,
            ease: "Quad.easeOut",
        });

        this.scene.time.delayedCall(holdMs, () => {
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
function getClueOrderIndex(st: ImpostorState, playerId: string) {
    return st.clueOrder.indexOf(playerId);
}

function resolvePlayerVisualState(
    st: ImpostorState,
    playerId: string,
    winnerIds: string[]
): PlayerVisualState {
    const alive = st.alivePlayerIds.includes(playerId);
    const selected = st.selectedAccusedId === playerId;
    const winner = winnerIds.includes(playerId);

    if (st.phase === "gameOver") {
        if (winner) return "winner";
        if (!alive) return "eliminated";
        return "idle";
    }

    if (st.phase === "accusation") {
        if (!alive) return "eliminated";
        if (selected) return "selected";
        return "pending";
    }

    if (st.phase === "roundDecision") {
        if (!alive) return "eliminated";
        if (selected) return "selected";
        return "pending";
    }

    if (st.phase === "clueRound") {
        if (!alive) return "eliminated";
        if (st.currentCluePlayerId === playerId) return "active";

        const idx = getClueOrderIndex(st, playerId);
        if (idx >= 0 && idx < st.clueCursor) return "done";
        if (idx >= 0) return "pending";

        return "idle";
    }
    if (st.phase === "finalGuessCheck") {
        const isImpostor = st.impostorIds.includes(playerId);

        if (st.step === "guessTurn") {
            if (st.impostorIds.length > 1) {
                return isImpostor ? "active" : alive ? "pending" : "eliminated";
            }

            if (st.accusationResult?.accusedId === playerId) {
                return "active";
            }

            return alive ? "pending" : "eliminated";
        }

        if (isImpostor && !alive) return "eliminated";
        if (!alive) return "eliminated";

        return "pending";
    }
    
    if (!alive) return "eliminated";
    return "idle";
}
function resolvePlayerStatusLabel(state: PlayerVisualState) {
    switch (state) {
        case "selected":
            return "ACUSADO";
        case "winner":
            return "GANADOR";
        default:
            return "";
    }
}

export const Impostor: GamePlugin = {
    id: "impostor",
    title: "El Impostor",
    minPlayers: 3,

    createInitialState(ctx) {
        const cfg = (ctx.settings ?? {}) as ImpostorConfig;
        const playerIds = ctx.players.map((p) => p.id);
        const impostorCount = Math.max(1, Math.min(2, ctx.players.length - 1, cfg.impostorCount ?? 1));

        return {
            phase: "reveal",
            step: "handoff",
            round: 1,
            gameOver: false,

            impostorCount,
            showCategory: cfg.showCategory ?? true,
            accusationMode: cfg.accusationMode ?? "suddenDeath",

            wordId: null,
            wordText: "Cargando palabra…",
            categoryText: null,
            wordById: {},
            wordDeck: null,

            impostorIds: [],
            alivePlayerIds: playerIds,
            eliminatedPlayerIds: [],

            revealOrder: playerIds,
            revealCursor: 0,
            currentRevealPlayerId: playerIds[0] ?? null,
            revealedPlayerIds: [],

            clueOrder: playerIds,
            clueCursor: 0,
            currentCluePlayerId: playerIds[0] ?? null,

            selectedAccusedId: null,
            accusationResult: null,

            finalGuessCorrect: null,
            winners: null,
        } satisfies ImpostorState;
    },

    createScene: (sdk: GameSDK) =>
        new (class extends Phaser.Scene {
            private tableRoot!: Phaser.GameObjects.Container;
            private panelRoot!: Phaser.GameObjects.Container;
            private panelBg!: Phaser.GameObjects.Graphics;
            private panelTitle!: Phaser.GameObjects.Text;
            private panelBody!: Phaser.GameObjects.Text;
            private panelHit!: Phaser.GameObjects.Zone;
            private _lastActiveCluePlayerId: string | null = null;
            private _lastRoundResultAnimKey: string | null = null;



            private roundSplash!: RoundSplash;
            private _roundSplashActive = false;
            private _roundSplashShown = false;
            private _shownClueSplashKey: string | null = null;

            private roleCard!: RoleCardVisual;
            private roleCardHit!: Phaser.GameObjects.Zone;
            private _lastRevealPlayerId: string | null = null;
            private _skipNextRevealEnter = false;
            private _uiSplashActive = false;

            private playerNodes: PlayerNode[] = [];
            private layoutW = 0;

            private _playCssTop: number | null = null;
            private _playCssBottom: number | null = null;
            private _playTopG: number | null = null;
            private _playBottomG: number | null = null;
            private _playAreaLockKey: string | null = null;
            private _playAreaLockedTopG: number | null = null;
            private _playAreaLockedBottomG: number | null = null;

            preload() {
                this.load.json("impostor_words", "/impostor/palabras.json");
                this.load.image("impostor_cardBack", "/tarjeta_bg.png");
            }

            create() {
                const W = this.scale.width;
                const H = this.scale.height;
                this.layoutW = W;

                this.add.rectangle(W / 2, H / 2, W, H, 0x0b1220, 0.001);

                this.tableRoot = this.add.container(0, 0);
                this.tableRoot.setDepth(2);
                this.tableRoot.setVisible(false);


                this.panelBg = this.add.graphics();
                this.panelTitle = this.add
                    .text(W / 2, 0, "", {
                        fontFamily: "Inter, Arial",
                        fontSize: "22px",
                        fontStyle: "700",
                        color: "#ffffff",
                        align: "center",
                        wordWrap: { width: Math.min(560, W - 48), useAdvancedWrap: true },
                    })
                    .setOrigin(0.5);

                this.panelBody = this.add
                    .text(W / 2, 0, "", {
                        fontFamily: "Inter, Arial",
                        fontSize: "16px",
                        color: "rgba(255,255,255,0.88)",
                        align: "center",
                        wordWrap: { width: Math.min(560, W - 56), useAdvancedWrap: true },
                        lineSpacing: 4,
                    })
                    .setOrigin(0.5);

                this.panelRoot = this.add.container(0, 0, [this.panelBg, this.panelTitle, this.panelBody]);
                this.tableRoot.add(this.panelRoot);

                this.panelHit = this.add.zone(W / 2, H / 2, 560, 240);
                this.panelHit.setOrigin(0.5);
                this.panelHit.setInteractive({ useHandCursor: true });

                this.panelHit.on("pointerup", () => {
                    const st = sdk.getState<ImpostorState>();
                    if (st.phase === "reveal" && st.step === "handoff") {
                        sdk.events.emit("impostor:revealRole");
                    }
                });

                this.tableRoot.add(this.panelHit);

                this.roleCard = new RoleCardVisual(this, "impostor_cardBack");
                this.roleCard.setDepth(20);
                this.tableRoot.add(this.roleCard.root);

                this.roleCardHit = this.add.zone(W / 2, H / 2, 320, 200);
                this.roleCardHit.setOrigin(0.5);
                this.roleCardHit.setInteractive({ useHandCursor: true });

                this.roleCardHit.on("pointerup", () => {
                    const st = sdk.getState<ImpostorState>();
                    if (st.phase === "reveal" && st.step === "handoff" && !this.roleCard.isBusy()) {
                        sdk.events.emit("impostor:revealRole");
                    }
                });

                this.tableRoot.add(this.roleCardHit);
                this.roleCardHit.setDepth(21);

                this.buildPlayers();

                this.roundSplash = new RoundSplash(this);
                this.roundSplash.layout(this.scale.width, this.scale.height);

                this.scale.on("resize", this.onResize, this);

                const onLayoutEvt = (ev: any) => {
                    const d = ev?.detail;
                    const top = Number(d?.top);
                    const bottom = Number(d?.bottom);

                    if (!Number.isFinite(top) || !Number.isFinite(bottom)) return;
                    if (bottom <= top + 60) return;

                    this._playCssTop = top;
                    this._playCssBottom = bottom;

                    this.applyTableTransform();
                    if (this._playTopG != null && this._playBottomG != null) {
                        this.renderFromState(sdk.getState<ImpostorState>());
                    }
                };

                window.addEventListener("impostor:layout:ready", onLayoutEvt);

                const setState = (fn: (s: ImpostorState) => ImpostorState) => {
                    const next = fn(sdk.getState<ImpostorState>());
                    sdk.setState(next);
                    emitUi(sdk, next);
                    this.renderFromState(next);
                };

                const hydrateIfNeeded = () => {
                    const st = sdk.getState<ImpostorState>();
                    if (st.wordDeck && Object.keys(st.wordById).length && st.impostorIds.length) return;

                    const json = this.cache.json.get("impostor_words") as PackJson | undefined;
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

                    const wordById: Record<string, { text: string; categories: string[] }> = {};
                    for (const it of items) {
                        wordById[it.id] = {
                            text: normalizeText(it.text),
                            categories: (it.categories ?? []).map((x) => String(x).trim()).filter(Boolean),
                        };
                    }

                    let wordDeck = makeDeck(items.map((x) => x.id), sdk.rng);
                    const first = drawId(wordDeck, sdk.rng, { discardOnDraw: true });
                    wordDeck = first.deck;

                    const wordId = first.id ?? null;
                    const wordEntry = wordId ? wordById[wordId] : null;

                    const playerIds = sdk.ctx.players.map((p) => p.id);
                    const impostorIds = shuffleIds(playerIds, sdk.rng).slice(
                        0,
                        Math.max(0, Math.min(st.impostorCount, playerIds.length))
                    );

                    const initialClueOrder = buildClueOrder(playerIds, sdk.rng);

                    const next: ImpostorState = {
                        ...st,
                        wordById,
                        wordDeck,
                        wordId,
                        wordText: wordEntry?.text ?? "—",
                        categoryText: wordEntry?.categories?.[0] ?? null,
                        impostorIds,
                        revealOrder: playerIds, // ronda 0 en orden normal
                        revealCursor: 0,
                        currentRevealPlayerId: playerIds[0] ?? null,
                        revealedPlayerIds: [],
                        clueOrder: initialClueOrder,
                        clueCursor: 0,
                        currentCluePlayerId: initialClueOrder[0] ?? null,
                    };

                    sdk.setState(next);
                };

                const buildFreshState = (): ImpostorState => {
                    const cfg = (sdk.ctx.settings ?? {}) as ImpostorConfig;
                    const playerIds = sdk.ctx.players.map((p) => p.id);
                    const impostorCount = Math.max(1, Math.min(2, sdk.ctx.players.length - 1, cfg.impostorCount ?? 1));

                    return {
                        phase: "reveal",
                        step: "handoff",
                        round: 1,
                        gameOver: false,

                        impostorCount,
                        showCategory: cfg.showCategory ?? true,
                        accusationMode: cfg.accusationMode ?? "suddenDeath",

                        wordId: null,
                        wordText: "Cargando palabra…",
                        categoryText: null,
                        wordById: {},
                        wordDeck: null,

                        impostorIds: [],
                        alivePlayerIds: playerIds,
                        eliminatedPlayerIds: [],

                        revealOrder: playerIds,
                        revealCursor: 0,
                        currentRevealPlayerId: playerIds[0] ?? null,
                        revealedPlayerIds: [],

                        clueOrder: playerIds,
                        clueCursor: 0,
                        currentCluePlayerId: playerIds[0] ?? null,

                        selectedAccusedId: null,
                        accusationResult: null,

                        finalGuessCorrect: null,
                        winners: null,
                    };
                };

                const hardReset = () => {
                    sdk.clearSavedState();
                    const fresh = buildFreshState();
                    sdk.setState(fresh);
                    hydrateIfNeeded();
                    this._lastRevealPlayerId = null;
                    this._skipNextRevealEnter = false;
                    this._roundSplashActive = false;
                    this._roundSplashShown = false;
                    this._shownClueSplashKey = null;
                    this.roleCard.showBack();

                    const next = sdk.getState<ImpostorState>();
                    emitUi(sdk, next);
                    this.renderFromState(next);
                };

                const onContinue = () => {
                    setState((s) => {
                        if (s.phase === "reveal") {
                            if (s.step !== "showRole") return s;

                            const nextRevealed = s.currentRevealPlayerId
                                ? [...new Set([...s.revealedPlayerIds, s.currentRevealPlayerId])]
                                : s.revealedPlayerIds;

                            const nextCursor = s.revealCursor + 1;
                            const nextRevealPlayerId = getNextId(s.revealOrder, nextCursor);

                            const nextState = nextRevealPlayerId
                                ? {
                                    ...s,
                                    step: "handoff" as const,
                                    revealCursor: nextCursor,
                                    currentRevealPlayerId: nextRevealPlayerId,
                                    revealedPlayerIds: nextRevealed,
                                }
                                : (() => {
                                    const clueOrder = buildClueOrder(s.alivePlayerIds, sdk.rng);
                                    return {
                                        ...s,
                                        phase: "clueRound" as const,
                                        step: "turnActive" as const,
                                        revealedPlayerIds: nextRevealed,
                                        clueOrder,
                                        clueCursor: 0,
                                        currentCluePlayerId: clueOrder[0] ?? null,
                                    };
                                })();

                            if (nextState.phase === "reveal") {
                                this._skipNextRevealEnter = true;
                                this.roleCard.transitionToBack(
                                    240,
                                    undefined,
                                    () => {
                                        const cur = sdk.getState<ImpostorState>();
                                        this.renderFromState(cur);
                                    }
                                );
                            }
                            return nextState as ImpostorState;
                        }
                        if (s.phase === "clueRound") {
                            const nextCursor = s.clueCursor + 1;
                            const nextPlayerId = getNextId(s.clueOrder, nextCursor);

                            if (nextPlayerId) {
                                return {
                                    ...s,
                                    step: "turnActive",
                                    clueCursor: nextCursor,
                                    currentCluePlayerId: nextPlayerId,
                                };
                            }

                            return {
                                ...s,
                                phase: "roundDecision",
                                step: "idle",
                                currentCluePlayerId: null,
                            };
                        }
                        if (s.phase === "finalGuessCheck" && s.step === "guessTurn") {
                            return {
                                ...s,
                                step: "groupDecision",
                            };
                        }

                        if (s.phase === "roundResult") {
                            if (s.accusationResult?.wasImpostor && getAliveImpostorIds(s).length <= 0) {
                                return {
                                    ...s,
                                    phase: "finalGuessCheck",
                                    step: "guessTurn",
                                    selectedAccusedId: null,
                                };
                            }

                            const clueOrder = buildClueOrder(s.alivePlayerIds, sdk.rng);
                            return {
                                ...s,
                                phase: "clueRound",
                                step: "turnActive",
                                round: s.round + 1,
                                clueOrder,
                                clueCursor: 0,
                                currentCluePlayerId: clueOrder[0] ?? null,
                                selectedAccusedId: null,
                                accusationResult: null,
                            };
                        }

                        return s;
                    });
                };
                const onRevealRole = () => {
                    const st = sdk.getState<ImpostorState>();
                    if (st.phase !== "reveal") return;
                    if (st.step !== "handoff") return;
                    if (this.roleCard.isBusy()) return;

                    const next: ImpostorState = { ...st, step: "showRole" };

                    sdk.setState(next);
                    emitUi(sdk, next);

                    this._lastRevealPlayerId = next.currentRevealPlayerId;

                    this.roleCard.flipToFront(this.getRoleCardContent(next));
                    this.renderFromState(next);
                };
                const onChooseRoundDecision = (payload: { decision: "anotherRound" | "accuse" }) => {
                    setState((s) => {
                        if (s.phase !== "roundDecision") return s;

                        if (payload?.decision === "anotherRound") {
                            const clueOrder = buildClueOrder(s.alivePlayerIds, sdk.rng);
                            return {
                                ...s,
                                phase: "clueRound",
                                step: "turnActive",
                                round: s.round + 1,
                                clueOrder,
                                clueCursor: 0,
                                currentCluePlayerId: clueOrder[0] ?? null,
                                selectedAccusedId: null,
                            };
                        }

                        return s;
                    });
                };

                const onSelectAccused = (payload: { playerId: string }) => {
                    setState((s) => {
                        if (s.phase !== "roundDecision" && s.phase !== "accusation") return s;

                        const playerId = payload?.playerId;
                        if (!playerId) return s;
                        if (!s.alivePlayerIds.includes(playerId)) return s;

                        return {
                            ...s,
                            selectedAccusedId: s.selectedAccusedId === playerId ? null : playerId,
                        };
                    });
                };

                const onConfirmAccusation = () => {
                    setState((s) => {
                        if (s.phase !== "roundDecision" && s.phase !== "accusation") return s;
                        if (!s.selectedAccusedId) return s;

                        const wasImpostor = s.impostorIds.includes(s.selectedAccusedId);

                                                if (wasImpostor) {
                            const alivePlayerIds = s.alivePlayerIds.filter((id) => id !== s.selectedAccusedId);
                            const eliminatedPlayerIds = [...new Set([...s.eliminatedPlayerIds, s.selectedAccusedId])];
                            const remainingAliveImpostorIds = s.impostorIds.filter((id) =>
                                alivePlayerIds.includes(id)
                            );

                            if (remainingAliveImpostorIds.length > 0) {
                                return {
                                    ...s,
                                    accusationResult: { accusedId: s.selectedAccusedId, wasImpostor: true },
                                    alivePlayerIds,
                                    eliminatedPlayerIds,
                                    phase: "roundResult",
                                    step: "showResult",
                                    selectedAccusedId: null,
                                };
                            }

                            return {
                                ...s,
                                accusationResult: { accusedId: s.selectedAccusedId, wasImpostor: true },
                                alivePlayerIds,
                                eliminatedPlayerIds,
                                phase: "finalGuessCheck",
                                step: "guessTurn",
                                selectedAccusedId: null,
                            };
                        }

                        if (s.accusationMode === "suddenDeath") {
                            return {
                                ...s,
                                accusationResult: { accusedId: s.selectedAccusedId, wasImpostor: false },
                                phase: "gameOver",
                                step: "show",
                                gameOver: true,
                                winners: { kind: "impostor", playerIds: s.impostorIds },
                            };
                        }

                        const alivePlayerIds = s.alivePlayerIds.filter((id) => id !== s.selectedAccusedId);
                        const eliminatedPlayerIds = [...new Set([...s.eliminatedPlayerIds, s.selectedAccusedId])];
                        const aliveInnocents = alivePlayerIds.filter((id) => !s.impostorIds.includes(id));

                        if (aliveInnocents.length <= 0) {
                            return {
                                ...s,
                                accusationResult: { accusedId: s.selectedAccusedId, wasImpostor: false },
                                alivePlayerIds,
                                eliminatedPlayerIds,
                                phase: "gameOver",
                                step: "show",
                                gameOver: true,
                                winners: { kind: "impostor", playerIds: s.impostorIds },
                            };
                        }

                        return {
                            ...s,
                            accusationResult: { accusedId: s.selectedAccusedId, wasImpostor: false },
                            alivePlayerIds,
                            eliminatedPlayerIds,
                            phase: "roundResult",
                            step: "showResult",
                        };
                    });
                };

                const onSetGuessResult = (payload: { correct: boolean }) => {
                    setState((s) => {
                        if (s.phase !== "finalGuessCheck") return s;

                        const correct = !!payload?.correct;
                        return {
                            ...s,
                            finalGuessCorrect: correct,
                            phase: "gameOver",
                            step: "show",
                            gameOver: true,
                            winners: correct
                                ? { kind: "impostor", playerIds: s.impostorIds }
                                : {
                                    kind: "group",
                                    playerIds: sdk.ctx.players
                                        .map((p) => p.id)
                                        .filter((id) => !s.impostorIds.includes(id)),
                                },
                        };
                    });
                };

                sdk.events.on("impostor:continue", onContinue);
                sdk.events.on("impostor:revealRole", onRevealRole);
                sdk.events.on("impostor:chooseRoundDecision", onChooseRoundDecision);
                sdk.events.on("impostor:selectAccused", onSelectAccused);
                sdk.events.on("impostor:confirmAccusation", onConfirmAccusation);
                sdk.events.on("impostor:setGuessResult", onSetGuessResult);
                sdk.events.on("impostor:reset", hardReset);

                this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
                    sdk.events.off("impostor:continue", onContinue);
                    sdk.events.off("impostor:revealRole", onRevealRole);
                    sdk.events.off("impostor:chooseRoundDecision", onChooseRoundDecision);
                    sdk.events.off("impostor:selectAccused", onSelectAccused);
                    sdk.events.off("impostor:confirmAccusation", onConfirmAccusation);
                    sdk.events.off("impostor:setGuessResult", onSetGuessResult);
                    sdk.events.off("impostor:reset", hardReset);
                    this.scale.off("resize", this.onResize, this);
                    window.removeEventListener("impostor:layout:ready", onLayoutEvt);
                    this.roundSplash?.destroy();
                });

                hydrateIfNeeded();
                const st0 = sdk.getState<ImpostorState>();
                emitUi(sdk, st0);
                this.renderFromState(st0);
            }

            private onResize(gameSize: Phaser.Structs.Size) {
                this.layoutW = gameSize.width;
                this._playAreaLockKey = null;
                this._playAreaLockedTopG = null;
                this._playAreaLockedBottomG = null;

                this.roundSplash?.layout(gameSize.width, gameSize.height);

                this.applyTableTransform();

                if (this._playTopG == null || this._playBottomG == null) return;
                this.renderFromState(sdk.getState<ImpostorState>());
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
                    const accent = this.add.graphics();

                    const nameText = this.add
                        .text(0, -1, p.name, {
                            fontFamily: "Inter, Arial",
                            fontSize: "15px",
                            fontStyle: "700",
                            color: "#ffffff",
                            align: "center",
                            wordWrap: { width: 132, useAdvancedWrap: true },
                        })
                        .setOrigin(0.5);

                    const statusText = this.add
                        .text(0, 16, "", {
                            fontFamily: "Inter, Arial",
                            fontSize: "13px",
                            fontStyle: "700",
                            color: "rgba(255,255,255,0.82)",
                            align: "center",
                        })
                        .setOrigin(0.5);

                    const root = this.add.container(0, 0, [pulse, ring, bg, accent, nameText, statusText]);

                    const W = 148;
                    const H = 74;

                    root.setSize(W, H);

                    const hit = this.add.zone(0, 0, W, H);
                    hit.setOrigin(0.5);
                    hit.setInteractive({ useHandCursor: true });

                    hit.on("pointerup", () => {
                        sdk.events.emit("impostor:selectAccused", { playerId: p.id });
                    });

                    this.playerNodes.push({
                        id: p.id,
                        root,
                        hit,
                        bg,
                        ring,
                        pulse,
                        accent,
                        nameText,
                        statusText,
                    });
                }

                this.tableRoot.add(this.playerNodes.flatMap((n) => [n.hit, n.root]));
                this.relayout();
            }

            private relayout() {
                if (this._playTopG == null || this._playBottomG == null) return;

                const W = this.layoutW;
                const H = Math.max(80, this._playBottomG - this._playTopG);
                const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));
                const sidePad = clamp(W * 0.05, 14, 24);

                const panelW = Math.min(560, W - sidePad * 2);
                const panelH = clamp(H * 0.28, 120, 180);
                const panelX = W / 2;
                const panelY = H * 0.42;

                this.panelRoot.setPosition(panelX, panelY);
                this.panelHit.setPosition(panelX, panelY);
                this.panelHit.setSize(panelW, panelH);
                this.panelTitle.setWordWrapWidth(panelW - 32, true);
                this.panelBody.setWordWrapWidth(panelW - 44, true);
                this.panelTitle.setPosition(0, -28);
                this.panelBody.setPosition(0, 18);
                const roleCardW = Math.min(320, Math.max(220, W * 0.74));
                const roleCardH = Math.round(roleCardW * 0.625);
                const roleCardX = W / 2;
                const roleCardY = H * 0.46;

                this.roleCard.setPosition(roleCardX, roleCardY).setSize(roleCardW, roleCardH, 24);
                this.roleCard.redrawMask()
                this.roleCardHit.setPosition(roleCardX, roleCardY);
                this.roleCardHit.setSize(roleCardW, roleCardH);

                const st = sdk.getState<ImpostorState>();
                const useCenterFreeLayout =
                    st.phase === "clueRound" ||
                    st.phase === "roundDecision" ||
                    st.phase === "accusation" ||
                    st.phase === "roundResult" ||
                    st.phase === "finalGuessCheck";

                const ringTop = useCenterFreeLayout ? clamp(H * 0.06, 10, 22) : panelY + panelH / 2 + 18;
                const ringBottom = H - clamp(H * 0.04, 10, 20);
                const ringH = Math.max(150, ringBottom - ringTop);

                const count = this.playerNodes.length;
                const usableW = Math.max(140, W - sidePad * 2);

                const cardW =
                    count <= 4
                        ? Math.floor(clamp(usableW * 0.22, 108, 142))
                        : count <= 6
                            ? Math.floor(clamp(usableW * 0.19, 96, 126))
                            : count <= 8
                                ? Math.floor(clamp(usableW * 0.145, 76, 98))
                                : Math.floor(clamp(usableW * 0.11, 62, 78));

                const cardH =
                    count <= 4
                        ? 62
                        : count <= 6
                            ? 56
                            : count <= 8
                                ? 48
                                : 42;

                const nameSize =
                    count <= 4
                        ? 14
                        : count <= 6
                            ? 13
                            : count <= 8
                                ? 11
                                : 10;

                const statusSize = 10;

                this.playerNodes.forEach((node) => {
                    node.nameText.setFontSize(nameSize);
                    node.nameText.setWordWrapWidth(cardW - 24, true);
                    node.statusText.setFontSize(statusSize);

                    node.root.setSize(cardW, cardH);
                    node.hit.setSize(cardW, cardH);
                });

                const cx = W / 2;
                const cy = ringTop + ringH / 2;

                const rx = Math.max(
                    70,
                    Math.min(
                        (usableW - cardW) / 2,
                        count <= 4
                            ? usableW * 0.28
                            : count <= 6
                                ? usableW * 0.31
                                : count <= 8
                                    ? usableW * 0.37
                                    : usableW * 0.42
                    )
                );

                const ry = Math.max(
                    46,
                    Math.min(
                        (ringH - cardH) / 2,
                        count <= 4
                            ? ringH * 0.20
                            : count <= 6
                                ? ringH * 0.24
                                : count <= 8
                                    ? ringH * 0.32
                                    : ringH * 0.38
                    )
                );

                const startAngle = -Math.PI / 2;

                this.playerNodes.forEach((node, i) => {
                    const t = count <= 1 ? 0 : i / count;
                    const angle = startAngle + t * Math.PI * 2;

                    const x = cx + Math.cos(angle) * rx;
                    const y = cy + Math.sin(angle) * ry;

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

                const st = sdk.getState<ImpostorState>();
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

                this._playTopG = topG;
                this._playBottomG = bottomG;

                this.tableRoot.setPosition(0, topG);
                this.tableRoot.setVisible(true);

                this.relayout();
            }

            private setSplashUi(active: boolean) {
                if (this._uiSplashActive === active) return;
                this._uiSplashActive = active;
                emitUi(sdk, sdk.getState<ImpostorState>(), { splashActive: active });
            }

            private renderPanel(st: ImpostorState) {
                const playersById = new Map(sdk.ctx.players.map((p) => [p.id, p]));
                const revealPlayer = st.currentRevealPlayerId ? playersById.get(st.currentRevealPlayerId) : null;
                const cluePlayer = st.currentCluePlayerId ? playersById.get(st.currentCluePlayerId) : null;

                let title = "";
                let body = "";

                if (st.phase === "reveal") {
                    if (st.step === "handoff") {
                        title = "Toca para revelar";
                        body = "";
                    } else {
                        const isImpostor = !!revealPlayer && st.impostorIds.includes(revealPlayer.id);

                        if (isImpostor) {
                            title = "Eres el impostor";
                            body = "No tienes palabra";
                        } else {
                            title = "Tu palabra";
                            body = st.showCategory && st.categoryText
                                ? `${st.wordText}\n\nCategoría: ${st.categoryText}`
                                : st.wordText;
                        }
                    }
                } else if (st.phase === "clueRound") {
                    title = cluePlayer ? `Turno de ${cluePlayer.name}` : "Ronda de pistas";
                    body = "Di una pista oralmente.";
                } else if (st.phase === "roundDecision") {
                    title = "Decisión del grupo";
                    body = "Elegid si queréis otra ronda de pistas o acusar ya.";
                } else if (st.phase === "accusation") {
                    title = "Acusación";
                    body = st.selectedAccusedId
                        ? `Seleccionado: ${playersById.get(st.selectedAccusedId)?.name ?? "—"}`
                        : "Tocad a un jugador vivo para acusarle.";
                } else if (st.phase === "finalGuessCheck") {
                    title = "Última oportunidad";
                    body = `La palabra era: ${st.wordText}\n\n¿El impostor la acertó?`;
                } else if (st.phase === "roundResult") {
                    if (st.accusationResult?.wasImpostor) {
                        title = "Impostor descubierto";
                        body = "Ahora decidid si acertó la palabra.";
                    } else {
                        const accusedName = st.accusationResult?.accusedId
                            ? playersById.get(st.accusationResult.accusedId)?.name ?? "—"
                            : "—";
                        title = "Acusación fallida";
                        body =
                            st.accusationMode === "suddenDeath"
                                ? `${accusedName} era inocente. Eso da la victoria al impostor.`
                                : `${accusedName} era inocente y queda eliminado.`;
                    }
                } else {
                    title = st.winners?.kind === "impostor" ? "Ganó el impostor" : "Ganó el grupo";
                    body = `Palabra: ${st.wordText}`;
                }

                this.panelTitle.setText(title);
                this.panelBody.setText(body);

                const W = Math.min(560, this.layoutW - 28);
                const H = this.panelBody.height + this.panelTitle.height + 56;
                const drawH = Math.max(150, Math.min(240, H));

                this.panelBg.clear();
                this.panelBg.fillStyle(0x07101f, 0.78);
                this.panelBg.fillRoundedRect(-W / 2, -drawH / 2, W, drawH, 22);

                this.panelBg.lineStyle(1, 0xffffff, 0.14);
                this.panelBg.strokeRoundedRect(-W / 2, -drawH / 2, W, drawH, 22);

                this.panelBg.fillStyle(0x07101f, 0.45);
                this.panelBg.fillRoundedRect(-W / 2, -drawH / 2, W, drawH * 0.55, 22);
            }

            private getRoleCardContent(st: ImpostorState) {
                const playersById = new Map(sdk.ctx.players.map((p) => [p.id, p]));
                const revealPlayer = st.currentRevealPlayerId ? playersById.get(st.currentRevealPlayerId) : null;
                const isImpostor = !!revealPlayer && st.impostorIds.includes(revealPlayer.id);

                const categoryMeta =
                    st.showCategory && st.categoryText
                        ? `Categoría: ${st.categoryText}`
                        : "";

                if (isImpostor) {
                    return {
                        title: "",
                        body: "IMPOSTOR",
                        meta: categoryMeta || "No tienes palabra",
                        accent: 0xff4d4f,
                        bodyLarge: true,
                    };
                }

                return {
                    title: "",
                    body: st.wordText,
                    meta: categoryMeta,
                    bodyLarge: true,
                };
            }
            private getPlayerVisualState(
                st: ImpostorState,
                playerId: string
            ): PlayerVisualState {
                return resolvePlayerVisualState(st, playerId, st.winners?.playerIds ?? []);
            }

            private paintPlayerNode(
                node: PlayerNode,
                st: ImpostorState,
                visualState: PlayerVisualState
            ) {
                const p = sdk.ctx.players.find((x) => x.id === node.id)!;
                const color = Phaser.Display.Color.HexStringToColor(p.color ?? "#00f5d4").color;

                node.bg.clear();
                node.ring.clear();
                node.pulse.clear();
                node.accent.clear();

                const w = node.hit.width || 80;
                const h = node.hit.height || 42;
                const r = Math.min(12, Math.round(h * 0.35));

                const isActive = visualState === "active";
                const isDone = visualState === "done";
                const isEliminated = visualState === "eliminated";
                const isSelected = visualState === "selected";
                const isWinner = visualState === "winner";

                const baseAlpha =
                    isEliminated ? 0.10 :
                        isDone ? 0.40 :
                            0.75;

                const nameAlpha =
                    isEliminated ? 0.25 :
                        isDone ? 0.55 :
                            isActive ? 1 :
                                0.92;

                // placa base
                node.bg.fillStyle(isEliminated ? 0x1c1f26 : 0x0f1728, baseAlpha);
                node.bg.fillRoundedRect(-w / 2, -h / 2, w, h, r);

                // brillo superior suave
                node.bg.fillStyle(0xffffff, 0.025);
                node.bg.fillRoundedRect(-w / 2, -h / 2, w, h * 0.45, r);

                // borde base
                node.bg.lineStyle(1, 0xffffff, 0.08);
                node.bg.strokeRoundedRect(-w / 2, -h / 2, w, h, r);

                // acento lateral fino
                const accentW = isActive || isSelected || isWinner ? 3 : 4;
                const accentAlpha =
                    isEliminated
                        ? 0.04
                        : isDone
                            ? 0.35
                            : isActive || isSelected || isWinner
                                ? 0.72
                                : 0.85;

                const accentInsetX = isActive || isSelected || isWinner ? 6 : 3;
                const accentInsetY = isActive || isSelected || isWinner ? 7 : 3;
                const accentH = isActive || isSelected || isWinner ? h - 14 : h - 6;

                node.accent.fillStyle(color, accentAlpha);
                node.accent.fillRoundedRect(
                    -w / 2 + accentInsetX,
                    -h / 2 + accentInsetY,
                    accentW,
                    accentH,
                    3
                );

                // halo activo
                if (isActive) {
                    node.pulse.fillStyle(color, 0.16);
                    node.pulse.fillRoundedRect(
                        -w / 2 - 8,
                        -h / 2 - 7,
                        w + 16,
                        h + 14,
                        r + 6
                    );

                    node.pulse.fillStyle(color, 0.07);
                    node.pulse.fillRoundedRect(
                        -w / 2 - 14,
                        -h / 2 - 12,
                        w + 28,
                        h + 24,
                        r + 10
                    );

                    this.tweens.killTweensOf(node.pulse);

                    this.tweens.add({
                        targets: node.pulse,
                        alpha: { from: 0.95, to: 0.42 },
                        scaleX: { from: 1, to: 1.05 },
                        scaleY: { from: 1, to: 1.07 },
                        duration: 820,
                        yoyo: true,
                        repeat: -1,
                        ease: "Sine.easeInOut",
                    });
                } else {
                    this.tweens.killTweensOf(node.pulse);
                    node.pulse.setAlpha(1);
                    node.pulse.setScale(1, 1);
                }

                // selección
                if (isSelected) {
                    node.ring.lineStyle(3, color, 0.95);
                    node.ring.strokeRoundedRect(-w / 2, -h / 2, w, h, r);
                }

                if (isWinner) {
                    node.ring.lineStyle(3, 0xffd166, 0.95);
                    node.ring.strokeRoundedRect(-w / 2, -h / 2, w, h, r);
                }

                if (isActive && !isSelected && !isWinner) {
                    node.ring.lineStyle(2, color, 0.82);
                    node.ring.strokeRoundedRect(-w / 2, -h / 2, w, h, r);
                }

                // texto
                node.nameText.setColor(`rgba(255,255,255,${nameAlpha})`);

                const label = resolvePlayerStatusLabel(visualState);

                node.statusText.setText(label);
                node.statusText.setAlpha(label ? 1 : 0);

                const alive = st.alivePlayerIds.includes(node.id);
                const interactive =
                    (st.phase === "roundDecision" || st.phase === "accusation") &&
                    alive;

                node.hit.setVisible(alive);

                if (node.hit.input) {
                    node.hit.input.enabled = interactive;
                }

                node.root.setAlpha(
                    isEliminated ? 0.22 :
                        isDone ? 0.70 :
                            1
                );

                node.root.setScale(
                    isSelected ? 1.07 :
                        isActive ? 1.10 :
                            1
                );
            }
            private animateClueFocusChange(st: ImpostorState) {
                if (st.phase !== "clueRound") {
                    this._lastActiveCluePlayerId = null;
                    return;
                }

                const nextId = st.currentCluePlayerId ?? null;
                if (!nextId || nextId === this._lastActiveCluePlayerId) return;

                const node = this.playerNodes.find((n) => n.id === nextId);
                this._lastActiveCluePlayerId = nextId;

                if (!node) return;

                this.tweens.killTweensOf(node.root);

                node.root.setScale(0.94);
                node.root.setAlpha(0.82);

                this.tweens.add({
                    targets: node.root,
                    scaleX: 1.10,
                    scaleY: 1.10,
                    alpha: 1,
                    duration: 220,
                    ease: "Quad.easeOut",
                });
            }
            private animateRoundResultElimination(st: ImpostorState) {
                if (st.phase !== "roundResult") {
                    this._lastRoundResultAnimKey = null;
                    return;
                }

                if (!st.accusationResult) return;
                if (st.accusationResult.wasImpostor) return;
                if (st.accusationMode !== "progressiveElimination") return;

                const accusedId = st.accusationResult.accusedId;
                const animKey = `${st.phase}|${st.round}|${accusedId}`;

                if (this._lastRoundResultAnimKey === animKey) return;
                this._lastRoundResultAnimKey = animKey;

                const node = this.playerNodes.find((n) => n.id === accusedId);
                if (!node) return;

                this.tweens.killTweensOf(node.root);

                const startY = node.root.y;

                node.root.setAlpha(1);
                node.root.setScale(1, 1);
                node.root.setY(startY);

                this.tweens.add({
                    targets: node.root,
                    alpha: 0.22,
                    scaleX: 0.86,
                    scaleY: 0.86,
                    y: startY + 10,
                    duration: 260,
                    ease: "Quad.easeOut",
                });
            }
           
            private renderFromState(st: ImpostorState) {
                if (this._roundSplashActive) {
                    this.setSplashUi(true);
                    this.tableRoot.setVisible(false);
                    return;
                }

                if (st.phase === "reveal" && st.round === 1 && !this._roundSplashShown) {
                    this._roundSplashShown = true;
                    this._roundSplashActive = true;
                    this.setSplashUi(true);
                    this.tableRoot.setVisible(false);

                    this.roundSplash.show(
                        {
                            title: "RONDA 0",
                            subtitle: "Reparto",
                            accentColor: "#00f5d4",
                        },
                        () => {
                            this._roundSplashActive = false;
                            this.setSplashUi(false);
                            this.renderFromState(sdk.getState<ImpostorState>());
                        }
                    );

                    return;
                }

                if (st.phase === "clueRound") {
                    const splashKey = `clue:${st.round}`;

                    if (this._shownClueSplashKey !== splashKey) {
                        this._shownClueSplashKey = splashKey;
                        this._roundSplashActive = true;
                        this.setSplashUi(true);
                        this.tableRoot.setVisible(false);

                        this.roundSplash.show(
                            {
                                title: `RONDA ${st.round}`,
                                subtitle: "Pistas",
                                accentColor: "#00f5d4",
                            },
                            () => {
                                this._roundSplashActive = false;
                                this.setSplashUi(false);
                                this.renderFromState(sdk.getState<ImpostorState>());
                            }
                        );

                        return;
                    }
                }

                this.setSplashUi(false);

                this.applyTableTransform();

                if (this._playTopG == null || this._playBottomG == null) {
                    this.tableRoot.setVisible(false);
                    return;
                }

                const showTable =
                    st.phase === "clueRound" ||
                    st.phase === "roundDecision" ||
                    st.phase === "accusation" ||
                    st.phase === "roundResult" ||
                    st.phase === "finalGuessCheck";

                this.tableRoot.setVisible(true);
                this.relayout();

                if (st.phase === "reveal") {
                    this.panelRoot.setVisible(false);
                    this.panelHit.setVisible(false);
                    if (this.panelHit.input) this.panelHit.input.enabled = false;

                    this.roleCard.root.setVisible(true);
                    this.roleCardHit.setVisible(true);

                    if (this.roleCardHit.input) {
                        this.roleCardHit.input.enabled = st.step === "handoff" && !this.roleCard.isBusy();
                    }

                    const prevPlayerId = this._lastRevealPlayerId;
                    const playerChanged = prevPlayerId !== st.currentRevealPlayerId;
                    const shouldAnimateNewCard = playerChanged || prevPlayerId == null;

                    if (st.step === "handoff" && !this.roleCard.isBusy()) {
                        this.roleCard.showBack();

                        if (shouldAnimateNewCard) {
                            if (this._skipNextRevealEnter) {
                                this._skipNextRevealEnter = false;
                            } else {
                                this.roleCard.enter();
                            }
                        }
                    }

                    this._lastRevealPlayerId = st.currentRevealPlayerId;

                    for (const node of this.playerNodes) {
                        node.root.setVisible(false);
                        node.hit.setVisible(false);
                        if (node.hit.input) node.hit.input.enabled = false;
                    }
                    return;
                }

                this.roleCard.root.setVisible(false);
                this.roleCardHit.setVisible(false);
                if (this.roleCardHit.input) this.roleCardHit.input.enabled = false;

                const showCentralPanel =
                    st.phase !== "clueRound" &&
                    st.phase !== "roundDecision" &&
                    st.phase !== "accusation" &&
                    st.phase !== "roundResult" &&
                    st.phase !== "finalGuessCheck";

                this.panelRoot.setVisible(showCentralPanel);
                this.panelHit.setVisible(false);
                if (this.panelHit.input) {
                    this.panelHit.input.enabled = false;
                }

                if (showCentralPanel) {
                    this.renderPanel(st);
                }



                if (!showTable) {
                    for (const node of this.playerNodes) {
                        node.root.setVisible(false);
                        node.hit.setVisible(false);
                        if (node.hit.input) node.hit.input.enabled = false;
                    }
                    return;
                }

                for (const node of this.playerNodes) {
                    node.root.setVisible(true);
                    node.hit.setVisible(true);
                }

                for (const node of this.playerNodes) {
                    const visualState = this.getPlayerVisualState(st, node.id);
                    this.paintPlayerNode(node, st, visualState);
                }

                this.animateClueFocusChange(st);
                this.animateRoundResultElimination(st);

            }
        })("GAME"),
};