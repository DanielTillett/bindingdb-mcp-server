import { AsyncLocalStorage } from 'node:async_hooks';

export const calls = new AsyncLocalStorage<AbortSignal>();

export function callSignal(deadline?: AbortSignal) {
  const caller = calls.getStore();
  caller?.throwIfAborted();
  return caller && deadline ? AbortSignal.any([caller, deadline]) : caller ?? deadline;
}
