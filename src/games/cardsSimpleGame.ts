//cardsSimpleGame.ts
import Phaser from "phaser";
import type { GamePlugin, GameSDK } from "../phaserRunner";

const THEME = {
  bg: 0x0b1220,
  panel2: 0x111c33,
  strokeSoft: 0x1b2640,
  accent: 0x00f5d4,
  danger: 0xf43f5d,
  text: "#ffffff",
  muted: "#aab3c5",
};

type CardsState = {
  turnIndex: number;
  revealed: boolean;
  cardText: string | null;
};

type CardDef = {
  id: string;
  weight?: number;
  text: () => string;
};
type PackItem = {
  id: string;
  text: string;
  categories?: string[];
  extra?: {
    enabled?: boolean;
    weight?: number;
    [k: string]: unknown;
  };
};

type CardsPackJson = {
  version: number;
  tier?: string;
  type?: string;
  meta?: { title?: string; categoriesCatalog?: string[];[k: string]: unknown };
  items: PackItem[];
};

const CARDS: CardDef[] = [
  { id: "drink1", weight: 4, text: () => "Bebe 1 🍺" },
  { id: "drink2", weight: 3, text: () => "Bebe 2 🍺🍺" },
  { id: "drink3", weight: 1, text: () => "Bebe 3 🍺🍺🍺" },

  { id: "give1", weight: 4, text: () => "Reparte 1 🍺" },
  { id: "give2", weight: 3, text: () => "Reparte 2 🍺🍺" },
  { id: "give3", weight: 1, text: () => "Reparte 3 🍺🍺🍺" },

  { id: "all1", weight: 3, text: () => "Todos beben 1 😈" },
  { id: "all2", weight: 1, text: () => "Todos beben 2 😈🍺🍺" },

  { id: "toast", weight: 2, text: () => "Brindad 🥂 (quien no brinde bebe 1)" },
  { id: "cheers", weight: 1, text: () => "¡Chin chin! 🥂 Todos beben 1" },

  { id: "skipDrink", weight: 1, text: () => "Esta ronda no bebes 😇" },
  { id: "extraTurn", weight: 1, text: () => "Vuelves a tirar 🎲 (otro turno)" },

  { id: "rule1", weight: 1, text: () => "Nueva norma 📜 (quien la rompa bebe 1)" },
  { id: "ruleRemove", weight: 1, text: () => "Se elimina una norma ❌" },

  { id: "silence", weight: 1, text: () => "30 segundos sin hablar 🤐 (el primero bebe 1)" },
  { id: "noPhone", weight: 1, text: () => "Prohibido el móvil 📵 (el siguiente que lo mire bebe 1)" },

  { id: "story", weight: 1, text: () => "Cuenta una anécdota 🍿 o bebe 1" },
  { id: "truth", weight: 1, text: () => "Di una verdad 😏 o bebe 1" },

  { id: "penalty", weight: 1, text: () => "Bebe un trago largo 😵" },
  { id: "half", weight: 1, text: () => "Media bebida 🥴" },

  { id: "finish", weight: 1, text: () => "Termina tu bebida 🫗" },
];

function pickWeighted(rngInt: (min: number, max: number) => number, items: CardDef[]) {
  const weights = items.map((c) => c.weight ?? 1);
  const total = weights.reduce((a, b) => a + b, 0);
  let roll = rngInt(1, total);

  for (let i = 0; i < items.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return items[i];
  }
  return items[items.length - 1];
}

