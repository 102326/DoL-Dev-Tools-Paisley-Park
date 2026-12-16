// Generated from game-dol-provider.cts by TypeScript 6.0.2; source-lf-sha256=45ec0c25e6844d547be91fcafd59a4bcc27e3bce3c43d8963b5817651f729881
interface ControlView {
    safe?: unknown;
    requiresQuote?: unknown;
    reason?: unknown;
    scrollEligible?: unknown;
    actionable?: unknown;
}
declare function reader(): {
    passage: unknown;
    matches: boolean;
    blocked: boolean;
    turns: unknown;
    time: unknown;
    location: unknown;
};
declare function gameplayReader(controlProbe?: ((node: unknown) => ControlView)): {
    source: string;
    passage: string | null;
    location: string | null;
    domAgrees: boolean;
    turns: {} | null;
    time: {} | null;
    surface: string;
    narrative: string;
    narrativeTruncated: boolean;
    choices: Record<string, unknown>[];
    choicesTruncated: boolean;
    candidateControls: number;
    scannedControls: number;
    stateReadable: boolean;
    privacy: string;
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
