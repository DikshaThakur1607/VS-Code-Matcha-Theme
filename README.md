# Matcha Coding Focus

Matcha Coding Focus is a calm VS Code extension for matcha lovers who want a softer workspace without losing clarity.

It includes:
- `Matcha Coding`, a dark theme with deep black surfaces and matcha-green accents
- `Matcha Coding Light`, a lighter variant with a clean editor surface and the same matcha identity
- `Matcha Focus`, a quiet focus view with breathing-inspired motion
- `Matcha Pets`, a small animated Explorer panel built around custom matcha artwork
- gentle status bar cues such as `inhale`, `exhale`, and soft reminders

## Features

### Two color themes
- `Matcha Coding` for dark mode
- `Matcha Coding Light` for light mode

### Matcha Focus
Open a dedicated focus panel from the Command Palette with:
- `Matcha Coding: Open Focus`

### Matcha Pets
An Explorer webview panel that adds a playful matcha-themed visual space inside VS Code.

### Calm defaults
- optional automatic theme application on startup
- no noisy pop-up flow
- lightweight visual reminders instead of interruptions

## Commands

The extension contributes these commands:
- `Matcha Coding: Begin Calmly`
- `Matcha Coding: Apply Theme`
- `Matcha Coding: Open Focus`

## Setting

`matchaCoding.autoApplyTheme`

Automatically applies the matching Matcha Coding theme when the extension activates.

## How To Use

1. Open the Command Palette with `Ctrl+Shift+P`
2. Run `Preferences: Color Theme`
3. Choose `Matcha Coding` or `Matcha Coding Light`

To open the focus experience:

1. Open the Command Palette
2. Run `Matcha Coding: Open Focus`

## Development

```powershell
npm install
npm run compile
```

Then press `F5` in VS Code to open an Extension Development Host.

## Release Notes

Version history is included in the extension package in `CHANGELOG.md`.

## License

MIT
