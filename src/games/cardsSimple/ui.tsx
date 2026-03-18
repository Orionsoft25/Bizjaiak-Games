//cardsSimple/ui.tsx
import GameHeader from "../../ui/GameHeader";
import { btnPrimary, hudBandStyle, UI, withAlpha } from "../../ui/theme";

type Player = { id: string; name: string; color: string };

export default function CardsSimpleOverlay(props: {
  gameId: string;
  gameTitle: string;
  gameEmoji?: string;

  ui: any;
  players: Player[];

  onQuit: () => void;
  onReset: () => void;
  onReveal: () => void;
  onContinue: () => void;
}) {
  const { ui, players, onQuit, onReset, onContinue } = props;

  const turnIndex = ui?.turnIndex ?? 0;
  const revealed = !!ui?.revealed;
 

  const current = players[turnIndex]?.name ?? "—";
  const currentColor = players[turnIndex]?.color ?? "#00f5d4";

  const headerTop = "calc(env(safe-area-inset-top, 0px) + 12px)";
  const headerH = "78px";
  const railTop = `calc(${headerTop} + ${headerH} + 10px)`;
  const stackTop = `calc(${railTop} + 16px)`;



  return (
    <div style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
      <GameHeader
        title={props.gameTitle}
        emoji={props.gameEmoji ?? "🎴"}
        onBack={onQuit}
        onReset={onReset}
      />

      <div
        style={hudBandStyle({
          top: railTop as any,
          height: 6,
          borderRadius: 999,
          background: `linear-gradient(90deg, ${withAlpha(currentColor, "00")}, ${withAlpha(
            currentColor,
            "88"
          )}, ${withAlpha(currentColor, "00")})`,
          opacity: 0.9,
          pointerEvents: "none",
          boxShadow: `0 10px 30px ${withAlpha(currentColor, "22")}`,
        })}
      />
      <div
        style={hudBandStyle({
          top: stackTop as any,
          pointerEvents: "none",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: "clamp(6px, 1.2vh, 10px)",
          zIndex: 10,
        })}
      >
        <div style={{ textAlign: "center", pointerEvents: "none" }}>
          <div
            style={{
              fontSize: "clamp(14px, 2.2vh, 18px)",
              fontWeight: 1000,
              color: UI.muted,
              lineHeight: 1.1,
            }}
          >
            Turno de{" "}
            <span
              style={{
                color: currentColor,
                fontWeight: 1000,
              }}
            >
              {current}
            </span>
          </div>
        </div>

        <div style={{ width: "100%", display: "grid", placeItems: "center", pointerEvents: "none" }}>
          <div
            style={{
              padding: "4px 8px",
              borderRadius: 999,
              background: "rgba(10,16,30,0.50)",
              border: `1px solid ${UI.stroke}`,
              color: UI.dim,
              fontWeight: 900,
              fontSize: "clamp(10px, 1.45vh, 12px)",
              lineHeight: 1,
              maxWidth: "min(560px, 100%)",
              overflow: "hidden",
              display: "-webkit-box",
              WebkitLineClamp: 1,
              WebkitBoxOrient: "vertical",
              textOverflow: "ellipsis",
              backdropFilter: "blur(10px)",
              textAlign: "center",
            }}
            title={revealed ? "Pulsa CONTINUAR para pasar turno" : "Toca la carta para revelar"}
          >
            {revealed ? "Pulsa CONTINUAR para pasar turno" : "Toca la carta para revelar"}
          </div>
        </div>
      </div>

            {/* El texto revelado lo pinta Phaser dentro de la carta */}


      <div
        style={hudBandStyle({
          bottom: "calc(env(safe-area-inset-bottom, 0px) + clamp(16px, 3vh, 28px))" as any,
          pointerEvents: "auto",
        })}
      >
        <button
          onClick={revealed ? onContinue : undefined}
          disabled={!revealed}
          style={{
            width: "100%",
            padding: 14,
            borderRadius: 18,
            fontWeight: 1000,
            letterSpacing: 0.3,
            cursor: revealed ? "pointer" : "default",
            opacity: revealed ? 1 : 0.6,
            boxShadow: "none",
            ...btnPrimary(currentColor),
          }}
        >
          CONTINUAR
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