export const CardsSimple: GamePlugin = {
  id: "cardsSimple",
  title: "Cartas Simple",
  minPlayers: 2,

  createInitialState: () =>
  ({
    turnIndex: 0,
    revealed: false,
    cardText: null,
  } satisfies CardsState),

  createScene: (sdk: GameSDK) =>
    new (class extends Phaser.Scene {
      preload() {
        this.load.image("cardBg", "/card-bg.png");
        this.load.json("cardsSimple_pack", "/cartas_simples/cartas_simples.json");
      }

      create() {
        const { width, height } = this.scale;
        const getPackItems = () => {
          const pack = this.cache.json.get("cardsSimple_pack") as CardsPackJson | undefined;
          const items: PackItem[] =
            (pack?.items ?? []).filter((it) => it?.extra?.enabled !== false && !!it.text?.trim());

          if (!items.length) {
            console.warn("[CardsSimple] JSON pack missing/empty. Using hardcoded CARDS fallback.");
          }
          return items;
        };

        // DPR (texto nítido)
        const dpr = Math.min((window as any).devicePixelRatio || 1, 2);

        // ─────────────────────────────
        // Layout carta (solo Phaser)
        // ─────────────────────────────
        const cx = width / 2;

        // ✅ Offset adaptativo: en móvil baja más, en escritorio baja menos
        const cardOffset = Math.round(Math.min(40, Math.max(12, height * 0.035)));
        const cy = height / 2 + cardOffset;




        // Proporción más parecida a PI
        const CARD_W = 248;
        const CARD_H = 360;
        const CARD_R = 26;

        // Contenedor carta: TODO lo visible vive aquí para que el flip sea completo
        const cardContainer = this.add.container(cx, cy).setSize(CARD_W, CARD_H);

        // Sombra local (también acompaña el flip)
        const cardShadow = this.add.graphics();
        cardShadow.fillStyle(0x000000, 0.22);
        cardShadow.fillRoundedRect(-CARD_W / 2 + 10, -CARD_H / 2 + 12, CARD_W, CARD_H, CARD_R);

        // Trasera visible
        const cardBack = this.add.image(0, 0, "cardBg").setDisplaySize(CARD_W, CARD_H);
        if (cardBack.texture) {
          cardBack.texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
        }

        // Velo sobre la trasera para darle más cuerpo
        const cardBackShade = this.add.graphics();
        cardBackShade.fillStyle(0x0b1220, 0.24);
        cardBackShade.fillRoundedRect(-CARD_W / 2, -CARD_H / 2, CARD_W, CARD_H, CARD_R);

        // Cara frontal vectorial
        const cardFront = this.add.graphics();

        const drawFrontFace = () => {
          cardFront.clear();

          cardFront.fillStyle(0x111c33, 0.94);
          cardFront.fillRoundedRect(-CARD_W / 2, -CARD_H / 2, CARD_W, CARD_H, CARD_R);

          // highlight superior
          cardFront.fillStyle(0xffffff, 0.045);
          cardFront.fillRoundedRect(-CARD_W / 2, -CARD_H / 2, CARD_W, 118, CARD_R);

          // velo sutil de acento
          cardFront.fillStyle(THEME.accent, 0.05);
          cardFront.fillRoundedRect(-CARD_W / 2, -CARD_H / 2, CARD_W, CARD_H, CARD_R);

          // borde exterior suave
          cardFront.lineStyle(1, 0xffffff, 0.18);
          cardFront.strokeRoundedRect(-CARD_W / 2, -CARD_H / 2, CARD_W, CARD_H, CARD_R);

          // borde interior
          cardFront.lineStyle(1, 0xffffff, 0.06);
          cardFront.strokeRoundedRect(-CARD_W / 2 + 6, -CARD_H / 2 + 6, CARD_W - 12, CARD_H - 12, 20);
        };
        drawFrontFace();

        // Texto frontal real dentro de Phaser
                const frontText = this.add
          .text(0, 0, "", {
            fontFamily: "Inter, Arial",
            fontSize: "24px",
            color: "#ffffff",
            align: "center",
            wordWrap: { width: CARD_W - 42, useAdvancedWrap: true },
          })
          .setOrigin(0.5)
          .setResolution(dpr);

        // Borde local
        const cardBorder = this.add.graphics();
        const drawBorder = (accent = THEME.accent, alpha = 0.55) => {
          cardBorder.clear();
          cardBorder.lineStyle(2, accent, alpha);
          cardBorder.strokeRoundedRect(-CARD_W / 2, -CARD_H / 2, CARD_W, CARD_H, CARD_R);
        };
        drawBorder();

        // Máscara redondeada REAL para trasera y frontal
        const maskG = this.add.graphics();
        maskG.fillStyle(0xffffff, 1);
        maskG.fillRoundedRect(-CARD_W / 2, -CARD_H / 2, CARD_W, CARD_H, CARD_R);
        maskG.setPosition(cx, cy);
        maskG.setVisible(false);
        const mask = maskG.createGeometryMask();

        cardBack.setMask(mask);
        cardBackShade.setMask(mask);
        cardFront.setMask(mask);
        frontText.setMask(mask);

        cardContainer.add([cardShadow, cardBack, cardBackShade, cardFront, frontText, cardBorder]);

        // Hit area
        const cardHit = this.add.zone(cx, cy, CARD_W, CARD_H).setOrigin(0.5);
        cardHit.setInteractive({ useHandCursor: true });

        this.input.setTopOnly(true);

        let locked = false;
                const fitFrontText = (text: string | null) => {
          const content = (text ?? "—").trim() || "—";
          frontText.setText(content);

          const len = content.length;
          let size = 24;

          if (len > 140) size = 18;
          else if (len > 95) size = 20;
          else if (len > 55) size = 22;

          frontText.setFontSize(size);
          frontText.setWordWrapWidth(CARD_W - 42, true);
          frontText.setAlign("center");
          frontText.setOrigin(0.5);
          frontText.setPosition(0, 4);
        };

        const setBackFace = () => {
          cardBack.setVisible(true);
          cardBackShade.setVisible(true);
          cardFront.setVisible(false);
          frontText.setVisible(false);
          drawBorder(THEME.accent, 0.55);
        };

        const setFrontFace = (text: string | null) => {
          fitFrontText(text);
          cardBack.setVisible(false);
          cardBackShade.setVisible(false);
          cardFront.setVisible(true);
          frontText.setVisible(true);
          drawBorder(0xffffff, 0.16);
        };

        const setFace = (revealed: boolean, text: string | null) => {
          if (revealed) setFrontFace(text);
          else setBackFace();
        };

        const flipCard = (opts: {
          toRevealed: boolean;
          nextText?: string | null;
          ms?: number;
          onMid?: () => void;
          onDone?: () => void;
        }) => {
          const ms = opts.ms ?? 320;

          this.tweens.killTweensOf(cardContainer);
          this.tweens.killTweensOf(cardShadow);

          cardContainer.setScale(1, 1);
          cardContainer.setAngle(0);
          cardShadow.setAlpha(0.22);

          this.tweens.add({
            targets: cardContainer,
            scaleX: 0.02,
            scaleY: 1.02,
            angle: -1.2,
            duration: Math.floor(ms / 2),
            ease: "Cubic.easeIn",
            onUpdate: () => {
              maskG.setPosition(cardContainer.x, cardContainer.y);
              maskG.setScale(cardContainer.scaleX, cardContainer.scaleY);
              maskG.setRotation(Phaser.Math.DegToRad(cardContainer.angle));
            },
          });

          this.tweens.add({
            targets: cardShadow,
            alpha: 0.12,
            duration: Math.floor(ms / 2),
            ease: "Cubic.easeIn",
          });

          this.time.delayedCall(Math.floor(ms / 2), () => {
            setFace(opts.toRevealed, opts.nextText ?? null);
            opts.onMid?.();

            this.tweens.add({
              targets: cardContainer,
              scaleX: 1,
              scaleY: 1,
              angle: 0,
              duration: Math.floor(ms / 2),
              ease: "Back.easeOut",
              onUpdate: () => {
                maskG.setPosition(cardContainer.x, cardContainer.y);
                maskG.setScale(cardContainer.scaleX, cardContainer.scaleY);
                maskG.setRotation(Phaser.Math.DegToRad(cardContainer.angle));
              },
              onComplete: () => {
                cardContainer.setScale(1, 1);
                cardContainer.setAngle(0);
                maskG.setPosition(cardContainer.x, cardContainer.y);
                maskG.setScale(1, 1);
                maskG.setRotation(0);
                opts.onDone?.();
              },
            });

            this.tweens.add({
              targets: cardShadow,
              alpha: 0.22,
              duration: Math.floor(ms / 2),
              ease: "Quad.easeOut",
            });
          });
        };

        const initial = sdk.getState<CardsState>();

        cardContainer.setScale(1, 1);
        cardContainer.setAngle(0);
        maskG.setPosition(cardContainer.x, cardContainer.y);
        maskG.setScale(1, 1);
        maskG.setRotation(0);
        setBackFace();

        const resetVisual = () => {
          this.tweens.killTweensOf(cardContainer);
          cardContainer.setScale(1, 1);
          cardContainer.setAngle(0);
          maskG.setPosition(cardContainer.x, cardContainer.y);
          maskG.setScale(1, 1);
          maskG.setRotation(0);
          locked = false;
          setFace(false, null);
        };

        const doReset = () => {
          sdk.clearSavedState();
          resetVisual();
          render();
        };

        const render = () => {
          const st = sdk.getState<CardsState>();

          setFace(st.revealed, st.cardText ?? null);

          // ✅ Phaser -> React (UI state)
          sdk.events.emit("ui:update", {
            turnIndex: st.turnIndex,
            revealed: st.revealed,
            cardText: st.cardText,
          });
        };;

        const reveal = () => {
          if (locked) return;

          const st = sdk.getState<CardsState>();
          if (st.revealed) return;

          locked = true;

          let nextText = "—";

          const packItems = getPackItems();
          if (packItems.length) {
            // pickWeighted compatible con items del JSON (usa extra.weight)
            const weights = packItems.map((c) => Math.max(1, Number(c.extra?.weight ?? 1)));
            const total = weights.reduce((a, b) => a + b, 0);
            let roll = sdk.rng.int(1, total);

            let picked = packItems[packItems.length - 1]!;
            for (let i = 0; i < packItems.length; i++) {
              roll -= weights[i]!;
              if (roll <= 0) {
                picked = packItems[i]!;
                break;
              }
            }

            nextText = picked.text;
          } else {
            // fallback a lo antiguo
            const card = pickWeighted(sdk.rng.int, CARDS);
            nextText = card.text();
          }

          flipCard({
            toRevealed: true,
            nextText,
            ms: 320,
            onMid: () => {
              sdk.setState<CardsState>({ ...st, revealed: true, cardText: nextText });
              render();
            },
            onDone: () => {
              locked = false;
            },
          });
        };

        const cont = () => {
          const st = sdk.getState<CardsState>();
          if (!st.revealed) return;
          if (locked) return;

          locked = true;

          const nextIndex = (st.turnIndex + 1) % Math.max(sdk.ctx.players.length, 1);

          flipCard({
            toRevealed: false,
            nextText: null,
            ms: 300,
            onMid: () => {
              sdk.setState<CardsState>({ turnIndex: nextIndex, revealed: false, cardText: null });
              render();
            },
            onDone: () => {
              cardContainer.setScale(1, 1);
              locked = false;
            },
          });
        };

        // ✅ Tap en la carta revela
        cardHit.on("pointerdown", reveal);

        // ✅ React -> Phaser (acciones)
        const onReset = () => doReset();
        const onContinue = () => cont();
        const onReveal = () => reveal();

        sdk.events.on("cardsSimple:reset", onReset);
        sdk.events.on("cardsSimple:continue", onContinue);
        sdk.events.on("cardsSimple:reveal", onReveal);

        this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
          sdk.events.off("cardsSimple:reset", onReset);
          sdk.events.off("cardsSimple:continue", onContinue);
          sdk.events.off("cardsSimple:reveal", onReveal);
          maskG.destroy();
        });

        // ✅ primera pinta + emitir ui al montar
        if (!initial) {
          // nada
        }
        render();
      }
    })("GAME"),
};
