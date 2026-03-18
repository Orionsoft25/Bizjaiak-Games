//democraciaGame.ts
import Phaser from "phaser";
import type { GamePlugin, GameSDK } from "../phaserRunner";

type DeckState = {
    order: string[];
    cursor: number;
    discard: string[];
};

type DemocracyItem = {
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
    items: DemocracyItem[];
};

type DemocracyConfig = {
    voteMode?: "secret" | "public";
    allowBlankVote?: boolean;
};

type TableCard = {
    id: string;
    text: string;
    percent: number;
    requiredVotes: number;
    voterIds: string[];
    status: "pending" | "active" | "canceled";
};

type DemocracyState = {
    phase: "vote" | "reveal";
    round: number;
    gameOver: boolean;

    voteMode: "secret" | "public";
    allowBlankVote: boolean;

    deck: DeckState | null;
    cardById: Record<string, { text: string; categories: string[] }>;

    table: TableCard[];

    currentPlayerId: string | null;
    currentPlayerIndex: number;

    votesByPlayerId: Record<string, string | null>;
    selectedCardId: string | null;
};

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

function extractPercent(categories?: string[]) {
    const raw = String(categories?.[0] ?? "").trim();
    const m = raw.match(/^(\d+)\s*%$/);
    if (!m) return null;
    const n = Number(m[1]);
    if (!Number.isFinite(n)) return null;
    return n;
}

function getRequiredVotes(percent: number, playerCount: number) {
    return Math.ceil((percent / 100) * playerCount);
}

function replaceRandomPlaceholders(
    text: string,
    players: { id: string; name: string }[],
    rng: GameSDK["rng"]
) {
    if (!/@random\b/i.test(text)) return text;

    let lastPickedId: string | null = null;

    return text.replace(/@random\b/gi, () => {
        if (!players.length) return "Alguien";

        const pool =
            players.length > 1 && lastPickedId
                ? players.filter((p) => p.id !== lastPickedId)
                : players;

        const source = pool.length ? pool : players;
        const idx = rng.int(0, source.length - 1);
        const picked = source[idx] ?? players[0];

        lastPickedId = picked?.id ?? null;
        return picked?.name ?? "Alguien";
    });
}

function buildRoundTable(
    deck: DeckState,
    cardById: Record<string, { text: string; categories: string[] }>,
    rng: GameSDK["rng"],
    players: { id: string; name: string }[]
): { deck: DeckState; table: TableCard[] } {
    const heavyIds = Object.keys(cardById).filter((id) => extractPercent(cardById[id]?.categories) === 50);

    let nextDeck = deck;
    const pickedIds: string[] = [];

    const takeSpecific = (allowed: Set<string>) => {
        let attempts = 0;
        while (attempts < 500) {
            const d = drawId(nextDeck, rng, { discardOnDraw: true });
            nextDeck = d.deck;
            const id = d.id;
            if (!id) break;
            if (allowed.has(id) && !pickedIds.includes(id)) {
                pickedIds.push(id);
                return;
            }
            attempts += 1;
        }
    };

    takeSpecific(new Set(heavyIds));

    let safety = 0;
    while (pickedIds.length < 5 && safety < 1000) {
        const d = drawId(nextDeck, rng, { discardOnDraw: true });
        nextDeck = d.deck;
        const id = d.id;
        if (!id) break;

        const p = extractPercent(cardById[id]?.categories);
        if (p == null) {
            safety += 1;
            continue;
        }

        if (pickedIds.length === 0) {
            if (p === 50 && !pickedIds.includes(id)) pickedIds.push(id);
        } else {
            if (p < 50 && !pickedIds.includes(id)) pickedIds.push(id);
        }

        safety += 1;
    }

    while (pickedIds.length < 5 && safety < 1400) {
        const d = drawId(nextDeck, rng, { discardOnDraw: true });
        nextDeck = d.deck;
        const id = d.id;
        if (!id) break;
        if (!pickedIds.includes(id)) pickedIds.push(id);
        safety += 1;
    }

    const table = pickedIds.slice(0, 5).map((id) => {
        const entry = cardById[id]!;
        const percent = extractPercent(entry.categories) ?? 30;
        const text = replaceRandomPlaceholders(entry.text, players, rng);

        return {
            id,
            text,
            percent,
            requiredVotes: getRequiredVotes(percent, players.length),
            voterIds: [],
            status: "pending" as const,
        };
    });

    return { deck: nextDeck, table };
}

function resolveHelpText(st: DemocracyState) {
    if (st.phase === "vote") {
        if (st.selectedCardId === undefined) {
            return st.allowBlankVote
                ? "Selecciona la carta que quieras anular o pulsa voto en blanco."
                : "Selecciona la carta que quieras anular.";
        }

        if (st.selectedCardId === null) {
            return "Pulsa confirmar para emitir voto en blanco y pasar turno.";
        }

        return st.voteMode === "public"
            ? "Pulsa confirmar para intentar anularla y pasar turno."
            : "Pulsa confirmar para intentar anularla y pasar turno.";
    }

    return "Realizad los retos de las cartas activas. Después, pasad a la siguiente ronda.";
}

