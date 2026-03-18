// ui/GameInfoModal.tsx
import { UI, btnNeutral, btnPrimary } from "./theme";

export type GameInfo = null | {
    emoji?: string;
    title: string;
    hook: string;
    description: string;
    objective: string;
    minPlayers: number;
    onPlay: () => void;
};

type Props = {
    game: GameInfo;
    onClose: () => void;
};

export default function GameInfoModal({ game, onClose }: Props) {
    if (!game) return null;

    return (
        <div
            onPointerDown={onClose}
            style={{
                position: "fixed",
                inset: 0,
                zIndex: 10000,
                background:
                    "radial-gradient(120% 80% at 50% 0%, rgba(0,245,212,0.14), transparent 50%), rgba(0,0,0,0.60)",
                display: "grid",
                placeItems: "center",
                overflowX: "hidden",
                padding:
                    "calc(env(safe-area-inset-top, 0px) + 18px) clamp(16px, 4vw, 28px) calc(env(safe-area-inset-bottom, 0px) + 18px)",
            }}
        >
            <div
                onPointerDown={(e) => e.stopPropagation()}
                style={{
                    width: "min(580px, calc(100% - 8px))",
                    boxSizing: "border-box",
                    borderRadius: 28,
                    background:
                        "linear-gradient(180deg, rgba(18,30,52,0.98) 0%, rgba(10,16,30,0.96) 100%)",
                    border: `1px solid ${UI.strokeStrong}`,
                    backdropFilter: "blur(16px)",
                    boxShadow:
                        "0 24px 70px rgba(0,0,0,0.55), 0 0 0 1px rgba(0,245,212,0.10), inset 0 1px 0 rgba(255,255,255,0.06)",
                    maxHeight: "calc(100vh - 90px)",
                    overflow: "auto",
                    overflowX: "hidden",
                    position: "relative",
                }}
            >
                {/* Glow fondo */}
                <div
                    style={{
                        position: "absolute",
                        inset: 0,
                        pointerEvents: "none",
                        borderRadius: 28,
                        background: [
                            "radial-gradient(100% 55% at 50% -10%, rgba(0,245,212,0.22), transparent 55%)",
                            "radial-gradient(60% 45% at 100% 0%, rgba(244,63,94,0.14), transparent 60%)",
                            "radial-gradient(50% 40% at 0% 100%, rgba(255,214,10,0.10), transparent 60%)",
                        ].join(", "),
                    }}
                />

                {/* Línea decorativa arriba */}
                <div
                    style={{
                        position: "absolute",
                        left: 18,
                        right: 18,
                        top: 0,
                        height: 3,
                        borderRadius: 999,
                        background:
                            "linear-gradient(90deg, rgba(0,245,212,0.0), rgba(0,245,212,0.9), rgba(255,214,10,0.8), rgba(244,63,94,0.6), rgba(0,245,212,0.0))",
                        pointerEvents: "none",
                    }}
                />

                <div
                    style={{
                        position: "relative",
                        zIndex: 1,
                        padding: 18,
                    }}
                >
                    {/* Header */}
                    <div
                        style={{
                            position: "relative",
                            minWidth: 0,
                        }}
                    >
                        <button
                            onClick={onClose}
                            aria-label="Cerrar"
                            style={{
                                position: "absolute",
                                top: 0,
                                right: 0,
                                width: 40,
                                height: 40,
                                borderRadius: 14,
                                display: "grid",
                                placeItems: "center",
                                cursor: "pointer",
                                zIndex: 2,
                                ...btnNeutral(),
                            }}
                        >
                            ✕
                        </button>

                        <div style={{ minWidth: 0, width: "100%", paddingTop: 4 }}>
                            <div
                                style={{
                                    display: "grid",
                                    justifyItems: "center",
                                    textAlign: "center",
                                    gap: 12,
                                    minWidth: 0,
                                }}
                            >
                                <div
                                    style={{
                                        width: 78,
                                        height: 78,
                                        borderRadius: 24,
                                        display: "grid",
                                        placeItems: "center",
                                        background:
                                            "linear-gradient(180deg, rgba(0,245,212,0.24), rgba(0,245,212,0.10))",
                                        border: `1px solid ${UI.strokeStrong}`,
                                        boxShadow:
                                            "0 12px 30px rgba(0,245,212,0.20), inset 0 1px 0 rgba(255,255,255,0.10)",
                                        fontSize: 38,
                                    }}
                                >
                                    {game.emoji ?? "🎮"}
                                </div>

                                <div style={{ minWidth: 0, width: "100%" }}>
                                    <div
                                        style={{
                                            fontWeight: 1000,
                                            fontSize: 28,
                                            lineHeight: 1,
                                            letterSpacing: 1.1,
                                            color: UI.text,
                                            textTransform: "uppercase",
                                            textWrap: "balance",
                                            paddingInline: 16,
                                        }}
                                    >
                                        {game.title}
                                    </div>

                                    <div
                                        style={{
                                            marginTop: 8,
                                            color: UI.muted,
                                            fontSize: 14,
                                            fontWeight: 800,
                                            lineHeight: 1.35,
                                            textWrap: "balance",
                                            maxWidth: 360,
                                            marginInline: "auto",
                                            paddingInline: 10,
                                        }}
                                    >
                                        {game.hook}
                                    </div>
                                </div>
                            </div>

                            <div
                                style={{
                                    display: "flex",
                                    justifyContent: "center",
                                    marginTop: 14,
                                }}
                            >
                                <div
                                    style={{
                                        display: "inline-flex",
                                        alignItems: "center",
                                        gap: 8,
                                        padding: "7px 11px",
                                        borderRadius: 999,
                                        background: "rgba(255,255,255,0.05)",
                                        border: `1px solid ${UI.stroke}`,
                                        color: UI.muted,
                                        fontSize: 12,
                                        fontWeight: 900,
                                    }}
                                >
                                    <span>👥</span>
                                    <span>
                                        Mínimo {game.minPlayers} jugador{game.minPlayers > 1 ? "es" : ""}
                                    </span>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Bloques de contenido */}
                    <div
                        style={{
                            display: "grid",
                            gap: 12,
                            marginTop: 18,
                        }}
                    >
                        <div
                            style={{
                                padding: 14,
                                borderRadius: 20,
                                background:
                                    "linear-gradient(180deg, rgba(255,255,255,0.06), rgba(255,255,255,0.04))",
                                border: `1px solid ${UI.stroke}`,
                                boxShadow: "inset 0 1px 0 rgba(255,255,255,0.04)",
                            }}
                        >
                            <div
                                style={{
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: 8,
                                    padding: "5px 9px",
                                    borderRadius: 999,
                                    background: "rgba(0,245,212,0.10)",
                                    border: `1px solid rgba(0,245,212,0.24)`,
                                    color: UI.accent,
                                    fontSize: 12,
                                    fontWeight: 1000,
                                    letterSpacing: 0.4,
                                    textTransform: "uppercase",
                                }}
                            >
                                <span>🕹️</span>
                                <span>De qué va</span>
                            </div>

                            <div
                                style={{
                                    marginTop: 10,
                                    color: UI.text,
                                    fontSize: 14,
                                    lineHeight: 1.6,
                                }}
                            >
                                {game.description}
                            </div>
                        </div>

                        <div
                            style={{
                                padding: 14,
                                borderRadius: 20,
                                background:
                                    "linear-gradient(180deg, rgba(0,245,212,0.12), rgba(0,245,212,0.06))",
                                border: "1px solid rgba(0,245,212,0.24)",
                                boxShadow: "0 8px 20px rgba(0,245,212,0.08)",
                            }}
                        >
                            <div
                                style={{
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: 8,
                                    padding: "5px 9px",
                                    borderRadius: 999,
                                    background: "rgba(255,255,255,0.08)",
                                    border: `1px solid rgba(255,255,255,0.12)`,
                                    color: UI.text,
                                    fontSize: 12,
                                    fontWeight: 1000,
                                    letterSpacing: 0.4,
                                    textTransform: "uppercase",
                                }}
                            >
                                <span>🏆</span>
                                <span>Tu misión</span>
                            </div>

                            <div
                                style={{
                                    marginTop: 10,
                                    color: UI.text,
                                    fontSize: 14,
                                    lineHeight: 1.6,
                                }}
                            >
                                {game.objective}
                            </div>
                        </div>
                    </div>

                    {/* Botones */}
                    <div
                        style={{
                            display: "flex",
                            justifyContent: "flex-end",
                            gap: 10,
                            marginTop: 18,
                            flexWrap: "wrap",
                        }}
                    >
                        <button
                            onClick={onClose}
                            style={{
                                padding: "11px 13px",
                                borderRadius: 14,
                                fontWeight: 900,
                                cursor: "pointer",
                                ...btnNeutral(),
                            }}
                        >
                            Cancelar
                        </button>

                        <button
                            onClick={game.onPlay}
                            style={{
                                padding: "14px 20px",
                                borderRadius: 18,
                                fontWeight: 1000,
                                fontSize: 16,
                                letterSpacing: 0.3,
                                cursor: "pointer",
                                boxShadow: "0 12px 28px rgba(0,245,212,0.28)",
                                ...btnPrimary(UI.accent),
                            }}
                        >
                            JUGAR
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}