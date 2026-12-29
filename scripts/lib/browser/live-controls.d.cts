// Generated from live-controls.cts by TypeScript 6.0.2; source-lf-sha256=f84deae4c346694982ea1ff486cbe364d0564fd5c4b0805ebbf0f58eeef7d99d
declare function controls(scope: string | null, offset: number, labels: boolean): "missing" | "selector" | "ambiguous" | {
    summary: {
        rows: {
            center: string;
            x: number;
            y: number;
            active?: boolean | undefined;
            focused?: boolean | undefined;
            shadow?: boolean | undefined;
            label?: string | undefined;
            role: string;
        }[];
        more: number | null;
        bounded: boolean;
    };
    get: (i: number) => unknown;
};
export = controls;
