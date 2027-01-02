const root = getComputedStyle(document.documentElement);
const token = (name: string) => root.getPropertyValue('--' + name).trim();
const colors = {
  frame: 'Workspace navigation', primary: 'Indicators and focus', secondary: 'Illustration and highlights',
  accent: 'Primary action', selected: 'Selected navigation', background: 'Page background',
  ink: 'Primary text', muted: 'Supporting text', canvas: 'Cards and fields', surface: 'Secondary controls',
  'on-accent': 'Action text', link: 'Links on light surfaces', wash: 'Priority and progress panels',
  line: 'Dividers', 'control-border': 'Control boundaries', danger: 'Destructive actions',
  fresh: 'Current or empty source', warning: 'Outdated or unavailable source', sample: 'Sample data'
};
function add(parent: Element, tag: string, text: string, className?: string) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.textContent = text;
  parent.append(node);
  return node;
}
for (const [index, [name, use]] of Object.entries(colors).entries()) {
  const hex = token(name).toUpperCase();
  if (index < 6) {
    const swatch = add(document.querySelector<HTMLElement>('#core')!, 'div', '', 'swatch');
    add(swatch, 'i', '', index >= 3 ? 'light' : '').style.background = hex;
    add(swatch, 'span', name[0].toUpperCase() + name.slice(1));
    add(swatch, 'small', hex);
  }
  const row = add(document.querySelector<HTMLElement>('#tokens')!, 'div', '', 'ruler');
  add(row, 'i', '').style.background = hex;
  const label = add(row, 'div', '');
  add(label, 'code', '--' + name);
  add(label, 'br', '');
  add(label, 'small', use);
  add(row, 'small', hex);
}
for (const name of ['space-1','space-2','space-3','space-4','space-5','space-6','space-7','space-8','space-10',
                    'radius-control','radius-group','radius-panel','rail','column','wide']) {
  const row = add(document.querySelector<HTMLElement>('#scale')!, 'div', '', 'ruler');
  const value = token(name);
  const bar = add(row, 'i', '');
  bar.style.width = 'min(100%, ' + value + ')';
  if (name.startsWith('radius')) {
    bar.style.height = '32px';
    bar.style.width = '44px';
    bar.style.borderRadius = value;
  } else if (!name.startsWith('space')) bar.hidden = true;
  add(row, 'code', '--' + name);
  add(row, 'small', value);
}
const specimens = document.querySelectorAll('#type .specimen');
function measure() {
  for (const row of specimens) {
    const style = getComputedStyle(row.firstElementChild!);
    const label = row.lastElementChild as HTMLElement;
    label.dataset.role ||= label.textContent;
    label.textContent = label.dataset.role;
    add(label, 'span', ' · ', 'separator');
    add(label, 'span', style.fontSize + ' / ' + style.fontWeight);
  }
}
measure();
window.addEventListener('resize', measure);
const calendar = document.querySelector<HTMLElement>('#calendar')!;
const events = calendar.querySelector<HTMLElement>('.schedule')!;
const sessions = [...events.children];
const source = calendar.querySelector<HTMLElement>('.source')!;
const messages: Record<string, string> = {
  empty: 'No upcoming events today.',
  outdated: 'Outdated source. Refresh needed for today’s review.',
  unavailable: 'Calendar unavailable.'
};
const control = document.querySelector<HTMLSelectElement>('#state')!;
control.addEventListener('change', () => {
  const state = control.value;
  source.dataset.state = state;
  calendar.querySelector<HTMLElement>('.count')!.textContent = state === 'current' ? String(sessions.length) : '';
  source.textContent = state === 'unavailable' ? 'Calendar' :
    'Calendar · Refreshed ' + (state === 'outdated' ? 'yesterday, 9:00 AM' : '9:00 AM');
  events.replaceChildren();
  if (state === 'current') events.append(...sessions);
  else add(events, 'li', messages[state], 'message');
  showMarkup();
});
const previews: Record<string,string[]> = {
  saved:['Reported progress · 2025','78,000 USD','Studio review · 2026-01-05 · assistant'],
  signin:['Local workspace','Sign in','Use your local reviewer token.'],
  loading:['Local workspace','Loading workspace…',''],
  empty:['Local workspace','No goals yet','Create one to start tracking progress.'],
  unavailable:['Connection','Workspace unavailable','Reload to check what was saved.'],
  conflict:['Synthetic studio data','Set minimum milestone','Allow for seasonal demand.'],
  pending:['Synthetic studio data','Set minimum milestone','Allow for seasonal demand.']
};
const states = document.querySelector<HTMLSelectElement>('#goal-state')!;
states.addEventListener('change', () => {
  ['note','value','detail'].forEach((key,i) => {
    document.querySelector('#goal-'+key)!.textContent=previews[states.value][i];
  });
  const conflict = states.value === 'conflict';
  document.querySelector<HTMLElement>('#goal-compare')!.hidden = !conflict && states.value !== 'pending';
  document.querySelector<HTMLElement>('#goal-conflict')!.hidden = !conflict;
  if (conflict) document.querySelector<HTMLElement>('.review-error')!.focus();
  showMarkup();
});
document.querySelector('#example-verdict')!.addEventListener('submit', event => event.preventDefault());
document.querySelector('.review-error button')!.addEventListener('click', () => {
  states.value = 'saved';
  states.dispatchEvent(new Event('change'));
  states.focus();
});
const areaStates: Record<string,string[]> = {
  saved:['Saved. Workspace refreshed.','Interview a buyer · Due today','Test a forecasting studio · Business · Finance'],
  signin:['Sign in to your workspace','Use your local reviewer token.','Reloading the page clears the token.'],
  loading:['Loading workspace…','',''],
  empty:['No matching work due.','No projects linked to this area.','Link an existing project.'],
  unassigned:['Unassigned projects','Test a forecasting studio','Create an area to organize your projects.'],
  unavailable:['Workspace unavailable.','Reload to check what was saved.',''],
  pending:['Test a forecasting studio · Studio assistant','Track revenue work in both areas.','Evidence · filing'],
  conflict:['This record changed.','Reload and check the latest version before deciding.','']
};
const areaState = document.querySelector<HTMLSelectElement>('#area-state')!;
areaState.addEventListener('change', () => {
  ['title','note','detail'].forEach((key,i) => {
    document.querySelector('#area-'+key)!.textContent=areaStates[areaState.value][i];
  });
  document.querySelector<HTMLElement>('#area-compare')!.hidden=areaState.value!=='pending';
  showMarkup();
});
const periods = document.querySelectorAll('#area-examples .period button');
periods.forEach((button,i) => button.addEventListener('click', () => {
  periods.forEach(other => other.setAttribute('aria-pressed', String(button === other)));
  document.querySelector('#area-range')!.textContent = i ? '2026-01-05 – 2026-01-11 · UTC' : 'Due through 2026-01-05 · UTC';
  showMarkup();
}));
function showMarkup() {
  for (const block of document.querySelectorAll('pre')) {
    block.textContent = [...block.closest('section')!.querySelectorAll('.example')].map(node => node.innerHTML.trim()).join('\n');
  }
}
showMarkup();
function markLocation() {
  for (const link of document.querySelectorAll<HTMLAnchorElement>('.workspace-nav a')) {
    if (link.hash === (location.hash || '#color')) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  }
}
window.addEventListener('hashchange', markLocation);
markLocation();

import { createRoot } from 'react-dom/client';
import { createElement } from 'react';
import { DiagramExample } from './ui/knowledge/Diagram.tsx';
createRoot(document.querySelector('#diagram-demo')!).render(createElement(DiagramExample));

import { AccessExample } from './ui/account/AccessExample';
createRoot(document.querySelector('#access-demo')!).render(createElement(AccessExample));

import { LibraryExample } from './ui/library/LibraryExample';
createRoot(document.querySelector('#library-row')!).render(createElement(LibraryExample,{prefix:"../../"}));

import { FilingExample } from './ui/filing/FilingExample';
createRoot(document.querySelector('#filing-demo')!).render(createElement(FilingExample));
