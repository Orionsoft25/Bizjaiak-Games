//caballero3Game.ts
import Phaser from "phaser";
import type { GamePlugin, GameSDK } from "../phaserRunner";

/** =========================
 * Caballero del 3 (Señores del 3)
 * ========================= */

type Step =
  | { type: "mierdaLast" }
  | { type: "pairTarget"; amount: number }
  | { type: "pairMode"; amount: number; targetId: string }
  | { type: "knightTransfer" };

type Caballero3State = {
  phase: "setup" | "play";

  // setup: elegir caballeros
  setupTarget: number; // cuántos caballeros queremos
  knights: string[]; // playerId
  setupLastKnightIndex: number | null; // último que se convirtió caballero (turnIndex)
  setupPendingTurnIndex: number | null; // siguiente turno en setup (se aplica al CONTINUAR)

  // turno
  turnIndex: number;

  // tirada actual (para mostrar)
  dice: number[] | null; // [d1] en setup, [d1,d2] en play
  lines: string[]; // mensajes

  // control
  locked: boolean; // durante animación
  awaiting: Step[]; // cola de pasos interactivos
  pairPending?: { amount: number; targetId: string } | null;
};


function knightsTargetByPlayers(n: number) {
  if (n <= 4) return 1;
  if (n <= 6) return 2;
  return 3; // 7-9 y más -> 3 (práctico)
}

function uniqPush(arr: string[], id: string) {
  return arr.includes(id) ? arr : [...arr, id];
}

function removeOne(arr: string[], id: string) {
  return arr.filter((x) => x !== id);
}

function nextIndex(i: number, n: number) {
  return (i + 1) % Math.max(n, 1);
}
function prevIndex(i: number, n: number) {
  return (i - 1 + Math.max(n, 1)) % Math.max(n, 1);
}


/** =========================
 * Phaser Dice (simple, sin assets)
 * ========================= */
class DiceVisual {
  scene: Phaser.Scene;
  container: Phaser.GameObjects.Container;

  dieA: Phaser.GameObjects.Container;
  dieB: Phaser.GameObjects.Container;

  // Cada dado: sombra + cara + pips
  faceA: Phaser.GameObjects.Graphics;
  pipsA: Phaser.GameObjects.Graphics;

  faceB: Phaser.GameObjects.Graphics;
  pipsB: Phaser.GameObjects.Graphics;

  // Para hit area (tocar para tirar)
  private hitRect: Phaser.Geom.Rectangle;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.container = scene.add.container(0, 0);

    const makeDie = () => {
      const c = scene.add.container(0, 0);
      const face = scene.add.graphics();
      const pips = scene.add.graphics();

      c.add([face, pips]);
      return { c, face, pips };
    };

    const a = makeDie();
    const b = makeDie();

    this.dieA = a.c;
    this.faceA = a.face;
    this.pipsA = a.pips;

    this.dieB = b.c;
    this.faceB = b.face;
    this.pipsB = b.pips;

    this.container.add([this.dieA, this.dieB]);

    // Hit area inicial (se ajusta en layout)
    this.hitRect = new Phaser.Geom.Rectangle(-210, -120, 420, 240);
    this.container.setInteractive(this.hitRect, Phaser.Geom.Rectangle.Contains);
  }

  layout(width: number, height: number) {
    const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));

    const cx = width / 2;
    const yOffset = clamp(height * 0.06, 14, 34);
    const cy = height / 2 + yOffset;

    const dieSize = clamp(Math.min(width, height) * 0.24, 86, 140);
    const gap = clamp(dieSize * 0.48, 26, 70);

    this.container.setPosition(cx, cy);

    const two = this.dieB.visible;

