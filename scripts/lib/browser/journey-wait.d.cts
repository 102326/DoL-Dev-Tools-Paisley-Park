// Generated from journey-wait.cts by TypeScript 6.0.2; source-lf-sha256=66e0ed6e5e23a71975dcd60ba3fdbe24b4d653e3aa6b8b94cd0fc15d640001dc
declare function waitProbe(scope: string, condition: 'exists' | 'visible' | 'hidden' | 'absent'): {
    invalidSelector: boolean;
    satisfied?: undefined;
    matches?: undefined;
} | {
    satisfied: boolean;
    matches: number;
    invalidSelector?: undefined;
};
declare const api: {
    waitProbe: typeof waitProbe;
};
export = api;
