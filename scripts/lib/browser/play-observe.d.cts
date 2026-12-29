// Generated from play-observe.cts by TypeScript 6.0.2; source-lf-sha256=11419ff9036e732c7c35fc32f22b01b52e3ecd166bf51ac1155ef805a3dfa6fb
declare function reader(): {
    passage: string;
    matches: boolean;
    blocked: boolean;
    turns: unknown;
    time: unknown;
    location: string;
};
declare function gameplayReader(inspectControls?: boolean, summaryOnly?: boolean): {
    scope?: string | undefined;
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
        scope?: string | undefined;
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