if (two) {
  this.dieA.setPosition(-gap, 0);
  this.dieB.setPosition(gap, 0);
} else {
  this.dieA.setPosition(0, 0);   // ✅ centrado en setup
  this.dieB.setPosition(gap, 0); // da igual, está hidden
}


    // Redibuja el cuerpo del dado (sin saber aún el valor, solo “cara vacía”)
    this.drawDieBody(this.faceA, dieSize);
    this.drawDieBody(this.faceB, dieSize);

    // Ajusta hit area al tamaño real de los dos dados + padding
    const totalW = two ? (2 * gap + dieSize) : dieSize;

    const totalH = dieSize;
    const pad = clamp(dieSize * 0.25, 18, 34);

    this.hitRect.x = -totalW / 2 - pad;
    this.hitRect.y = -totalH / 2 - pad;
    this.hitRect.width = totalW + pad * 2;
    this.hitRect.height = totalH + pad * 2;

    // IMPORTANTE: refrescar hit area
    this.container.setInteractive(this.hitRect, Phaser.Geom.Rectangle.Contains);
  }

  private drawDieBody(face: Phaser.GameObjects.Graphics, size: number) {
  const r = Math.round(size * 0.22);
  face.clear();

  // Sombra (un poco más marcada porque el dado es blanco)
  face.fillStyle(0x000000, 0.28);
  face.fillRoundedRect(-size / 2 + 5, -size / 2 + 7, size, size, r);

  // Cara blanca
  face.fillStyle(0xffffff, 0.96);
  face.fillRoundedRect(-size / 2, -size / 2, size, size, r);

  // Borde gris suave (realista)
  face.lineStyle(2, 0xcbd5e1, 1);
  face.strokeRoundedRect(-size / 2, -size / 2, size, size, r);

  // Sombreado interior sutil (da volumen)
  face.fillStyle(0x000000, 0.04);
  face.fillRoundedRect(
    -size / 2 + Math.round(size * 0.06),
    -size / 2 + Math.round(size * 0.10),
    size - Math.round(size * 0.12),
    size - Math.round(size * 0.14),
    Math.max(10, Math.round(r * 0.75))
  );

  // Highlight arriba-izquierda
  face.fillStyle(0xffffff, 0.35);
  face.fillRoundedRect(
    -size / 2 + Math.round(size * 0.07),
    -size / 2 + Math.round(size * 0.07),
    size - Math.round(size * 0.14),
    Math.round(size * 0.18),
    Math.round(r * 0.7)
  );

  // Borde interior (muy finito)
  face.lineStyle(1, 0x0f172a, 0.08);
  face.strokeRoundedRect(
    -size / 2 + 3,
    -size / 2 + 3,
    size - 6,
    size - 6,
    Math.max(10, r - 2)
  );
}


  private drawPips(pips: Phaser.GameObjects.Graphics, size: number, value: number) {
    pips.clear();

    
    // Pips negros, con un pelín de “relieve”
pips.fillStyle(0x0b1220, 0.92);


    const r = Math.max(4, Math.round(size * 0.06));
    const o = Math.round(size * 0.22); // offset desde el centro
    const cx = 0;
    const cy = 0;

    const dot = (x: number, y: number) => {
  // sombra muy sutil del pip
  pips.fillStyle(0x000000, 0.18);
  pips.fillCircle(x + 1, y + 1, r);

  // pip negro encima
  pips.fillStyle(0x0b1220, 0.92);
  pips.fillCircle(x, y, r);
};


    // posiciones
    const TL = [-o, -o] as const;
    const TR = [o, -o] as const;
    const BL = [-o, o] as const;
    const BR = [o, o] as const;
    const ML = [-o, 0] as const;
    const MR = [o, 0] as const;
    const C = [0, 0] as const;

    switch (value) {
      case 1:
        dot(cx + C[0], cy + C[1]);
        break;
      case 2:
        dot(cx + TL[0], cy + TL[1]);
        dot(cx + BR[0], cy + BR[1]);
        break;
      case 3:
        dot(cx + TL[0], cy + TL[1]);
        dot(cx + C[0], cy + C[1]);
        dot(cx + BR[0], cy + BR[1]);
        break;
      case 4:
        dot(cx + TL[0], cy + TL[1]);
        dot(cx + TR[0], cy + TR[1]);
        dot(cx + BL[0], cy + BL[1]);
        dot(cx + BR[0], cy + BR[1]);
        break;
      case 5:
        dot(cx + TL[0], cy + TL[1]);
        dot(cx + TR[0], cy + TR[1]);
        dot(cx + C[0], cy + C[1]);
        dot(cx + BL[0], cy + BL[1]);
        dot(cx + BR[0], cy + BR[1]);
        break;
      case 6:
        dot(cx + TL[0], cy + TL[1]);
        dot(cx + ML[0], cy + ML[1]);
        dot(cx + BL[0], cy + BL[1]);
        dot(cx + TR[0], cy + TR[1]);
        dot(cx + MR[0], cy + MR[1]);
        dot(cx + BR[0], cy + BR[1]);
        break;
      default:
        dot(0, 0);
    }


  }

  setDice(d1: number | null, d2: number | null) {
    this.dieB.setVisible(d2 !== null);

    // Redibuja pips
    if (d1 !== null) this.drawPips(this.pipsA, this.getDieSize(), d1);
    if (d2 !== null) this.drawPips(this.pipsB, this.getDieSize(), d2);
  }
    // ✅ Cambia entre 1 dado y 2 dados y recalcula layout/hit-area
  setTwoDice(two: boolean) {
    this.dieB.setVisible(two);
    this.layout(this.scene.scale.width, this.scene.scale.height);
  }


  // Truco: inferimos tamaño aproximado desde el body ya dibujado
  private getDieSize() {
    // Si no lo sabemos, usamos un valor razonable
    // (en práctica, layout lo llama y dibuja body antes de setDice)
    return Math.max(90, Math.min(this.scene.scale.width, this.scene.scale.height) * 0.24);
  }

  async rollAnim(opts: { twoDice: boolean; rngInt: (a: number, b: number) => number }) {
    const { scene } = this;

    const totalMs = 650;
    const tickMs = 60;
    let elapsed = 0;

    return new Promise<{ d1: number; d2: number | null }>((resolve) => {
      const timer = scene.time.addEvent({
        delay: tickMs,
        loop: true,
        callback: () => {
          elapsed += tickMs;

          // wobble suave (sin marear)
          // Giro continuo (sensación de “rueda”)
const speedA = 0.35;
const speedB = 0.42;
this.dieA.rotation += speedA;
this.dieB.rotation -= speedB;

// Pequeño bamboleo extra
const wob = 0.06;
this.dieA.rotation += Phaser.Math.FloatBetween(-wob, wob) * 0.15;
this.dieB.rotation += Phaser.Math.FloatBetween(-wob, wob) * 0.15;


          // bounce sutil
          const jx = scene.scale.width * 0.0016;
          const jy = scene.scale.height * 0.0016;
          this.container.x += Phaser.Math.FloatBetween(-jx, jx);
          this.container.y += Phaser.Math.FloatBetween(-jy, jy);

          // caras rápidas
          const tmp1 = opts.rngInt(1, 6);
          const tmp2 = opts.twoDice ? opts.rngInt(1, 6) : null;
          this.setDice(tmp1, tmp2);

          if (elapsed >= totalMs) {
            timer.remove(false);

            // reset limpio + relayout
            this.dieA.rotation = 0;
            this.dieB.rotation = 0;
            this.layout(scene.scale.width, scene.scale.height);

            const d1 = opts.rngInt(1, 6);
            const d2 = opts.twoDice ? opts.rngInt(1, 6) : null;
            this.setDice(d1, d2);

            resolve({ d1, d2 });
          }
        },
      });
    });
  }
}


