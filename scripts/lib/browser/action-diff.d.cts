// Generated from action-diff.cts by TypeScript 6.0.2; source-lf-sha256=60e90d7dea5301b47943e79972079133d432636315e94f0d22cf6e7eebc6a561
declare function begin(): () => {
    scene: {
        before: {
            passage: string | null;
            dom: string | null;
            roots: number;
        };
        after: {
            passage: string | null;
            dom: string | null;
            roots: number;
        };
        changed: boolean;
    };
    focus: {
        before: string | null;
        after: string | null;
        changed: boolean;
        previousDetached: boolean;
        fellBackToBody: boolean;
    };
    macroErrors: {
        before: number;
        after: number;
        truncated: boolean;
        added: number | null;
    };
    variables: {
        available: boolean;
        changes: {
            key: string;
            before: unknown;
            after: unknown;
        }[];
        changed: number | null;
        nonFinite: boolean | null;
        referenceChanges: number | null;
        truncated: boolean;
        skipped: {
            before: number;
            after: number;
        };
    };
};
declare const _default: {
    begin: typeof begin;
};
export = _default;
