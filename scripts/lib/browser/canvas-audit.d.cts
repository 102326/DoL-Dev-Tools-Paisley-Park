// Generated from canvas-audit.cts by TypeScript 6.0.2; source-lf-sha256=ac35a23ab36e78add274a1fbb828dd80d8ecead9f614950063bfde8514f820fa
interface Request {
    scope: string;
    model: string[] | null;
    duration: number;
    layerOffset: number;
}
declare function canvas(req: Request): unknown;
declare const api: {
    canvas: typeof canvas;
};
export = api;
