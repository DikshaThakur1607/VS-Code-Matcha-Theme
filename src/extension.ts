import * as vscode from 'vscode';

const ACTIVATION_MESSAGE = '$(heart-filled) matcha mode';
const REMINDER_MESSAGE = 'small progress is still progress';

const ACTIVATION_DISPLAY_MS = 5000;
const BREATH_INTERVAL_MS = 4500;
const REMINDER_INTERVAL_MS = 12 * 60 * 1000;
const REMINDER_DISPLAY_MS = 9000;
const MATCHA_FOCUS_VIEW_TYPE = 'matchaCoding.focus';

let matchaFocusPanel: vscode.WebviewPanel | undefined;

export function activate(context: vscode.ExtensionContext): void {
  console.log('Matcha Coding activated.');
  applyMatchaThemeIfEnabled();
  let suppressAutoFocusWhenEmpty = false;

  const sidebarRitualProvider = new MatchaSidebarRitualProvider(context.extensionUri);
  const refreshFocusPanel = () => {
    if (matchaFocusPanel) {
      updateMatchaFocusPanel(matchaFocusPanel, context.extensionUri);
    }
  };

  const openFocus = (options?: { preserveFocus?: boolean }) => {
    const shouldAttachDisposeHandler = !matchaFocusPanel;
    const panel = openMatchaFocus(context, options);

    if (shouldAttachDisposeHandler) {
      panel.onDidDispose(
        () => {
          matchaFocusPanel = undefined;
          if (countNonFocusEditorTabs() === 0) {
            suppressAutoFocusWhenEmpty = true;
          }
        },
        undefined,
        context.subscriptions
      );
    }
  };

  const maybeOpenFocusWhenEditorEmpty = () => {
    const config = vscode.workspace.getConfiguration('matchaCoding');
    const shouldShowFocusWhenEmpty = config.get<boolean>('showFocusWhenEditorEmpty', true);
    const nonFocusTabCount = countNonFocusEditorTabs();

    if (nonFocusTabCount > 0) {
      suppressAutoFocusWhenEmpty = false;
      return;
    }

    if (shouldShowFocusWhenEmpty && !matchaFocusPanel && !suppressAutoFocusWhenEmpty) {
      openFocus({ preserveFocus: true });
    }
  };

  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider('matchaCoding.sidebarRitual', sidebarRitualProvider),
    vscode.window.onDidChangeActiveColorTheme(() => {
      sidebarRitualProvider.refresh();
      refreshFocusPanel();
      maybeOpenFocusWhenEditorEmpty();
    }),
    vscode.window.tabGroups.onDidChangeTabs(() => {
      maybeOpenFocusWhenEditorEmpty();
    }),
    vscode.window.tabGroups.onDidChangeTabGroups(() => {
      maybeOpenFocusWhenEditorEmpty();
    }),
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration('matchaCoding.showFocusWhenEditorEmpty')) {
        suppressAutoFocusWhenEmpty = false;
        maybeOpenFocusWhenEditorEmpty();
      }
    })
  );

  const statusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 40);
  statusBar.name = 'Matcha Coding';
  statusBar.command = 'matchaCoding.openFocus';
  statusBar.accessibilityInformation = {
    label: 'Matcha Coding calm status',
    role: 'status'
  };

  let disposed = false;
  let breathIn = true;
  let showingReminder = false;
  let activationTimeout: ReturnType<typeof setTimeout> | undefined;
  let breathInterval: ReturnType<typeof setInterval> | undefined;
  let reminderTimeout: ReturnType<typeof setTimeout> | undefined;

  const showActivationMessage = () => {
    statusBar.text = ACTIVATION_MESSAGE;
    statusBar.tooltip = 'Open Matcha Focus';
    statusBar.show();
  };

  const showBreath = () => {
    if (disposed || showingReminder) {
      return;
    }

    statusBar.text = breathIn ? '$(pulse) inhale' : '$(sparkle) exhale';
    statusBar.tooltip = 'Open Matcha Focus';
    breathIn = !breathIn;
  };

  const showReminder = () => {
    if (disposed) {
      return;
    }

    showingReminder = true;
    statusBar.text = '$(bookmark) small progress is still progress';
    statusBar.tooltip = 'Open Matcha Focus';
    statusBar.show();

    reminderTimeout = setTimeout(() => {
      showingReminder = false;
      showBreath();
    }, REMINDER_DISPLAY_MS);
  };

  const scheduleBreathing = () => {
    if (activationTimeout) {
      clearTimeout(activationTimeout);
    }

    if (breathInterval) {
      clearInterval(breathInterval);
      breathInterval = undefined;
    }

    activationTimeout = setTimeout(() => {
      activationTimeout = undefined;
      showBreath();
      breathInterval = setInterval(showBreath, BREATH_INTERVAL_MS);
    }, ACTIVATION_DISPLAY_MS);
  };

  showActivationMessage();
  scheduleBreathing();

  const reminderInterval = setInterval(showReminder, REMINDER_INTERVAL_MS);

  const beginCalmlyCommand = vscode.commands.registerCommand('matchaCoding.beginCalmly', () => {
    showingReminder = false;
    if (reminderTimeout) {
      clearTimeout(reminderTimeout);
      reminderTimeout = undefined;
    }

    showActivationMessage();
    scheduleBreathing();
  });

  const applyThemeCommand = vscode.commands.registerCommand('matchaCoding.applyTheme', async () => {
    await applyMatchaTheme(true);
    showingReminder = true;
    statusBar.text = '$(check) matcha theme applied';
    statusBar.tooltip = 'Open Matcha Focus';
    statusBar.show();

    reminderTimeout = setTimeout(() => {
      showingReminder = false;
      showBreath();
    }, ACTIVATION_DISPLAY_MS);
  });

  const openFocusCommand = vscode.commands.registerCommand('matchaCoding.openFocus', () => {
    suppressAutoFocusWhenEmpty = false;
    openFocus();
  });

  context.subscriptions.push(
    statusBar,
    beginCalmlyCommand,
    applyThemeCommand,
    openFocusCommand,
    new vscode.Disposable(() => {
      disposed = true;
      clearInterval(reminderInterval);

      if (activationTimeout) {
        clearTimeout(activationTimeout);
      }

      if (breathInterval) {
        clearInterval(breathInterval);
      }

      if (reminderTimeout) {
        clearTimeout(reminderTimeout);
      }
    })
  );

  maybeOpenFocusWhenEditorEmpty();
}

