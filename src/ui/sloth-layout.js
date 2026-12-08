import { t } from '../utils/sloth-i18n.js';
import { icon } from './ui-icons.js';

const groupSelector = '.scp-sp-group, .scp-settings-flat-section';
const headerSelector = ':scope > .scp-sp-group-title, :scope > .scp-settings-flat-title';
function setExpanded(group, expanded) {
    const button = group?.querySelector(':scope > .scp-sp-group-title > .scp-fold-toggle, :scope > .scp-settings-flat-title > .scp-fold-toggle');
    if (!button) return;
    group.classList.toggle('scp-folded', !expanded);
    button.setAttribute('aria-expanded', String(expanded));
}
export function revealSettingsControl(control) {
    for (let node = control; node; node = node.parentElement) {
        if (node.matches?.(groupSelector)) setExpanded(node, true);
        if (node.matches?.('details')) node.open = true;
    }
}
function reorder(parent, controls) {
    if (!parent) return;
    let cursor = parent.firstElementChild;
    for (const selector of controls) {
        const group = parent.querySelector(selector)?.closest(groupSelector);
        if (!group || group.parentElement !== parent) continue;
        if (group !== cursor) parent.insertBefore(group, cursor);
        cursor = group.nextElementSibling;
    }
}
function bindGroup(group, expanded) {
    const header = group.querySelector(headerSelector);
    if (!header || header.querySelector('button,input,select,a,textarea')) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'scp-fold-toggle';
    const title = document.createElement('span');
    title.className = 'scp-fold-label';
    while (header.firstChild) title.append(header.firstChild);
    button.append(title, icon('chevron','scp-fold-chevron'));
    header.append(button);
    setExpanded(group, expanded);
}
function bindRoot(root, groups, openGroups) {
    if (!root || root.dataset.slothFoldBound) return;
    root.dataset.slothFoldBound = '1';
    for (const group of groups) bindGroup(group, openGroups.has(group));
    root.addEventListener('click', event => {
        const button = event.target.closest?.('.scp-fold-toggle');
        if (!button || !root.contains(button)) return;
        setExpanded(button.closest(groupSelector), button.getAttribute('aria-expanded') !== 'true');
    });
}
export function setupSlothLayout() {
    const overlay = document.getElementById('scp-settings-overlay');
    const global = document.getElementById('scp-sp-pane-global');
    reorder(global, ['#scp-sp-enabled','#scp-sp-conn-source','#scp-sloth-persona-settings']);
    // Persona is itself a group, not a descendant control.
    const persona = document.getElementById('scp-sloth-persona-settings');
    const connection = global?.querySelector('#scp-sp-conn-source')?.closest(groupSelector);
    if (persona && connection) connection.after(persona);
    for (const id of ['scp-sp-enabled','scp-enabled']) {
        const label = document.getElementById(id)?.closest('label');
        const group = label?.closest(groupSelector);
        const header = group?.querySelector(headerSelector);
        if (header && label) header.after(label);
    }
    const open = new Set([global?.querySelector('#scp-sp-enabled')?.closest(groupSelector),connection,persona]);
    for (const paneId of ['prompts','session','memory','tools']) {
        const pane = document.getElementById('scp-sp-pane-'+paneId);
        const groups = pane?.querySelectorAll(':scope > .scp-sp-group') || [];
        if (groups.length) open.add(groups[0]);
        if (paneId === 'tools' || paneId === 'prompts') if (groups.length>1) open.add(groups[1]);
    }
    if (overlay) bindRoot(overlay, overlay.querySelectorAll('.scp-sp-tab-pane > .scp-sp-group'), open);
    for (const root of document.querySelectorAll('.st-copilot-settings')) {
        const groups = [...root.querySelectorAll('.scp-settings-flat-section')];
        bindRoot(root, groups, new Set(groups.slice(0,1)));
    }
    // Settings link opens the complete editor without adding another settings copy.
    document.getElementById('scp-open-full-settings')?.addEventListener('click', () => import('./ui-settings.js').then(m => m.openSettingsPanel()));
}
