//democracia/ui.tsx
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import ConfirmModal, { type ConfirmState } from "../../ui/ConfirmModal";
import GameHeader from "../../ui/GameHeader";
import { btnPrimary, hudBandStyle, UI, withAlpha } from "../../ui/theme";

type Player = { id: string; name: string; color: string };

type DemocracyUI = {
    game: "democracia";
    phase: "vote" | "reveal";
    round: number;

    currentPlayerId: string | null;
    voteMode: "secret" | "public";
    allowBlankVote: boolean;

    helpText: string;
    splashActive?: boolean;

    table: Array<{
        id: string;
        text: string;
        percent: number;
        requiredVotes: number;
        voterIds: string[];
        voterCount: number;
        status: "pending" | "active" | "canceled";
    }>;

    selectedCardId?: string | null;
    selectedBlank?: boolean;

    canConfirmVote: boolean;
    canNextRound: boolean;
};

function MiniStatusBar(props: {
    round: number;
    voteMode: "secret" | "public";
    allowBlankVote: boolean;
}) {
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
                <span>RONDA</span>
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
                    {props.voteMode === "public" ? "Público" : "Secreto"}
                </span>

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
                    Blanco: {props.allowBlankVote ? "Sí" : "No"}
                </span>
            </div>
        </div>
    );
}

function VoteBlankChip(props: {
    active: boolean;
    onClick: () => void;
    accent: string;
}) {
    return (
        <button
            onClick={props.onClick}
            style={{
                width: "100%",
                padding: "12px 14px",
                borderRadius: 16,
                border: `1px solid ${props.active ? withAlpha(props.accent, "77") : UI.stroke}`,
                background: props.active ? withAlpha(props.accent, "16") : "rgba(255,255,255,0.04)",
                color: UI.text,
                fontWeight: 1000,
                cursor: "pointer",
            }}
        >
            VOTO EN BLANCO
        </button>
    );
}


