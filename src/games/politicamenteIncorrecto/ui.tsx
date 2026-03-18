//games/politicamenteIncorrecto/ui.tsx
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import ConfirmModal, { type ConfirmState } from "../../ui/ConfirmModal";
import GameHeader from "../../ui/GameHeader";
import { btnPrimary, hudBandStyle, UI, withAlpha } from "../../ui/theme";

type Player = { id: string; name: string; color: string };

type PI_UI = {
    game: "politicamenteIncorrecto";
    phase: "player" | "judge" | "reveal";
    prompt: string;
    judgeId: string;
    activePlayerId: string | null;
    helpText: string;
    canConfirm: boolean;
    canNext: boolean;
    handRevealed: boolean;
    awaitingContinue: boolean;
    continueEnabled: boolean;
    canContinue: boolean;
    points: Record<string, number>;
    round: number;

    winnerId: string | null;
    winnerName?: string;
    objectiveText: string;

    gameOver?: boolean;
    splashActive?: boolean;

    canReveal: boolean;
    canPlay: boolean;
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
                padding: "9px 10px",
                borderRadius: 14,
                border: `1px solid ${stroke}`,
                background: bg,
                color: UI.text,
                cursor: "pointer",
                fontWeight: 1000,
                fontSize: 12,
                lineHeight: 1,
                whiteSpace: "nowrap",
                textAlign: "center",
            }}
        >
            {props.label}
        </button>
    );
}

function TinyPlayerChip(props: {
    name: string;
    color: string;
    active?: boolean;
    onClick: () => void;
}) {
    const stroke = props.active ? withAlpha(props.color, "55") : UI.stroke;
    const bg = props.active ? withAlpha(props.color, "10") : "rgba(255,255,255,0.04)";

    return (
        <button
            onClick={props.onClick}
            style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
                padding: "7px 10px",
                borderRadius: 999,
                border: `1px solid ${stroke}`,
                background: bg,
                color: UI.text,
                cursor: "pointer",
                fontWeight: 950,
                fontSize: 12,
                lineHeight: 1,
                maxWidth: "100%",
            }}
            title={props.name}
        >
            <span
                style={{
                    width: 8,
                    height: 8,
                    borderRadius: 999,
                    background: props.color,
                    boxShadow: `0 0 0 2px ${withAlpha(props.color, "22")}`,
                    flex: "0 0 auto",
                }}
            />
            <span
                style={{
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                    maxWidth: 140,
                }}
            >
                {props.name}
            </span>
            {props.active ? <span style={{ color: UI.muted, fontWeight: 1000 }}>✓</span> : null}
        </button>
    );
}

function ScoreTicker(props: { players: Player[]; points: Record<string, number> | undefined; judgeId: string }) {
    const rows = [...props.players]
        .map((p) => ({
            ...p,
            pts: props.points?.[p.id] ?? 0,
            isJudge: p.id === props.judgeId,
        }))
        .sort((a, b) => b.pts - a.pts);

    const maxPts = rows.length ? rows[0]!.pts : 0;
    const hasRealLeader = maxPts > 0;

    return (
        <div
            className="pi-scorelist"
            style={{
                width: "100%",
                maxHeight: 200,
                overflowY: "auto",
                WebkitOverflowScrolling: "touch",
                display: "grid",
                gap: 6,
                paddingRight: 2,
                scrollbarWidth: "none",
            }}
        >
            <style>{`.pi-scorelist::-webkit-scrollbar{display:none}`}</style>

            {rows.map((p) => {
                const isLeader = hasRealLeader && p.pts === maxPts && rows.length > 0;

                return (
                    <div
                        key={p.id}
                        style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            gap: 10,
                            padding: "8px 10px",
                            borderRadius: 14,
                            background: "rgba(255,255,255,0.06)",
                            border: `1px solid ${UI.stroke}`,
                            color: UI.text,
                            fontWeight: 950,
                        }}
                        title={p.isJudge ? "Juez" : undefined}
                    >
                        <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                            <span
                                style={{
                                    width: 9,
                                    height: 9,
                                    borderRadius: 999,
                                    background: p.color,
                                    boxShadow: `0 0 0 2px ${withAlpha(p.color, "22")}`,
                                    flex: "0 0 auto",
                                }}
                            />

                            <span
                                style={{
                                    overflow: "hidden",
                                    textOverflow: "ellipsis",
                                    whiteSpace: "nowrap",
                                    maxWidth: 220,
                                    fontSize: 12,
                                    lineHeight: 1.1,
                                }}
                            >
                                {p.name}
                            </span>

                            {/* 👑 = líder actual por puntos (si empate, todos los líderes) */}
                            {isLeader ? <span style={{ opacity: 0.9 }}>👑</span> : null}

                            {/* (Opcional pero útil) marca juez sin robarle la corona */}
                            {p.isJudge ? <span style={{ opacity: 0.7 }}>⚖️</span> : null}
                        </div>

                        <span
                            style={{
                                padding: "4px 8px",
                                borderRadius: 999,
                                background: "rgba(255,255,255,0.10)",
                                border: `1px solid ${withAlpha(p.color, isLeader ? "55" : "22")}`,
                                color: UI.text,
                                fontWeight: 1100,
                                flex: "0 0 auto",
                                fontSize: 12,
                                lineHeight: 1,
                                minWidth: 34,
                                textAlign: "center",
                            }}
                        >
                            {p.pts}
                        </span>
                    </div>
                );
            })}
        </div>
    );
}