export function deactivate(): void {
  // Timers are cleaned up through the activation context subscriptions.
}

class MatchaSidebarRitualProvider implements vscode.WebviewViewProvider {
  private view?: vscode.WebviewView;

  constructor(private readonly extensionUri: vscode.Uri) {}

  resolveWebviewView(webviewView: vscode.WebviewView): void {
    this.view = webviewView;
    webviewView.webview.options = {
      enableScripts: false,
      localResourceRoots: [this.extensionUri]
    };
    const pixelArtUri = webviewView.webview.asWebviewUri(
      vscode.Uri.joinPath(this.extensionUri, 'media', 'matcha-cup-pixel-art.png')
    );
    webviewView.webview.html = getMatchaSidebarHtml(
      vscode.window.activeColorTheme.kind === vscode.ColorThemeKind.Light,
      pixelArtUri.toString()
    );
  }

  refresh(): void {
    if (this.view) {
      const pixelArtUri = this.view.webview.asWebviewUri(
        vscode.Uri.joinPath(this.extensionUri, 'media', 'matcha-cup-pixel-art.png')
      );
      this.view.webview.html = getMatchaSidebarHtml(
        vscode.window.activeColorTheme.kind === vscode.ColorThemeKind.Light,
        pixelArtUri.toString()
      );
    }
  }
}

