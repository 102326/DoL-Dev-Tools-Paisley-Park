// Generated from pointer.cts by TypeScript 6.0.2; source-lf-sha256=f112a62075f75b29600f45652d67fc246d75e91529ee590ab141988faaf7dcb6
declare function pointer(selector: string | {
    element: unknown;
    valid(): boolean;
}): "missing" | "unavailable" | "changed" | "selector" | "ambiguous" | "outside" | "covered" | {
    point: {
        x: number;
        y: number;
    };
    arm: () => Promise<true | "unavailable" | "changed" | "outside" | "covered">;
    finish: () => boolean;
};
export = pointer;
