// Generated from state-tree.cts by TypeScript 6.0.2; source-lf-sha256=8b76cfc07719594a77754f4102ac617dc5e2a1920e95b27f12ea9ea1b062f0e7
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
