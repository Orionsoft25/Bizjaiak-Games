//App.tsx
import { useMemo, useRef, useState } from "react";
import Toast from "./ui/Toast";
import ConfirmModal, { type ConfirmState } from "./ui/ConfirmModal";
import GameInfoModal, { type GameInfo } from "./ui/GameInfoModal";
import GameCanvas from "./ui/GameCanvas";
import { UI, layout, btnNeutral, btnDanger, btnPrimary, LAYOUT, centeredWrapStyle } from "./ui/theme";
import { useAnchoredPopover } from "./hooks/useAnchoredPopover";

type PlayerUI = { id: string; name: string; color: string };

type GameDef = {
  id: string;
  title: string;
  subtitle?: string;
  hook: string;
  description: string;
  objective: string;
  emoji?: string;
  minPlayers: number;
  available?: boolean;
};

const GAMES: GameDef[] = [
  {
    id: "cardsSimple",
    title: "Cartas Simple",
    subtitle: "Cartas, turnos y ritmo de mesa",
    hook: "Rondas rápidas para entrar al lío desde el minuto uno.",
    description:
      "Van saliendo cartas y los jugadores tienen que ir siguiendo lo que marque cada turno. Es un juego ágil, directo y muy de encadenar una ronda con otra sin parones, ideal para que la mesa coja ritmo rápido.",
    objective:
      "Ir cumpliendo lo que te toque en cada carta y seguir el ritmo de la partida hasta el final.",
    emoji: "🎴",
    minPlayers: 2,
    available: true,
  },
  {
    id: "caballero3",
    title: "Caballero del 3",
    subtitle: "Dados, caballeros y caos",
    hook: "Una prueba loca con dados, roles y bastante descontrol.",
    description:
      "Aquí la partida gira alrededor de tiradas, roles y situaciones que van cambiando sobre la marcha. Un turno puede darte ventaja y el siguiente liarla para toda la mesa.",
    objective:
      "Adaptarte a cada giro, aprovechar lo que te favorezca y sobrevivir mejor al caos que los demás.",
    emoji: "🎲",
    minPlayers: 3,
    available: true,
  },
  {
    id: "politicamenteIncorrecto",
    title: "Políticamente incorrecto",
    subtitle: "Completa la frase y gana la ronda",
    hook: "Respuestas bestias, huecos en blanco y un juez decidiendo.",
    description:
      "En cada ronda aparece una frase o situación con un hueco en blanco, y el resto de jugadores tiene que completarla con la opción que crea más graciosa, más salvaje o más absurda. Una persona hace de juez y elige la respuesta ganadora, muy en la línea de los juegos tipo Cards Against Humanity.",
    objective:
      "Si te toca responder, intenta completar la frase con la opción que mejor juegue la ronda. Si te toca ser juez, elige la respuesta que para ti merezca ganar.",
    emoji: "😈",
    minPlayers: 3,
    available: true,
  },
  {
    id: "yoNunca",
    title: "Yo Nunca",
    subtitle: "El clásico, pero con vidas limitadas",
    hook: "Confiesa, sobrevive y no te quedes sin vidas.",
    description:
      "Es el Yo Nunca de siempre, pero aquí cada jugador tiene vidas limitadas. Van apareciendo frases y, según te toque, vas perdiendo vidas hasta que solo aguanten los últimos en pie. Ahí está la gracia: confesiones, faroles y ver cómo cae la mesa poco a poco.",
    objective:
      "Conservar tus vidas el mayor tiempo posible y evitar caer antes que el resto.",
    emoji: "🍻",
    minPlayers: 2,
    available: true,
  },
  {
    id: "impostor",
    title: "El Impostor",
    subtitle: "Pistas, faroles y acusaciones",
    hook: "Una palabra secreta, un impostor infiltrado y la mesa intentando pillarlo.",
    description:
      "Todos los jugadores reciben una palabra secreta menos el impostor. Por turnos, cada persona da una pista oral para intentar demostrar que sabe de qué se habla… o para disimular que no tiene ni idea. Después de una o varias rondas de pistas, el grupo decide si acusa o sigue jugando.",
    objective:
      "Si eres del grupo, detectar al impostor antes de que se escape. Si eres el impostor, pasar desapercibido, evitar que te acusen y, si te descubren, intentar adivinar la palabra para robar la victoria.",
    emoji: "🕵️",
    minPlayers: 3,
    available: true,
  },
  {
    id: "democracia",
    title: "Democracia",
    subtitle: "Vota qué cartas anular",
    hook: "Cinco cartas en mesa, una votación por jugador y caos democrático.",
    description:
      "En cada ronda aparecen cinco cartas visibles en mesa. Cada jugador vota una sola carta para intentar anularla y, al final, solo sobreviven las que no consigan suficientes votos. Las cartas activas se realizan fuera de la app y después empieza una nueva ronda con mesa nueva.",
    objective:
      "Ponerte de acuerdo con el grupo para tumbar las cartas más peligrosas y sobrevivir a las que sigan activas.",
    emoji: "🗳️",
    minPlayers: 3,
    available: true,
  },
];
// Colores SOLO para jugadores (no incluye el accent del sistema ni blanco)
const PLAYER_COLORS = [
  "#FF2D2D", // rojo vivo
  "#3B82F6", // azul
  "#A855F7", // morado
  "#FF7A00", // naranja fuerte
  "#FFD60A", // amarillo potente
  "#FF2DAA", // fucsia
  "#B6FF00", // lima
  "#22D3EE", // cyan claro (no es el accent exacto)
];



