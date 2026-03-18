import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import ConfirmModal, { type ConfirmState } from "../../ui/ConfirmModal";
import GameHeader from "../../ui/GameHeader";
import { btnPrimary, hudBandStyle, UI, withAlpha } from "../../ui/theme";

type Player = { id: string; name: string; color: string };

type ImpostorUI = {
    game: "impostor";
    phase:
    | "reveal"
    | "clueRound"
    | "roundDecision"
    | "accusation"
    | "finalGuessCheck"
    | "roundResult"
    | "gameOver";
    step: string;
    round: number;
    prompt: string;
    helpText: string;

    gameOver: boolean;

    alivePlayerIds: string[];
    eliminatedPlayerIds: string[];

    currentRevealPlayerId: string | null;
    currentCluePlayerId: string | null;
    selectedAccusedId: string | null;
    accusationResult?: { accusedId: string; wasImpostor: boolean } | null;

    impostorCount: number;
    showCategory: boolean;
    accusationMode: "suddenDeath" | "progressiveElimination";
    wordText?: string;
    finalGuessTeamMode?: boolean;

    canContinue: boolean;
    canChooseAnotherRound: boolean;
    canChooseAccuse: boolean;
    canConfirmAccusation: boolean;
    canSetGuessResult: boolean;

    winnerIds: string[];
    winnerKind: "impostor" | "group" | null;
    splashActive?: boolean;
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

function ImpostorPregamePanel(props: {
    players: Player[];
    railColor: string;
    config: {
        impostorCount: number;
        showCategory: boolean;
        accusationMode: "suddenDeath" | "progressiveElimination";
    };
    setConfig: (next: any) => void;
    onStart: () => void;
}) {
    const cfg = props.config;
    const maxImpostors = Math.max(1, Math.min(2, props.players.length - 1));

    const setImpostorCount = (impostorCount: number) => {
        props.setConfig((prev: any) => ({
            ...prev,
            impostorCount: Math.max(1, Math.min(maxImpostors, impostorCount)),
        }));
    };

    const setShowCategory = (showCategory: boolean) => {
        props.setConfig((prev: any) => ({ ...prev, showCategory }));
    };

    const setAccusationMode = (accusationMode: "suddenDeath" | "progressiveElimination") => {
        props.setConfig((prev: any) => ({ ...prev, accusationMode }));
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
                            🕵️ Impostores
                        </div>

                        <div
                            style={{
                                padding: 16,
                                display: "grid",
                                gridTemplateColumns: `repeat(${maxImpostors}, minmax(0, 1fr))`,
                                gap: 8,
                            }}
                        >
                            {Array.from({ length: maxImpostors }, (_, i) => i + 1).map((n) => (
                                <SegChip
                                    key={n}
                                    label={String(n)}
                                    active={cfg.impostorCount === n}
                                    onClick={() => setImpostorCount(n)}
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
                            🏷️ Categoría
                        </div>

                        <div
                            style={{
                                padding: 16,
                                display: "grid",
                                gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                                gap: 8,
                            }}
                        >
                            <SegChip
                                label="Mostrar"
                                active={cfg.showCategory}
                                onClick={() => setShowCategory(true)}
                                accent={props.railColor}
                            />
                            <SegChip
                                label="Ocultar"
                                active={!cfg.showCategory}
                                onClick={() => setShowCategory(false)}
                                accent={props.railColor}
                            />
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
                            ⚖️ Modo de acusación
                        </div>

                        <div
                            style={{
                                padding: 16,
                                display: "grid",
                                gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                                gap: 8,
                            }}
                        >
                            <SegChip
                                label="Descarte progresivo"
                                active={cfg.accusationMode === "progressiveElimination"}
                                onClick={() => setAccusationMode("progressiveElimination")}
                                accent={props.railColor}
                            />

                            <SegChip
                                label="Muerte súbita"
                                active={cfg.accusationMode === "suddenDeath"}
                                onClick={() => setAccusationMode("suddenDeath")}
                                accent={props.railColor}
                            />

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
    winnerKind: "impostor" | "group" | null;
    accent: string;
    onPlayAgain: () => void;
}) {
    const title =
        props.winnerKind === "impostor"
            ? props.winnerNames.length > 1
                ? "Ganaron los impostores"
                : `Ganó ${props.winnerNames[0] ?? "el impostor"}`
            : props.winnerKind === "group"
                ? "Ganó el grupo"
                : "Fin de partida";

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
                        color: UI.text,
                        fontWeight: 1200,
                        fontSize: 22,
                    }}
                >
                    {title}
                </div>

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
                        <div style={{ color: UI.muted, fontWeight: 900 }}>Sin ganadores.</div>
                    )}
                </div>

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

export default function ImpostorOverlay(props: {
    gameId: string;
    gameTitle: string;
    gameEmoji?: string;

    ui: any;
    players: Player[];

    onQuit: () => void;
    onReset: () => void;
    onContinue: () => void;
    onChooseRoundDecision: (payload: { decision: "anotherRound" | "accuse" }) => void;
    onConfirmAccusation: () => void;
    onSetGuessResult: (payload: { correct: boolean }) => void;
    onBackToConfig?: () => void;

    pregame?: {
        started: boolean;
        config: {
            impostorCount: number;
            showCategory: boolean;
            accusationMode: "suddenDeath" | "progressiveElimination";
        };
        setConfig: (next: any) => void;
        onStart: () => void;
    };
}) {
    const ui = props.ui as ImpostorUI | null;
    const splashActive = !!ui?.splashActive;
    const isPregame = !!props.pregame && !props.pregame.started;
    const [confirm, setConfirm] = useState<ConfirmState>(null);

    const hideHud = isPregame || !!ui?.gameOver || splashActive;

    const promptRef = useRef<HTMLDivElement | null>(null);
    const bottomHudRef = useRef<HTMLDivElement | null>(null);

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
                window.dispatchEvent(new CustomEvent("impostor:layout", { detail: { top, bottom } }));
                window.dispatchEvent(new CustomEvent("impostor:layout:ready", { detail: { top, bottom } }));
            }

            return true;
        }

        return false;
    };

    const scheduleMeasure = () => {
        if (rafRef.current != null) cancelAnimationFrame(rafRef.current);

        let tries = 0;
        const maxTries = 18;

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
        scheduleMeasure();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [hideHud, ui?.phase, ui?.step, ui?.round, ui?.prompt, ui?.helpText]);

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

    const winnerNames = useMemo(() => {
        if (!ui) return [];
        return props.players.filter((p) => ui.winnerIds.includes(p.id)).map((p) => p.name);
    }, [props.players, ui]);

    const accent = "#00f5d4";
    const modeText = ui?.accusationMode === "progressiveElimination" ? "Descarte progresivo" : "Muerte súbita";

    const visualRound = ui?.phase === "reveal" ? 0 : (ui?.round ?? 1);

    const revealPlayer = ui?.currentRevealPlayerId
        ? props.players.find((p) => p.id === ui.currentRevealPlayerId) ?? null
        : null;

    const cluePlayer = ui?.currentCluePlayerId
        ? props.players.find((p) => p.id === ui.currentCluePlayerId) ?? null
        : null;

    const finalGuessPlayerId =
        ui?.phase === "finalGuessCheck"
            ? (ui.accusationResult?.accusedId ?? null)
            : (ui?.selectedAccusedId ?? null);

    const accusedPlayer = finalGuessPlayerId
        ? props.players.find((p) => p.id === finalGuessPlayerId) ?? null
        : null;

    const showFinalGuessWordOverlay =
        ui?.phase === "finalGuessCheck" &&
        ui?.step === "groupDecision" &&
        !!ui.wordText;

    const railColor =
        ui?.phase === "reveal"
            ? (revealPlayer?.color ?? accent)
            : ui?.phase === "clueRound"
                ? (cluePlayer?.color ?? accent)
                : ui?.phase === "finalGuessCheck" && ui?.step === "guessTurn"
                    ? (ui.finalGuessTeamMode ? accent : (accusedPlayer?.color ?? accent))
                    : accent;

    if (isPregame) {
        return (
            <div style={{ position: "absolute", inset: 0, zIndex: 5 }}>
                <GameHeader
                    title={props.gameTitle}
                    emoji={props.gameEmoji ?? "🕵️"}
                    onBack={props.onQuit}
                    onReset={() => { }}
                    resetDisabled={true}
                />

                <ImpostorPregamePanel
                    players={props.players}
                    railColor={accent}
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
                    emoji={props.gameEmoji ?? "🕵️"}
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

    return (
        <>
            <style>{`
                @keyframes impostorWordReveal {
                    from {
                        opacity: 0;
                        transform: translateY(8px);
                    }
                    to {
                        opacity: 1;
                        transform: translateY(0);
                    }
                }
            `}</style>

            <div style={{ position: "absolute", inset: 0, pointerEvents: "none", zIndex: 5 }}>
                <GameHeader
                    title={props.gameTitle}
                    emoji={props.gameEmoji ?? "🕵️"}
                    onBack={askQuit}
                    onReset={askReset}
                    disabled={ui.gameOver}
                />

                {ui.gameOver ? (
                    <GameOverScreen
                        winnerNames={winnerNames}
                        winnerKind={ui.winnerKind}
                        accent={accent}
                        onPlayAgain={() => (props.onBackToConfig ?? props.onReset)()}
                    />
                ) : null}

                {!ui.gameOver && !ui.splashActive ? (
                    <>
                        <div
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
                                        {visualRound}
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
                                        }}
                                    >
                                        {modeText}
                                    </span>
                                </div>
                            </div>

                            <div
                                style={{
                                    width: "100%",
                                    height: 6,
                                    borderRadius: 999,
                                    background: `linear-gradient(90deg, ${withAlpha(railColor, "00")}, ${withAlpha(
                                        railColor,
                                        "88"
                                    )}, ${withAlpha(railColor, "00")})`,
                                    opacity: 0.9,
                                    pointerEvents: "none",
                                    boxShadow: `0 10px 30px ${withAlpha(railColor, "22")}`,
                                }}
                            />

                            <div style={{ textAlign: "center", pointerEvents: "none" }}>
                                <div
                                    ref={promptRef}
                                    style={{
                                        fontSize: "clamp(14px, 2.2vh, 18px)",
                                        fontWeight: 1000,
                                        color: UI.muted,
                                        lineHeight: 1.1,
                                    }}
                                >
                                    {ui.phase === "reveal" ? (
                                        <>
                                            Turno de{" "}
                                            <span style={{ color: revealPlayer?.color ?? railColor, fontWeight: 1000 }}>
                                                {revealPlayer?.name ?? "—"}
                                            </span>
                                        </>
                                    ) : ui.phase === "clueRound" ? (
                                        <>
                                            Turno de{" "}
                                            <span style={{ color: cluePlayer?.color ?? railColor, fontWeight: 1000 }}>
                                                {cluePlayer?.name ?? "—"}
                                            </span>
                                        </>
                                    ) : ui.phase === "accusation" ? (
                                        "Acusación"
                                    ) : ui.phase === "roundDecision" ? (
                                        "Decisión del grupo"
                                    ) : ui.phase === "finalGuessCheck" ? (
                                        ui.step === "guessTurn"
                                            ? (
                                                ui.finalGuessTeamMode ? (
                                                    "Turno de los impostores"
                                                ) : (
                                                    <>
                                                        Turno de{" "}
                                                        <span style={{ color: accusedPlayer?.color ?? railColor, fontWeight: 1000 }}>
                                                            {accusedPlayer?.name ?? "—"}
                                                        </span>
                                                    </>
                                                )
                                            )
                                            : (
                                                ui.finalGuessTeamMode
                                                    ? "Decisión del grupo"
                                                    : "Decisión del grupo"
                                            )
                                    ) : ui.phase === "roundResult" ? (
                                        ui.helpText?.includes("inocente")
                                            ? "Acusación fallida"
                                            : "Impostor descubierto"
                                    ) : (
                                        "Fin de partida"
                                    )}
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
                                        padding: "6px 10px",
                                        borderRadius: 16,
                                        background: "rgba(10,16,30,0.50)",
                                        border: `1px solid ${UI.stroke}`,
                                        color: UI.dim,
                                        fontWeight: 900,
                                        fontSize: 12,
                                        lineHeight: 1.2,
                                        maxWidth: "min(560px, 100%)",
                                        backdropFilter: "blur(10px)",
                                        textAlign: "center",
                                        whiteSpace: "normal",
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
                            {ui.phase === "roundDecision" ? (
                                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                                    <button
                                        onClick={() => props.onChooseRoundDecision({ decision: "anotherRound" })}
                                        disabled={!ui.canChooseAnotherRound}
                                        style={{
                                            width: "100%",
                                            padding: 14,
                                            borderRadius: 18,
                                            fontWeight: 1000,
                                            cursor: ui.canChooseAnotherRound ? "pointer" : "default",
                                            opacity: ui.canChooseAnotherRound ? 1 : 0.6,
                                            border: `1px solid ${UI.stroke}`,
                                            background: "rgba(255,255,255,0.06)",
                                            color: UI.text,
                                        }}
                                    >
                                        OTRA RONDA
                                    </button>

                                    <button
                                        onClick={props.onConfirmAccusation}
                                        disabled={!ui.selectedAccusedId}
                                        style={{
                                            width: "100%",
                                            padding: 14,
                                            borderRadius: 18,
                                            fontWeight: 1000,
                                            cursor: ui.selectedAccusedId ? "pointer" : "default",
                                            opacity: ui.selectedAccusedId ? 1 : 0.6,
                                            boxShadow: "none",
                                            ...btnPrimary(accent),
                                        }}
                                    >
                                        ACUSAR
                                    </button>
                                </div>
                            ) : ui.phase === "finalGuessCheck" ? (
                                ui.step === "guessTurn" ? (
                                    <button
                                        onClick={props.onContinue}
                                        style={{
                                            width: "100%",
                                            padding: 14,
                                            borderRadius: 18,
                                            fontWeight: 1000,
                                            letterSpacing: 0.3,
                                            cursor: "pointer",
                                            boxShadow: "none",
                                            ...btnPrimary(railColor),
                                        }}
                                    >
                                        SIGUIENTE
                                    </button>
                                ) : (
                                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                                        <button
                                            onClick={() => props.onSetGuessResult({ correct: false })}
                                            disabled={!ui.canSetGuessResult}
                                            style={{
                                                width: "100%",
                                                padding: 14,
                                                borderRadius: 18,
                                                fontWeight: 1000,
                                                cursor: ui.canSetGuessResult ? "pointer" : "default",
                                                opacity: ui.canSetGuessResult ? 1 : 0.6,
                                                border: `1px solid ${UI.stroke}`,
                                                background: "rgba(255,255,255,0.06)",
                                                color: UI.text,
                                            }}
                                        >
                                            FALLÓ
                                        </button>

                                        <button
                                            onClick={() => props.onSetGuessResult({ correct: true })}
                                            disabled={!ui.canSetGuessResult}
                                            style={{
                                                width: "100%",
                                                padding: 14,
                                                borderRadius: 18,
                                                fontWeight: 1000,
                                                cursor: ui.canSetGuessResult ? "pointer" : "default",
                                                opacity: ui.canSetGuessResult ? 1 : 0.6,
                                                boxShadow: "none",
                                                ...btnPrimary(accent),
                                            }}
                                        >
                                            LA ACERTÓ
                                        </button>
                                    </div>
                                )
                            ) : ui.phase === "accusation" ? (
                                <button
                                    onClick={props.onConfirmAccusation}
                                    disabled={!ui.canConfirmAccusation}
                                    style={{
                                        width: "100%",
                                        padding: 14,
                                        borderRadius: 18,
                                        fontWeight: 1000,
                                        letterSpacing: 0.3,
                                        cursor: ui.canConfirmAccusation ? "pointer" : "default",
                                        opacity: ui.canConfirmAccusation ? 1 : 0.6,
                                        boxShadow: "none",
                                        ...btnPrimary(accent),
                                    }}
                                >
                                    CONFIRMAR ACUSACIÓN
                                </button>
                            ) : (
                                <button
                                    onClick={props.onContinue}
                                    disabled={
                                        ui.phase === "reveal"
                                            ? ui.step !== "showRole"
                                            : !ui.canContinue
                                    }
                                    style={{
                                        width: "100%",
                                        padding: 14,
                                        borderRadius: 18,
                                        fontWeight: 1000,
                                        letterSpacing: 0.3,
                                        cursor:
                                            ui.phase === "reveal"
                                                ? ui.step === "showRole"
                                                    ? "pointer"
                                                    : "default"
                                                : ui.canContinue
                                                    ? "pointer"
                                                    : "default",
                                        opacity:
                                            ui.phase === "reveal"
                                                ? ui.step === "showRole"
                                                    ? 1
                                                    : 0.6
                                                : ui.canContinue
                                                    ? 1
                                                    : 0.6,
                                        boxShadow: "none",
                                        ...btnPrimary(railColor),
                                    }}
                                >
                                    {ui.phase === "reveal" ? "SIGUIENTE" : "CONTINUAR"}
                                </button>
                            )}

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
            {!ui.gameOver && !ui.splashActive && showFinalGuessWordOverlay ? (
                <div
                    style={{
                        position: "absolute",
                        inset: 0,
                        zIndex: 6,
                        pointerEvents: "none",
                    }}
                >
                    <div
                        style={{
                            position: "absolute",
                            left: 0,
                            right: 0,
                            top: "calc(env(safe-area-inset-top, 0px) + 98px)",
                            bottom: "calc(env(safe-area-inset-bottom, 0px) + 112px)",
                            background: "rgba(6,10,18,0.28)",
                            backdropFilter: "blur(2px)",
                        }}
                    />

                    <div
                        style={{
                            position: "absolute",
                            left: "50%",
                            top: "50%",
                            transform: "translate(-50%, -50%)",
                            width: "min(460px, calc(100% - 40px))",
                            pointerEvents: "none",
                        }}
                    >
                        <div
                            style={{
                                borderRadius: 24,
                                border: `1px solid ${withAlpha(accent, "55")}`,
                                background: "rgba(10,16,30,0.82)",
                                boxShadow: "0 22px 60px rgba(0,0,0,0.38)",
                                backdropFilter: "blur(12px)",
                                padding: "16px 18px 18px",
                                textAlign: "center",
                                animation: "impostorWordReveal 180ms ease-out",
                            }}
                        >
                            <div
                                style={{
                                    fontSize: 12,
                                    fontWeight: 1000,
                                    letterSpacing: 0.9,
                                    color: UI.muted,
                                    marginBottom: 8,
                                }}
                            >
                                PALABRA
                            </div>

                            <div
                                style={{
                                    color: UI.text,
                                    fontWeight: 1100,
                                    fontSize: "clamp(24px, 4vh, 34px)",
                                    lineHeight: 1.08,
                                    wordBreak: "break-word",
                                }}
                            >
                                “{ui.wordText}”
                            </div>
                        </div>
                    </div>
                </div>
            ) : null}

            <ConfirmModal confirm={confirm} onClose={() => setConfirm(null)} />
        </>
    );
}