function applyMatchaThemeIfEnabled(): void {
  const config = vscode.workspace.getConfiguration('matchaCoding');
  const shouldAutoApply = config.get<boolean>('autoApplyTheme', true);

  if (shouldAutoApply) {
    void applyMatchaTheme(false);
  }
}

async function applyMatchaTheme(force: boolean): Promise<void> {
  const workbenchConfig = vscode.workspace.getConfiguration('workbench');
  const currentTheme = workbenchConfig.get<string>('colorTheme');
  const isLightTheme = vscode.window.activeColorTheme.kind === vscode.ColorThemeKind.Light;
  const targetTheme = isLightTheme ? 'Matcha Coding Light' : 'Matcha Coding';

  if (force || (currentTheme !== 'Matcha Coding' && currentTheme !== 'Matcha Coding Light')) {
    await workbenchConfig.update('colorTheme', targetTheme, vscode.ConfigurationTarget.Global);
  }
}

function countNonFocusEditorTabs(): number {
  return vscode.window.tabGroups.all.reduce((count, group) => {
    return (
      count +
      group.tabs.filter((tab) => {
        return !(tab.input instanceof vscode.TabInputWebview && tab.input.viewType === MATCHA_FOCUS_VIEW_TYPE);
      }).length
    );
  }, 0);
}

function openMatchaFocus(
  context: vscode.ExtensionContext,
  options?: { preserveFocus?: boolean }
): vscode.WebviewPanel {
  if (matchaFocusPanel) {
    updateMatchaFocusPanel(matchaFocusPanel, context.extensionUri);
    matchaFocusPanel.reveal(vscode.ViewColumn.Active, options?.preserveFocus ?? false);
    return matchaFocusPanel;
  }

  matchaFocusPanel = vscode.window.createWebviewPanel(
    MATCHA_FOCUS_VIEW_TYPE,
    'Matcha Focus',
    {
      viewColumn: vscode.ViewColumn.Active,
      preserveFocus: options?.preserveFocus ?? false
    },
    {
      enableScripts: false,
      retainContextWhenHidden: true,
      localResourceRoots: [context.extensionUri]
    }
  );

  updateMatchaFocusPanel(matchaFocusPanel, context.extensionUri);
  return matchaFocusPanel;
}

function updateMatchaFocusPanel(panel: vscode.WebviewPanel, extensionUri: vscode.Uri): void {
  const isLightTheme = vscode.window.activeColorTheme.kind === vscode.ColorThemeKind.Light;
  const matchaImageUri = panel.webview.asWebviewUri(vscode.Uri.joinPath(extensionUri, 'media', 'matcha.png'));
  panel.webview.html = getMatchaFocusHtml(matchaImageUri, isLightTheme);
}