function MiniStatusBar(props: {
    round: number;
    judge: Player | null;
    objectiveText: string;
    scoreOpen: boolean;
    onToggleScore: () => void;
}) {
    const judgeColor = props.judge?.color ?? "#00f5d4";

    return (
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
            {/* Left: Ronda */}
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
                    {props.round}
                </span>
            </div>

            {/* Center: Juez */}
            <div
                style={{
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 8,
                    minWidth: 0,
                    flex: "1 1 auto",
                }}
            >
                <span
                    style={{
                        color: UI.dim,
                        fontWeight: 1000,
                        fontSize: 12,
                        letterSpacing: 0.3,
                        whiteSpace: "nowrap",
                    }}
                >
                    JUEZ
                </span>

                <span
                    style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 8,
                        padding: "4px 10px",
                        borderRadius: 999,
                        background: withAlpha(judgeColor, "14"),
                        border: `1px solid ${withAlpha(judgeColor, "55")}`,
                        color: UI.text,
                        fontWeight: 1000,
                        fontSize: 12,
                        minWidth: 0,
                    }}
                >
                    <span
                        style={{
                            width: 8,
                            height: 8,
                            borderRadius: 999,
                            background: judgeColor,
                            boxShadow: `0 0 0 2px ${withAlpha(judgeColor, "22")}`,
                            flex: "0 0 auto",
                        }}
                    />
                    <span
                        style={{
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                        }}
                    >
                        {props.judge?.name ?? "—"}
                    </span>
                </span>
            </div>

            {/* Right: Modalidad + corona */}
            <div
                style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 8,
                    whiteSpace: "nowrap",
                    flex: "0 0 auto",
                    pointerEvents: "auto",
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
                    title={props.objectiveText}
                >
                    {props.objectiveText}
                </span>

                <button
                    onClick={props.onToggleScore}
                    style={{
                        width: 34,
                        height: 28,
                        borderRadius: 999,
                        border: `1px solid ${UI.stroke}`,
                        background: props.scoreOpen ? "rgba(255,255,255,0.10)" : "rgba(255,255,255,0.04)",
                        color: UI.text,
                        cursor: "pointer",
                        display: "grid",
                        placeItems: "center",
                        lineHeight: 1,
                        padding: 0,
                    }}
                    title="Puntuación"
                    aria-label="Puntuación"
                >
                    👑
                </button>
            </div>

        </div>
    );
}

