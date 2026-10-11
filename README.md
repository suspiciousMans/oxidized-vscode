# Oxidized for VS Code

Editor support for the [oxidized](https://github.com/suspiciousMans/oxidized) language (`.ox`).

- **Syntax highlighting**: TextMate grammar covering the current language (`if` expressions, traits and bounds, `?`, tuples, string interpolation, imports, the full builtin list).
- **Snippets** for common constructs.
- **Format Document**: runs `oxidized fmt -`. Set `oxidized.path` if the binary is not on `PATH`.
- **File icon theme** ("Oxidized Icons"): gives `.ox` files an icon.

## Build and install

    npm install
    npm run build
    npm test                      # grammar cases (needs vscode-textmate on NODE_PATH)
    npx vsce package --no-dependencies
    code --install-extension oxidized-0.2.0.vsix