/** =========================
 * UI emitter
 * ========================= */
function emitUi(sdk: GameSDK, st: Caballero3State) {
  
 

  const helpText =
    st.phase === "setup"
      ? `Buscando caballeros… (${st.knights.length}/${st.setupTarget})`
      : st.awaiting.length > 0
        ? st.awaiting[0].type === "mierdaLast"
          ? `¿Quién fue el último en decir “mierda”?`
          : st.awaiting[0].type === "pairTarget"
            ? `Elige a quién mandas beber ${st.awaiting[0].amount}`
            : st.awaiting[0].type === "pairMode"
              ? `Elige: beber ${st.awaiting[0].amount} o tirar 1 dado`
              : `Elige a quién investís como caballero`
        : `Tira los dados`;

  const primary =
    st.locked
      ? { label: "TIRANDO…", action: "none" as const, disabled: true }
      : st.awaiting.length > 0
        ? { label: "ELIGE ARRIBA", action: "none" as const, disabled: true }
        : st.dice
          ? { label: "CONTINUAR", action: "continue" as const }
          : { label: st.phase === "setup" ? "TIRAR" : "TIRAR", action: "roll" as const };

  sdk.events.emit("ui:update", {
    game: "caballero3",
    phase: st.phase,
    turnIndex: st.turnIndex,
    knights: st.knights,
    dice: st.dice,
    lines: st.lines,
    helpText,
    primary,
    awaiting: st.awaiting[0]?.type ?? null,
    pairPending: st.pairPending ?? null,
  });
}

