//yoNunca/ui.tsx
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import ConfirmModal, { type ConfirmState } from "../../ui/ConfirmModal";
import GameHeader from "../../ui/GameHeader";
import { btnPrimary, hudBandStyle, UI, withAlpha } from "../../ui/theme";

type Player = { id: string; name: string; color: string };

type YN_UI = {
  game: "yoNunca";
  phase: "round" | "gameOver";
  round: number;
  phrase: string;

  startLives: number;
  endGame: { kind: "lastAlive" } | { kind: "firstDown" } | { kind: "rounds"; target: number };

  lives: Record<string, number>;
  selectedPlayerIds: string[];

  affectedPlayerIds: string[];
  eliminatedIds: string[];
  newlyEliminatedIds: string[];

  winnerIds: string[];
  gameOver: boolean;

  helpText: string;
  canConfirm: boolean;
};

function SegChip(props: {
  label: string;
  active?: boolean;
  onClick: () => void;
  accent: string;
}) {
  const stroke = props.active ? withAlpha(props.accent, "88") : UI.stroke;
  const bg = props.active ? withAlpha(props.accent, "18") : "rgba(255,255,255,0.04)";

  return (
    <button
      onClick={props.onClick}
      style={{
        width: "100%",
        padding: "10px 12px",
        borderRadius: 14,
        border: `1px solid ${stroke}`,
        background: bg,
        color: UI.text,
        cursor: "pointer",
        fontWeight: 1000,
        fontSize: 13,
      }}
    >
      {props.label}
    </button>
  );
}

