// Generated from style-preview.cts by TypeScript 6.0.2; source-lf-sha256=5913ff580d53089a21694257fe2e1b769a71a1a048c8559f795addf0ae38a48d
declare function patch(id: string, hash: string, mode: 'apply' | 'check' | 'revert', css?: string, image?: string): Promise<"removed" | "conflict" | "invalid" | "present">;
declare const preview: {
    patch: typeof patch;
};
export = preview;
