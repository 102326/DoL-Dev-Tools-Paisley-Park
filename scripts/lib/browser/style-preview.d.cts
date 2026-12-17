// Generated from style-preview.cts by TypeScript 6.0.2; source-lf-sha256=1d3cf8e7c315134b2329aa7cc889551875679fc03ec8c141197b5a21469cbf25
declare function patch(id: string, hash: string, mode: 'apply' | 'check' | 'revert', css?: string, image?: string, previous?: {
    id: string;
    styleHash: string;
}): Promise<"removed" | "conflict" | "invalid" | "present">;
declare const preview: {
    patch: typeof patch;
};
export = preview;
