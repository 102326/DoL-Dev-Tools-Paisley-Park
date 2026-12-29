// Generated from live-region.cts by TypeScript 6.0.2; source-lf-sha256=237b0c911c4625fc2e147ef7562e098cb1accfe90091a8d88c0f2d4c3e6d7391
declare function region(scope: string, limit: number): "hidden" | "missing" | "unavailable" | "selector" | "ambiguous" | "unsupported" | "editable" | {
    text: string;
    truncated: boolean;
    focused: boolean;
    focusWithin: boolean;
    width: number;
    height: number;
};
export = region;