/** =========================
 * Rules resolver
 * ========================= */
function resolvePlayRoll(sdk: GameSDK, st: Caballero3State, d1: number, d2: number) {
  const players = sdk.ctx.players;
  const n = players.length;
  const current = players[st.turnIndex];
  const sum = d1 + d2;

  const lines: string[] = [];
  const awaiting: Step[] = [];

  // Caballero: todos los caballeros beben por cada 3 que salga
  const threes = (d1 === 3 ? 1 : 0) + (d2 === 3 ? 1 : 0);
  if (threes > 0 && st.knights.length > 0) {
    const names = st.knights
      .map((id) => players.find((x) => x.id === id)?.name)
      .filter(Boolean)
      .join(", ");
    lines.push(`Sale ${threes}×3 → beben caballeros: ${names} (${threes} cada uno)`);
  }

  // suma 7 -> anterior (izquierda / sentido)
  if (sum === 7) {
    const idx = prevIndex(st.turnIndex, n);
    lines.push(`Suma 7 → bebe ${players[idx].name} (anterior)`);
  }

  // suma 9 -> siguiente (derecha / sentido)
  if (sum === 9) {
    const idx = nextIndex(st.turnIndex, n);
    lines.push(`Suma 9 → bebe ${players[idx].name} (siguiente)`);
  }

  // suma 8 -> todos + “mierda” (último bebe extra)
  if (sum === 8) {
  lines.push(`Suma 8 → TODOS beben y dicen “MIERDA” (el último bebe 1 extra)`);
}


  // pareja
 if (d1 === d2) {
  lines.push(`Pareja ${d1}:${d2} → mandas beber ${d1} a quien quieras (o repartir)`);
  lines.push(`El que recibe: o bebe ${d1}, o tira 1 dado y bebe lo que salga.`);
}


  // si el jugador actual es caballero y saca algún 3 en su turno -> puede transferir
  const isCurrentKnight = st.knights.includes(current.id);
  if (isCurrentKnight && threes > 0) {
    lines.push(`⚔️ ${current.name} (caballero) sacó un 3 → inviste a otro caballero`);
    awaiting.push({ type: "knightTransfer" });
  }

  // ¿hubo acción?
  const didSomething = lines.length > 0;

  return {
    lines,
    awaiting,
    didSomething,
  };
}

/** =========================
 * Plugin
 * ========================= */
