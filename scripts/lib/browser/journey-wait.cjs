// Generated from journey-wait.cts by TypeScript 6.0.2; source-lf-sha256=66e0ed6e5e23a71975dcd60ba3fdbe24b4d653e3aa6b8b94cd0fc15d640001dc
"use strict";
function waitProbe(scope, condition) {
    let nodes;
    try {
        nodes = document.querySelectorAll(scope);
    }
    catch (error) {
        if (error?.name === 'SyntaxError')
            return { invalidSelector: true };
        throw error;
    }
    if (condition === 'absent')
        return { satisfied: nodes.length === 0, matches: nodes.length };
    if (nodes.length !== 1)
        return { satisfied: false, matches: nodes.length };
    const n = nodes[0], rect = n.getBoundingClientRect(), style = getComputedStyle(n);
    const visible = n.isConnected && !n.hidden && rect.width > 0 && rect.height > 0 && style.display !== 'none' && style.visibility !== 'hidden';
    return { satisfied: condition === 'exists' || (condition === 'visible' ? visible : !visible), matches: 1 };
}
const api = { waitProbe };
module.exports = api;