function emitUi(
    sdk: GameSDK,
    st: DemocracyState,
    extra?: { splashActive?: boolean }
) {
    sdk.events.emit("ui:update", {
        game: "democracia",
        phase: st.phase,
        round: st.round,

        currentPlayerId: st.currentPlayerId,
        voteMode: st.voteMode,
        allowBlankVote: st.allowBlankVote,

        helpText: resolveHelpText(st),
        splashActive: !!extra?.splashActive,

        table: st.table.map((c) => ({
            id: c.id,
            text: c.text,
            percent: c.percent,
            requiredVotes: c.requiredVotes,
            voterIds:
                st.phase === "reveal" && st.voteMode === "public"
                    ? c.voterIds
                    : [],
            voterCount:
                st.phase === "reveal"
                    ? c.voterIds.length
                    : 0,
            status: c.status,
        })),

        selectedCardId: st.selectedCardId,
        selectedBlank: st.phase === "vote" && st.selectedCardId === null,

        canConfirmVote: st.phase === "vote" && st.currentPlayerId != null && st.selectedCardId !== undefined,
        canNextRound: st.phase === "reveal",
    });
}

class RoundSplash {
    scene: Phaser.Scene;
    root: Phaser.GameObjects.Container;
    private panel: Phaser.GameObjects.Graphics;
    private title: Phaser.GameObjects.Text;
    private subtitle: Phaser.GameObjects.Text;
    private w = 0;
    private readonly neutralAccent = "#00f5d4";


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
        this.root.setDepth(10000);
        this.root.setVisible(false);
    }

    layout(width: number, height: number) {
        this.w = width;


        const cx = width / 2;
        const midY = height * 0.5;
        this.root.setPosition(cx, midY);

        this.panel.clear();
        const pw = Math.min(width * 0.88, 520);
        const ph = 150;
        const r = 22;
        const tint = Phaser.Display.Color.HexStringToColor(this.neutralAccent).color;

        this.panel.fillStyle(0x07101f, 0.80);
        this.panel.fillRoundedRect(-pw / 2, -ph / 2, pw, ph, r);
        this.panel.lineStyle(2, tint, 0.50);
        this.panel.strokeRoundedRect(-pw / 2, -ph / 2, pw, ph, r);
        this.panel.lineStyle(1, 0xffffff, 0.12);
        this.panel.strokeRoundedRect(-pw / 2, -ph / 2, pw, ph, r);
        this.panel.fillStyle(tint, 0.08);
        this.panel.fillRoundedRect(-pw / 2, -ph / 2, pw, ph * 0.55, r);

        this.title.setPosition(0, -18);
        this.subtitle.setPosition(0, 28);
    }

    show(opts: { title: string; subtitle: string; accentColor?: string }, onDone: () => void) {
        this.title.setText(opts.title);
        this.subtitle.setText(opts.subtitle);

        const tint = Phaser.Display.Color.HexStringToColor(this.neutralAccent).color;
        const pw = Math.min(this.w * 0.88, 520);
        const ph = 150;
        const r = 22;

        this.panel.clear();
        this.panel.fillStyle(0x07101f, 0.80);
        this.panel.fillRoundedRect(-pw / 2, -ph / 2, pw, ph, r);
        this.panel.lineStyle(2, tint, 0.50);
        this.panel.strokeRoundedRect(-pw / 2, -ph / 2, pw, ph, r);
        this.panel.lineStyle(1, 0xffffff, 0.12);
        this.panel.strokeRoundedRect(-pw / 2, -ph / 2, pw, ph, r);
        this.panel.fillStyle(tint, 0.08);
        this.panel.fillRoundedRect(-pw / 2, -ph / 2, pw, ph * 0.55, r);

        this.root.setVisible(true);
        this.root.alpha = 0;
        this.root.scale = 0.96;

        this.scene.tweens.add({
            targets: this.root,
            alpha: 1,
            scale: 1,
            duration: 320,
            ease: "Quad.easeOut",
        });

        this.scene.time.delayedCall(1000, () => {
            this.scene.tweens.add({
                targets: this.root,
                y: this.root.y - 18,
                alpha: 0,
                duration: 320,
                ease: "Quad.easeIn",
                onComplete: () => {
                    this.root.setVisible(false);
                    this.root.y = this.root.y + 18;
                    onDone();
                },
            });
        });
    }

    destroy() {
        this.root.destroy(true);
    }
}

class TableCardVisual {
    scene: Phaser.Scene;
    container: Phaser.GameObjects.Container;

