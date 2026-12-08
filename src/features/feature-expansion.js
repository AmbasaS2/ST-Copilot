import { localizedAction } from '../ui/ui-expansion.js';
import { t as uiText } from '../utils/sloth-i18n.js';
import { icon } from '../ui/ui-icons.js';
import { t } from '../utils/sloth-i18n.js';
import { getSettings, saveSettings, getCopilotData, ensureCopilotData, isCopilotDataReady, getCurrentSession, getActiveSession, getChatBucket } from '../session.js';
import {
    openContextPins,
    pinRoleplayMessage,
    addContextPin,
    getContextPins,
    toggleRoleplayPin,
    syncMessageContextPins,
    syncPinButton,
} from './feature-context-pins.js';
import { openMemoryManager, expireTemporaryMemories } from './feature-memory.js';
import { openJournalHistory } from './feature-journal-history.js';
import { openSessionOrganizer } from './feature-session-organizer.js';
import { openCommandPalette, setupCommandPalette } from '../ui/ui-command-palette.js';
import { action, el, toggle, setCopilotMenuOpen } from '../ui/ui-expansion.js';

export function setupExpansion() {
    const refreshContextCount = () => {
        if (document.getElementById('scp-window')?.style.display !== 'flex') return;
        import('../ui/ui-chat.js').then(ui => ui.updateMsgCount(getActiveSession(false)));
    };
    for (const event of ['scp-settings-updated', 'scp-context-pins-updated', 'scp-session-updated'])
        document.addEventListener(event, refreshContextCount);
    const menu = document.getElementById('scp-menu-panel');
    const groups = {};
    for (const [key, title] of [
        ['conversation', 'Conversation tools'],
        ['managers', 'Managers'],
        ['context', 'Context & world'],
        ['history', 'History & actions'],
    ]) {
        const group = el('section', null, 'scp-menu-section');
        group.append(el('div', t(title), 'scp-menu-section-title'));
        groups[key] = group;
    }
    const menuLabel = (label, description) => {
        const copy = el('span', null, 'scp-menu-copy');
        copy.append(el('span', t(label), 'scp-menu-label'), el('small', t(description), 'scp-menu-description'));
        return copy;
    };
    const existing = (id, label, name, group, description) => {
        const button = document.getElementById(id);
        if (!button) return;
        button.replaceChildren(icon(name), menuLabel(label, description));
        groups[group].append(button);
    };
    for (const [id, label, glyph, description] of [
        ['scp-inspect-btn', 'Inspect', 'search', 'See exactly what will be sent to the AI.'],
        ['scp-regen-btn', 'Regen', 'reset', 'Generate another answer to the last Copilot message.'],
        ['scp-qp-toggle-btn', 'Quick Prompts', 'plus', 'Show or hide saved quick prompts near the input.'],
        ['scp-fav-btn', 'Favorites', 'pin', 'View messages you have starred.'],
    ]) {
        existing(id, label, glyph, 'conversation', description);
        document.getElementById(id)?.addEventListener('click', () => setCopilotMenuOpen(false));
    }
    existing('scp-menu-char-item', 'Character Manager', 'user', 'managers', 'View and edit character cards.');
    existing('scp-menu-lb-item', 'Lorebook Manager', 'book', 'managers', 'View and edit lorebook entries.');
    existing('scp-menu-journal-item', 'Journal', 'history', 'history', 'Review changes, proposals, and undo history.');
    const addMenu = (label, name, group, description, run) => {
        const button = action(
            '',
            async () => {
                setCopilotMenuOpen(false);
                await run();
            },
            'scp-menu-item',
        );
        button.append(icon(name), menuLabel(label, description));
        groups[group].append(button);
    };
    addMenu('Memory Manager', 'memory', 'managers', 'Manage information remembered by Copilot.', () => openMemoryManager());
    existing('scp-menu-prompt-item', 'Prompt Manager', 'file', 'managers', 'View and edit SillyTavern preset prompts.');
    addMenu('Lorebook Knowledge Graph', 'graph', 'context', 'Explore connections between lorebook entries.', () =>
        import('./feature-lorebook-graph.js').then((m) => m.openLorebookGraph()),
    );
    addMenu('Activation Inspector', 'activity', 'context', 'Inspect lorebook keywords and activation conditions.', () =>
        import('./feature-activation-inspector.js').then((m) => m.openActivationInspector()),
    );
    addMenu('Context Pins', 'pin', 'context', 'Keep selected messages and entries in the AI context.', () => openContextPins());
    addMenu('Command Palette', 'terminal', 'history', 'Search conversations and open tools by name.', () => openCommandPalette());
    addMenu('Sessions & Tags', 'tag', 'history', 'Organize Copilot conversations with tags.', () => openSessionOrganizer());

    if (menu) menu.replaceChildren(...Object.values(groups));
    const menuTrigger = document.getElementById('scp-menu-trigger');
    menu?.setAttribute('role', 'menu');
    menuTrigger?.setAttribute('aria-haspopup', 'menu');
    menuTrigger?.setAttribute('aria-expanded', 'false');
    for (const button of menu?.querySelectorAll('button') || []) button.setAttribute('role', 'menuitem');
    menuTrigger?.addEventListener('click', (event) => {
        const bounds = menuTrigger.getBoundingClientRect(),
            windowBounds = menuTrigger.closest('.scp-window')?.getBoundingClientRect();
        if (menu)
            menu.style.maxHeight =
                Math.max(
                    120,
                    Math.min(
                        innerHeight - bounds.bottom - 14,
                        (windowBounds?.bottom || innerHeight) - bounds.bottom - 12,
                    ),
                ) + 'px';
        menuTrigger.setAttribute('aria-expanded', String(menu?.classList.contains('open')));
        if (event.detail === 0 && menu?.classList.contains('open')) menu.querySelector('button')?.focus();
    });
    menu?.addEventListener('keydown', (event) => {
        const buttons = [...menu.querySelectorAll('button')],
            index = buttons.indexOf(document.activeElement);
        if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
            event.preventDefault();
            buttons[
                event.key === 'Home'
                    ? 0
                    : event.key === 'End'
                      ? buttons.length - 1
                      : (index + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length
            ]?.focus();
        }
        if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            setCopilotMenuOpen(false);
            menuTrigger?.focus();
        }
    });
    document
        .getElementById('scp-new-sess-btn')
        ?.after(
            localizedAction('Organize Sessions', () => openSessionOrganizer(), 'scp-sess-new-btn'),
        );
    const mobile = document.getElementById('extensionsMenu');
    if (mobile && !document.getElementById('scp-palette-global')) {
        const button = localizedAction(
            'Copilot Search & Commands',
            () => openCommandPalette(),
            'list-group-item flex-container flexGap5',
        );
        button.prepend(icon('terminal'));
        button.id = 'scp-palette-global';
        mobile.append(button);
    }
    const memoryPane = document.getElementById('scp-sp-pane-memory');
    if (memoryPane) {
        memoryPane.prepend(
            action('Open Memory Manager', () => openMemoryManager()),
        );
    }
    const updateViewport = () => {
        const viewport = window.visualViewport;
        document.documentElement.style.setProperty(
            '--scp-viewport-height',
            (viewport?.height || window.innerHeight) + 'px',
        );
        document.documentElement.style.setProperty('--scp-viewport-top', (viewport?.offsetTop || 0) + 'px');
    };
    window.visualViewport?.addEventListener('resize', updateViewport);
    window.visualViewport?.addEventListener('scroll', updateViewport);
    window.addEventListener('resize', updateViewport);
    updateViewport();
    let scheduled = false;
    const addPins = () => {
        scheduled = false;
        if (!getSettings().enabled || !getSettings().slothRoleplayPins) return;
        const ctx = SillyTavern.getContext(), pins = getContextPins();
        for (const message of document.querySelectorAll('#chat .mes[mesid]')) {
            const controls = message.querySelector('.mes_buttons');
            if (!controls) continue;
            const old = controls.querySelector('.scp-rp-pin');
            const record = ctx.chat?.[Number(message.getAttribute('mesid'))];
            const pinned = pins.some(
                (pin) =>
                    pin.type === 'roleplay' &&
                    record &&
                    (pin.source.stamp
                        ? String(record.send_date ?? '') === pin.source.stamp &&
                          record.name === pin.source.name
                        : record.mes === pin.source.original && record.name === pin.source.name),
            );
            if (old) {
                syncPinButton(old, pinned);
                continue;
            }
            const button = action(
                '',
                () => {
                    const pinned = toggleRoleplayPin(Number(message.getAttribute('mesid')));
                    globalThis.toastr?.success(pinned ? 'Message pinned to Copilot context.' : 'Message unpinned.');
                },
                'mes_button scp-rp-pin',
            );
            syncPinButton(button, pinned);
            controls.append(button);
        }
    };
    document.addEventListener('scp-context-pins-updated', () => {
        addPins();
        const pins = getContextPins(), session = getActiveSession(false);
        for (const button of document.querySelectorAll('.scp-copilot-pin')) {
            const pinned = pins.some(pin => pin.type === 'copilot' && pin.source.sessionId === session?.id && pin.source.messageId === button.dataset.messageId);
            syncPinButton(button, pinned);
        }
        for (const button of document.querySelectorAll('.scp-picker-pin')) {
            const record = SillyTavern.getContext().chat?.[Number(button.dataset.index)];
            syncPinButton(button, !!record && pins.some(pin => pin.type === 'roleplay' && (pin.source.stamp
                ? pin.source.stamp === String(record.send_date ?? '') && pin.source.name === record.name
                : pin.source.original === record.mes && pin.source.name === record.name)));
        }
    });
    document.addEventListener('scp-session-updated', () => syncMessageContextPins());
    const schedulePins = () => {
        if (scheduled || !isCopilotDataReady() || !getSettings().enabled || !getSettings().slothRoleplayPins) return;
        scheduled = true;
        requestAnimationFrame(addPins);
    };
    let pinsEnabled = !!getSettings().slothRoleplayPins && !!getSettings().enabled;
    document.addEventListener('scp-settings-updated', () => {
        const enabled = !!getSettings().slothRoleplayPins && !!getSettings().enabled;
        if (enabled === pinsEnabled) return;
        pinsEnabled = enabled;
        if (enabled) ensureCopilotData().then(schedulePins).catch(() => {});
        else document.querySelectorAll('#chat .scp-rp-pin').forEach(button => button.remove());
    });
    if (pinsEnabled) ensureCopilotData().then(schedulePins).catch(() => {});
    document.addEventListener('scp-data-status', () => { if (isCopilotDataReady()) schedulePins(); });
    const ctx = SillyTavern.getContext(),
        types = ctx.event_types || ctx.eventTypes || {};
    for (const name of ['MESSAGE_RECEIVED', 'MESSAGE_SENT', 'MESSAGE_DELETED', 'MESSAGE_EDITED', 'MESSAGE_UPDATED', 'MESSAGE_SWIPED', 'CHAT_CHANGED', 'USER_MESSAGE_RENDERED', 'CHARACTER_MESSAGE_RENDERED', 'MORE_MESSAGES_LOADED'])
        if (types[name])
            ctx.eventSource?.on(types[name], (index) => {
                try {
                    if (!isCopilotDataReady() || !getSettings().enabled) return;
                    if (getCopilotData().contextPins?.length) syncMessageContextPins(name === 'MESSAGE_SWIPED' ? { roleplaySwipedIndex: Number(index) } : {});
                    expireTemporaryMemories();
                    schedulePins();
                } catch (error) {
                    console.warn('ST-Copilot: memory expiration could not be recorded', error);
                }
            });
    setupCommandPalette();
}
