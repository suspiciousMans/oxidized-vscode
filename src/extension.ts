// oxidized VS Code extension — registers the language, grammar, snippets and icon theme
// (declared in package.json) and provides `Format Document` by shelling out to
// `oxidized fmt -` (source on stdin, formatted source on stdout).
import * as vscode from 'vscode';
import { spawn } from 'child_process';

/** Runs `<oxidized> fmt -` on `text`; resolves with the formatted text or rejects with stderr. */
export function runFmt(binary: string, text: string, cwd?: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(binary, ['fmt', '-'], { cwd });
    let out = '';
    let err = '';
    child.stdout.setEncoding('utf8').on('data', (d: string) => (out += d));
    child.stderr.setEncoding('utf8').on('data', (d: string) => (err += d));
    child.on('error', (e) => reject(new Error(`cannot run '${binary}': ${e.message} (set "oxidized.path")`)));
    child.on('close', (code) => (code === 0 ? resolve(out) : reject(new Error(err.trim() || `oxidized fmt exited with ${code}`))));
    child.stdin.on('error', () => { /* process died early; 'close' reports it */ });
    child.stdin.end(text);
  });
}

export function activate(context: vscode.ExtensionContext): void {
  const channel = vscode.window.createOutputChannel('Oxidized');
  context.subscriptions.push(channel);

  const provider: vscode.DocumentFormattingEditProvider = {
    async provideDocumentFormattingEdits(document: vscode.TextDocument): Promise<vscode.TextEdit[]> {
      const binary = vscode.workspace.getConfiguration('oxidized', document.uri).get<string>('path') || 'oxidized';
      const cwd = vscode.workspace.getWorkspaceFolder(document.uri)?.uri.fsPath;
      try {
        const formatted = await runFmt(binary, document.getText(), cwd);
        if (formatted === document.getText()) {
          return [];
        }
        const full = new vscode.Range(document.positionAt(0), document.positionAt(document.getText().length));
        return [vscode.TextEdit.replace(full, formatted)];
      } catch (e) {
        // Unparsable source (or missing binary): leave the document alone and say why.
        const msg = e instanceof Error ? e.message : String(e);
        channel.appendLine(`[fmt] ${document.fileName}: ${msg}`);
        vscode.window.setStatusBarMessage(`oxidized fmt: ${msg.split('\n')[0]}`, 5000);
        return [];
      }
    },
  };

  context.subscriptions.push(
    vscode.languages.registerDocumentFormattingEditProvider({ language: 'oxidized' }, provider),
  );
}

export function deactivate(): void {}
