// src/ui/GameHeader.tsx
import React from "react";
import { hudBandStyle, UI, btnNeutral, btnDanger } from "./theme";

function GlassBar(props: { children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <div
      style={{
        background: UI.panelStrong,
        border: `1px solid ${UI.stroke}`,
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
        background: UI.panel,
        border: `1px solid ${UI.stroke}`,
        backdropFilter: "blur(10px)",
        ...props.style,
      }}
    >
      {props.children}
    </div>
  );
}

export default function GameHeader(props: {
  title: string;
  emoji: string;
  onBack: () => void;
  onReset?: () => void;
  disabled?: boolean;
  resetDisabled?: boolean;
}) {
  return (
    <div
      style={hudBandStyle({
        top: "calc(env(safe-area-inset-top, 0px) + 12px)" as any,
        zIndex: 9999,
        pointerEvents: props.disabled ? "none" : "auto",
        opacity: props.disabled ? 0.9 : 1,
      })}
    >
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
          onClick={props.onBack}
          style={{
            padding: "10px 12px",
            borderRadius: 16,
            fontWeight: 950,
            cursor: "pointer",
            ...btnNeutral(),
          }}
        >
          ← Volver
        </button>

        <MiniCard
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 10,
            flex: "1 1 auto",
            minWidth: 0,
          }}
        >
          <div
            style={{
              width: 36,
              height: 36,
              borderRadius: 14,
              background: "rgba(255,255,255,0.05)",
              border: `1px solid ${UI.stroke}`,
              display: "grid",
              placeItems: "center",
            }}
            title={props.title}
          >
            <span style={{ fontSize: 18 }}>{props.emoji}</span>
          </div>

          <div
            style={{
              lineHeight: 1.1,
              flex: "1 1 auto",
              display: "flex",
              justifyContent: "center",
              minWidth: 0,
            }}
          >
            <div
              style={{
                fontWeight: 1000,
                color: UI.text,
                letterSpacing: 0.2,
                fontSize: 14,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "normal",
                textAlign: "center",
                maxWidth: "100%",
              }}
            >
              {props.title}
            </div>
          </div>
        </MiniCard>

        <button
          onClick={props.resetDisabled ? undefined : props.onReset}
          style={{
            padding: "10px 12px",
            borderRadius: 16,
            fontWeight: 950,
            cursor: props.resetDisabled ? "default" : "pointer",
            opacity: props.resetDisabled ? 0.45 : 1,
            filter: props.resetDisabled ? "grayscale(0.3)" : "none",
            ...(props.onReset ? btnDanger() : btnNeutral()),
          }}
          aria-disabled={props.resetDisabled ? true : undefined}
          title={props.resetDisabled ? "Disponible cuando la partida haya empezado" : "Reset"}
        >
          Reset
        </button>
      </GlassBar>
    </div>
  );
}