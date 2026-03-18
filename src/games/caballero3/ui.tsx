import React, { useMemo } from "react";

type Player = { id: string; name: string; color: string };

const BASE = {
  panelStrong: "rgba(10,16,30,0.78)",
  panel: "rgba(255,255,255,0.06)",
  stroke: "rgba(255,255,255,0.10)",
  text: "#ffffff",
  muted: "rgba(255,255,255,0.75)",
  dim: "rgba(255,255,255,0.48)",
};

function withAlpha(hex: string, alphaHex: string) {
  if (typeof hex !== "string") return hex;
  if (!hex.startsWith("#")) return hex;
  if (hex.length !== 7) return hex;
  return `${hex}${alphaHex}`;
}

function GlassBar(props: { children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <div
      style={{
        background: BASE.panelStrong,
        border: `1px solid ${BASE.stroke}`,
        borderRadius: 22,
        backdropFilter: "blur(12px)",
        boxShadow: "0 10px 30px rgba(0,0,0,0.25)",
        ...props.style,
      }}
    >
      {props.children}
    </div>
  );
}

function MiniCard(props: { children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <div
      style={{
        padding: "9px 12px",
        borderRadius: 18,
        background: BASE.panel,
        border: `1px solid ${BASE.stroke}`,
        backdropFilter: "blur(10px)",
        ...props.style,
      }}
    >
      {props.children}
    </div>
  );
}

function Panel(props: { children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <div
      style={{
        background: "rgba(255,255,255,0.05)",
        border: `1px solid rgba(255,255,255,0.10)`,
        borderRadius: 18,
        backdropFilter: "blur(10px)",
        padding: 12,
        ...props.style,
      }}
    >
      {props.children}
    </div>
  );
}