    private bg: Phaser.GameObjects.Graphics;
    private backImg: Phaser.GameObjects.Image;
    private backShade: Phaser.GameObjects.Graphics;
    private label: Phaser.GameObjects.Text;
    private badgeWrap: Phaser.GameObjects.Container;
    private badgeBg: Phaser.GameObjects.Graphics;
    private badgeText: Phaser.GameObjects.Text;
    private statusText: Phaser.GameObjects.Text;
    private votes: Phaser.GameObjects.Container;
    private maskG: Phaser.GameObjects.Graphics;

    cardId: string | null = null;
    private w: number;
    private h: number;
    private r: number;

    private showingBack = true;
    private selected = false;
    private activeState: "pending" | "active" | "canceled" = "pending";
    private playerColor = "#00f5d4";
    private revealMode = false;

    constructor(scene: Phaser.Scene, opts: { w: number; h: number; r: number }) {
        this.scene = scene;
        this.w = opts.w;
        this.h = opts.h;
        this.r = opts.r;

        this.container = scene.add.container(0, 0);

        this.bg = scene.add.graphics();
        this.backImg = scene.add.image(0, 0, "pi_cardBack");
        this.backImg.setOrigin(0.5);
        this.backImg.setDisplaySize(this.w, this.h);

        this.backShade = scene.add.graphics();

        const dpr = Math.min(window.devicePixelRatio || 1, 2);

        this.label = scene.add.text(0, 0, "", {
            fontFamily: "Inter, Arial",
            fontSize: "14px",
            color: "#ffffff",
            align: "center",
            wordWrap: { width: this.w - 26, useAdvancedWrap: true },
        }).setOrigin(0.5).setResolution(dpr);

        this.badgeBg = scene.add.graphics();
        this.badgeText = scene.add.text(0, 0, "", {
            fontFamily: "Inter, Arial",
            fontSize: "12px",
            fontStyle: "700",
            color: "#ffffff",
            align: "center",
        }).setOrigin(0.5).setResolution(dpr);

        this.badgeWrap = scene.add.container(this.w / 2 - 30, -this.h / 2 - 2, [
            this.badgeBg,
            this.badgeText,
        ]);

        this.statusText = scene.add.text(0, 0, "", {
            fontFamily: "Inter, Arial",
            fontSize: "24px",
            fontStyle: "700",
            color: "#d9e3f0",
            align: "center",
        }).setOrigin(0.5).setResolution(dpr);

        this.votes = scene.add.container(0, this.h / 2 - 26);

        this.maskG = scene.add.graphics();
        this.maskG.setVisible(false);

        const mask = this.maskG.createGeometryMask();
        this.bg.setMask(mask);
        this.backImg.setMask(mask);
        this.backShade.setMask(mask);
        this.label.setMask(mask);
        this.statusText.setMask(mask);

        this.container.add([
            this.backImg,
            this.backShade,
            this.bg,
            this.statusText,
            this.label,
            this.badgeWrap,
            this.votes,
        ]);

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

        this.maskG.clear();
        this.maskG.fillStyle(0xffffff, 1);
        this.maskG.fillRoundedRect(-this.w / 2, -this.h / 2, this.w, this.h, this.r);
        this.maskG.setPosition(m.tx, m.ty);
        this.maskG.setRotation(rot);
        this.maskG.setScale(scaleX, scaleY);
    }

