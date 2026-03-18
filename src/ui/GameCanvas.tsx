//GameCanvas.tsx
import { useEffect, useRef, useState } from "react";
import { createPhaserGame } from "../phaserRunner";
import { fullscreenFrameStyle, gameHostStyle, UI, layout, withAlpha } from "./theme";

// AJUSTA ESTE IMPORT A TU PATH REAL:
import CardsSimpleOverlay from "../games/cardsSimple/ui";
import Caballero3Overlay from "../games/caballero3/ui";
import PoliticamenteIncorrectoOverlay from "../games/politicamenteIncorrecto/ui";
import YoNuncaOverlay from "../games/yoNunca/ui";
import ImpostorOverlay from "../games/impostor/ui";
import DemocraciaOverlay from "../games/democracia/ui";


type Player = { id: string; name: string; color: string };
type PlayerForPhaser = { id: string; name: string; color?: string };


export default function GameCanvas(props: {
  gameId: string;
  gameTitle: string;
  gameEmoji?: string;
  players: Player[];
  seed: string;
  onQuit: () => void;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const eventsRef = useRef<any>(null);
  const [ui, setUi] = useState<any>(null);
  const gameRef = useRef<any>(null);
  const [allowMount, setAllowMount] = useState(false);
  const [mountTick, setMountTick] = useState(0);
  const [impostorRunNonce, setImpostorRunNonce] = useState(0);
  const [isLandscape, setIsLandscape] = useState(() => {
    if (typeof window === "undefined") return false;

    const mqPortrait = window.matchMedia?.("(orientation: portrait)");
    const type = (window.screen as any)?.orientation?.type as string | undefined;

    const byScreen = !!type && type.startsWith("landscape");
    const byMq = mqPortrait ? !mqPortrait.matches : false;
    const bySize = window.innerWidth > window.innerHeight + 40;

    return byScreen || byMq || bySize;
  });

  // ✅ PI pregame gate
  const isPI = props.gameId === "politicamenteIncorrecto";
  const [piStarted, setPiStarted] = useState<boolean>(() => !isPI);

  type PIConfig = {
    win: { kind: "points" | "rounds"; target: number };
    judge: { kind: "random" | "manual"; judgeId: string | null };
    content: { packIds: string[] };
  };

  const defaultPiConfig = (): PIConfig => ({
    win: { kind: "points", target: 5 },
    judge: { kind: "random", judgeId: null },
    content: { packIds: ["bronze"] },
  });

  const [piConfig, setPiConfig] = useState<PIConfig>(defaultPiConfig);

  const isDemocracia = props.gameId === "democracia";
  const [democraciaStarted, setDemocraciaStarted] = useState<boolean>(() => !isDemocracia);

  type DemocraciaConfig = {
    voteMode: "secret" | "public";
    allowBlankVote: boolean;
  };

  const defaultDemocraciaConfig = (): DemocraciaConfig => ({
    voteMode: "secret",
    allowBlankVote: false,
  });

  const [democraciaConfig, setDemocraciaConfig] = useState<DemocraciaConfig>(defaultDemocraciaConfig);
  const isYN = props.gameId === "yoNunca";
  const [ynStarted, setYnStarted] = useState<boolean>(() => !isYN);

  type YNConfig = {
    startLives: 3 | 5 | 7 | 10;
    endGame: { kind: "lastAlive" } | { kind: "firstDown" } | { kind: "rounds"; target: number };
  };

  const defaultYnConfig = (): YNConfig => ({
    startLives: 5,
    endGame: { kind: "lastAlive" },
  });

  const [ynConfig, setYnConfig] = useState<YNConfig>(defaultYnConfig);

  const isImpostor = props.gameId === "impostor";
  const [impostorStarted, setImpostorStarted] = useState<boolean>(() => !isImpostor);

  type ImpostorConfig = {
    impostorCount: number;
    showCategory: boolean;
    accusationMode: "suddenDeath" | "progressiveElimination";
  };

  const defaultImpostorConfig = (): ImpostorConfig => ({
    impostorCount: 1,
    showCategory: true,
    accusationMode: "progressiveElimination",
  });

  const [impostorConfig, setImpostorConfig] = useState<ImpostorConfig>(defaultImpostorConfig);
  const effectiveSeed =
    props.gameId === "impostor"
      ? `${props.seed}|imp:${impostorRunNonce}`
      : props.seed;
  useEffect(() => {
    const mqPortrait =
      typeof window !== "undefined" ? window.matchMedia?.("(orientation: portrait)") : null;

    const compute = () => {
      // 1) Android moderno: screen.orientation.type
      const type = (window.screen as any)?.orientation?.type as string | undefined;
      const byScreen = !!type && type.startsWith("landscape");

      // 2) MediaQuery (a veces portrait es más fiable que landscape)
      const byMq = mqPortrait ? !mqPortrait.matches : false;

      // 3) Fallback por tamaño (margen por barras UI)
      const bySize = typeof window !== "undefined" ? window.innerWidth > window.innerHeight + 40 : false;

      const nextLandscape = byScreen || byMq || bySize;
      setIsLandscape(nextLandscape);
    };

    const computeSoon = () => {
      compute();
      // algunos Android aplican el nuevo viewport “un pelín después”
      setTimeout(compute, 60);
      requestAnimationFrame(compute);
    };

    computeSoon();

    window.addEventListener("resize", computeSoon);
    window.addEventListener("orientationchange", computeSoon);

    if (mqPortrait) {
      if (mqPortrait.addEventListener) mqPortrait.addEventListener("change", computeSoon);
      else (mqPortrait as any).addListener?.(computeSoon);
    }

    const scrOri = (window.screen as any)?.orientation;
    if (scrOri?.addEventListener) scrOri.addEventListener("change", computeSoon);

    return () => {
      window.removeEventListener("resize", computeSoon);
      window.removeEventListener("orientationchange", computeSoon);

      if (mqPortrait) {
        if (mqPortrait.removeEventListener) mqPortrait.removeEventListener("change", computeSoon);
        else (mqPortrait as any).removeListener?.(computeSoon);
      }

      if (scrOri?.removeEventListener) scrOri.removeEventListener("change", computeSoon);
    };
  }, []);



  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    // ✅ NO montar Phaser para PI hasta que se pulse EMPEZAR
    if (props.gameId === "politicamenteIncorrecto" && !piStarted) {
      return;
    }
    if (props.gameId === "democracia" && !democraciaStarted) {
      return;
    }
    if (props.gameId === "yoNunca" && !ynStarted) {
      return;
    }
    if (props.gameId === "impostor" && !impostorStarted) {
      return;
    }


    // ✅ Si aún no estamos autorizados a montar (ej. arranque en landscape), no montamos
    if (!allowMount && !gameRef.current) {
      return;
    }

    // ✅ Si ya hay game montado, no recreamos
    if (gameRef.current) {
      return;
    }


    const playersForPhaser: PlayerForPhaser[] = props.players.map(({ id, name, color }) => ({ id, name, color }));


    const game = createPhaserGame({
      parent: host,
      gameId: props.gameId,
      players: playersForPhaser,
      seed: effectiveSeed,
      settings:
        props.gameId === "politicamenteIncorrecto"
          ? piConfig
          : props.gameId === "democracia"
            ? democraciaConfig
            : props.gameId === "yoNunca"
              ? ynConfig
              : props.gameId === "impostor"
                ? impostorConfig
                : undefined,
      onQuit: props.onQuit,
      onEvents: (events) => {

        eventsRef.current = events;

        const onUi = (nextUi: any) => {
          setUi(nextUi);
        };
        events.on("ui:update", onUi);
      },
    });
    gameRef.current = game;
    const canvas = host.querySelector("canvas") as HTMLCanvasElement | null;
    if (canvas) {
      canvas.style.width = "100%";
      canvas.style.height = "100%";
      canvas.style.display = "block";
      canvas.style.imageRendering = "auto";
    }

    const resize = () => {
      game.scale.resize(host.clientWidth, host.clientHeight);
    };

    const ro = new ResizeObserver(resize);
    ro.observe(host);
    resize();

    return () => {
      ro.disconnect();

      if (eventsRef.current) {
        eventsRef.current.removeAllListeners?.("ui:update");
      }

      game.destroy(true);
      gameRef.current = null;
      eventsRef.current = null;
      setUi(null);
    };
  }, [
    props.gameId,
    props.players,
    effectiveSeed,
    props.onQuit,
    piStarted,
    piConfig,
    democraciaStarted,
    democraciaConfig,
    ynStarted,
    ynConfig,
    impostorStarted,
    impostorConfig,
    mountTick,
  ]);

  useEffect(() => {
  if (!allowMount) return;
  if (gameRef.current) return;
  if (props.gameId === "politicamenteIncorrecto" && !piStarted) return;
  if (props.gameId === "democracia" && !democraciaStarted) return;
  if (props.gameId === "yoNunca" && !ynStarted) return;
  if (props.gameId === "impostor" && !impostorStarted) return;

  setMountTick((n) => n + 1);
}, [allowMount, props.gameId, piStarted, democraciaStarted, ynStarted, impostorStarted]);
  useEffect(() => {
    const game = gameRef.current as any;
    if (!game) return;

    try {
      if (game.input) game.input.enabled = !isLandscape;
    } catch { }

    try {
      if (isLandscape) {
        // ✅ pausa global: preferimos dormir el loop; si no existe, pausamos escenas
        if (game.loop?.sleep) {
          game.loop.sleep();
        } else {
          game.scene?.getScenes?.(true)?.forEach((scene: any) => {
            scene.scene?.pause?.();
          });
        }
      } else {
        // ✅ reanudar
        if (game.loop?.wake) {
          game.loop.wake();
        } else {
          game.scene?.getScenes?.(false)?.forEach((scene: any) => {
            scene.scene?.resume?.();
          });
          game.scene?.getScenes?.(true)?.forEach((scene: any) => {
            scene.scene?.resume?.();
          });
        }
      }
    } catch { }
  }, [isLandscape]);


  const emit = (name: string, payload?: any) => eventsRef.current?.emit(name, payload);

  const clearYoNuncaAndBackToConfig = () => {
    try {
      localStorage.removeItem(`bizjaiak:yoNunca:${props.seed}:state`);
    } catch { }

    backToConfig();
  };
  const clearImpostorAndBackToConfig = () => {
    try {
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const key = localStorage.key(i);
        if (key && key.startsWith("bizjaiak:impostor:") && key.endsWith(":state")) {
          localStorage.removeItem(key);
        }
      }
    } catch { }

    setImpostorConfig(defaultImpostorConfig());
    backToConfig();
  };