export const Caballero3: GamePlugin = {
  id: "caballero3",
  title: "Caballero del 3",
  minPlayers: 3,

  createInitialState: (ctx) =>
    ({
      phase: "setup",
      setupTarget: knightsTargetByPlayers(ctx.players.length),
      knights: [],
      setupLastKnightIndex: null,
            setupPendingTurnIndex: null,

      turnIndex: 0,
      dice: null,
      lines: ["Fase inicial: buscad caballeros del 3 (1 dado por turno)."],
      locked: false,
      awaiting: [],
      pairPending: null,
    } satisfies Caballero3State),

  createScene: (sdk: GameSDK) =>
    new (class extends Phaser.Scene {
      diceVis!: DiceVisual;

      create() {
        this.diceVis = new DiceVisual(this);
        this.diceVis.layout(this.scale.width, this.scale.height);
        // 👉 Tirar tocando los dados
this.diceVis.container.on("pointerdown", () => {
  const st = sdk.getState<Caballero3State>();
  if (st.locked) return;
  if (st.awaiting.length > 0) return;
  if (st.dice) return; // ✅ resultado fijo hasta CONTINUAR
  sdk.events.emit("caballero3:roll");
});



        // pinta inicial
        const st0 = sdk.getState<Caballero3State>();
        this.diceVis.setDice(1, null); // placeholder
        emitUi(sdk, st0);
        // ✅ Ajusta el modo inicial (setup=1 dado, play=2 dados)
this.diceVis.setTwoDice(st0.phase === "play");


        // resize
        this.scale.on("resize", () => {
          this.diceVis.layout(this.scale.width, this.scale.height);
        });

        const setState = (up: (s: Caballero3State) => Caballero3State) => {
          const st = sdk.getState<Caballero3State>();
          const next = up(st);
          sdk.setState(next);
          emitUi(sdk, next);
        };

        const hardReset = () => {
  sdk.clearSavedState();
  const st = sdk.getState<Caballero3State>();

  // asegurar visual
  this.diceVis.setTwoDice(st.phase === "play");
  this.diceVis.setDice(1, st.phase === "play" ? 1 : null);

  emitUi(sdk, st);
};


        const doRoll = async () => {
          const st = sdk.getState<Caballero3State>();
          if (st.locked) return;
          if (st.awaiting.length > 0) return;
          if (st.dice) return; // ya hay resultado esperando continue

          setState((s) => ({ ...s, locked: true, lines: s.lines, dice: null }));

          const twoDice = st.phase === "play";
          const res = await this.diceVis.rollAnim({ twoDice, rngInt: sdk.rng.int });

          if (st.phase === "setup") {
            const d1 = res.d1;
            const players = sdk.ctx.players;
            const me = players[st.turnIndex];

            let lines: string[] = [];
            let knights = st.knights;
            let setupLastKnightIndex = st.setupLastKnightIndex;

            lines.push(`${me.name} tira 1 dado: ${d1}`);

            if (d1 === 3 && !knights.includes(me.id) && knights.length < st.setupTarget) {
              knights = uniqPush(knights, me.id);
              setupLastKnightIndex = st.turnIndex;
              lines.push(`✅ ${me.name} es CABALLERO del 3 (${knights.length}/${st.setupTarget})`);
            }

            const nextTurn = nextIndex(st.turnIndex, players.length);

// ¿completado?
const completed = knights.length >= st.setupTarget;

// Calculamos el siguiente turno, PERO NO lo aplicamos aún
const pendingTurnIndex = completed
  ? nextIndex(setupLastKnightIndex ?? st.turnIndex, players.length)
  : nextTurn;

setState((s) => ({
  ...s,
  locked: false,

  // ✅ seguimos en setup hasta que el usuario pulse CONTINUAR
  phase: "setup",

  knights,
  setupLastKnightIndex,

  // ✅ guardamos el siguiente turno para CONTINUAR
  setupPendingTurnIndex: pendingTurnIndex,

  // ✅ dejamos el turno actual (NO cambiar aquí)
  // turnIndex: s.turnIndex,  // no hace falta ponerlo

  dice: [d1],
  awaiting: [],
  pairPending: null,

  lines: completed
    ? [...lines, "—", `Caballeros completos (${knights.length}/${st.setupTarget}). Pulsa CONTINUAR.`]
    : lines,
}));

return;

          }

          // play
          const d1 = res.d1;
          const d2 = res.d2 ?? 1;

          const resolved = resolvePlayRoll(sdk, st, d1, d2);

          setState((s) => ({
            ...s,
            locked: false,
            dice: [d1, d2],
            lines: resolved.lines.length ? resolved.lines : [`${sdk.ctx.players[s.turnIndex].name} tira: ${d1} + ${d2} = ${d1 + d2}`, "No pasa nada."],
            awaiting: resolved.awaiting,
            pairPending: null,
          }));
        };

        const doContinue = () => {
          const st = sdk.getState<Caballero3State>();
          if (st.locked) return;

          // si hay pasos pendientes, no continuar
          if (st.awaiting.length > 0) return;
          if (!st.dice) return;

          // en setup, simplemente limpiamos dado y seguimos (turnIndex ya se movió al completar)
          if (st.phase === "setup") {
  const players = sdk.ctx.players;
  const completed = st.knights.length >= st.setupTarget;

  const nextTurn = st.setupPendingTurnIndex ?? st.turnIndex;
// ✅ Si al continuar pasamos a PLAY, que se vean YA 2 dados antes de tirar
if (completed) {
  this.diceVis.setTwoDice(true);
  this.diceVis.setDice(1, 1); // placeholder visual hasta la primera tirada
} else {
  this.diceVis.setTwoDice(false);
}

  setState((s) => ({
    ...s,
    phase: completed ? "play" : "setup",
    turnIndex: nextTurn,
    setupPendingTurnIndex: null,
    dice: null,
    lines: completed ? [`Empieza ${players[nextTurn]?.name}.`] : [],
  }));
  return;
}


          // en play: decidir si repite o pasa
          const dice = st.dice;
          const [d1, d2] = dice.length === 2 ? (dice as [number, number]) : [dice[0], 1];
          const resolved = resolvePlayRoll(sdk, st, d1, d2);
          const didSomething = resolved.didSomething;

          if (didSomething) {
            // mismo jugador sigue, limpiamos para poder tirar otra vez
            setState((s) => ({
              ...s,
              dice: null,
              lines: [],
            }));
          } else {
            // siguiente jugador
            const n = sdk.ctx.players.length;
            const ni = nextIndex(st.turnIndex, n);
            setState((s) => ({
              ...s,
              turnIndex: ni,
              dice: null,
              lines: [],
            }));
          }
        };

        const doPick = (payload: any) => {
          const st = sdk.getState<Caballero3State>();
          if (st.locked) return;
          if (st.awaiting.length === 0) return;

          const step = st.awaiting[0];
          const rest = st.awaiting.slice(1);

          const players = sdk.ctx.players;

          // helpers
          const popStep = (next: Partial<Caballero3State>) => {
            setState((s) => ({
              ...s,
              ...next,
              awaiting: rest,
            }));
          };

          if (step.type === "mierdaLast") {
            const id = payload?.playerId as string;
            const p = players.find((x) => x.id === id);
            if (!p) return;

            const lines = [...st.lines, `Último en decir “mierda”: ${p.name} → bebe 1 extra`];
            popStep({ lines });
            return;
          }

          if (step.type === "pairTarget") {
            const id = payload?.playerId as string;
            const p = players.find((x) => x.id === id);
            if (!p) return;

            // insertamos el paso "pairMode" como siguiente inmediato, manteniendo el resto detrás
            setState((s) => ({
              ...s,
              awaiting: [{ type: "pairMode", amount: step.amount, targetId: id }, ...rest],
              pairPending: { amount: step.amount, targetId: id },
              lines: [...s.lines, `Objetivo elegido: ${p.name}`],
            }));
            return;
          }

          if (step.type === "pairMode") {
            const mode = payload?.mode as "drink" | "roll";
            const targetId = step.targetId;
            const target = players.find((x) => x.id === targetId);
            if (!target) return;

            if (mode === "drink") {
              const lines = [...st.lines, `${target.name} bebe ${step.amount}`];
              popStep({ lines, pairPending: null });
              return;
            }

            if (mode === "roll") {
              const v = sdk.rng.int(1, 6);
              const lines = [...st.lines, `${target.name} tira 1 dado → sale ${v} → bebe ${v}`];
              popStep({ lines, pairPending: null });
              return;
            }

            return;
          }

          if (step.type === "knightTransfer") {
            const id = payload?.playerId as string;
            const currentId = players[st.turnIndex]?.id;

            if (!id || !currentId) return;
            const target = players.find((x) => x.id === id);
            if (!target) return;

            // transfer: quitar caballero actual, poner target (si no lo era)
            let knights = removeOne(st.knights, currentId);
            knights = uniqPush(knights, id);

            const lines = [...st.lines, `⚔️ Nuevo caballero: ${target.name}`];
            popStep({ lines, knights });
            return;
          }
        };

        // eventos React -> Phaser
        const onRoll = () => void doRoll();
        const onContinue = () => doContinue();
        const onReset = () => hardReset();
        const onPick = (payload: any) => doPick(payload);

        sdk.events.on("caballero3:roll", onRoll);
        sdk.events.on("caballero3:continue", onContinue);
        sdk.events.on("caballero3:reset", onReset);
        sdk.events.on("caballero3:pick", onPick);

        this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
          sdk.events.off("caballero3:roll", onRoll);
          sdk.events.off("caballero3:continue", onContinue);
          sdk.events.off("caballero3:reset", onReset);
          sdk.events.off("caballero3:pick", onPick);
        });
      }
    })("GAME"),
};