    setData(opts: {
        id: string;
        text: string;
        requiredVotes: number;
        status: "pending" | "active" | "canceled";
        selected: boolean;
        showingBack: boolean;
        voterIds: string[];
        voterCount?: number;
        players: { id: string; name: string; color?: string }[];
        reveal: boolean;
        playerColor?: string;
    }) {
        this.cardId = opts.id;
        this.label.setText(opts.text);
        this.badgeText.setText(`${opts.requiredVotes} votos`);
        this.selected = opts.selected;
        this.showingBack = opts.showingBack;
        this.activeState = opts.status;
        this.playerColor = opts.playerColor ?? "#00f5d4";
        this.revealMode = opts.reveal;

        this.statusText.setText(
            opts.reveal && opts.status === "canceled"
                ? "ANULADA"
                : ""
        );

        this.statusText.setColor(
            !opts.reveal
                ? "#ffffff"
                : opts.status === "canceled"
                    ? "#a7b4c8"
                    : "#ffffff"
        );

        this.votes.removeAll(true);

        const chipGap = 6;
        const chipH = 14;

        if (opts.reveal && !opts.voterIds.length && (opts.voterCount ?? 0) > 0) {
            const countLabel = `${opts.voterCount} voto${opts.voterCount === 1 ? "" : "s"}`;

            const bg = this.scene.add.graphics();
            const txt = this.scene.add.text(0, 0, countLabel, {
                fontFamily: "Inter, Arial",
                fontSize: "9px",
                fontStyle: "700",
                color: "#ffffff",
                align: "center",
            }).setOrigin(0.5).setResolution(Math.min(window.devicePixelRatio || 1, 2));

            const padX = 8;
            const chipW = Math.max(42, txt.width + padX * 2);

            bg.fillStyle(0xffffff, 0.10);
            bg.fillRoundedRect(-chipW / 2 - 1, -chipH / 2 - 1, chipW + 2, chipH + 2, chipH / 2);

            bg.fillStyle(0x0f1728, 0.96);
            bg.fillRoundedRect(-chipW / 2, -chipH / 2, chipW, chipH, chipH / 2);

            const node = this.scene.add.container(0, 0, [bg, txt]);
            this.votes.add(node);
        } else {
            const chipNodes = opts.voterIds.map((id) => {
                const p = opts.players.find((x) => x.id === id);
                const label = (p?.name ?? id).slice(0, 1).toUpperCase();

                const color = Phaser.Display.Color.HexStringToColor(p?.color ?? "#ffffff").color;

                const bg = this.scene.add.graphics();
                const txt = this.scene.add.text(0, 0, label, {
                    fontFamily: "Inter, Arial",
                    fontSize: "8px",
                    fontStyle: "700",
                    color: "#ffffff",
                    align: "center",
                }).setOrigin(0.5).setResolution(Math.min(window.devicePixelRatio || 1, 2));

                const padX = 6;
                const chipW = Math.max(16, txt.width + padX * 2);

                bg.fillStyle(0xffffff, 0.10);
                bg.fillRoundedRect(-chipW / 2 - 1, -chipH / 2 - 1, chipW + 2, chipH + 2, chipH / 2);

                bg.fillStyle(color, 0.92);
                bg.fillRoundedRect(-chipW / 2, -chipH / 2, chipW, chipH, chipH / 2);

                const node = this.scene.add.container(0, 0, [bg, txt]);
                return { node, width: chipW };
            });

            const totalW = chipNodes.length
                ? chipNodes.reduce((acc, item) => acc + item.width, 0) + chipGap * (chipNodes.length - 1)
                : 0;

            let cursorX = -totalW / 2;
            chipNodes.forEach(({ node, width }) => {
                node.setPosition(cursorX + width / 2, 0);
                cursorX += width + chipGap;
                this.votes.add(node);
            });
        }

        this.draw();
        return this;
    }

    enterFrom(delay = 0, ms = 260) {
        const c = this.container;
        const targetY = c.y;
        c.y = targetY - 18;
        c.alpha = 0;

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
    }

    flipTo(showBack: boolean, ms = 220, onDone?: () => void) {
        const c = this.container;

        this.scene.tweens.add({
            targets: c,
            scaleX: 0.02,
            duration: Math.floor(ms / 2),
            ease: "Quad.easeIn",
            onUpdate: () => this.syncMask(),
            onComplete: () => {
                this.showingBack = showBack;
                this.draw();

                this.scene.tweens.add({
                    targets: c,
                    scaleX: 1,
                    duration: Math.floor(ms / 2),
                    ease: "Quad.easeOut",
                    onUpdate: () => this.syncMask(),
                    onComplete: () => {
                        this.syncMask();
                        onDone?.();
                    },
                });
            },
        });
    }

