import { AsyncLocalStorage } from 'node:async_hooks';
export const calls = new AsyncLocalStorage();
export function callSignal(deadline) {
    const caller = calls.getStore();
    caller?.throwIfAborted();
    return caller && deadline ? AbortSignal.any([caller, deadline]) : caller ?? deadline;
}