export default function DemocraciaOverlay(props: {
    gameId: string;
    gameTitle: string;
    gameEmoji?: string;

    ui: any;
    players: Player[];

    onQuit: () => void;
    onReset: () => void;
    onSelectBlank: () => void;
    onConfirmVote: () => void;
    onNextRound: () => void;
    onBackToConfig?: () => void;

    pregame?: {
        started: boolean;
        config: {
            voteMode: "secret" | "public";
            allowBlankVote: boolean;
        };
        setConfig: (next: any) => void;
        onStart: () => void;
    };
}) {
    const ui = props.ui as DemocracyUI | null;
    const isPregame = !!props.pregame && !props.pregame.started;
    const [confirm, setConfirm] = useState<ConfirmState>(null);

    const hideHud = isPregame || !!ui?.splashActive;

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
                window.dispatchEvent(new CustomEvent("democracia:layout", { detail: { top, bottom } }));
                window.dispatchEvent(new CustomEvent("democracia:layout:ready", { detail: { top, bottom } }));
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
    }, [hideHud, ui?.phase, ui?.round, ui?.helpText]);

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
    props.onReset();
    props.onBackToConfig?.();
},
        });

    const current = useMemo(
        () => (ui?.currentPlayerId ? props.players.find((p) => p.id === ui.currentPlayerId) ?? null : null),
        [props.players, ui?.currentPlayerId]
    );

    const railColor = ui?.phase === "reveal"
        ? "#00f5d4"
        : current?.color ?? "#00f5d4";

    if (isPregame) {
        const cfg = props.pregame!.config;
        return (
            <div style={{ position: "absolute", inset: 0, zIndex: 5 }}>
                <GameHeader
                    title={props.gameTitle}
                    emoji={props.gameEmoji ?? "🗳️"}
                    onBack={props.onQuit}
                    onReset={() => { }}
                    resetDisabled={true}
                />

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
                                    🗳️ Modo de voto
                                </div>

                                <div
                                    style={{
                                        padding: 16,
                                        display: "grid",
                                        gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                                        gap: 8,
                                    }}
                                >
                                    <button
                                        onClick={() =>
                                            props.pregame!.setConfig((prev: any) => ({ ...prev, voteMode: "secret" }))
                                        }
                                        style={{
                                            width: "100%",
                                            padding: "12px 14px",
                                            borderRadius: 16,
                                            border: `1px solid ${cfg.voteMode === "secret" ? withAlpha("#00f5d4", "77") : UI.stroke}`,
                                            background: cfg.voteMode === "secret" ? withAlpha("#00f5d4", "16") : "rgba(255,255,255,0.04)",
                                            color: UI.text,
                                            fontWeight: 1000,
                                            cursor: "pointer",
                                        }}
                                    >
                                        Secreto
                                    </button>

                                    <button
                                        onClick={() =>
                                            props.pregame!.setConfig((prev: any) => ({ ...prev, voteMode: "public" }))
                                        }
                                        style={{
                                            width: "100%",
                                            padding: "12px 14px",
                                            borderRadius: 16,
                                            border: `1px solid ${cfg.voteMode === "public" ? withAlpha("#00f5d4", "77") : UI.stroke}`,
                                            background: cfg.voteMode === "public" ? withAlpha("#00f5d4", "16") : "rgba(255,255,255,0.04)",
                                            color: UI.text,
                                            fontWeight: 1000,
                                            cursor: "pointer",
                                        }}
                                    >
                                        Público
                                    </button>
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
                                    ⭕ Voto en blanco
                                </div>

                                <div
                                    style={{
                                        padding: 16,
                                        display: "grid",
                                        gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                                        gap: 8,
                                    }}
                                >
                                    <button
                                        onClick={() =>
                                            props.pregame!.setConfig((prev: any) => ({ ...prev, allowBlankVote: true }))
                                        }
                                        style={{
                                            width: "100%",
                                            padding: "12px 14px",
                                            borderRadius: 16,
                                            border: `1px solid ${cfg.allowBlankVote ? withAlpha("#00f5d4", "77") : UI.stroke}`,
                                            background: cfg.allowBlankVote ? withAlpha("#00f5d4", "16") : "rgba(255,255,255,0.04)",
                                            color: UI.text,
                                            fontWeight: 1000,
                                            cursor: "pointer",
                                        }}
                                    >
                                        Sí
                                    </button>

                                    <button
                                        onClick={() =>
                                            props.pregame!.setConfig((prev: any) => ({ ...prev, allowBlankVote: false }))
                                        }
                                        style={{
                                            width: "100%",
                                            padding: "12px 14px",
                                            borderRadius: 16,
                                            border: `1px solid ${!cfg.allowBlankVote ? withAlpha("#00f5d4", "77") : UI.stroke}`,
                                            background: !cfg.allowBlankVote ? withAlpha("#00f5d4", "16") : "rgba(255,255,255,0.04)",
                                            color: UI.text,
                                            fontWeight: 1000,
                                            cursor: "pointer",
                                        }}
                                    >
                                        No
                                    </button>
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
                            onClick={props.pregame!.onStart}
                            style={{
                                width: "100%",
                                padding: 14,
                                borderRadius: 18,
                                fontWeight: 1000,
                                letterSpacing: 0.3,
                                cursor: "pointer",
                                boxShadow: "none",
                                ...btnPrimary("#00f5d4"),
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
            </div>
        );
    }

    if (!ui) {
        return (
            <div style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
                <GameHeader
                    title={props.gameTitle}
                    emoji={props.gameEmoji ?? "🗳️"}
                    onBack={askQuit}
                    onReset={askReset}
                />
            </div>
        );
    }

    const headerTop = "calc(env(safe-area-inset-top, 0px) + 12px)";
    const headerH = "78px";
    const miniTop = `calc(${headerTop} + ${headerH} + 10px)`;
    const miniH = "44px";
    const miniGap = "10px";
    const railTop = `calc(${miniTop} + ${miniH} + ${miniGap})`;
    const stackTop = `calc(${railTop} + 16px)`;

    return (
        <>
            <div style={{ position: "absolute", inset: 0, pointerEvents: "none", zIndex: 5 }}>
                <GameHeader
                    title={props.gameTitle}
                    emoji={props.gameEmoji ?? "🗳️"}
                    onBack={askQuit}
                    onReset={askReset}
                    disabled={hideHud}
                />

                {!hideHud ? (
                    <>
                        <div
                            style={hudBandStyle({
                                top: miniTop as any,
                                pointerEvents: "none",
                                zIndex: 20,
                            })}
                        >
                            <MiniStatusBar
                                round={ui.round}
                                voteMode={ui.voteMode}
                                allowBlankVote={ui.allowBlankVote}
                            />
                        </div>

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

                        <div
                            style={hudBandStyle({
                                top: stackTop as any,
                                pointerEvents: "auto",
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
                                    {ui.phase === "vote" ? (
                                        <>
                                            Turno de{" "}
                                            <span style={{ color: current?.color ?? railColor, fontWeight: 1000 }}>
                                                {current?.name ?? "—"}
                                            </span>
                                        </>
                                    ) : (
                                        "Reveal final"
                                    )}
                                </div>
                            </div>

                            <div style={{ width: "100%", display: "grid", placeItems: "center", pointerEvents: "none" }}>
                                <div
                                    style={{
                                        padding: "6px 10px",
                                        borderRadius: 999,
                                        background: "rgba(10,16,30,0.50)",
                                        border: `1px solid ${UI.stroke}`,
                                        color: UI.dim,
                                        fontWeight: 900,
                                        fontSize: "clamp(10px, 1.45vh, 12px)",
                                        lineHeight: 1.2,
                                        maxWidth: "min(560px, 100%)",
                                        overflow: "hidden",
                                        display: "block",
                                        textOverflow: "ellipsis",
                                        backdropFilter: "blur(10px)",
                                        textAlign: "center",
                                        whiteSpace: "normal",
                                    }}
                                    title={ui.helpText}
                                >
                                    {ui.helpText}
                                </div>
                            </div>

                            <div ref={promptRef} style={{ width: "100%" }} />
                        </div>

                        <div
                            ref={bottomHudRef}
                            style={hudBandStyle({
                                bottom: "calc(env(safe-area-inset-bottom, 0px) + clamp(16px, 3vh, 28px))" as any,
                                pointerEvents: "auto",
                                display: "grid",
                                gap: 10,
                            })}
                        >
                            {ui.phase === "vote" && ui.allowBlankVote ? (
                                <VoteBlankChip
                                    active={!!ui.selectedBlank}
                                    onClick={props.onSelectBlank}
                                    accent={railColor}
                                />
                            ) : null}

                            <button
                                onClick={ui.phase === "vote" ? props.onConfirmVote : props.onNextRound}
                                disabled={ui.phase === "vote" ? !ui.canConfirmVote : !ui.canNextRound}
                                style={{
                                    width: "100%",
                                    padding: 14,
                                    borderRadius: 18,
                                    fontWeight: 1000,
                                    letterSpacing: 0.3,
                                    cursor:
                                        ui.phase === "vote"
                                            ? ui.canConfirmVote ? "pointer" : "default"
                                            : ui.canNextRound ? "pointer" : "default",
                                    opacity:
                                        ui.phase === "vote"
                                            ? ui.canConfirmVote ? 1 : 0.6
                                            : ui.canNextRound ? 1 : 0.6,
                                    boxShadow: "none",
                                    ...btnPrimary(railColor),
                                }}
                            >
                                {ui.phase === "vote" ? "CONFIRMAR VOTO" : "SIGUIENTE RONDA"}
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