export default function Caballero3Overlay(props: {
  gameId: string;
  gameTitle: string;
  gameEmoji?: string;

  ui: any;
  players: Player[];

  onQuit: () => void;
  onReset: () => void;

  onRoll: () => void;
  onContinue: () => void;

  onPick: (payload: any) => void;
}) {
  const { ui, players, onQuit, onReset, onRoll, onContinue, onPick } = props;

  const turnIndex = ui?.turnIndex ?? 0;
  const current = players[turnIndex]?.name ?? "—";
  const currentColor = players[turnIndex]?.color ?? "#00f5d4";

  const helpText = ui?.helpText ?? "";
  const lines: string[] = ui?.lines ?? [];
  const primary = ui?.primary ?? { label: "TIRAR", action: "roll" };

  const awaiting = ui?.awaiting as string | null;
  const pairPending = ui?.pairPending as { amount: number; targetId: string } | null;

  const accentStroke = withAlpha(currentColor, "66");

  // Top spacing igual que cardsSimple (aire vertical)
  const infoTop = "calc(12px + 78px + clamp(28px, 4vh, 48px))";

  // options para selectors
  const options = useMemo(() => {
    return players.map((p) => ({
      ...p,
      isKnight: (ui?.knights ?? []).includes(p.id),
    }));
  }, [players, ui?.knights]);

  const selector =
    awaiting === "mierdaLast"
      ? {
          title: "¿Quién fue el último en decir “mierda”?",
          items: options,
          onPick: (id: string) => onPick({ playerId: id }),
        }
      : awaiting === "pairTarget"
        ? {
            title: "Elige objetivo (pareja)",
            items: options,
            onPick: (id: string) => onPick({ playerId: id }),
          }
        : awaiting === "knightTransfer"
          ? {
              title: "Elige nuevo caballero",
              items: options.filter((p) => p.id !== players[turnIndex]?.id),
              onPick: (id: string) => onPick({ playerId: id }),
            }
          : null;

  const showPairMode = awaiting === "pairMode" && pairPending;

  const onPrimary = () => {
    if (primary.action === "roll") onRoll();
    if (primary.action === "continue") onContinue();
  };

  return (
    <div style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
      {/* HEADER glass neutro */}
      <div style={{ position: "absolute", left: 12, right: 12, top: 12, pointerEvents: "auto" }}>
        <GlassBar
          style={{
            padding: 10,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
          }}
        >
          <button
            onClick={onQuit}
            style={{
              padding: "10px 12px",
              borderRadius: 16,
              border: `1px solid ${BASE.stroke}`,
              background: "rgba(255,255,255,0.04)",
              color: BASE.muted,
              fontWeight: 950,
              cursor: "pointer",
            }}
          >
            ← Volver
          </button>

          <MiniCard style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 14,
                background: "rgba(255,255,255,0.05)",
                border: `1px solid ${BASE.stroke}`,
                display: "grid",
                placeItems: "center",
              }}
              title={props.gameTitle}
            >
              <span style={{ fontSize: 18 }}>{props.gameEmoji ?? "🎲"}</span>
            </div>

            <div style={{ lineHeight: 1.1 }}>
              <div style={{ fontWeight: 1000, color: BASE.text, letterSpacing: 0.2, fontSize: 14 }}>
                {props.gameTitle}
              </div>
            </div>
          </MiniCard>

          <button
            onClick={onReset}
            style={{
              padding: "10px 12px",
              borderRadius: 16,
              border: `1px solid rgba(244,63,94,0.40)`,
              background: "rgba(244,63,94,0.12)",
              color: BASE.text,
              fontWeight: 950,
              cursor: "pointer",
            }}
          >
            Reset
          </button>
        </GlassBar>
      </div>

      {/* Rail accent (color del turno) */}
      <div
        style={{
          position: "absolute",
          left: 18,
          right: 18,
          top: "calc(12px + 78px + 10px)" as any,
          height: 6,
          borderRadius: 999,
          background: `linear-gradient(90deg, ${withAlpha(currentColor, "00")}, ${withAlpha(
            currentColor,
            "88"
          )}, ${withAlpha(currentColor, "00")})`,
          opacity: 0.9,
          pointerEvents: "none",
          boxShadow: `0 10px 30px ${withAlpha(currentColor, "22")}`,
        }}
      />

      {/* Turno + hint */}
      <div
        style={{
          position: "absolute",
          top: infoTop,
          left: 0,
          right: 0,
          textAlign: "center",
          pointerEvents: "none",
        }}
      >
        <div style={{ fontSize: 18, fontWeight: 1000, color: BASE.muted }}>
          Turno de{" "}
          <span
            style={{
              color: currentColor,
              textShadow: `0 10px 30px ${withAlpha(currentColor, "22")}`,
            }}
          >
            {current}
          </span>
        </div>

        <div style={{ marginTop: 6, fontSize: 13, fontWeight: 850, color: BASE.dim }}>{helpText}</div>
      </div>

      {/* Selector (cuando toca elegir jugador) */}
      {selector && (
        <div
          style={{
            position: "absolute",
            left: 14,
            right: 14,
            top: "calc(12px + 78px + clamp(96px, 14vh, 150px))" as any,
            pointerEvents: "auto",
          }}
        >
          <Panel>
            <div style={{ fontWeight: 1000, color: BASE.text, marginBottom: 10 }}>{selector.title}</div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
              {selector.items.map((p) => (
                <button
                  key={p.id}
                  onClick={() => selector.onPick(p.id)}
                  style={{
                    padding: "10px 12px",
                    borderRadius: 16,
                    border: `1px solid ${withAlpha(p.color, "55")}`,
                    background: `linear-gradient(180deg, ${withAlpha(p.color, "26")}, ${withAlpha(
                      p.color,
                      "14"
                    )})`,
                    color: BASE.text,
                    fontWeight: 950,
                    cursor: "pointer",
                  }}
                >
                  <span style={{ color: p.color }}>{p.name}</span>
                  {p.isKnight ? " ⚔️" : ""}
                </button>
              ))}
            </div>
          </Panel>
        </div>
      )}

      {/* Selector modo pareja */}
      {showPairMode && (
        <div
          style={{
            position: "absolute",
            left: 14,
            right: 14,
            top: "calc(12px + 78px + clamp(96px, 14vh, 150px))" as any,
            pointerEvents: "auto",
          }}
        >
          <Panel>
            <div style={{ fontWeight: 1000, color: BASE.text, marginBottom: 10 }}>
              Pareja: el objetivo decide
            </div>

            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <button
                onClick={() => onPick({ mode: "drink" })}
                style={{
                  padding: "10px 12px",
                  borderRadius: 16,
                  border: `1px solid ${accentStroke}`,
                  background: `linear-gradient(180deg, ${withAlpha(currentColor, "26")}, ${withAlpha(
                    currentColor,
                    "14"
                  )})`,
                  color: BASE.text,
                  fontWeight: 950,
                  cursor: "pointer",
                }}
              >
                Beber {pairPending!.amount}
              </button>

              <button
                onClick={() => onPick({ mode: "roll" })}
                style={{
                  padding: "10px 12px",
                  borderRadius: 16,
                  border: `1px solid ${BASE.stroke}`,
                  background: "rgba(255,255,255,0.06)",
                  color: BASE.text,
                  fontWeight: 950,
                  cursor: "pointer",
                }}
              >
                Tirar 1 dado
              </button>
            </div>
          </Panel>
        </div>
      )}

      {/* Panel de mensajes (encima del botón, sin tapar dados) */}
      {lines.length > 0 && (
        <div
          style={{
            position: "absolute",
            left: 14,
            right: 14,
            bottom: "calc(env(safe-area-inset-bottom, 0px) + clamp(92px, 16vh, 140px))" as any,
            pointerEvents: "none",
          }}
        >
          <Panel>
            <div style={{ display: "grid", gap: 6 }}>
              {lines.slice(0, 6).map((t, i) => (
                <div key={i} style={{ color: BASE.text, fontWeight: 850, fontSize: 13, opacity: 0.92 }}>
                  {t}
                </div>
              ))}
            </div>
          </Panel>
        </div>
      )}

      {/* Botón principal abajo */}
      <div
        style={{
          position: "absolute",
          left: 16,
          right: 16,
          bottom: "calc(env(safe-area-inset-bottom, 0px) + clamp(16px, 3vh, 28px))" as any,
          pointerEvents: "auto",
        }}
      >
        <button
          onClick={onPrimary}
          disabled={!!primary.disabled}
          style={{
            width: "100%",
            padding: 14,
            borderRadius: 18,
            border: `1px solid ${accentStroke}`,
            background: `linear-gradient(180deg, ${withAlpha(currentColor, "38")}, ${withAlpha(
              currentColor,
              "1F"
            )})`,
            color: BASE.text,
            fontWeight: 1000,
            letterSpacing: 0.3,
            cursor: primary.disabled ? "default" : "pointer",
            opacity: primary.disabled ? 0.6 : 1,
            boxShadow: "none", // ❌ sin glow
          }}
        >
          {primary.label}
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
