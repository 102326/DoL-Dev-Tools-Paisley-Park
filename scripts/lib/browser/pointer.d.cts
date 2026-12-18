// Generated from pointer.cts by TypeScript 6.0.2; source-lf-sha256=5dd1885adf7f0ca7e3ebe47fbc14da09092e767b103d9120d2ffe65aea9984dd
declare function pointer(selector: string): "selector" | "ambiguous" | "missing" | "unavailable" | "changed" | "outside" | "covered" | {
    point: {
        x: number;
        y: number;
    };
    arm: () => Promise<true | "unavailable" | "changed" | "outside" | "covered">;
    finish: () => boolean;
};
export = pointer;