function getMatchaFocusHtml(matchaImageUri: vscode.Uri, isLightTheme: boolean): string {
  const themeClass = isLightTheme ? 'theme-light' : 'theme-dark';

  return /* html */ `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Matcha Focus</title>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Great+Vibes&display=swap');
    @import url('https://fonts.googleapis.com/css2?family=Caveat:wght@500&display=swap');
    @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600&display=swap');

    :root {
      --black: #000000;
      --white: #ffffff;
      --ink: #061006;
      --surface: rgba(7, 16, 6, 0.78);
      --surface-edge: rgba(121, 178, 42, 0.22);
      --cream: #d9e9c2;
      --cream-dim: rgba(217, 233, 194, 0.74);
      --matcha: #97c56c;
      --matcha-soft: #b8d99c;
      --matcha-bright: #79b22a;
      --matcha-deep: #1b6518;
      --shadow: rgba(121, 178, 42, 0.2);
    }

    * {
      box-sizing: border-box;
    }

    html,
    body {
      width: 100%;
      height: 100%;
      margin: 0;
      overflow: hidden;
      background:
        radial-gradient(circle at top, rgba(43, 122, 27, 0.18), transparent 34%),
        radial-gradient(circle at bottom, rgba(121, 178, 42, 0.12), transparent 30%),
        linear-gradient(180deg, #020402 0%, #000000 100%);
      color: var(--cream);
      font-family: "DM Sans", var(--vscode-font-family), sans-serif;
    }

    body.theme-dark {
      color-scheme: dark;
      background:
        radial-gradient(circle at top, rgba(43, 122, 27, 0.18), transparent 34%),
        radial-gradient(circle at bottom, rgba(121, 178, 42, 0.12), transparent 30%),
        linear-gradient(180deg, #020402 0%, #000000 100%);
      color: var(--cream);
    }

    body.theme-light {
      color-scheme: light;
      background:
        radial-gradient(circle at top, rgba(151, 197, 108, 0.28), transparent 34%),
        radial-gradient(circle at bottom, rgba(184, 217, 156, 0.25), transparent 30%),
        linear-gradient(180deg, #f7fbf1 0%, #eef6e7 100%);
      color: var(--matcha-deep);
    }

    body {
      display: grid;
      place-items: center;
      padding: 24px;
    }

    .focus-shell {
      position: relative;
      width: min(560px, 92vw);
      padding: 34px 28px 30px;
      border: 1px solid var(--surface-edge);
      border-radius: 24px;
      background:
        linear-gradient(180deg, rgba(11, 20, 10, 0.94) 0%, rgba(3, 6, 3, 0.9) 100%);
      box-shadow:
        0 18px 60px rgba(0, 0, 0, 0.5),
        inset 0 0 0 1px rgba(184, 217, 156, 0.04);
      overflow: hidden;
      animation: arrive 900ms ease-out both;
    }

    body.theme-light .focus-shell {
      border: 1px solid rgba(121, 178, 42, 0.3);
      background:
        linear-gradient(180deg, rgba(255, 255, 255, 0.96) 0%, rgba(240, 247, 232, 0.96) 100%);
      box-shadow:
        0 22px 55px rgba(108, 138, 76, 0.16),
        inset 0 0 0 1px rgba(255, 255, 255, 0.4);
    }

    .focus-shell::before,
    .focus-shell::after {
      content: "";
      position: absolute;
      border-radius: 999px;
      pointer-events: none;
    }

    .focus-shell::before {
      width: 280px;
      height: 280px;
      top: -120px;
      right: -80px;
      background: radial-gradient(circle, rgba(121, 178, 42, 0.16), transparent 72%);
    }

    .focus-shell::after {
      width: 220px;
      height: 220px;
      bottom: -120px;
      left: -90px;
      background: radial-gradient(circle, rgba(43, 122, 27, 0.14), transparent 72%);
    }

    body.theme-light .focus-shell::before {
      background: radial-gradient(circle, rgba(121, 178, 42, 0.18), transparent 72%);
    }

    body.theme-light .focus-shell::after {
      background: radial-gradient(circle, rgba(184, 217, 156, 0.42), transparent 72%);
    }

    .kicker {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 6px 12px;
      border: 1px solid rgba(151, 197, 108, 0.24);
      border-radius: 999px;
      color: var(--matcha-soft);
      background: rgba(11, 24, 10, 0.52);
      font-size: 12px;
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }

    body.theme-light .kicker {
      color: var(--matcha-deep);
      background: rgba(255, 255, 255, 0.72);
      border-color: rgba(121, 178, 42, 0.3);
    }

    .focus {
      display: grid;
      justify-items: center;
      gap: 18px;
      text-align: center;
    }

    .matcha-icon {
      position: relative;
      width: min(298px, 76vw);
      margin-top: 10px;
      display: grid;
      place-items: center;
    }

    .halo,
    .halo-ring {
      position: absolute;
      border-radius: 999px;
      pointer-events: none;
    }

    .halo {
      inset: -8px;
      border: 1px solid rgba(151, 197, 108, 0.18);
      box-shadow: 0 0 90px var(--shadow);
      animation: halo 7s ease-in-out infinite;
    }

    .halo-ring {
      inset: 18px;
      border: 1px solid rgba(184, 217, 156, 0.08);
      animation: ripple 8s ease-in-out infinite;
    }

    body.theme-light .halo {
      border-color: rgba(121, 178, 42, 0.18);
      box-shadow: 0 0 70px rgba(121, 178, 42, 0.12);
    }

    body.theme-light .halo-ring {
      border-color: rgba(121, 178, 42, 0.12);
    }

    .matcha-cup-image {
      position: relative;
      display: block;
      width: 100%;
      height: auto;
      filter: drop-shadow(0 24px 40px rgba(0, 0, 0, 0.4));
    }

    .title {
      margin: 0;
      color: var(--cream);
      font-family: "Great Vibes", cursive;
      font-size: clamp(54px, 8vw, 72px);
      font-weight: 400;
      line-height: 0.95;
      text-wrap: balance;
    }

    body.theme-light .title {
      color: var(--matcha-deep);
    }

    .subtitle {
      margin: -4px 0 0;
      max-width: 34ch;
      color: var(--cream-dim);
      font-size: 14px;
      line-height: 1.6;
    }

    body.theme-light .subtitle {
      color: rgba(27, 101, 24, 0.8);
    }

    .breath-wrap {
      display: grid;
      justify-items: center;
      gap: 10px;
      width: 100%;
      margin-top: 8px;
    }

    .breath-line {
      width: min(220px, 50vw);
      height: 1px;
      background: linear-gradient(90deg, transparent, rgba(151, 197, 108, 0.4), transparent);
    }

    .breath {
      margin: 0;
      min-height: 34px;
      color: var(--matcha-soft);
      font-family: "Caveat", cursive;
      font-size: 32px;
      line-height: 1;
      text-shadow: 0 0 24px rgba(121, 178, 42, 0.18);
    }

    body.theme-light .breath {
      color: var(--matcha-deep);
      text-shadow: 0 0 14px rgba(151, 197, 108, 0.18);
    }

    .notes {
      display: grid;
      gap: 10px;
      width: 100%;
      margin-top: 6px;
    }

    .note {
      display: flex;
      justify-content: space-between;
      gap: 16px;
      padding: 12px 14px;
      border: 1px solid rgba(151, 197, 108, 0.14);
      border-radius: 14px;
      background: rgba(8, 16, 8, 0.56);
      color: var(--cream-dim);
      font-size: 13px;
      line-height: 1.5;
    }

    body.theme-light .note {
      border-color: rgba(121, 178, 42, 0.22);
      background: rgba(255, 255, 255, 0.72);
      color: rgba(27, 101, 24, 0.78);
    }

    .note-label {
      color: var(--matcha-soft);
      font-weight: 600;
    }

    body.theme-light .note-label {
      color: var(--matcha-deep);
    }

    @media (max-width: 520px) {
      .focus-shell {
        padding: 28px 20px 24px;
        border-radius: 20px;
      }

      .note {
        grid-template-columns: 1fr;
        display: grid;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .focus-shell,
      .halo,
      .halo-ring,
      .breath::before {
        animation: none;
      }
    }

    @keyframes arrive {
      from {
        opacity: 0;
        transform: translateY(12px);
      }

      to {
        opacity: 1;
        transform: translateY(0);
      }
    }

    @keyframes halo {
      0%,
      100% {
        opacity: 0.3;
        transform: scale(0.96);
      }

      50% {
        opacity: 0.65;
        transform: scale(1.02);
      }
    }

    @keyframes ripple {
      0%,
      100% {
        opacity: 0.2;
        transform: scale(0.98);
      }

      50% {
        opacity: 0.42;
        transform: scale(1.03);
      }
    }

    @keyframes breathWords {
      0%,
      49% {
        content: "inhale";
      }

      50%,
      100% {
        content: "exhale";
      }
    }

    .breath::before {
      content: "inhale";
      display: inline-block;
      width: 0;
      overflow: hidden;
      white-space: nowrap;
      animation:
        breathWords 6s steps(1, end) infinite,
        breathTyping 6s steps(6, end) infinite;
    }

    @keyframes breathTyping {
      0%,
      8% {
        width: 0;
      }

      20%,
      42% {
        width: 6ch;
      }

      49%,
      58% {
        width: 0;
      }

      70%,
      92% {
        width: 6ch;
      }

      100% {
        width: 0;
      }
    }
  </style>
</head>
<body class="${themeClass}">
  <main class="focus-shell" aria-label="Matcha Coding focus view">
    <div class="focus">
      <div class="kicker">matcha ritual</div>
      <section class="matcha-icon" aria-hidden="true">
        <div class="halo"></div>
        <div class="halo-ring"></div>
        <img class="matcha-cup-image" src="${matchaImageUri.toString()}" alt="Matcha latte cup">
      </section>
      <h1 class="title">Matcha Coding</h1>
      <p class="subtitle">A quiet space for soft focus, steady breathing, and patient work.</p>
      <div class="breath-wrap" aria-live="polite">
        <div class="breath-line"></div>
        <p class="breath"></p>
        <div class="breath-line"></div>
      </div>
      <section class="notes" aria-label="Matcha focus notes">
        <div class="note">
          <span class="note-label">Today</span>
          <span>Write gently. Ship clearly. Let the work become calm.</span>
        </div>
        <div class="note">
          <span class="note-label">Reminder</span>
          <span>Small progress is still progress.</span>
        </div>
      </section>
    </div>
  </main>
</body>
</html>`;
}

