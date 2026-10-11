// Minimal ambient declaration for the one Node module the extension uses, so the build
// does not require @types/node (not installed in this offline checkout). Remove if
// @types/node is added to devDependencies.
declare module 'child_process' {
  interface Readable {
    setEncoding(enc: string): Readable;
    on(event: 'data', cb: (chunk: string) => void): Readable;
  }
  interface Writable {
    on(event: 'error', cb: (e: Error) => void): Writable;
    end(data?: string): void;
  }
  interface ChildProcess {
    stdout: Readable;
    stderr: Readable;
    stdin: Writable;
    on(event: 'error', cb: (e: Error) => void): ChildProcess;
    on(event: 'close', cb: (code: number | null) => void): ChildProcess;
  }
  export function spawn(command: string, args: string[], options?: { cwd?: string }): ChildProcess;
}
