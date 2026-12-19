// Generated from fixture.cts by TypeScript 6.0.2; source-lf-sha256=7460c23c898ee8085b1f084357b86392e3de84d5644738b50b3b7d3367f3c7aa
interface Scene {
    game: string[];
    passage: string;
    money: number;
    time: number;
    location: string;
}
type Request = {
    mode: 'inspect';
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
} | {
    status: 'unsupported' | 'busy' | 'incompatible' | 'refused' | 'unconfirmed' | 'unstable' | 'mismatch';
};
declare function fixture(request: Request): Promise<Result>;
declare const _default: {
    fixture: typeof fixture;
};
export = _default;
