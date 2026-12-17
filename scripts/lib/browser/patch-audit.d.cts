// Generated from patch-audit.cts by TypeScript 6.0.2; source-lf-sha256=5f20a2dc0ff0c2d47728ae23c1062d5d271206f8b6f30051371bc8df57ab31bd
declare function passage(name: string, widget: string | null, observe: () => unknown): {
    status: string;
    text: string | null;
    registered: boolean | null;
    record: unknown;
};
declare function cascade(scope: string, property: string): {
    unsupported: true;
    computed?: undefined;
    candidates?: undefined;
    likelyDeclaration?: undefined;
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
    gaps: string[];
} | null;
declare const probe: {
    passage: typeof passage;
    cascade: typeof cascade;
};
export = probe;
