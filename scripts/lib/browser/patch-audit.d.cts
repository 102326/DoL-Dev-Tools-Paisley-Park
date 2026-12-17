// Generated from patch-audit.cts by TypeScript 6.0.2; source-lf-sha256=ecd717aa4c74b6a84be322534fa8f305c4767b42352436c768f64197f50b29ff
declare function passage(name: string, widget: string | null, observe: () => unknown): {
    status: string;
    text: string | null;
    registered: boolean | null;
    handler: string | null;
    record: unknown;
};
declare function cascade(scope: string, property: string): {
    unsupported: true;
    computed?: undefined;
    candidates?: undefined;
    likelyDeclaration?: undefined;
    surface?: undefined;
    gaps?: undefined;
} | {
    unsupported: false;
    computed: string | null;
    candidates: {
        sheet: number;
        rule: number[];
        declaration: string;
        owner: string | null;
        sheetId: string | null;
        selector: string | null;
        value: string | null;
        important: boolean;
        weight: number[] | null;
    }[];
    likelyDeclaration: number | null;
    surface: {
        hasArea: boolean;
        cssVisible: boolean;
        inViewport: boolean;
        centerHit: boolean | null;
    };
    gaps: string[];
} | null;
declare const probe: {
    passage: typeof passage;
    cascade: typeof cascade;
};
export = probe;
