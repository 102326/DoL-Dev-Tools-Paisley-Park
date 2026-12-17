// Generated from integration-soft-wet-gameplay.cts by TypeScript 6.0.2; source-lf-sha256=62a5824c7f7cc990960851d17a46238f418ccb2221bb4016e8832d530beafcc5
interface Request {
    operation: string;
    variable?: unknown;
    colour?: unknown;
    modder?: unknown;
    accessoryColour?: unknown;
}
declare function reader(request: Request): {
    status: string;
    reason: string;
    source: string;
} | {
    status: string;
    source: string;
    uiVersion: string | undefined;
    selector: string;
    index: number | null;
    operation: string;
    slot: string;
};
declare const _default: {
    reader: typeof reader;
};
export = _default;
