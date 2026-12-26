import { AsyncLocalStorage } from 'node:async_hooks';
export declare const calls: AsyncLocalStorage<AbortSignal>;
export declare function callSignal(deadline?: AbortSignal): AbortSignal | undefined;