    private draw() {
        this.bg.clear();
        this.backShade.clear();

        const accent =
            this.activeState === "canceled"
                ? 0x7f8da6
                : this.activeState === "active"
                    ? 0xff6b6b
                    : 0x00f5d4;

        const showBack = this.showingBack;
        this.badgeBg.clear();
        const selectedAccent = Phaser.Display.Color.HexStringToColor(this.playerColor ?? "#00f5d4").color;

        const badgeW = Math.max(62, this.badgeText.width + 14);
        const badgeH = 18;

        this.badgeBg.fillStyle(accent, 0.92);
        this.badgeBg.fillRoundedRect(-badgeW / 2 - 1, -badgeH / 2 - 1, badgeW + 2, badgeH + 2, badgeH / 2);

        this.badgeBg.fillStyle(0x0b1220, 1);
        this.badgeBg.fillRoundedRect(-badgeW / 2, -badgeH / 2, badgeW, badgeH, badgeH / 2);

        if (!showBack) {
            const fill =
                this.activeState === "canceled"
                    ? 0x182235
                    : 0x111c33;

            this.bg.fillStyle(fill, this.activeState === "canceled" ? 0.78 : 0.88);
            this.bg.fillRoundedRect(-this.w / 2, -this.h / 2, this.w, this.h, this.r);

            if (this.activeState === "active") {
                this.bg.fillStyle(0xff6b6b, 0.08);
                this.bg.fillRoundedRect(-this.w / 2, -this.h / 2, this.w, this.h, this.r);
            }

            if (this.activeState === "canceled") {
                this.bg.fillStyle(0x7f8da6, 0.08);
                this.bg.fillRoundedRect(-this.w / 2, -this.h / 2, this.w, this.h, this.r);
            }

            this.bg.lineStyle(
                this.selected ? 2 : this.activeState === "active" ? 2 : 1,
                this.selected ? selectedAccent : accent,
                this.selected ? 0.88 : this.activeState === "active" ? 0.36 : 0.20
            );

            this.bg.strokeRoundedRect(-this.w / 2, -this.h / 2, this.w, this.h, this.r);

            this.label.setAlpha(this.activeState === "canceled" ? 0.56 : 1);
            this.votes.setAlpha(this.activeState === "canceled" ? 0.62 : 1);
        } else {
            this.bg.fillStyle(0x0b1220, 0.0);
            this.bg.fillRoundedRect(-this.w / 2, -this.h / 2, this.w, this.h, this.r);

            this.backShade.fillStyle(0x0b1220, 0.26);
            this.backShade.fillRoundedRect(-this.w / 2, -this.h / 2, this.w, this.h, this.r);

            this.bg.lineStyle(this.selected ? 2 : 1, this.selected ? selectedAccent : 0xffffff, this.selected ? 0.88 : 0.16);
            this.bg.strokeRoundedRect(-this.w / 2, -this.h / 2, this.w, this.h, this.r);

            this.label.setAlpha(1);
            this.votes.setAlpha(1);
        }

        if (!showBack && this.revealMode && this.activeState === "canceled") {
            this.statusText.setAlpha(0.22);
            this.statusText.setScale(1);
            this.statusText.setRotation(-0.20);
            this.statusText.setColor("#d9e3f0");
        } else {
            this.statusText.setAlpha(0);
            this.statusText.setRotation(0);
            this.statusText.setScale(1);
        }

        this.backImg.setVisible(showBack);
        this.backShade.setVisible(showBack);

        this.label.setVisible(!showBack);
        this.badgeWrap.setVisible(!showBack && !this.revealMode);
        this.statusText.setVisible(!showBack && !!this.statusText.text);
        this.votes.setVisible(!showBack);
    }

    destroy() {
        this.container.destroy(true);
        this.maskG.destroy(true);
    }
}

