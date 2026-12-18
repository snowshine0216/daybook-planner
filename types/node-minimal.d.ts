// Minimal ambient Node 24 declarations for checked server boundary files (no @types/node dependency).
declare interface Buffer extends Uint8Array { toString(encoding?: string): string; }
declare const Buffer: { concat(list: readonly Uint8Array[]): Buffer; from(input: string, encoding?: string): Buffer; };
declare const process: { pid: number; kill(pid: number, signal?: number): boolean; };

declare module 'node:fs/promises' {
  export function readFile(path: string, encoding: 'utf8'): Promise<string>;
  export function writeFile(path: string, data: string, opts?: { flag?: string }): Promise<void>;
  export function open(path: string, flags: string): Promise<{ writeFile(data: string): Promise<void>; sync(): Promise<void>; close(): Promise<void> }>;
  export function rename(oldPath: string, newPath: string): Promise<void>;
  export function mkdir(path: string, opts?: { recursive?: boolean }): Promise<string | undefined>;
  export function cp(src: string, dest: string, opts?: { recursive?: boolean }): Promise<void>;
  export function readdir(path: string): Promise<string[]>;
  export function rm(path: string, opts?: { recursive?: boolean; force?: boolean }): Promise<void>;
  export function stat(path: string): Promise<{ mtimeMs: number }>;
  export function rmdir(path: string): Promise<void>;
}
declare module 'node:fs' {
  export function existsSync(path: string): boolean;
}
declare module 'node:path' {
  export function join(...paths: string[]): string;
}
declare module 'node:crypto' {
  export function randomUUID(): string;
}
// Built-in Node 24 SQLite is used only as a local OS-backed store mutex.
declare module 'node:sqlite' {
  export class DatabaseSync {
    constructor(path: string, options?: { timeout?: number });
    exec(sql: string): void;
    close(): void;
  }
}
