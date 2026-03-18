//phaserRunner
import Phaser from "phaser";
import { CardsSimple } from "./games/cardsSimpleGame";
import { Caballero3 } from "./games/caballero3Game";
import { PoliticamenteIncorrecto } from "./games/politicamenteIncorrectoGame";
import { YoNunca } from "./games/yoNuncaGame";
import { Impostor } from "./games/impostorGame";
import { Democracia } from "./games/democraciaGame";

/** =========================
 * Tipos (compartidos)
 * ========================= */
export type Player = { id: string; name: string; color?: string };



export type GameContext = {
    tableId: string;
    players: Player[];
    seed: string;

    // ✅ opcional: config de pregame (solo algunos juegos)
    settings?: unknown;
};


export type Storage = {
    load<T>(key: string): T | null;
    save(key: string, value: unknown): void;
    remove(key: string): void;
};

export type Rng = { int(min: number, max: number): number };

export type GameSDK = {
    ctx: GameContext;
    rng: Rng;

    events: Phaser.Events.EventEmitter;

    getState<T = unknown>(): T;
    setState<T = unknown>(next: T): void;

    clearSavedState(): void;
    quitToLobby(): void;
};

export type GamePlugin = {
    id: string;
    title: string;
    minPlayers: number;

    createInitialState: (ctx: GameContext) => unknown;
    createScene: (sdk: GameSDK) => Phaser.Scene;
};

/** =========================
 * Registry (minimal)
 * ========================= */
const GAMES: GamePlugin[] = [CardsSimple, Caballero3, PoliticamenteIncorrecto, YoNunca, Impostor, Democracia];


function getGame(id: string) {
    const g = GAMES.find((x) => x.id === id);
    if (!g) throw new Error(`Game not found: ${id}`);
    return g;
}

/** =========================
 * Helpers
 * ========================= */
function createStorage(prefix: string): Storage {
    const k = (key: string) => `${prefix}:${key}`;
    return {
        load<T>(key: string) {
            try {
                const raw = localStorage.getItem(k(key));
                return raw ? (JSON.parse(raw) as T) : null;
            } catch {
                return null;
            }
        },
        save(key: string, value: unknown) {
            localStorage.setItem(k(key), JSON.stringify(value));
        },
        remove(key: string) {
            localStorage.removeItem(k(key));
        },
    };
}

function makeRng(seedStr: string): Rng {
    let seed = 0;
    for (let i = 0; i < seedStr.length; i++) seed = (seed * 31 + seedStr.charCodeAt(i)) >>> 0;
    return {
        int(min, max) {
            seed = (1664525 * seed + 1013904223) >>> 0;
            const r = seed / 0xffffffff;
            return Math.floor(r * (max - min + 1)) + min;
        },
    };
}




/** =========================
 * Phaser game factory
 * ========================= */
export function createPhaserGame(params: {
    parent: HTMLElement;
    gameId: string;
    players: Player[];
    seed: string;
    settings?: unknown;
    onQuit: () => void;
    onEvents?: (events: Phaser.Events.EventEmitter) => void;
}) {
    const plugin = getGame(params.gameId);

    const ctx: GameContext = {
        tableId: "local",
        players: params.players,
        seed: params.seed,
        settings: params.settings,
    };

    const storage = createStorage(`bizjaiak:${plugin.id}:${ctx.seed}`);
    const stateKey = "state";
    const initial = plugin.createInitialState(ctx);
    let gameState = storage.load<unknown>(stateKey) ?? initial;

    const events = new Phaser.Events.EventEmitter();
    params.onEvents?.(events);

    const sdk: GameSDK = {
        ctx,
        rng: makeRng(ctx.seed),
        events,
        getState<T = unknown>() { return gameState as T; },
        setState: (next) => {
            gameState = next;
            storage.save(stateKey, next);
        },
        clearSavedState: () => {
            storage.remove(stateKey);
            gameState = initial;
        },
        quitToLobby: () => { params.onQuit(); },
    };

    // 1. Obtenemos la clase de la escena del plugin
    const SceneClass = plugin.createScene(sdk);

    // 2. CONFIGURACIÓN ÚNICA Y LIMPIA
    const config: any = { // Cambiamos temporalmente a any para evitar el bloqueo del compilador
        type: Phaser.WEBGL,
        backgroundColor: "#0b1220",
        parent: params.parent,
        resolution: window.devicePixelRatio || 1,
        scale: {
            mode: Phaser.Scale.RESIZE,
            autoCenter: Phaser.Scale.CENTER_BOTH,
            width: "100%",
            height: "100%",
        },
        render: {
            antialias: true,
            roundPixels: true,
        },
        scene: [SceneClass],
    };

    // 3. Lanzamos el juego
    const game = new Phaser.Game(config);

    // 4. BORRAMOS TODO LO DEMÁS:
    // No hace falta applyDpr, ni ResizeObserver, ni requestAnimationFrame.
    // Phaser ya se encarga de escuchar el cambio de tamaño del 'parent'.

    return game;
}