const backToConfig = () => {
  setUi(null);

  if (props.gameId === "politicamenteIncorrecto") {
    setPiStarted(false);
  }

  if (props.gameId === "democracia") {
    setDemocraciaConfig(defaultDemocraciaConfig());
    setDemocraciaStarted(false);
  }

  if (props.gameId === "yoNunca") {
    setYnConfig(defaultYnConfig());
    setYnStarted(false);
  }

  if (props.gameId === "impostor") {
    setImpostorConfig(defaultImpostorConfig());
    setImpostorStarted(false);
  }
};

useEffect(() => {
  if (props.gameId === "politicamenteIncorrecto" && !piStarted) {
    setAllowMount(false);
    return;
  }

  if (props.gameId === "democracia" && !democraciaStarted) {
    setAllowMount(false);
    return;
  }

  if (props.gameId === "yoNunca" && !ynStarted) {
    setAllowMount(false);
    return;
  }

  if (props.gameId === "impostor" && !impostorStarted) {
    setAllowMount(false);
    return;
  }

  if (!isLandscape) {
    setAllowMount(true);
  } else {
    setAllowMount(false);
  }
}, [props.gameId, effectiveSeed, piStarted, democraciaStarted, ynStarted, impostorStarted, isLandscape]);
  useEffect(() => {
    if (isLandscape) return;

    const host = hostRef.current;
    const game = gameRef.current as any;
    if (!host || !game?.scale) return;

    const bump = () => {
      try {
        game.scale.resize(host.clientWidth, host.clientHeight);
      } catch { }
    };

    requestAnimationFrame(bump);
    setTimeout(bump, 80);
    setTimeout(bump, 180);
  }, [isLandscape]);
  return (
    <div
      style={fullscreenFrameStyle({
        // ✅ fondo propio del juego (lo dejamos)
        background: "linear-gradient(180deg, #071427 0%, #0b1220 45%, #070b12 100%)",

        display: "flex",
        justifyContent: "center",
        alignItems: "stretch",
      })}
    >
      <div
        ref={hostRef}
        style={gameHostStyle(
          {
            boxShadow: "none",
            border: "none",
            pointerEvents: isLandscape ? "none" : "auto",
            filter: isLandscape ? "blur(6px) saturate(1.1)" : "none",
            transform: isLandscape ? "scale(1.01)" : "none",
          },
          { fullBleed: true }
        )}
      >

        {props.gameId === "caballero3" ? (
          <Caballero3Overlay
            gameId={props.gameId}
            gameTitle={props.gameTitle}
            gameEmoji={props.gameEmoji ?? "⚔️"}
            ui={ui}
            players={props.players}
            onQuit={props.onQuit}
            onReset={() => emit("caballero3:reset")}
            onRoll={() => emit("caballero3:roll")}
            onContinue={() => emit("caballero3:continue")}
            onPick={(payload) => emit("caballero3:pick", payload)}
          />
        ) : props.gameId === "politicamenteIncorrecto" ? (
          <PoliticamenteIncorrectoOverlay
            gameId={props.gameId}
            gameTitle={props.gameTitle}
            gameEmoji={props.gameEmoji ?? "🧑‍⚖️"}
            ui={ui}
            players={props.players}
            onQuit={props.onQuit}
            onBackToConfig={backToConfig}
            onReset={() => emit("politicamenteIncorrecto:reset")}
            onRevealHand={() => emit("politicamenteIncorrecto:revealHand")}
            onPlaySelected={() => emit("politicamenteIncorrecto:playSelected")}
            onContinue={() => emit("politicamenteIncorrecto:continue")}
            onConfirm={() => emit("politicamenteIncorrecto:confirm")}
            onNext={() => emit("politicamenteIncorrecto:next")}
            pregame={{
              started: piStarted,
              config: piConfig,
              setConfig: setPiConfig,
              onStart: () => setPiStarted(true),
            }}
          />
        ) : props.gameId === "yoNunca" ? (
          <YoNuncaOverlay
            gameId={props.gameId}
            gameTitle={props.gameTitle}
            gameEmoji={props.gameEmoji ?? "🍻"}
            ui={ui}
            players={props.players}
            onQuit={props.onQuit}
            onBackToConfig={clearYoNuncaAndBackToConfig}
            onReset={() => emit("yoNunca:reset")}
            onConfirm={() => emit("yoNunca:confirm")}
            pregame={{
              started: ynStarted,
              config: ynConfig,
              setConfig: setYnConfig,
              onStart: () => setYnStarted(true),
            }}
          />
        ) : props.gameId === "impostor" ? (
          <ImpostorOverlay
            gameId={props.gameId}
            gameTitle={props.gameTitle}
            gameEmoji={props.gameEmoji ?? "🕵️"}
            ui={ui}
            players={props.players}
            onQuit={props.onQuit}
            onBackToConfig={clearImpostorAndBackToConfig}
            onReset={() => emit("impostor:reset")}
            onContinue={() => emit("impostor:continue")}
            onChooseRoundDecision={(payload) => emit("impostor:chooseRoundDecision", payload)}
            onConfirmAccusation={() => emit("impostor:confirmAccusation")}
            onSetGuessResult={(payload) => emit("impostor:setGuessResult", payload)}
            pregame={{
              started: impostorStarted,
              config: impostorConfig,
              setConfig: setImpostorConfig,
              onStart: () => {
                setImpostorRunNonce((n) => n + 1);
                setImpostorStarted(true);
              },
            }}
          />
          ) : props.gameId === "democracia" ? (
  <DemocraciaOverlay
    gameId={props.gameId}
    gameTitle={props.gameTitle}
    gameEmoji={props.gameEmoji ?? "🗳️"}
    ui={ui}
    players={props.players}
    onQuit={props.onQuit}
    onBackToConfig={backToConfig}
    onReset={() => emit("democracia:reset")}
    onSelectBlank={() => emit("democracia:selectBlank")}
    onConfirmVote={() => emit("democracia:confirmVote")}
    onNextRound={() => emit("democracia:nextRound")}
    pregame={{
      started: democraciaStarted,
      config: democraciaConfig,
      setConfig: setDemocraciaConfig,
      onStart: () => setDemocraciaStarted(true),
    }}
  />
        ) : (
          <CardsSimpleOverlay
            gameId={props.gameId}
            gameTitle={props.gameTitle}
            gameEmoji={props.gameEmoji}
            ui={ui}
            players={props.players}
            onQuit={props.onQuit}
            onReset={() => emit("cardsSimple:reset")}
            onReveal={() => emit("cardsSimple:reveal")}
            onContinue={() => emit("cardsSimple:continue")}
          />
        )}


      </div>
      {isLandscape && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 100000,
            display: "grid",
            placeItems: "center",
            padding: 24,
            background: "rgba(0,0,0,0.72)",
            backdropFilter: "blur(10px)",
            WebkitBackdropFilter: "blur(10px)",
          }}
        >
          <div
            style={{
              ...layout.cardStrong,
              width: "min(680px, calc(100% - 32px))",
              padding: 22,
              gap: 14,
              maxHeight: "calc(100dvh - 48px)",
              overflow: "auto",
              boxShadow: "0 18px 50px rgba(0,0,0,0.55)",
              border: `1px solid ${UI.stroke}`,
              borderRadius: 22,

              display: "grid",

            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <div
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: 18,
                  display: "grid",
                  placeItems: "center",
                  background: withAlpha(UI.accent, "18"),
                  border: `1px solid ${withAlpha(UI.accent, "55")}`,
                  flex: "0 0 auto",
                }}
              >
                <span style={{ fontSize: 28 }}>📱</span>
              </div>

              <div style={{ minWidth: 0 }}>
                <div style={{ color: UI.dim, fontWeight: 1000 as any, fontSize: 12, letterSpacing: 0.3 }}>
                  ORIENTACIÓN
                </div>
                <div style={{ color: UI.text, fontWeight: 1000 as any, fontSize: 26, lineHeight: 1.08 }}>
                  Pon el móvil en vertical
                </div>
              </div>
            </div>

            <div style={{ color: UI.muted, fontSize: 16, lineHeight: 1.45 }}>
              En horizontal no hay altura suficiente para jugar.
            </div>
            <div
              style={{
                marginTop: 2,
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
                padding: "10px 12px",
                borderRadius: 999,
                background: "rgba(255,255,255,0.06)",
                border: `1px solid ${UI.stroke}`,
                color: UI.muted,
                fontSize: 13,
                fontWeight: 800 as any,
                letterSpacing: 0.2,
                width: "fit-content",
              }}
            >
              <span style={{ fontSize: 16 }}>↩️</span>
              Gira el dispositivo para continuar
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
