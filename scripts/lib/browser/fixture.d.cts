// Generated from fixture.cts by TypeScript 6.0.2; source-lf-sha256=950f4d58d59b303d6b80779ee8e59c0d85d6ba78d4b0085cd4d959343714bc82
interface Scene {
    game: string[];
    passage: string;
    money: number | null;
    time: number | null;
    location: string | null;
}
type Request = {
    mode: 'inspect';
    forSave?: boolean;
} | {
    mode: 'save';
    token: string;
    expected: Scene;
} | {
    mode: 'load';
    token: string;
    expected: Scene;
    data: string;
};
type Result = {
    status: 'ready';
    scene: Scene;
    loadTime: number | null;
} | {
    status: 'saved';
    scene: Scene;
    data: string;
} | {
    status: 'loaded';
    scene: Scene;
    frames: number;
    quietMs: number;
    ignoredTicks: number;
} | {
    status: 'unsupported' | 'busy' | 'incompatible' | 'refused' | 'unconfirmed' | 'unstable' | 'mismatch';
};
declare function fixture(request: Request): Promise<Result>;
declare const _default: {
    fixture: typeof fixture;
};
export = _default;
