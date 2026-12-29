// Generated from play-observe.cts by TypeScript 6.0.2; source-lf-sha256=d3363f83081c899eb47746e7ff2672bc56726947f96524c19cdd452225373402
declare function reader(): {
    passage: string;
    matches: boolean;
    blocked: boolean;
    turns: unknown;
    time: unknown;
    location: string;
};
declare function gameplayReader(inspectControls?: boolean, summaryOnly?: boolean): {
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
declare const _default: {
    reader: typeof reader;
    gameplayReader: typeof gameplayReader;
};
export = _default;