function YoNuncaPregamePanel(props: {
  railColor: string;
  config: {
    startLives: 3 | 5 | 7 | 10;
    endGame: { kind: "lastAlive" } | { kind: "firstDown" } | { kind: "rounds"; target: number };
  };
  setConfig: (next: any) => void;
  onStart: () => void;
}) {
  const cfg = props.config;
  const roundsTarget = cfg.endGame.kind === "rounds" ? cfg.endGame.target : 10;


  const setLives = (startLives: 3 | 5 | 7 | 10) => {
    props.setConfig((prev: any) => ({ ...prev, startLives }));
  };

  const setEndKind = (kind: "lastAlive" | "firstDown" | "rounds") => {
    props.setConfig((prev: any) => ({
      ...prev,
      endGame:
        kind === "lastAlive"
          ? { kind: "lastAlive" }
          : kind === "firstDown"
            ? { kind: "firstDown" }
            : {
              kind: "rounds",
              target:
                prev.endGame?.kind === "rounds"
                  ? prev.endGame.target
                  : 10,
            },
    }));
  };

  const setRounds = (target: number) => {
    const safe = Math.max(3, Math.min(30, target));
    props.setConfig((prev: any) => ({
      ...prev,
      endGame: { kind: "rounds", target: safe },
    }));
  };

  return (
    <div style={{ position: "absolute", inset: 0, pointerEvents: "auto" }}>
      <div
        style={hudBandStyle({
          top: "calc(env(safe-area-inset-top, 0px) + 110px)",
          bottom: "calc(env(safe-area-inset-bottom, 0px) + 92px)",
          overflowY: "auto",
          overflowX: "hidden",
          WebkitOverflowScrolling: "touch",
          scrollbarWidth: "none",
        })}
      >
        <style>{`.yn-pregame-scroll::-webkit-scrollbar{display:none}`}</style>

        <div style={{ display: "grid", gap: 14, paddingTop: 8, paddingBottom: 18 }}>
          <div
            style={{
              borderRadius: 26,
              border: `1px solid ${UI.stroke}`,
              background: UI.panelStrong,
              overflow: "hidden",
            }}
          >
            <div
              style={{
                padding: "16px 16px 12px",
                borderBottom: `1px solid ${UI.stroke}`,
                background: "rgba(255,255,255,0.03)",
                color: UI.text,
                fontWeight: 1100,
              }}
            >
              ❤️ Vidas iniciales
            </div>

            <div
              style={{
                padding: 16,
                display: "grid",
                gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
                gap: 8,
              }}
            >
              {[3, 5, 7, 10].map((n) => (
                <SegChip
                  key={n}
                  label={String(n)}
                  active={cfg.startLives === n}
                  onClick={() => setLives(n as 3 | 5 | 7 | 10)}
                  accent={props.railColor}
                />
              ))}
            </div>
          </div>

          <div
            style={{
              borderRadius: 26,
              border: `1px solid ${UI.stroke}`,
              background: UI.panelStrong,
              overflow: "hidden",
            }}
          >
            <div
              style={{
                padding: "16px 16px 12px",
                borderBottom: `1px solid ${UI.stroke}`,
                background: "rgba(255,255,255,0.03)",
                color: UI.text,
                fontWeight: 1100,
              }}
            >
              🏁 Fin de partida
            </div>

            <div style={{ padding: 16, display: "grid", gap: 12 }}>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                  gap: 8,
                }}
              >
                <SegChip
                  label="Último en pie"
                  active={cfg.endGame.kind === "lastAlive"}
                  onClick={() => setEndKind("lastAlive")}
                  accent={props.railColor}
                />
                <SegChip
                  label="Primero en caer"
                  active={cfg.endGame.kind === "firstDown"}
                  onClick={() => setEndKind("firstDown")}
                  accent={props.railColor}
                />
                <SegChip
                  label="Por rondas"
                  active={cfg.endGame.kind === "rounds"}
                  onClick={() => setEndKind("rounds")}
                  accent={props.railColor}
                />
              </div>

              {cfg.endGame.kind === "rounds" ? (
                <div
                  style={{
                    padding: "12px 12px",
                    borderRadius: 18,
                    border: `1px solid ${UI.stroke}`,
                    background: "rgba(255,255,255,0.04)",
                    display: "grid",
                    gridTemplateColumns: "40px 1fr 40px",
                    alignItems: "center",
                    gap: 8,
                  }}
                >
                  <button
                    onClick={() => setRounds(roundsTarget - 1)}
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: 14,
                      border: `1px solid ${UI.stroke}`,
                      background: "rgba(255,255,255,0.05)",
                      color: UI.text,
                      fontWeight: 1000,
                      cursor: "pointer",
                    }}
                  >
                    −
                  </button>

                  <div style={{ textAlign: "center" }}>
                    <div style={{ color: UI.text, fontWeight: 1200, fontSize: 24, lineHeight: 1 }}>
                      {roundsTarget}
                    </div>
                    <div style={{ color: UI.dim, fontWeight: 900, fontSize: 12, marginTop: 4 }}>
                      rondas
                    </div>
                  </div>

                  <button
                    onClick={() => setRounds(roundsTarget + 1)}
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: 14,
                      border: `1px solid ${UI.stroke}`,
                      background: "rgba(255,255,255,0.05)",
                      color: UI.text,
                      fontWeight: 1000,
                      cursor: "pointer",
                    }}
                  >
                    +
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      <div
        style={hudBandStyle({
          bottom: "calc(env(safe-area-inset-bottom, 0px) + clamp(16px, 3vh, 28px))",
          pointerEvents: "auto",
        })}
      >
        <button
          onClick={props.onStart}
          style={{
            width: "100%",
            padding: 14,
            borderRadius: 18,
            fontWeight: 1000,
            letterSpacing: 0.3,
            cursor: "pointer",
            boxShadow: "none",
            ...btnPrimary(props.railColor),
          }}
        >
          EMPEZAR PARTIDA
        </button>

        <div
          style={{
            height: 10,
            marginTop: 8,
            borderRadius: 999,
            background: "rgba(0,0,0,0.22)",
            filter: "blur(8px)",
            opacity: 0.35,
            pointerEvents: "none",
          }}
        />
      </div>
    </div>
  );
}