export const Democracia: GamePlugin = {
    id: "democracia",
    title: "Democracia",
    minPlayers: 3,

    createInitialState(ctx) {
        const cfg = (ctx.settings ?? {}) as DemocracyConfig;
        return {
            phase: "vote",
            round: 1,
            gameOver: false,

            voteMode: cfg.voteMode ?? "secret",
            allowBlankVote: !!cfg.allowBlankVote,

            deck: null,
            cardById: {},

            table: [],

            currentPlayerId: ctx.players[0]?.id ?? null,
            currentPlayerIndex: 0,

            votesByPlayerId: {},
            selectedCardId: undefined as unknown as string | null,
        } satisfies DemocracyState;
    },

    createScene: (sdk: GameSDK) =>
        new (class extends Phaser.Scene {
            private tableRoot!: Phaser.GameObjects.Container;
            private roundSplash!: RoundSplash;
            private _roundSplashActive = false;
            private _shownSplashKey: string | null = null;
            private _uiSplashActive = false;

            private _playCssTop: number | null = null;
            private _playCssBottom: number | null = null;
            private _playTopG: number | null = null;
            private _playBottomG: number | null = null;
            private _playAreaLockKey: string | null = null;
            private _playAreaLockedTopG: number | null = null;
            private _playAreaLockedBottomG: number | null = null;

            private cards: TableCardVisual[] = [];
            private hits: Phaser.GameObjects.Zone[] = [];
            private _tableBuildKey: string | null = null;
            private _autoFlipPending = false;

            preload() {
                this.load.image("pi_cardBack", "/card-bg.png");
                this.load.json("democracia_pack", "/democracia/democracia.json");
            }

            create() {
                this.tableRoot = this.add.container(0, 0);
                this.tableRoot.setDepth(2);

                this.roundSplash = new RoundSplash(this);
                this.roundSplash.layout(this.scale.width, this.scale.height);

                this.scale.on("resize", () => {
                    this.roundSplash.layout(this.scale.width, this.scale.height);
                    this._playAreaLockKey = null;
                    this._playAreaLockedTopG = null;
                    this._playAreaLockedBottomG = null;
                    this.applyTableTransform();
                    this.renderFromState(sdk.getState<DemocracyState>());
                });

                const onLayoutEvt = (ev: any) => {
                    const d = ev?.detail;
                    const top = Number(d?.top);
                    const bottom = Number(d?.bottom);

                    if (!Number.isFinite(top) || !Number.isFinite(bottom)) return;
                    if (bottom <= top + 60) return;

                    this._playCssTop = top;
                    this._playCssBottom = bottom;
                    this.applyTableTransform();
                    this.renderFromState(sdk.getState<DemocracyState>());
                };

                window.addEventListener("democracia:layout:ready", onLayoutEvt);

                const setState = (fn: (s: DemocracyState) => DemocracyState) => {
                    const next = fn(sdk.getState<DemocracyState>());
                    sdk.setState(next);
                    emitUi(sdk, next);
                    this.renderFromState(next);
                };

                const hydrateIfNeeded = () => {
                    const st = sdk.getState<DemocracyState>();
                    if (st.deck && Object.keys(st.cardById).length && st.table.length) return;

                    const json = this.cache.json.get("democracia_pack") as PackJson | undefined;
                    const rawItems = json?.items ?? [];
                    const items = rawItems.filter(
                        (it) =>
                            !!it &&
                            typeof it.id === "string" &&
                            !!it.id &&
                            typeof it.text === "string" &&
                            !!it.text.trim() &&
                            it.extra?.enabled !== false &&
                            extractPercent(it.categories) != null
                    );

                    const cardById: Record<string, { text: string; categories: string[] }> = {};
                    for (const it of items) {
                        cardById[it.id] = {
                            text: normalizeText(it.text),
                            categories: (it.categories ?? []).map((x) => String(x).trim()).filter(Boolean),
                        };
                    }

                    let deck = makeDeck(items.map((x) => x.id), sdk.rng);
                    const built = buildRoundTable(deck, cardById, sdk.rng, sdk.ctx.players);
                    deck = built.deck;

                    const next: DemocracyState = {
                        ...st,
                        deck,
                        cardById,
                        table: built.table,
                        currentPlayerId: sdk.ctx.players[0]?.id ?? null,
                        currentPlayerIndex: 0,
                        votesByPlayerId: {},
                        selectedCardId: undefined as unknown as string | null,
                    };

                    sdk.setState(next);
                };

                const hardReset = () => {
                    sdk.clearSavedState();

                    this._shownSplashKey = null;
                    this._roundSplashActive = false;
                    this._uiSplashActive = false;
                    this._playAreaLockKey = null;
                    this._playAreaLockedTopG = null;
                    this._playAreaLockedBottomG = null;
                    this._tableBuildKey = null;
                    this._autoFlipPending = false;

                    const fresh = Democracia.createInitialState(sdk.ctx) as DemocracyState;
                    sdk.setState(fresh);
                    hydrateIfNeeded();
                    const next = sdk.getState<DemocracyState>();
                    emitUi(sdk, next);
                    this.renderFromState(next);
                };

                const onSelectCard = (payload: { cardId: string }) => {
                    setState((s) => {
                        if (s.phase !== "vote") return s;
                        const cardId = payload?.cardId;
                        if (!cardId) return s;
                        return {
                            ...s,
                            selectedCardId: s.selectedCardId === cardId ? undefined as unknown as string | null : cardId,
                        };
                    });
                };

                const onSelectBlank = () => {
                    setState((s) => {
                        if (s.phase !== "vote") return s;
                        if (!s.allowBlankVote) return s;
                        return {
                            ...s,
                            selectedCardId: null,
                        };
                    });
                };

                const onConfirmVote = () => {
                    setState((s) => {
                        if (s.phase !== "vote") return s;
                        if (s.currentPlayerId == null) return s;
                        if (s.selectedCardId === undefined) return s;

                        const nextVotesByPlayerId = { ...s.votesByPlayerId, [s.currentPlayerId]: s.selectedCardId };
                        const nextTable = s.table.map((card) =>
                            card.id === s.selectedCardId && s.selectedCardId !== null
                                ? { ...card, voterIds: [...card.voterIds, s.currentPlayerId!] }
                                : card
                        );

                        const nextIndex = s.currentPlayerIndex + 1;
                        const done = nextIndex >= sdk.ctx.players.length;

                        if (done) {
                            const resolvedTable: TableCard[] = nextTable.map((card) => ({
                                ...card,
                                status: card.voterIds.length >= card.requiredVotes ? "canceled" : "active",
                            }));

                            return {
                                ...s,
                                phase: "reveal",
                                table: resolvedTable,
                                votesByPlayerId: nextVotesByPlayerId,
                                selectedCardId: undefined as unknown as string | null,
                            };
                        }

                        return {
                            ...s,
                            table: nextTable,
                            votesByPlayerId: nextVotesByPlayerId,
                            currentPlayerIndex: nextIndex,
                            currentPlayerId: sdk.ctx.players[nextIndex]?.id ?? null,
                            selectedCardId: undefined as unknown as string | null,
                        };
                    });
                };

                const onNextRound = () => {
                    setState((s) => {
                        if (s.phase !== "reveal") return s;
                        if (!s.deck) return s;

                        const built = buildRoundTable(s.deck, s.cardById, sdk.rng, sdk.ctx.players);

                        return {
                            ...s,
                            phase: "vote",
                            round: s.round + 1,
                            deck: built.deck,
                            table: built.table,
                            currentPlayerIndex: 0,
                            currentPlayerId: sdk.ctx.players[0]?.id ?? null,
                            votesByPlayerId: {},
                            selectedCardId: undefined as unknown as string | null,
                        };
                    });
                };

                sdk.events.on("democracia:selectCard", onSelectCard);
                sdk.events.on("democracia:selectBlank", onSelectBlank);
                sdk.events.on("democracia:confirmVote", onConfirmVote);
                sdk.events.on("democracia:nextRound", onNextRound);
                sdk.events.on("democracia:reset", hardReset);

                this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
                    sdk.events.off("democracia:selectCard", onSelectCard);
                    sdk.events.off("democracia:selectBlank", onSelectBlank);
                    sdk.events.off("democracia:confirmVote", onConfirmVote);
                    sdk.events.off("democracia:nextRound", onNextRound);
                    sdk.events.off("democracia:reset", hardReset);
                    window.removeEventListener("democracia:layout:ready", onLayoutEvt);
                    this.roundSplash?.destroy();
                });

                hydrateIfNeeded();
                const st0 = sdk.getState<DemocracyState>();
                emitUi(sdk, st0);
                this.renderFromState(st0);
            }

            private setSplashUi(active: boolean) {
                if (this._uiSplashActive === active) return;
                this._uiSplashActive = active;
                emitUi(sdk, sdk.getState<DemocracyState>(), { splashActive: active });
            }

            private applyTableTransform() {
                if (!this.tableRoot) return;
                if (this._playCssTop == null || this._playCssBottom == null) return;

                const canvas = this.game.canvas as HTMLCanvasElement;
                const rect = canvas.getBoundingClientRect();
                if (!rect.height) return;

                const ratioY = this.scale.height / rect.height;

                let topG = (this._playCssTop - rect.top) * ratioY;
                let bottomG = (this._playCssBottom - rect.top) * ratioY;

                topG = Phaser.Math.Clamp(topG, 0, this.scale.height);
                bottomG = Phaser.Math.Clamp(bottomG, 0, this.scale.height);
                if (bottomG <= topG + 60) return;

                const st = sdk.getState<DemocracyState>();
                const lockKey = `r${st.round}`;

                if (this._playAreaLockKey !== lockKey) {
                    this._playAreaLockKey = lockKey;
                    this._playAreaLockedTopG = topG;
                    this._playAreaLockedBottomG = bottomG;
                } else {
                    if (this._playAreaLockedTopG != null) topG = this._playAreaLockedTopG;
                    if (this._playAreaLockedBottomG != null) bottomG = this._playAreaLockedBottomG;
                }

                topG = Math.round(topG);
                bottomG = Math.round(bottomG);

                this._playTopG = topG;
                this._playBottomG = bottomG;
                this.tableRoot.setPosition(0, topG);
            }

            private rebuildTable(st: DemocracyState, enter = false) {
                for (const c of this.cards) c.destroy();
                for (const h of this.hits) h.destroy(true);
                this.cards = [];
                this.hits = [];

                this._tableBuildKey = `r${st.round}|p${st.phase}|${st.table.map((c) => c.id).join(",")}`;
                this._autoFlipPending = st.phase === "vote";

                if (this._playTopG == null || this._playBottomG == null) return;

                const W = this.scale.width;
                const H = Math.max(80, this._playBottomG - this._playTopG);

                const cols = 3;
                const rows = 2;
                const gap = 10;

                const usableW = W - 24;
                const usableH = H - 28;

                const cardWByCols = (usableW - (cols - 1) * gap) / cols;
                const cardHByRows = (usableH - (rows - 1) * gap) / rows;
                const ratio = 1.45;

                const cardW = Math.max(92, Math.min(180, Math.min(cardWByCols, cardHByRows / ratio)));
                const cardH = cardW * ratio;

                const totalH = rows * cardH + (rows - 1) * gap;
                const startY = (H - totalH) / 2 + cardH / 2;

                const positions: { x: number; y: number }[] = [];
                for (let i = 0; i < st.table.length; i++) {
                    const row = i < 3 ? 0 : 1;
                    const itemsInRow = row === 0 ? Math.min(3, st.table.length) : Math.max(0, st.table.length - 3);
                    const col = row === 0 ? i : i - 3;
                    const totalWRow = itemsInRow * cardW + Math.max(0, itemsInRow - 1) * gap;
                    const startX = W / 2 - totalWRow / 2 + cardW / 2;
                    positions.push({
                        x: startX + col * (cardW + gap),
                        y: startY + row * (cardH + gap),
                    });
                }

                st.table.forEach((card, i) => {
                    const v = new TableCardVisual(this, { w: cardW, h: cardH, r: 18 });
                    v.setPosition(positions[i]!.x, positions[i]!.y);
                    v.setData({
                        id: card.id,
                        text: card.text,
                        requiredVotes: card.requiredVotes,
                        status: card.status,
                        selected: st.phase === "vote" && st.selectedCardId === card.id,
                        showingBack: true,
                        voterIds: [],
                        voterCount: 0,
                        players: sdk.ctx.players,
                        reveal: false,
                        playerColor: sdk.ctx.players.find(p => p.id === st.currentPlayerId)?.color,
                    });

                    const hit = this.add.zone(positions[i]!.x, positions[i]!.y, cardW, cardH).setOrigin(0.5);
                    hit.setInteractive({ useHandCursor: true });
                    hit.on("pointerup", () => {
                        const cur = sdk.getState<DemocracyState>();
                        if (cur.phase !== "vote") return;
                        sdk.events.emit("democracia:selectCard", { cardId: card.id });
                    });

                    this.cards.push(v);
                    this.hits.push(hit);
                    this.tableRoot.add(v.container);
                    this.tableRoot.add(hit);

                    if (enter) v.enterFrom(i * 70, 280);
                });

                const buildKey = this._tableBuildKey;

                this.time.delayedCall(380, () => {
                    const cur = sdk.getState<DemocracyState>();
                    if (this._tableBuildKey !== buildKey) return;

                    let pending = this.cards.length;

                    if (!pending) {
                        this._autoFlipPending = false;
                        this.updateTable(cur);
                        return;
                    }

                    this.cards.forEach((v, i) => {
                        const c = cur.table[i];
                        if (!c) {
                            pending -= 1;
                            if (pending === 0) {
                                this._autoFlipPending = false;
                                this.updateTable(sdk.getState<DemocracyState>());
                            }
                            return;
                        }

                        v.setData({
                            id: c.id,
                            text: c.text,
                            requiredVotes: c.requiredVotes,
                            status: c.status,
                            selected: cur.phase === "vote" && cur.selectedCardId === c.id,
                            showingBack: true,
                            voterIds: [],
                            voterCount: 0,
                            players: sdk.ctx.players,
                            reveal: false,
                            playerColor: sdk.ctx.players.find(p => p.id === cur.currentPlayerId)?.color,
                        });

                        v.flipTo(false, 200, () => {
                            pending -= 1;
                            if (pending === 0) {
                                this._autoFlipPending = false;
                                this.updateTable(sdk.getState<DemocracyState>());
                            }
                        });
                    });
                });
            }

            private updateTable(st: DemocracyState) {
                this.cards.forEach((v, i) => {
                    const card = st.table[i];
                    if (!card) return;

                    v.setData({
                        id: card.id,
                        text: card.text,
                        requiredVotes: card.requiredVotes,
                        status: card.status,
                        selected: st.phase === "vote" && st.selectedCardId === card.id,
                        showingBack: this._autoFlipPending && st.phase === "vote",
                        voterIds:
                            st.phase === "reveal" && st.voteMode === "public"
                                ? card.voterIds
                                : [],
                        voterCount:
                            st.phase === "reveal"
                                ? card.voterIds.length
                                : 0,
                        players: sdk.ctx.players,
                        reveal: st.phase === "reveal",
                        playerColor: sdk.ctx.players.find(p => p.id === st.currentPlayerId)?.color,
                    });
                });

                this.hits.forEach((h) => {
                    if (h.input) h.input.enabled = st.phase === "vote";
                });
            }

            private renderFromState(st: DemocracyState) {
                if (this._roundSplashActive) {
                    this.setSplashUi(true);
                    this.tableRoot.setVisible(false);
                    return;
                }

                const splashKey = `r${st.round}`;
                if (this._shownSplashKey !== splashKey) {
                    this._shownSplashKey = splashKey;
                    this._roundSplashActive = true;
                    this.setSplashUi(true);
                    this.tableRoot.setVisible(false);

                    this.roundSplash.show(
                        {
                            title: `RONDA ${st.round}`,
                            subtitle: "Democracia",
                        },
                        () => {
                            this._roundSplashActive = false;
                            this.setSplashUi(false);
                            this.renderFromState(sdk.getState<DemocracyState>());
                        }
                    );
                    return;
                }

                this.setSplashUi(false);
                this.applyTableTransform();

                if (this._playTopG == null || this._playBottomG == null) {
                    this.tableRoot.setVisible(false);
                    return;
                }

                this.tableRoot.setVisible(true);

                const needRebuild = this.cards.length !== st.table.length || this.cards.some((c, i) => c.cardId !== st.table[i]?.id);
                if (needRebuild) {
                    this.rebuildTable(st, true);
                    return;
                }

                this.updateTable(st);
            }
        })("GAME"),
};