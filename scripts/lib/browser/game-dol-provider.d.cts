// Generated from game-dol-provider.cts by TypeScript 6.0.2; source-lf-sha256=197620ce60004f2a4116ede631ea200982514bb9cb0b3c0ec35e1c6b703bd5f6
interface ControlView {
    safe?: unknown;
    requiresQuote?: unknown;
    reason?: unknown;
    scrollEligible?: unknown;
    actionable?: unknown;
}
declare function reader(): {
    passage: string;
    matches: boolean;
    blocked: boolean;
    turns: unknown;
    time: unknown;
    location: string;
};
declare function gameplayReader(controlProbe?: ((node: unknown) => ControlView), inspectControls?: boolean, summaryOnly?: boolean): {
    visible: number;
    hits: {
        self: number;
        descendant: number;
        blocked: number;
        'outside-viewport': number;
        'no-hit': number;
    };
    truncated: boolean;
} | {
    surface: string;
    narrative: string;
    narrativeTruncated: boolean;
    choices: Record<string, unknown>[];
    choicesTruncated: boolean;
    candidateControls: number;
    scannedControls: number;
    stateReadable: boolean;
    privacy: string;
    controls?: {
        visible: number;
        hits: {
            self: number;
            descendant: number;
            blocked: number;
            'outside-viewport': number;
            'no-hit': number;
        };
        truncated: boolean;
    } | undefined;
    source: string;
    passage: string | null;
    location: string | null;
    domAgrees: boolean;
    turns: {} | null;
    time: {} | null;
};
declare function controlReader(rawNode: unknown): {
    passage: string | null;
    domAgrees: boolean;
    turns: unknown;
    time: unknown;
    safe: boolean;
    requiresQuote: boolean;
    scrollEligible: boolean;
    reason: string | null;
    actionable: boolean;
};
declare const _default: {
    reader: typeof reader;
    gameplayReader: typeof gameplayReader;
    controlReader: typeof controlReader;
};
export = _default;
