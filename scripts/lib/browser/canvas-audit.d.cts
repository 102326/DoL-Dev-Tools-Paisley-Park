// Generated from canvas-audit.cts by TypeScript 6.0.2; source-lf-sha256=31b92a29bb48f2f4b740b2283d8b6b42a5c999afdd1a638c9c300617ea2f6c94
interface Request {
    scope: string;
    model: string[] | null;
    duration: number;
}
declare function canvas(req: Request): unknown;
declare const api: {
    canvas: typeof canvas;
};
export = api;