function PIPreGamePanel(props: {
    players: Player[];
    railColor: string;
    config: {
        win: { kind: "free" | "points" | "rounds"; target: number };
        judge: { kind: "random" | "manual"; judgeId: string | null };
        content: { packIds: string[] };
    };
    setConfig: (next: any) => void;
    onStart: () => void;
}) {
    const cfg = props.config;

    const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));
    const targetMin = 3;
    const targetMax = 30;

    const setWinKind = (kind: "free" | "points" | "rounds") => {
        props.setConfig((prev: any) => {
            const prevKind = prev.win?.kind ?? "points";
            const prevTarget = typeof prev.win?.target === "number" ? prev.win.target : 10;

            const safeTarget =
                prevKind === "free" && (kind === "points" || kind === "rounds")
                    ? Math.max(targetMin, Math.min(targetMax, prevTarget))
                    : prevTarget;

            return {
                ...prev,
                win: { ...prev.win, kind, target: safeTarget },
            };
        });
    };

    const setTarget = (next: number) => {
        const t = clamp(next, targetMin, targetMax);
        props.setConfig((prev: any) => ({
            ...prev,
            win: { ...prev.win, target: t },
        }));
    };

    const setJudgeKind = (kind: "random" | "manual") => {
        props.setConfig((prev: any) => ({
            ...prev,
            judge: {
                kind,
                judgeId: kind === "manual" ? (prev.judge.judgeId ?? props.players[0]?.id ?? null) : null,
            },
        }));
    };

    const setJudgeId = (judgeId: string) => {
        props.setConfig((prev: any) => ({
            ...prev,
            judge: { ...prev.judge, judgeId },
        }));
    };

    const canStart = cfg.judge.kind === "random" ? true : !!cfg.judge.judgeId;
    const showTargetControls = cfg.win.kind !== "free";

    return (
        <div
            style={{
                position: "absolute",
                inset: 0,
                pointerEvents: "auto",
            }}
        >
            <div
                className="pi-pregame-scroll"
                style={hudBandStyle({
                    top: "calc(env(safe-area-inset-top, 0px) + 110px)",
                    bottom: "calc(env(safe-area-inset-bottom, 0px) + 92px)",
                    overflowY: "auto",
                    overflowX: "hidden",
                    WebkitOverflowScrolling: "touch",
                    scrollbarWidth: "none",
                })}
            >
                <style>{`.pi-pregame-scroll::-webkit-scrollbar{display:none}`}</style>

                <div
                    style={{
                        width: "100%",
                        boxSizing: "border-box",
                        display: "grid",
                        gap: 14,
                        paddingTop: 8,
                        paddingBottom: 18,
                        alignContent: "start",
                    }}
                >

                    {/* DECISIONES */}
                    <div
                        style={{
                            display: "grid",
                            gap: 14,
                            gridTemplateColumns: "repeat(auto-fit, minmax(min(280px, 100%), 1fr))",
                            alignItems: "start",
                        }}
                    >
                        {/* OBJETIVO */}
                        <div
                            style={{
                                borderRadius: 26,
                                border: `1px solid ${UI.stroke}`,
                                background: UI.panelStrong,
                                boxShadow: "0 10px 28px rgba(0,0,0,0.20)",
                                overflow: "hidden",
                                boxSizing: "border-box",
                            }}
                        >
                            <div
                                style={{
                                    padding: "16px 16px 12px",
                                    borderBottom: `1px solid ${UI.stroke}`,
                                    background: "rgba(255,255,255,0.03)",
                                }}
                            >
                                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                                    <div
                                        style={{
                                            width: 38,
                                            height: 38,
                                            borderRadius: 14,
                                            display: "grid",
                                            placeItems: "center",
                                            background: "rgba(255,255,255,0.05)",
                                            border: `1px solid ${UI.stroke}`,
                                            flex: "0 0 auto",
                                        }}
                                    >
                                        <span style={{ fontSize: 18, lineHeight: 1 }}>🎯</span>
                                    </div>

                                    <div style={{ minWidth: 0 }}>
                                        <div style={{ color: UI.text, fontWeight: 1100, fontSize: 15, letterSpacing: 0.2 }}>
                                            Objetivo
                                        </div>
                                        <div style={{ color: UI.dim, fontWeight: 900, fontSize: 12, marginTop: 2 }}>
                                            Cómo se gana la partida
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div
                                style={{
                                    padding: 16,
                                    display: "grid",
                                    gap: 12,
                                }}
                            >
                                <div
                                    style={{
                                        display: "grid",
                                        gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                                        gap: 8,
                                    }}
                                >
                                    <SegChip
                                        label="Libre"
                                        active={cfg.win.kind === "free"}
                                        onClick={() => setWinKind("free")}
                                        accent={props.railColor}
                                    />
                                    <SegChip
                                        label="Puntos"
                                        active={cfg.win.kind === "points"}
                                        onClick={() => setWinKind("points")}
                                        accent={props.railColor}
                                    />
                                    <SegChip
                                        label="Rondas"
                                        active={cfg.win.kind === "rounds"}
                                        onClick={() => setWinKind("rounds")}
                                        accent={props.railColor}
                                    />
                                </div>

                                {showTargetControls ? (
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
                                            onClick={() => setTarget(cfg.win.target - 1)}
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

                                        <div style={{ minWidth: 0, textAlign: "center" }}>
                                            <div
                                                style={{
                                                    color: UI.text,
                                                    fontWeight: 1200,
                                                    fontSize: 24,
                                                    lineHeight: 1,
                                                }}
                                            >
                                                {cfg.win.target}
                                            </div>
                                            <div
                                                style={{
                                                    color: UI.dim,
                                                    fontWeight: 900,
                                                    fontSize: 12,
                                                    marginTop: 4,
                                                }}
                                            >
                                                {cfg.win.kind === "rounds" ? "rondas para ganar" : "puntos para ganar"}
                                            </div>
                                        </div>

                                        <button
                                            onClick={() => setTarget(cfg.win.target + 1)}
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
                                ) : (
                                    <div
                                        style={{
                                            padding: "14px 12px",
                                            borderRadius: 18,
                                            border: `1px solid ${UI.stroke}`,
                                            background: "rgba(255,255,255,0.04)",
                                            display: "grid",
                                            placeItems: "center",
                                            minHeight: 74,
                                        }}
                                    >
                                        <div style={{ textAlign: "center" }}>
                                            <div
                                                style={{
                                                    color: UI.text,
                                                    fontWeight: 1200,
                                                    fontSize: 22,
                                                    lineHeight: 1,
                                                }}
                                            >
                                                ∞
                                            </div>
                                            <div
                                                style={{
                                                    color: UI.dim,
                                                    fontWeight: 900,
                                                    fontSize: 12,
                                                    marginTop: 6,
                                                }}
                                            >
                                                Sin final automático
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* JUEZ */}
                        <div
                            style={{
                                borderRadius: 26,
                                border: `1px solid ${UI.stroke}`,
                                background: UI.panelStrong,
                                boxShadow: "0 10px 28px rgba(0,0,0,0.20)",
                                overflow: "hidden",
                                boxSizing: "border-box",
                            }}
                        >
                            <div
                                style={{
                                    padding: "16px 16px 12px",
                                    borderBottom: `1px solid ${UI.stroke}`,
                                    background: "rgba(255,255,255,0.03)",
                                }}
                            >
                                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                                    <div
                                        style={{
                                            width: 38,
                                            height: 38,
                                            borderRadius: 14,
                                            display: "grid",
                                            placeItems: "center",
                                            background: "rgba(255,255,255,0.05)",
                                            border: `1px solid ${UI.stroke}`,
                                            flex: "0 0 auto",
                                        }}
                                    >
                                        <span style={{ fontSize: 18, lineHeight: 1 }}>⚖️</span>
                                    </div>

                                    <div style={{ minWidth: 0 }}>
                                        <div style={{ color: UI.text, fontWeight: 1100, fontSize: 15, letterSpacing: 0.2 }}>
                                            Juez inicial
                                        </div>
                                        <div style={{ color: UI.dim, fontWeight: 900, fontSize: 12, marginTop: 2 }}>
                                            Decide quién empieza con el mazo
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div
                                style={{
                                    padding: 16,
                                    display: "grid",
                                    gap: 12,
                                }}
                            >
                                <div
                                    style={{
                                        display: "grid",
                                        gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                                        gap: 8,
                                    }}
                                >
                                    <SegChip
                                        label="Aleatorio"
                                        active={cfg.judge.kind === "random"}
                                        onClick={() => setJudgeKind("random")}
                                        accent={props.railColor}
                                    />
                                    <SegChip
                                        label="Manual"
                                        active={cfg.judge.kind === "manual"}
                                        onClick={() => setJudgeKind("manual")}
                                        accent={props.railColor}
                                    />
                                </div>

                                {cfg.judge.kind === "manual" ? (
                                    <div
                                        style={{
                                            padding: 12,
                                            borderRadius: 18,
                                            border: `1px solid ${UI.stroke}`,
                                            background: "rgba(255,255,255,0.04)",
                                        }}
                                    >
                                        <div
                                            style={{
                                                color: UI.dim,
                                                fontWeight: 900,
                                                fontSize: 12,
                                                marginBottom: 10,
                                                textAlign: "center",
                                            }}
                                        >
                                            Elige a la primera víctima
                                        </div>

                                        <div
                                            style={{
                                                display: "flex",
                                                flexWrap: "wrap",
                                                gap: 8,
                                                justifyContent: "center",
                                            }}
                                        >
                                            {props.players.map((p) => {
                                                const sel = cfg.judge.judgeId === p.id;
                                                return (
                                                    <TinyPlayerChip
                                                        key={p.id}
                                                        name={p.name}
                                                        color={p.color}
                                                        active={sel}
                                                        onClick={() => setJudgeId(p.id)}
                                                    />
                                                );
                                            })}
                                        </div>
                                    </div>
                                ) : (
                                    <div
                                        style={{
                                            padding: "14px 12px",
                                            borderRadius: 18,
                                            border: `1px solid ${UI.stroke}`,
                                            background: "rgba(255,255,255,0.04)",
                                            minHeight: 74,
                                            display: "grid",
                                            placeItems: "center",
                                        }}
                                    >
                                        <div style={{ textAlign: "center" }}>
                                            <div style={{ fontSize: 20, lineHeight: 1, marginBottom: 6 }}>🎲</div>
                                            <div
                                                style={{
                                                    color: UI.text,
                                                    fontWeight: 1000,
                                                    fontSize: 13,
                                                    lineHeight: 1.25,
                                                }}
                                            >
                                                El juego elegirá al juez inicial.
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>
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
                    disabled={!canStart}
                    style={{
                        width: "100%",
                        padding: 14,
                        borderRadius: 18,
                        fontWeight: 1000,
                        letterSpacing: 0.3,
                        cursor: canStart ? "pointer" : "default",
                        opacity: canStart ? 1 : 0.6,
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
    winnerName: string;
    subtitle: string;
    accent: string;
    onPlayAgain: () => void;
}) {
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
                    boxSizing: "border-box",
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
                    <div style={{ display: "flex", alignItems: "center", gap: 12, minWidth: 0 }}>
                        <div
                            style={{
                                width: 44,
                                height: 44,
                                borderRadius: 16,
                                display: "grid",
                                placeItems: "center",
                                background: withAlpha(props.accent, "18"),
                                border: `1px solid ${withAlpha(props.accent, "55")}`,
                            }}
                        >
                            <span style={{ fontSize: 22 }}>🏆</span>
                        </div>

                        <div style={{ minWidth: 0 }}>
                            <div style={{ color: UI.dim, fontWeight: 1000, fontSize: 12, letterSpacing: 0.3 }}>
                                FIN DE PARTIDA
                            </div>

                            {props.winnerName.startsWith("Empate:") ? (
                                <div style={{ minWidth: 0 }}>
                                    <div
                                        style={{
                                            color: UI.text,
                                            fontWeight: 1200,
                                            fontSize: 20,
                                            letterSpacing: 0.2,
                                            marginTop: 2,
                                        }}
                                    >
                                        Empate
                                    </div>

                                    <div
                                        style={{
                                            marginTop: 10,
                                            display: "grid",
                                            gap: 6,
                                            maxWidth: 520,
                                        }}
                                    >
                                        {props.winnerName
                                            .replace(/^Empate:\s*/i, "")
                                            .split(/[,·•|]/g) // admite separadores varios
                                            .map((s) => s.trim())
                                            .filter(Boolean)
                                            .map((name) => (
                                                <div
                                                    key={name}
                                                    style={{
                                                        display: "flex",
                                                        alignItems: "center",
                                                        gap: 10,
                                                        padding: "8px 10px",
                                                        borderRadius: 14,
                                                        background: "rgba(255,255,255,0.06)",
                                                        border: `1px solid ${UI.stroke}`,
                                                        color: UI.text,
                                                        fontWeight: 1050,
                                                        minWidth: 0,
                                                    }}
                                                    title={name}
                                                >
                                                    <span
                                                        style={{
                                                            width: 8,
                                                            height: 8,
                                                            borderRadius: 999,
                                                            background: withAlpha(props.accent, "CC"),
                                                            boxShadow: `0 0 0 2px ${withAlpha(props.accent, "22")}`,
                                                            flex: "0 0 auto",
                                                        }}
                                                    />
                                                    <span
                                                        style={{
                                                            overflow: "hidden",
                                                            textOverflow: "ellipsis",
                                                            whiteSpace: "nowrap",
                                                        }}
                                                    >
                                                        {name}
                                                    </span>
                                                </div>
                                            ))}
                                    </div>
                                </div>
                            ) : (
                                <div style={{ minWidth: 0 }}>
                                    <div
                                        style={{
                                            color: UI.text,
                                            fontWeight: 1200,
                                            fontSize: 22,
                                            letterSpacing: 0.2,
                                            overflow: "hidden",
                                            textOverflow: "ellipsis",
                                            whiteSpace: "nowrap",
                                            maxWidth: 520,
                                        }}
                                        title={props.winnerName}
                                    >
                                        Ganó {props.winnerName}
                                    </div>
                                </div>
                            )}

                        </div>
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

                <div style={{ padding: 18 }}>
                    <div
                        style={{
                            color: UI.muted,
                            fontWeight: 950,
                            fontSize: 14,
                            lineHeight: 1.35,
                            marginBottom: 14,
                        }}
                    >
                        ¿Otra?
                    </div>

                    <div style={{ display: "grid", gap: 10 }}>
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
        </div>
    );
}

export default function PoliticamenteIncorrectoOverlay(props: {
    gameId: string;
    gameTitle: string;
    gameEmoji?: string;

    ui: any;
    players: Player[];

    onQuit: () => void;
    onReset: () => void;
    onBackToConfig?: () => void;
    onRevealHand: () => void;

    onPlaySelected: () => void;
    onContinue: () => void;

    onConfirm: () => void;
    onNext: () => void;
    pregame?: {
        started: boolean;
        config: {
            win: { kind: "free" | "points" | "rounds"; target: number };

            judge: { kind: "random" | "manual"; judgeId: string | null };
            content: { packIds: string[] };
        };
        setConfig: (next: any) => void;
        onStart: () => void;
    };

}) {
    const ui = props.ui as PI_UI | null;
    const isPregame = !!props.pregame && !props.pregame.started;
    const [scoreOpen, setScoreOpen] = useState(false);
    const [confirm, setConfirm] = useState<ConfirmState>(null);

    // Estado de ocultación de HUD calculado de forma segura aunque ui sea null
    const isGameOver = !!(ui as any)?.gameOver;
    const hideHud = isPregame || isGameOver || !!(ui as any)?.splashActive;

    // Medición real del hueco entre HUD top y HUD bottom
    const bottomHudRef = useRef<HTMLDivElement | null>(null);
    const promptRef = useRef<HTMLDivElement | null>(null);

    // Cache para evitar emitir layout de forma innecesaria
    const lastLayoutRef = useRef<{ top: number; bottom: number } | null>(null);
    const rafRef = useRef<number | null>(null);
    const stableCountRef = useRef(0);
    const lastMeasuredRef = useRef<{ top: number; bottom: number } | null>(null);

    const measureAndNotifyPlayArea = () => {
        const promptEl = promptRef.current;
        const bottomEl = bottomHudRef.current;

        if (!promptEl || !bottomEl) return false;

        const pad = 14;

        const promptRect = promptEl.getBoundingClientRect();
        const bottomRect = bottomEl.getBoundingClientRect();

        const top = Math.round(promptRect.bottom + pad);
        const bottom = Math.round(bottomRect.top - pad);

        if (!Number.isFinite(top) || !Number.isFinite(bottom)) return false;
        if (bottom <= top + 40) return false;

        const last = lastMeasuredRef.current;

        const same =
            !!last &&
            Math.abs(last.top - top) <= 1 &&
            Math.abs(last.bottom - bottom) <= 1;

        if (same) stableCountRef.current += 1;
        else stableCountRef.current = 0;

        lastMeasuredRef.current = { top, bottom };

        // Cuando está estable 2 veces seguidas, emitimos solo si cambió
        if (stableCountRef.current >= 2) {
            const prev = lastLayoutRef.current;
            const changed =
                !prev ||
                Math.abs(prev.top - top) > 1 ||
                Math.abs(prev.bottom - bottom) > 1;

            if (changed) {
                lastLayoutRef.current = { top, bottom };

                window.dispatchEvent(new CustomEvent("pi:layout", { detail: { top, bottom } }));
                window.dispatchEvent(new CustomEvent("pi:layout:ready", { detail: { top, bottom } }));
            }

            return true;
        }

        return false;
    };

    // Loop corto de RAF hasta estabilizar, sin depender de re-renders
    const scheduleMeasure = () => {
        if (rafRef.current != null) cancelAnimationFrame(rafRef.current);

        let tries = 0;
        const maxTries = 10; // ~10 frames ≈ 160ms a 60fps

        const tick = () => {
            rafRef.current = null;
            if (hideHud) return;

            const done = measureAndNotifyPlayArea();
            tries += 1;

            if (!done && tries < maxTries) {
                rafRef.current = requestAnimationFrame(tick);
            }
        };

        rafRef.current = requestAnimationFrame(tick);
    };


    useLayoutEffect(() => {
        if (hideHud) return;
        stableCountRef.current = 0;
        lastMeasuredRef.current = null;
        lastLayoutRef.current = null;
        // medimos en el siguiente frame para evitar medir “a medias”
        scheduleMeasure();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [
        hideHud,
        scoreOpen,
        ui?.phase,
        ui?.round,
        (ui as any)?.awaitingContinue,
    ]);

    useEffect(() => {
        const onResize = () => scheduleMeasure();
        window.addEventListener("resize", onResize);

        // iOS/Android: el viewport cambia con la barra del navegador/teclado
        const vv = (window as any).visualViewport as VisualViewport | undefined;
        vv?.addEventListener?.("resize", onResize);

        return () => {
            window.removeEventListener("resize", onResize);
            vv?.removeEventListener?.("resize", onResize);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Si se oculta HUD, cerramos el popup de puntos
    useLayoutEffect(() => {
        if (hideHud) setScoreOpen(false);
    }, [hideHud]);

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

    const judge = useMemo(
        () => (ui ? props.players.find((p) => p.id === ui.judgeId) ?? null : null),
        [props.players, ui?.judgeId]
    );

    const active = useMemo(
        () => (ui?.activePlayerId ? props.players.find((p) => p.id === ui.activePlayerId) ?? null : null),
        [props.players, ui?.activePlayerId]
    );

    const resolvedWinnerName = useMemo(() => {
        if (!ui) return "—";

        // Solo “resolvemos” con puntos cuando la partida ha terminado
        if (!(ui as any).gameOver) return (ui as any).winnerName ?? "—";

        const pts: Record<string, number> = (ui as any).points ?? {};
        const rows = (props.players ?? []).map((p) => ({ id: p.id, name: p.name, pts: pts[p.id] ?? 0 }));

        if (!rows.length) return "—";

        const maxPts = rows.reduce((m, r) => Math.max(m, r.pts), -Infinity);
        const winners = rows.filter((r) => r.pts === maxPts);

        if (winners.length <= 1) return winners[0]?.name ?? "—";

        // Formato “Empate: A, B, C” -> tu GameOverScreen ya lo pinta en lista vertical
        return `Empate: ${winners.map((w) => w.name).join(", ")}`;
    }, [ui, props.players]);

    // Pregame sin ui
    if (isPregame) {
        return (
            <div
                style={{
                    position: "absolute",
                    inset: 0,
                    pointerEvents: "auto",
                    zIndex: 5,
                }}
            >
                <GameHeader
                    title={props.gameTitle}
                    emoji={props.gameEmoji ?? "🧑‍⚖️"}
                    onBack={props.onQuit}
                    onReset={() => { }}
                    resetDisabled={true}
                />

                {props.pregame ? (
                    <PIPreGamePanel
                        players={props.players}
                        railColor={"#00f5d4"}
                        config={props.pregame.config}
                        setConfig={props.pregame.setConfig}
                        onStart={props.pregame.onStart}
                    />
                ) : null}
            </div>
        );
    }
    // Estado intermedio antes de ui:update
    if (!ui) {
        return (
            <div style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
                <GameHeader
                    title={props.gameTitle}
                    emoji={props.gameEmoji ?? "🧑‍⚖️"}
                    onBack={askQuit}
                    onReset={askReset}
                />
                <div
                    style={hudBandStyle({
                        top: "calc(env(safe-area-inset-top, 0px) + 110px)" as any,
                        display: "grid",
                        placeItems: "center",
                        color: UI.muted,
                        fontWeight: 900,
                        pointerEvents: "none",
                    })}
                >
                    Cargando…
                </div>
            </div>
        );
    }

    const railColor = (ui.phase === "player" ? active?.color : judge?.color) ?? "#00f5d4";
    
    const headerTop = "calc(env(safe-area-inset-top, 0px) + 12px)";
    const headerH = "78px";

    // MiniBar (debajo del header)
    const miniTop = `calc(${headerTop} + ${headerH} + 10px)`;
    const miniH = "44px"; // alto visual aprox de la minibar
    const miniGap = "10px";

    // Rail y Stack se empujan por la minibar
    const railTop = `calc(${miniTop} + ${miniH} + ${miniGap})`;
    const stackTop = `calc(${railTop} + 16px)`;
    const stackMaxH = "clamp(140px, 18vh, 190px)";

    const primary = !isPregame && ui
        ? (
            (ui as any)?.gameOver
                ? { label: "NUEVA PARTIDA", onClick: props.onBackToConfig ?? props.onQuit, disabled: false }
                : ui.phase === "player"
                    ? ui.awaitingContinue
                        ? { label: "CONTINUAR", onClick: props.onContinue, disabled: !ui.canContinue }
                        : ui.handRevealed
                            ? { label: "JUGAR", onClick: props.onPlaySelected, disabled: !ui.canPlay }
                            : { label: "REVELAR", onClick: props.onRevealHand, disabled: !ui.canReveal }
                    : ui.phase === "judge"
                        ? { label: "CONFIRMAR", onClick: props.onConfirm, disabled: !ui.canConfirm }
                        : { label: "SIGUIENTE", onClick: props.onNext, disabled: !ui.canNext }
        )
        : null;

    return (
        <>
            <div style={{ position: "absolute", inset: 0, pointerEvents: "none", zIndex: 5 }}>
                <GameHeader
                    title={props.gameTitle}
                    emoji={props.gameEmoji ?? "🧑‍⚖️"}
                    onBack={askQuit}
                    onReset={askReset}
                    disabled={hideHud}
                />

                {isGameOver ? (
                    <GameOverScreen
                        winnerName={resolvedWinnerName}
                        subtitle={ui.objectiveText ?? "Partida terminada"}
                        accent={railColor}
                        onPlayAgain={() => {
                            props.onReset();
                            props.onBackToConfig?.();
                        }}
                    />
                ) : null}
                {!isPregame && !hideHud && (
                    <>
                        {/* TOP HUD */}
                        <div>
                            {/* MiniBar (Ronda / Juez / Objetivo) */}
                            <div
                                style={hudBandStyle({
                                    top: miniTop as any,
                                    pointerEvents: "none",
                                    zIndex: 20,
                                })}
                            >
                                <MiniStatusBar
                                    round={ui.round}
                                    judge={judge}
                                    objectiveText={(ui as any)?.objectiveText ?? "Partida"}
                                    scoreOpen={scoreOpen}
                                    onToggleScore={() => setScoreOpen((v) => !v)}
                                />
                            </div>

                            {/* Rail */}
                            <div
                                style={hudBandStyle({
                                    top: railTop as any,
                                    height: 6,
                                    borderRadius: 999,
                                    background: `linear-gradient(90deg, ${withAlpha(railColor, "00")}, ${withAlpha(
                                        railColor,
                                        "88"
                                    )}, ${withAlpha(railColor, "00")})`,
                                    opacity: 0.9,
                                    pointerEvents: "none",
                                    boxShadow: `0 10px 30px ${withAlpha(railColor, "22")}`,
                                })}
                            />

                            {/* Stack: Turno + Prompt + Helper */}
                            <div
                                style={hudBandStyle({
                                    top: stackTop as any,
                                    pointerEvents: "auto",
                                    display: "flex",
                                    flexDirection: "column",
                                    alignItems: "center",
                                    gap: "clamp(6px, 1.2vh, 10px)",
                                    zIndex: 10,
                                    maxHeight: stackMaxH,
                                    overflow: "hidden",
                                })}
                            >
                                {/* Turno */}
                                <div style={{ textAlign: "center", pointerEvents: "none" }}>
                                    <div
                                        style={{
                                            fontSize: "clamp(14px, 2.2vh, 18px)",
                                            fontWeight: 1000,
                                            color: UI.muted,
                                            lineHeight: 1.1,
                                        }}
                                    >
                                        {ui.phase === "player" ? (
                                            <>
                                                Turno de{" "}
                                                <span style={{ color: active?.color ?? railColor, fontWeight: 1000 }}>
                                                    {active?.name ?? "—"}
                                                </span>
                                            </>
                                        ) : (
                                            <>
                                                Juez:{" "}
                                                <span style={{ color: judge?.color ?? railColor, fontWeight: 1000 }}>
                                                    {judge?.name ?? "—"}
                                                </span>
                                            </>
                                        )}
                                    </div>
                                </div>

                                {/* Helper */}
                                {ui.helpText ? (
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
                                                lineHeight: 1.0,
                                                maxWidth: "min(560px, 100%)",
                                                overflow: "hidden",
                                                display: "-webkit-box",
                                                WebkitLineClamp: 1,
                                                WebkitBoxOrient: "vertical",
                                                textOverflow: "ellipsis",
                                                backdropFilter: "blur(10px)",
                                            }}
                                            title={ui.helpText}
                                        >
                                            {ui.helpText}
                                        </div>
                                    </div>
                                ) : null}

                                {/* Prompt */}
                                <div style={{ width: "100%", display: "flex", justifyContent: "center" }}>
                                    <div
                                        ref={promptRef}
                                        style={{
                                            width: "100%",
                                            textAlign: "center",
                                            padding: "clamp(10px, 1.6vh, 12px)",
                                            borderRadius: 18,
                                            backgroundImage: [
                                                "radial-gradient(120% 120% at 50% 0%, rgba(255,215,128,0.22) 0%, rgba(10,16,30,0.00) 55%)",
                                                "radial-gradient(120% 140% at 0% 50%, rgba(120,220,255,0.10) 0%, rgba(10,16,30,0.00) 55%)",
                                                "radial-gradient(120% 140% at 100% 50%, rgba(255,120,210,0.08) 0%, rgba(10,16,30,0.00) 55%)",
                                                "linear-gradient(180deg, rgba(18,24,44,0.92), rgba(10,16,30,0.70))",
                                            ].join(","),
                                            border: "1px solid rgba(255,215,128,0.40)",
                                            boxShadow: [
                                                "0 0 0 1px rgba(255,255,255,0.08) inset",
                                                "0 0 0 2px rgba(255,215,128,0.10) inset",
                                                "0 14px 40px rgba(0,0,0,0.35)",
                                                "0 0 18px rgba(255,215,128,0.16)",
                                            ].join(","),
                                            color: UI.text,
                                            fontWeight: 1000,
                                            userSelect: "none",
                                            boxSizing: "border-box",
                                            maxHeight: "clamp(72px, 10vh, 112px)",
                                            overflow: "hidden",
                                        }}
                                    >
                                        <div
                                            style={{
                                                fontSize: "clamp(16px, 2.35vmin, 20px)",
                                                lineHeight: 1.12,
                                                letterSpacing: 0.15,
                                                overflow: "hidden",
                                                display: "-webkit-box",
                                                WebkitLineClamp: 3,
                                                WebkitBoxOrient: "vertical",
                                                textShadow: "0 1px 0 rgba(0,0,0,0.25)",
                                            }}
                                        >
                                            {ui.prompt}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* POPUP SCORE */}
                        {scoreOpen ? (
                            <>
                                {/* click fuera */}
                                <div
                                    onClick={() => setScoreOpen(false)}
                                    style={{
                                        position: "absolute",
                                        inset: 0,
                                        pointerEvents: "auto",
                                        zIndex: 35,
                                        background: "transparent",
                                    }}
                                />

                                {/* Popover */}
                                <div
                                    style={hudBandStyle({
                                        top: `calc(${miniTop} + ${miniH} + 10px)` as any,
                                        pointerEvents: "auto",
                                        zIndex: 40,
                                    })}
                                    onClick={(e) => e.stopPropagation()}
                                >
                                    <div
                                        style={{
                                            position: "relative",
                                            padding: "10px 10px",
                                            borderRadius: 18,
                                            background: UI.panelStrong,
                                            border: `1px solid ${UI.stroke}`,
                                            backdropFilter: "blur(12px)",
                                            boxShadow: "0 10px 30px rgba(0,0,0,0.25)",
                                        }}
                                    >
                                        <div
                                            style={{
                                                position: "absolute",
                                                top: -6,
                                                right: 22,
                                                width: 12,
                                                height: 12,
                                                transform: "rotate(45deg)",
                                                background: UI.panelStrong,
                                                borderLeft: `1px solid ${UI.stroke}`,
                                                borderTop: `1px solid ${UI.stroke}`,
                                            }}
                                        />

                                        <div
                                            style={{
                                                display: "flex",
                                                alignItems: "center",
                                                justifyContent: "space-between",
                                                gap: 10,
                                                padding: "6px 8px 10px",
                                            }}
                                        >
                                            <div style={{ color: UI.muted, fontWeight: 1100, fontSize: 12, letterSpacing: 0.2 }}>
                                                PUNTOS
                                            </div>
                                            <button
                                                onClick={() => setScoreOpen(false)}
                                                style={{
                                                    border: `1px solid ${UI.stroke}`,
                                                    background: "rgba(255,255,255,0.04)",
                                                    color: UI.text,
                                                    borderRadius: 999,
                                                    padding: "6px 10px",
                                                    cursor: "pointer",
                                                    fontWeight: 1000,
                                                    fontSize: 12,
                                                }}
                                            >
                                                Cerrar
                                            </button>
                                        </div>

                                        <ScoreTicker players={props.players} points={ui.points} judgeId={ui.judgeId} />
                                    </div>
                                </div>
                            </>
                        ) : null}

                        {/* BOTTOM (lo que medimos) */}
                        <div
                            ref={bottomHudRef}
                            style={hudBandStyle({
                                bottom: "calc(env(safe-area-inset-bottom, 0px) + clamp(16px, 3vh, 28px))" as any,
                                pointerEvents: "auto",
                            })}
                        >
                            {primary ? (
                                <button
                                    onClick={primary.onClick}
                                    disabled={primary.disabled}
                                    style={{
                                        width: "100%",
                                        padding: 14,
                                        borderRadius: 18,
                                        fontWeight: 1000,
                                        letterSpacing: 0.3,
                                        cursor: primary.disabled ? "default" : "pointer",
                                        opacity: primary.disabled ? 0.6 : 1,
                                        boxShadow: "none",
                                        ...btnPrimary(railColor),
                                    }}
                                >
                                    {primary.label}
                                </button>
                            ) : null}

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
                )}
            </div>

            <ConfirmModal confirm={confirm} onClose={() => setConfirm(null)} />
        </>
    );
}