function loadPlayers(): PlayerUI[] {
  try {
    const raw = JSON.parse(localStorage.getItem("players") || "[]");
    if (!Array.isArray(raw)) return [];

    return raw
      .filter((x) => x && typeof x === "object")
      .map((x: any, i: number) => {
        const rawColor = typeof x.color === "string" ? x.color : "";
        const bad =
          !rawColor ||
          rawColor.toUpperCase() === UI.accent.toUpperCase() ||
          rawColor.toUpperCase() === "#FFFFFF";

        return {
          id: String(x.id ?? crypto.randomUUID()),
          name: String(x.name ?? `Jugador ${i + 1}`),
          color: bad ? PLAYER_COLORS[i % PLAYER_COLORS.length] : rawColor,
        };
      });
  } catch {
    return [];
  }
}

function savePlayers(next: PlayerUI[]) {
  localStorage.setItem("players", JSON.stringify(next));
}

export default function App() {
  const [players, setPlayers] = useState<PlayerUI[]>(loadPlayers());
  const [name, setName] = useState("");
  const [selectedGameId, setSelectedGameId] = useState<string>("");
  const [inGame, setInGame] = useState(false);

  const [pressedGameId, setPressedGameId] = useState<string | null>(null);
  const [gameInfo, setGameInfo] = useState<GameInfo>(null);
  const [colorPickerFor, setColorPickerFor] = useState<string | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  useAnchoredPopover({
    open: !!colorPickerFor,
    popoverRef,
    onClose: () => setColorPickerFor(null),
    deps: [players.length],
  });

  const [toast, setToast] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<ConfirmState>(null);

  const seed = useMemo(() => crypto.randomUUID(), [inGame]);

  const setAndPersistPlayers = (next: PlayerUI[]) => {
    setPlayers(next);
    savePlayers(next);
  };

  const addPlayer = () => {
    const clean = name.trim();
    if (!clean) return;

    const used = new Set(players.map((p) => p.color));
    const pick =
      PLAYER_COLORS.find((c) => !used.has(c)) ??
      PLAYER_COLORS[players.length % PLAYER_COLORS.length];

    const next: PlayerUI[] = [...players, { id: crypto.randomUUID(), name: clean, color: pick }];
    setAndPersistPlayers(next);
    setName("");
  };

  const removePlayer = (id: string) => {
    const p = players.find((x) => x.id === id);
    if (!p) return;

    setConfirm({
      title: "Eliminar jugador",
      body: `Vas a eliminar a "${p.name}". Esta acción no se puede deshacer.`,
      confirmText: "Eliminar",
      danger: true,
      onConfirm: () => {
        if (colorPickerFor === id) setColorPickerFor(null);
        const next = players.filter((x) => x.id !== id);
        setAndPersistPlayers(next);
        setConfirm(null);
        setToast(`"${p.name}" eliminado`);
      },
    });
  };

  const setPlayerColor = (id: string, color: string) => {
    const next = players.map((p) => (p.id === id ? { ...p, color } : p));
    setAndPersistPlayers(next);
  };

  const clearPlayers = () => {
    if (players.length === 0) return;

    setConfirm({
      title: "Vaciar jugadores",
      body: `Vas a borrar ${players.length} jugador(es). Esta acción no se puede deshacer.`,
      confirmText: "Vaciar",
      danger: true,
      onConfirm: () => {
        setColorPickerFor(null);
        setAndPersistPlayers([]);
        setConfirm(null);
        setToast("Jugadores vaciados");
      },
    });
  };

  const playersForGame = useMemo(() => players.map(({ id, name, color }) => ({ id, name, color })), [players]);
  const startGame = (gameId: string) => {
    setSelectedGameId(gameId);
    setGameInfo(null);
    setInGame(true);
  };
  if (inGame) {
    const g = GAMES.find((x) => x.id === selectedGameId);
    return (
      <div style={layout.appShell}>
        <div style={layout.glowBg} />
        <GameCanvas
          gameId={selectedGameId}
          gameTitle={g?.title ?? "Juego"}
          gameEmoji={g?.emoji ?? "🎮"}
          players={playersForGame}
          seed={seed}
          onQuit={() => {
            setInGame(false);
            setSelectedGameId("");
            setGameInfo(null);
          }}
        />
      </div>
    );
  }



  return (
    <div style={layout.appShell}>
      <div style={layout.glowBg} />
      <Toast message={toast} onClear={() => setToast(null)} />

      {/* Header (no scrollea) */}
      <div
        style={{
          paddingLeft: LAYOUT.gutter,
          paddingRight: LAYOUT.gutter,
          paddingTop: "calc(env(safe-area-inset-top, 0px) + clamp(18px, 3vh, 28px))" as any,
        }}
      >
        <div style={centeredWrapStyle({ margin: "0 auto" })}>
          <div
            style={{
              borderRadius: 22,
              overflow: "hidden",
              position: "relative",
              border: `1px solid ${UI.strokeStrong}`,
              background: "rgba(10,16,30,0.78)",
              backdropFilter: "blur(12px)",
              boxShadow: `
          0 10px 30px rgba(0,0,0,0.25),
          0 0 0 1px rgba(0,245,212,0.12),
          0 6px 26px rgba(0,245,212,0.18),
          inset 0 1px 0 rgba(255,255,255,0.06)
        `,
            }}
          >
            {/* Glow suave */}
            <div
              style={{
                position: "absolute",
                inset: 0,
                pointerEvents: "none",
                background:
                  "radial-gradient(120% 60% at 50% -20%, rgba(0,245,212,0.18), transparent 60%)",
              }}
            />

            {/* Banner */}
            <img
              src="/logo.png"
              alt="Bizjaiak Games"
              style={{
                display: "block",
                width: "100%",
                height: "clamp(84px, 14vw, 120px)",
                objectFit: "cover",
                objectPosition: "center",
                position: "relative",
                zIndex: 1,
              }}
            />
          </div>
        </div>
      </div>

      {/* Aire antes del scroll */}
      <div style={{ height: 14 }} />

      {/* Scroll area (Jugadores + Juegos) */}
      <div
        className="appScroll"
        style={{
          flex: 1,
          overflowY: "auto",
          WebkitOverflowScrolling: "touch",
          paddingBottom: "calc(env(safe-area-inset-bottom, 0px) + 96px)",
        }}
      >
        <div style={centeredWrapStyle({ margin: "0 auto" })}>
          {/* ===== Jugadores ===== */}
          <div
            style={{
              ...layout.card,
              padding: 14,
              borderRadius: 20,
              background: UI.panel,
              border: `1px solid ${UI.stroke}`,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "baseline",
                justifyContent: "space-between",
                padding: "0 4px",
                marginBottom: 10,
              }}
            >
              <div style={{ fontSize: 16, fontWeight: 900 }}>Jugadores</div>
              <button
                onClick={clearPlayers}
                disabled={players.length === 0}
                style={{
                  padding: "8px 10px",
                  borderRadius: 12,
                  fontWeight: 900,
                  fontSize: 12,
                  cursor: players.length ? "pointer" : "default",
                  opacity: players.length ? 1 : 0.55,
                  ...(players.length ? btnNeutral() : { border: `1px solid ${UI.stroke}`, background: "transparent", color: "rgba(255,255,255,0.25)" }),
                }}
              >
                Vaciar
              </button>
            </div>

            <div style={{ display: "flex", gap: 10 }}>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") addPlayer();
                }}
                placeholder="Nombre jugador"
                inputMode="text"
                autoCapitalize="words"
                autoCorrect="off"
                style={{
                  flex: 1,
                  padding: "10px 12px",
                  borderRadius: 14,
                  border: `1px solid ${UI.stroke}`,
                  background: "rgba(0,0,0,0.22)",
                  color: UI.text,
                  outline: "none",
                  fontSize: 15,
                  boxSizing: "border-box",
                }}
              />

              <button
                onClick={addPlayer}
                style={{
                  padding: "8px 10px",
                  borderRadius: 14,
                  fontWeight: 900,
                  letterSpacing: 0.2,
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                  ...btnPrimary(UI.accent),
                }}
              >
                + Añadir
              </button>
            </div>

            <div style={{ marginTop: 10, color: UI.dim, fontSize: 12 }}>
              Tip: pulsa <b>Enter</b> para añadir rápido. • Toca la tarjeta del jugador para cambiar color.
            </div>

            <div style={{ marginTop: 12 }}>
              {players.length === 0 ? (
                <div
                  style={{
                    padding: 14,
                    borderRadius: 18,
                    background: "rgba(0,0,0,0.18)",
                    border: `1px dashed ${UI.stroke}`,
                    color: UI.muted,
                  }}
                >
                  Añade al menos 2 jugadores para empezar 👇
                </div>
              ) : (
                <div
                  style={{
                    display: "grid",
                    gap: 16,
                    marginTop: 10,
                    paddingTop: 12, // 👈 espacio “reservado” para el badge flotando
                    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
                  }}
                >
                  {players.map((p, idx) => {
                    const open = colorPickerFor === p.id;

                    return (
                      <div key={p.id} style={{ position: "relative", minWidth: 0 }}>
                        {/* CHIP clickable: abre selector de color */}
                        <button
                          type="button"
                          onClick={() => setColorPickerFor(open ? null : p.id)}
                          aria-label={`Cambiar color de ${p.name}`}
                          style={{
                            position: "relative",
                            width: "100%",
                            minWidth: 0,

                            textAlign: "left",
                            padding: "12px 44px 12px 28px", // <- izquierda para badge, derecha para X
                            borderRadius: 16,

                            background: `${p.color}33`,
                            border: `1px solid ${p.color}88`,

                            color: UI.text,
                            cursor: "pointer",
                            userSelect: "none",
                            WebkitTapHighlightColor: "transparent",
                          }}
                        >
                          {/* Nombre */}
                          <div
                            style={{
                              fontWeight: 1000 as any,
                              whiteSpace: "nowrap",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                            }}
                            title={p.name}
                          >
                            {p.name}
                          </div>
                        </button>

                        {/* X FUERA del chip (para no anidar botones) */}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            removePlayer(p.id);
                          }}
                          aria-label={`Eliminar ${p.name}`}
                          style={{
                            position: "absolute",
                            right: 10,
                            top: "50%",
                            transform: "translateY(-50%)",
                            zIndex: 3,

                            width: 28,
                            height: 28,
                            borderRadius: 10,
                            display: "grid",
                            placeItems: "center",
                            padding: 0,

                            cursor: "pointer",
                            ...btnDanger(),
                          }}
                        >
                          ✕
                        </button>

                        {/* Badge numerito (sobresale arriba-izquierda, SIN comerse el nombre) */}
                        <div
                          style={{
                            position: "absolute",
                            left: 10,
                            top: 0,
                            transform: "translate(-30%, -60%)",
                            zIndex: 4,

                            width: 20,
                            height: 20,
                            borderRadius: 999,
                            display: "grid",
                            placeItems: "center",

                            fontSize: 11,
                            fontWeight: 1000 as any,
                            lineHeight: 1,

                            // 🔥 Más sutil
                            background: `${p.color}AA`,          // semitransparente
                            backdropFilter: "blur(6px)",
                            color: "#0b1020",

                            border: `1px solid ${p.color}CC`,
                            boxShadow: "0 6px 14px rgba(0,0,0,0.25)",

                            pointerEvents: "none",
                          }}
                        >
                          {idx + 1}
                        </div>

                        {/* COLOR PICKER */}
                        {open && (
                          <div
                            ref={popoverRef}
                            style={{
                              position: "fixed",
                              zIndex: 10050,
                              left: 0,
                              top: 0,
                              transform: "translate(-9999px, -9999px)",
                              padding: 10,

                              ...layout.cardStrong,
                              boxShadow: "0 18px 40px rgba(0,0,0,0.45)",
                              display: "flex",
                              flexWrap: "wrap",
                              gap: 8,
                              width: 210,
                              maxWidth: "calc(100vw - 24px)",
                            }}
                            data-popover="player-color"
                          >
                            {PLAYER_COLORS.map((c) => {
                              const active = p.color === c;
                              return (
                                <button
                                  key={c}
                                  onClick={() => {
                                    setPlayerColor(p.id, c);
                                    setColorPickerFor(null);
                                  }}
                                  aria-label={`Color ${c}`}
                                  title={c}
                                  style={{
                                    width: 30,
                                    height: 30,
                                    borderRadius: 12,
                                    background: c,
                                    border: active
                                      ? "3px solid rgba(255,255,255,0.90)"
                                      : "1px solid rgba(255,255,255,0.25)",
                                    cursor: "pointer",
                                  }}
                                />
                              );
                            })}

                            <button
                              onClick={() => setColorPickerFor(null)}
                              style={{
                                marginLeft: "auto",
                                padding: "8px 10px",
                                borderRadius: 12,
                                fontWeight: 900,
                                cursor: "pointer",
                                ...btnNeutral(),
                              }}
                            >
                              Cerrar
                            </button>
                          </div>
                        )}
                      </div>
                    );

                  })}
                </div>
              )}
            </div>
          </div>

          <div style={{ height: 16 }} />

          {/* ===== Juegos ===== */}
          <div
            style={{
              ...layout.card,
              padding: 14,
              borderRadius: 20,
              background: "rgba(0,0,0,0.14)",
              border: `1px solid rgba(0,245,212,0.14)`,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "baseline",
                justifyContent: "space-between",
                padding: "0 4px",
              }}
            >
              <div style={{ fontSize: 16, fontWeight: 900 }}>Juegos</div>
            </div>

            <div style={{ marginTop: 8, color: UI.dim, fontSize: 13, paddingLeft: 4 }}>
              Toca un juego para ver su ficha antes de empezar.
            </div>

            <div style={{ marginTop: 10, display: "grid", gap: 10 }}>
              {GAMES.map((g) => {
                const enoughPlayers = players.length >= g.minPlayers;
                const enabled = enoughPlayers && (g.available ?? true);

                const pressed = pressedGameId === g.id;
                const canPress = enabled;

                return (
                  <button
                    key={g.id}
                    onPointerDown={() => setPressedGameId(g.id)}
                    onPointerUp={() => setPressedGameId(null)}
                    onPointerCancel={() => setPressedGameId(null)}
                    onPointerLeave={() => setPressedGameId(null)}
                    onClick={() => {
                      if (!enoughPlayers) {
                        setToast(`Necesitas mínimo ${g.minPlayers} jugadores para "${g.title}"`);
                        return;
                      }
                      if (!g.available) {
                        setToast(`"${g.title}" aún no está listo 😅`);
                        return;
                      }

                      setGameInfo({
                        emoji: g.emoji,
                        title: g.title,
                        hook: g.hook,
                        description: g.description,
                        objective: g.objective,
                        minPlayers: g.minPlayers,
                        onPlay: () => startGame(g.id),
                      });
                    }}
                    style={{
                      textAlign: "left",
                      padding: 14,
                      borderRadius: 20,
                      width: "100%",
                      boxSizing: "border-box",

                      background: enabled
                        ? "linear-gradient(180deg, rgba(0,245,212,0.18), rgba(0,245,212,0.06))"
                        : UI.panel,

                      border: enabled ? "1px solid rgba(0,245,212,0.45)" : "1px solid rgba(255,255,255,0.08)",
                      color: UI.text,

                      cursor: enabled ? "pointer" : "not-allowed",
                      opacity: enabled ? 1 : 0.75,

                      WebkitTapHighlightColor: "transparent",
                      userSelect: "none",
                      touchAction: "manipulation",

                      transition: "transform 120ms ease, filter 120ms ease, box-shadow 120ms ease, border-color 120ms ease",
                      transform: canPress && pressed ? "scale(0.985)" : "scale(1)",
                      filter: canPress && pressed ? "brightness(1.06)" : "saturate(1.1)",

                      boxShadow: canPress && pressed
                        ? "0 14px 30px rgba(0,245,212,0.35)"
                        : "0 10px 22px rgba(0,0,0,0.12)",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
                      <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                        <div
                          style={{
                            width: 40,
                            height: 40,
                            borderRadius: 16,
                            display: "grid",
                            placeItems: "center",
                            background: enabled ? "rgba(0,245,212,0.18)" : "rgba(255,255,255,0.06)",
                            border: `1px solid ${enabled ? "rgba(0,245,212,0.40)" : UI.stroke}`,
                            fontSize: 18,
                          }}
                        >
                          {g.emoji ?? "🎮"}
                        </div>

                        <div>
                          <div style={{ fontWeight: 900, fontSize: 16 }}>
                            {g.title}{" "}
                            {!g.available && (
                              <span style={{ fontSize: 12, color: UI.dim, fontWeight: 900 }}>— pronto</span>
                            )}
                          </div>
                          <div style={{ color: UI.muted, fontSize: 13 }}>
                            {g.subtitle ?? `Mínimo ${g.minPlayers} jugadores`}
                          </div>
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div style={{ height: 16 }} />
        </div>
      </div>
      <GameInfoModal game={gameInfo} onClose={() => setGameInfo(null)} />
      {/* Confirm modal */}
      <ConfirmModal confirm={confirm} onClose={() => setConfirm(null)} />
    </div>
  );
}
