const GENERIC_LABELS = [
  ['delete', 'Delete'],
  ['trash', 'Delete'],
  ['edit', 'Edit'],
  ['pencil', 'Edit'],
  ['plus', 'Add'],
  ['add', 'Add'],
  ['minus', 'Remove'],
  ['remove', 'Remove'],
  ['close', 'Close'],
  ['times', 'Close'],
  ['gear', 'Configure'],
  ['cog', 'Configure'],
  ['dice', 'Flip'],
  ['d20', 'Flip'],
  ['coins', 'Flip'],
  ['comment', 'Chat'],
  ['book', 'Open Reference'],
  ['eye', 'View'],
  ['image', 'Choose Image'],
  ['portrait', 'Choose Portrait'],
  ['save', 'Save'],
  ['floppy', 'Save']
];

function rootElement(htmlOrElement) {
  if (!htmlOrElement) return null;
  if (htmlOrElement instanceof HTMLElement) return htmlOrElement;
  if (htmlOrElement?.querySelector) return htmlOrElement;
  return htmlOrElement?.[0] ?? null;
}

function labelFromButton(button) {
  const action = [
    button.dataset?.action,
    button.dataset?.cricAction,
    button.dataset?.stepNav,
    button.name,
    button.value,
    button.className,
    button.closest?.('[data-tab]')?.dataset?.tab
  ].filter(Boolean).join(' ').toLowerCase();

  for (const [needle, label] of GENERIC_LABELS) {
    if (action.includes(needle)) return label;
  }

  const icon = button.querySelector?.('i, svg');
  const iconClass = String(icon?.className?.baseVal || icon?.className || '').toLowerCase();
  for (const [needle, label] of GENERIC_LABELS) {
    if (iconClass.includes(needle)) return label;
  }

  const title = button.closest?.('[data-tab]')?.dataset?.tab;
  if (title) return `Open ${title}`;
  return 'Crichtonis control';
}

export function labelCrichtonisIconButtons(root) {
  const element = rootElement(root);
  if (!element) return;

  const scope = element.matches?.('.crichtonis, .creation-wizard-app, .cric-wizard')
    ? element
    : element.querySelector?.('.crichtonis, .creation-wizard-app, .cric-wizard') ?? element;

  for (const button of scope.querySelectorAll?.('button') ?? []) {
    const text = String(button.textContent || '').trim();
    const aria = String(button.getAttribute('aria-label') || '').trim();
    const title = String(button.getAttribute('title') || '').trim();
    if (text || aria || title) continue;
    const label = labelFromButton(button);
    button.setAttribute('aria-label', label);
    button.setAttribute('title', label);
  }
}

export function registerCrichtonisAccessibilityLabels() {
  const apply = (_app, htmlOrElement) => labelCrichtonisIconButtons(htmlOrElement);
  Hooks.on('renderActorSheet', apply);
  Hooks.on('renderItemSheet', apply);
  Hooks.on('renderApplicationV2', apply);
  Hooks.on('renderApplication', apply);
}
