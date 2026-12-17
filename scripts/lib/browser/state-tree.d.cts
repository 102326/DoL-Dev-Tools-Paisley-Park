// Generated from state-tree.cts by TypeScript 6.0.2; source-lf-sha256=fbf6332cfe3ce181a38c9ff2ef992cb72b0e42bb7343aaf010aeef82b5719434
declare namespace stateTree {
    interface Selection {
        paths: string[];
        ignore: string[];
        strings: boolean;
    }
    type Container = {
        type: 'array';
        length: number;
    } | {
        type: 'object' | 'undefined' | 'absent' | '-0' | 'NaN' | 'Infinity' | '-Infinity';
    };
    type RawValue = null | number | string | boolean | Container;
    type Gap = {
        path: string | null;
        reason: 'cycle' | 'accessor' | 'unsupported' | 'limit' | 'sensitive' | 'key' | 'unreadable';
    };
    interface Capture {
        identity: string;
        rows: [string, RawValue][];
        gaps: Gap[];
        omissions: number;
        ignored: number;
    }
}
declare function inspectState(selection: stateTree.Selection): stateTree.Capture | null;
declare const stateTree: {
    inspectState: typeof inspectState;
};
export = stateTree;
