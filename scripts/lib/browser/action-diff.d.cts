// Generated from action-diff.cts by TypeScript 6.0.2; source-lf-sha256=cc771c433ff16c7dfadf412364b0ee59f168559ee9652babc75d8cfb83f430a0
declare function begin(selector?: string): () => {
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
    control: {
        match: "unavailable";
        previousDetached: null;
        focusWithin: null;
    } | {
        match: "multiple" | "missing" | "unavailable";
        previousDetached: boolean;
        focusWithin: null;
    } | {
        match: "same" | "different";
        previousDetached: boolean;
        focusWithin: boolean | null;
    } | null;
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