function GameOverScreen(props: {
  winnerNames: string[];
  accent: string;
  subtitle: string;
  onPlayAgain: () => void;
}) {
  const isDraw = props.winnerNames.length !== 1;

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        zIndex: 9998,
        pointerEvents: "auto",
        display: "grid",
        placeItems: "center",
        padding: 16,
        background: [
          "radial-gradient(120% 120% at 50% 0%, rgba(255,215,128,0.18) 0%, rgba(0,0,0,0) 60%)",
          `radial-gradient(120% 140% at 50% 70%, ${withAlpha(props.accent, "22")} 0%, rgba(0,0,0,0) 60%)`,
          "linear-gradient(180deg, rgba(0,0,0,0.70), rgba(0,0,0,0.82))",
        ].join(","),
        backdropFilter: "blur(10px)",
      }}
    >
      <div
        style={{
          width: "min(640px, calc(100% - 24px))",
          borderRadius: 26,
          border: `1px solid ${withAlpha(props.accent, "55")}`,
          background: "rgba(10,16,30,0.78)",
          boxShadow: "0 20px 60px rgba(0,0,0,0.45)",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            padding: 18,
            borderBottom: `1px solid ${UI.stroke}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          <div style={{ color: UI.text, fontWeight: 1200, fontSize: 22 }}>
            {isDraw ? "Empate" : `Ganó ${props.winnerNames[0] ?? "—"}`}
          </div>

          <div
            style={{
              padding: "6px 10px",
              borderRadius: 999,
              border: `1px solid ${UI.stroke}`,
              background: "rgba(255,255,255,0.06)",
              color: UI.muted,
              fontWeight: 1000,
              fontSize: 12,
              whiteSpace: "nowrap",
            }}
          >
            {props.subtitle}
          </div>
        </div>

        {isDraw ? (
          <div style={{ padding: 18, display: "grid", gap: 8 }}>
            {props.winnerNames.length ? (
              props.winnerNames.map((name) => (
                <div
                  key={name}
                  style={{
                    padding: "10px 12px",
                    borderRadius: 14,
                    background: "rgba(255,255,255,0.06)",
                    border: `1px solid ${UI.stroke}`,
                    color: UI.text,
                    fontWeight: 1000,
                  }}
                >
                  {name}
                </div>
              ))
            ) : (
              <div style={{ color: UI.muted, fontWeight: 900 }}>Todos han llegado a 0.</div>
            )}
          </div>
        ) : null}

        <div style={{ padding: 18 }}>
          <button
            onClick={props.onPlayAgain}
            style={{
              width: "100%",
              padding: 14,
              borderRadius: 18,
              fontWeight: 1000,
              letterSpacing: 0.3,
              cursor: "pointer",
              boxShadow: "none",
              ...btnPrimary(props.accent),
            }}
          >
            NUEVA PARTIDA
          </button>
        </div>
      </div>
    </div>
  );
}

export default function YoNuncaOverlay(props: {
  gameId: string;
  gameTitle: string;
  gameEmoji?: string;

  ui: any;
  players: Player[];

  onQuit: () => void;
  onReset: () => void;
  onConfirm: () => void;
  onBackToConfig?: () => void;

  pregame?: {
    started: boolean;
    config: {
      startLives: 3 | 5 | 7 | 10;
      endGame: { kind: "lastAlive" } | { kind: "firstDown" } | { kind: "rounds"; target: number };
    };
    setConfig: (next: any) => void;
    onStart: () => void;
  };
}) {
  const ui = props.ui as YN_UI | null;
  const isPregame = !!props.pregame && !props.pregame.started;
  const [confirm, setConfirm] = useState<ConfirmState>(null);
  const hideHud = isPregame || !!ui?.gameOver;

  const topHudRef = useRef<HTMLDivElement | null>(null);
  const bottomHudRef = useRef<HTMLDivElement | null>(null);

  const lastLayoutRef = useRef<{ top: number; bottom: number } | null>(null);
  const rafRef = useRef<number | null>(null);
  const stableCountRef = useRef(0);
  const lastMeasuredRef = useRef<{ top: number; bottom: number } | null>(null);

  const measureAndNotifyPlayArea = () => {
    const topEl = topHudRef.current;
    const bottomEl = bottomHudRef.current;

    if (!topEl || !bottomEl) return false;

    const pad = 14;

    const topRect = topEl.getBoundingClientRect();
    const bottomRect = bottomEl.getBoundingClientRect();

    const top = Math.round(topRect.bottom + pad);
    const bottom = Math.round(bottomRect.top - pad);

    if (!Number.isFinite(top) || !Number.isFinite(bottom)) return false;
    if (bottom <= top + 60) return false;

    const last = lastMeasuredRef.current;

    const same =
      !!last &&
      Math.abs(last.top - top) <= 1 &&
      Math.abs(last.bottom - bottom) <= 1;

    if (same) stableCountRef.current += 1;
    else stableCountRef.current = 0;

    lastMeasuredRef.current = { top, bottom };

    if (stableCountRef.current >= 2) {
      const prev = lastLayoutRef.current;
      const changed =
        !prev ||
        Math.abs(prev.top - top) > 1 ||
        Math.abs(prev.bottom - bottom) > 1;

      if (changed) {
        lastLayoutRef.current = { top, bottom };

        window.dispatchEvent(new CustomEvent("yn:layout", { detail: { top, bottom } }));
        window.dispatchEvent(new CustomEvent("yn:layout:ready", { detail: { top, bottom } }));
      }

      return true;
    }

    return false;
  };

  const scheduleMeasure = () => {
    if (rafRef.current != null) cancelAnimationFrame(rafRef.current);

    let tries = 0;
    const maxTries = 24;

    const tick = () => {
      rafRef.current = null;
      if (hideHud) return;

      const done = measureAndNotifyPlayArea();
      tries += 1;

      if (!done && tries < maxTries) {
        rafRef.current = requestAnimationFrame(tick);
        return;
      }

      // Fallback: si nunca llegó a “estable” del todo pero sí tenemos una medida válida,
      // la emitimos igualmente para desbloquear el primer render.
      if (!done) {
        const last = lastMeasuredRef.current;
        if (last && Number.isFinite(last.top) && Number.isFinite(last.bottom) && last.bottom > last.top + 60) {
          const prev = lastLayoutRef.current;
          const changed =
            !prev ||
            Math.abs(prev.top - last.top) > 1 ||
            Math.abs(prev.bottom - last.bottom) > 1;

          if (changed) {
            lastLayoutRef.current = { top: last.top, bottom: last.bottom };
            window.dispatchEvent(new CustomEvent("yn:layout", { detail: { top: last.top, bottom: last.bottom } }));
            window.dispatchEvent(new CustomEvent("yn:layout:ready", { detail: { top: last.top, bottom: last.bottom } }));
          }
        }
      }
    };

    rafRef.current = requestAnimationFrame(tick);
  };

  const askQuit = () =>
    setConfirm({
      title: "Salir de la partida",
      body: "Se perderá la partida actual. Volverás al menú principal.",
      confirmText: "Salir",
      danger: true,
      onConfirm: () => {
        setConfirm(null);
        props.onQuit();
      },
    });

  const askReset = () =>
    setConfirm({
      title: "Reiniciar partida",
      body: "Se perderá la partida actual. Volverás a la configuración.",
      confirmText: "Reiniciar",
      danger: true,
      onConfirm: () => {
        setConfirm(null);
        (props.onBackToConfig ?? props.onReset)();
      },
    });
  useLayoutEffect(() => {
    if (hideHud) return;

    stableCountRef.current = 0;
    lastMeasuredRef.current = null;
    lastLayoutRef.current = null;

    scheduleMeasure();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hideHud, ui?.round, ui?.phase, ui?.helpText]);

  useEffect(() => {
    if (hideHud) return;

    const t1 = window.setTimeout(() => scheduleMeasure(), 120);
    const t2 = window.setTimeout(() => scheduleMeasure(), 260);
    const t3 = window.setTimeout(() => scheduleMeasure(), 420);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hideHud, ui?.round, ui?.phase]);

  useEffect(() => {
    const onResize = () => scheduleMeasure();

    window.addEventListener("resize", onResize);
    const vv = (window as any).visualViewport as VisualViewport | undefined;
    vv?.addEventListener?.("resize", onResize);

    return () => {
      window.removeEventListener("resize", onResize);
      vv?.removeEventListener?.("resize", onResize);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (isPregame) {
    return (
      <div style={{ position: "absolute", inset: 0, zIndex: 5 }}>
        <GameHeader
          title={props.gameTitle}
          emoji={props.gameEmoji ?? "🍻"}
          onBack={props.onQuit}
          onReset={() => { }}
          resetDisabled={true}
        />

        <YoNuncaPregamePanel
          railColor="#00f5d4"
          config={props.pregame!.config}
          setConfig={props.pregame!.setConfig}
          onStart={props.pregame!.onStart}
        />
      </div>
    );
  }

  if (!ui) {
    return (
      <div style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
        <GameHeader
          title={props.gameTitle}
          emoji={props.gameEmoji ?? "🍻"}
          onBack={askQuit}
          onReset={askReset}
        />
      </div>
    );
  }

  const winnerNames = props.players
    .filter((p) => ui.winnerIds.includes(p.id))
    .map((p) => p.name);

    const objectiveText =
    ui.endGame.kind === "lastAlive"
      ? "Último en pie"
      : ui.endGame.kind === "firstDown"
        ? "Primero en caer"
        : `${ui.endGame.target} rondas`;

  const accent = "#00f5d4";

  return (
    <>
      <div style={{ position: "absolute", inset: 0, pointerEvents: "none", zIndex: 5 }}>
        <GameHeader
          title={props.gameTitle}
          emoji={props.gameEmoji ?? "🍻"}
          onBack={askQuit}
          onReset={askReset}
          disabled={ui.gameOver}
        />

        {ui.gameOver ? (
          <GameOverScreen
            winnerNames={winnerNames}
            accent={accent}
            subtitle={objectiveText}
            onPlayAgain={() => {
              (props.onBackToConfig ?? props.onReset)();
            }}
          />
        ) : null}

        {!ui.gameOver ? (
          <>
            <div
              ref={topHudRef}
              style={hudBandStyle({
                top: "calc(env(safe-area-inset-top, 0px) + 98px)",
                pointerEvents: "none",
                display: "grid",
                gap: 8,
              })}
            >
              <div
                style={{
                  width: "100%",
                  padding: "8px 10px",
                  borderRadius: 18,
                  background: UI.panelStrong,
                  border: `1px solid ${UI.stroke}`,
                  backdropFilter: "blur(12px)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 10,
                  pointerEvents: "none",
                  boxSizing: "border-box",
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 8,
                    color: UI.muted,
                    fontWeight: 1000,
                    fontSize: 12,
                    letterSpacing: 0.3,
                    whiteSpace: "nowrap",
                  }}
                >
                  <span style={{ opacity: 0.9 }}>RONDA</span>
                  <span
                    style={{
                      padding: "4px 8px",
                      borderRadius: 999,
                      background: "rgba(255,255,255,0.06)",
                      border: `1px solid ${UI.stroke}`,
                      color: UI.text,
                      fontWeight: 1000,
                    }}
                  >
                    {ui.round}
                  </span>
                </div>

                <div
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 8,
                    whiteSpace: "nowrap",
                    flex: "0 0 auto",
                  }}
                >
                  <span
                    style={{
                      padding: "4px 10px",
                      borderRadius: 999,
                      background: "rgba(255,255,255,0.06)",
                      border: `1px solid ${UI.stroke}`,
                      color: UI.text,
                      fontWeight: 1000,
                      fontSize: 12,
                      maxWidth: 180,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                    title={objectiveText}
                  >
                    {objectiveText}
                  </span>
                </div>
              </div>

              <div
                style={{
                  display: "grid",
                  placeItems: "center",
                }}
              >
                <div
                  style={{
                    padding: "4px 8px",
                    borderRadius: 999,
                    background: "rgba(10,16,30,0.50)",
                    border: `1px solid ${UI.stroke}`,
                    color: UI.dim,
                    fontWeight: 900,
                    fontSize: 12,
                    lineHeight: 1,
                    maxWidth: "min(560px, 100%)",
                    backdropFilter: "blur(10px)",
                  }}
                >
                  {ui.helpText}
                </div>
              </div>
            </div>

            <div
              ref={bottomHudRef}
              style={hudBandStyle({
                bottom: "calc(env(safe-area-inset-bottom, 0px) + clamp(16px, 3vh, 28px))",
                pointerEvents: "auto",
              })}
            >
              <button
                onClick={props.onConfirm}
                disabled={!ui.canConfirm}
                style={{
                  width: "100%",
                  padding: 14,
                  borderRadius: 18,
                  fontWeight: 1000,
                  letterSpacing: 0.3,
                  cursor: ui.canConfirm ? "pointer" : "default",
                  opacity: ui.canConfirm ? 1 : 0.6,
                  boxShadow: "none",
                  ...btnPrimary(accent),
                }}
              >
                CONFIRMAR
              </button>

              <div
                style={{
                  height: 10,
                  marginTop: 8,
                  borderRadius: 999,
                  background: "rgba(0,0,0,0.22)",
                  filter: "blur(8px)",
                  opacity: 0.35,
                  pointerEvents: "none",
                }}
              />
            </div>
          </>
        ) : null}
      </div>

      <ConfirmModal confirm={confirm} onClose={() => setConfirm(null)} />
    </>
  );
}