function getMatchaSidebarHtml(isLightTheme: boolean, pixelArtUri: string): string {
  const themeClass = isLightTheme ? 'theme-light' : 'theme-dark';

  return /* html */ `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Caveat:wght@500&display=swap');
    @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600&display=swap');

    :root {
      --cream: #d9e9c2;
      --soft: #b8d99c;
      --green: #2b7a1b;
      --deep: #1b6518;
    }

    * {
      box-sizing: border-box;
    }

    html,
    body {
      margin: 0;
      width: 100%;
      height: 100%;
      overflow: hidden;
      font-family: "DM Sans", sans-serif;
      -webkit-font-smoothing: antialiased;
      text-rendering: optimizeLegibility;
    }

    body.theme-dark {
      background:
        radial-gradient(circle at top, rgba(121, 178, 42, 0.16), transparent 34%),
        linear-gradient(180deg, #071006 0%, #000000 100%);
      color: var(--cream);
    }

    body.theme-light {
      background:
        radial-gradient(circle at top, rgba(151, 197, 108, 0.2), transparent 34%),
        linear-gradient(180deg, #fbfdf7 0%, #eef6e7 100%);
      color: var(--deep);
    }

    .wrap {
      width: 100%;
      height: 100vh;
      padding: 8px 8px 0;
      display: grid;
      grid-template-rows: auto 1fr;
      overflow: hidden;
    }

    .topline {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 4px 2px 10px;
      font-size: 10px;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: rgba(184, 217, 156, 0.88);
    }

    body.theme-light .topline {
      color: rgba(27, 101, 24, 0.78);
    }

    .scene {
      position: relative;
      min-height: 0;
      overflow: hidden;
      border-radius: 18px 18px 0 0;
      border: 1px solid rgba(121, 178, 42, 0.14);
      border-bottom: 0;
      isolation: isolate;
      contain: layout paint style;
      display: grid;
      grid-template-rows: 1fr auto;
      padding: 1rem 0.85rem 1.1rem;
      gap: 0.9rem;
      background: linear-gradient(180deg, rgba(8, 16, 8, 0.08) 0%, rgba(8, 16, 8, 0.02) 100%);
    }

    body.theme-light .scene {
      border-color: rgba(121, 178, 42, 0.18);
      background: linear-gradient(180deg, rgba(255, 255, 255, 0.18) 0%, rgba(255, 255, 255, 0.03) 100%);
    }

    .art-stage {
      position: relative;
      min-height: 0;
      display: grid;
      place-items: center;
      padding-block: clamp(1rem, 7%, 2rem);
      overflow: hidden;
      border-radius: 1rem;
      background:
        radial-gradient(circle at top, rgba(121, 178, 42, 0.12), transparent 44%),
        linear-gradient(180deg, rgba(9, 18, 8, 0.12) 0%, rgba(9, 18, 8, 0.02) 100%);
    }

    body.theme-light .art-stage {
      background:
        radial-gradient(circle at top, rgba(184, 217, 156, 0.22), transparent 44%),
        linear-gradient(180deg, rgba(255, 255, 255, 0.28) 0%, rgba(255, 255, 255, 0.08) 100%);
    }

    .art-frame {
      width: min(100%, 15rem);
      max-height: 100%;
      padding: 0.42rem;
      border-radius: 1rem;
      background: rgba(255, 255, 255, 0.88);
      border: 1px solid rgba(121, 178, 42, 0.22);
      box-shadow:
        0 0.8rem 1.6rem rgba(0, 0, 0, 0.16),
        0 0 0 1px rgba(255, 255, 255, 0.26) inset;
      overflow: hidden;
      transform: translate3d(0, 0, 0);
      animation: artDrift 4.4s ease-in-out infinite alternate;
      will-change: transform;
      backface-visibility: hidden;
    }

    body.theme-dark .art-frame {
      background: rgba(12, 20, 10, 0.88);
      border-color: rgba(151, 197, 108, 0.24);
      box-shadow:
        0 0.8rem 1.6rem rgba(0, 0, 0, 0.28),
        0 0 0 1px rgba(184, 217, 156, 0.05) inset;
    }

    .art-frame img {
      display: block;
      width: 100%;
      height: auto;
      max-height: calc(100vh - 12rem);
      object-fit: contain;
      border-radius: 0.8rem;
      image-rendering: auto;
      transform: translateZ(0);
      backface-visibility: hidden;
    }

    @keyframes artDrift {
      0% {
        transform: translate3d(0, clamp(3.8rem, 18%, 6.4rem), 0);
      }
      100% {
        transform: translate3d(0, clamp(-7.4rem, -28%, -4.8rem), 0);
      }
    }

    .caption {
      text-align: center;
      padding: 0 0.35rem;
    }

    .script {
      margin: 0;
      font-family: "Caveat", cursive;
      font-size: 1.85rem;
      line-height: 1;
      color: var(--soft);
    }

    body.theme-light .script {
      color: var(--green);
    }

    .copy {
      margin: 0.3rem 0 0;
      font-size: 0.73rem;
      line-height: 1.5;
      color: rgba(217, 233, 194, 0.72);
    }

    body.theme-light .copy {
      color: rgba(27, 101, 24, 0.68);
    }
  </style>
</head>
<body class="${themeClass}">
  <div class="wrap">
    <div class="topline">
      <span>matcha pets</span>
      <span>your art</span>
    </div>
    <div class="scene" aria-label="Matcha Pets artwork panel">
      <div class="art-stage">
        <div class="art-frame">
          <img src="${pixelArtUri}" alt="Matcha cup pixel art collage">
        </div>
      </div>
      <div class="caption">
        <p class="script">matcha pets</p>
        <p class="copy">Your matcha artwork is now the heart of this panel.</p>
      </div>
    </div>
  </div>
</body>
</html>`;
}
