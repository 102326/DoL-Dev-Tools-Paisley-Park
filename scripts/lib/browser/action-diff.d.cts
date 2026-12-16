// Generated from action-diff.cts by TypeScript 6.0.2; source-lf-sha256=0e9698216bec2fb084115fcec2629afdae673e8988260ba3493aedac9dd5667f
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
