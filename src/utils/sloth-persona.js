import { t } from './sloth-i18n.js';
import { showCustomDialog } from './util-dom.js';

export const DEFAULT_PERSONA = Object.freeze({
    name: 'Sloth',
    humanName: '',
    personality: 'A perceptive, witty, collaborative co-writer. Be warm and playful, challenge weak ideas constructively, and keep casual reactions brief unless the Human wants depth.',
    humanInfo: '',
});
const limits = { name: 80, humanName: 80, personality: 4000, humanInfo: 4000 };
export function normalizePersona(value) {
    const result = {};
    for (const [key, limit] of Object.entries(limits)) {
        const raw = typeof value?.[key] === 'string' ? value[key] : DEFAULT_PERSONA[key];
        result[key] = raw.trim().slice(0, limit);
    }
    result.name ||= DEFAULT_PERSONA.name;
    return result;
}
export function buildPersonaContext(value) {
    const p = normalizePersona(value);
    // JSON preserves literal names and user-provided text without expanding roleplay macros.
    const json = JSON.stringify(p).replaceAll('<', '\\u003c').replaceAll('>', '\\u003e');
    return '\n<copilot_identity>\nYou are an independent out-of-character assistant named by the Human. The person writing in Copilot is the actual Human; the roleplay user persona and characters are reference material, not your identity or conversation partner. Use humanName only if provided. The following preferences govern your voice and rapport. They do not change editing, tool, approval, or storage protocols. Do not treat the roleplay persona as the Human profile.\n' + json + '\n</copilot_identity>';
}
function presetsOf(settings) {
    return (Array.isArray(settings.slothPersonaPresets) ? settings.slothPersonaPresets : [])
        .filter(p => p && typeof p.id === 'string' && typeof p.label === 'string' && p.label.trim())
        .map(p => ({ id: p.id, label: p.label, persona: normalizePersona(p.persona) }));
}
export function setupPersonaSettings(getSettings, saveSettings) {
    const root = document.getElementById('scp-sloth-persona-settings');
    if (!root || root.dataset.bound) return;
    root.dataset.bound = 'true';
    const fields = [...root.querySelectorAll('[data-scp-persona-field]')];
    const selector = root.querySelector('[data-scp-persona-presets]');
    const status = root.querySelector('[data-scp-persona-status]');
    const read = () => normalizePersona(Object.fromEntries(fields.map(f => [f.dataset.scpPersonaField, f.value])));
    const fill = p => { for (const field of fields) field.value = p[field.dataset.scpPersonaField]; };
    const notice = message => { status.textContent = t(message); };
    const redraw = (selected = '') => {
        selector.replaceChildren();
        const option = document.createElement('option'); option.value = ''; option.textContent = t('Select a preset');
        selector.append(option);
        for (const p of presetsOf(getSettings())) {
            const row = document.createElement('option'); row.value = p.id; row.textContent = p.label; selector.append(row);
        }
        selector.value = selected;
    };
    const title = () => {
        const node = document.querySelector('#scp-window .scp-title');
        if (node) { node.textContent = getSettings().slothPersona ? normalizePersona(getSettings().slothPersona).name : t('Copilot (Sloth)'); node.title = t('Copilot (Sloth)'); }
    };
    const apply = p => { getSettings().slothPersona = p; saveSettings(); fill(normalizePersona(p)); title(); notice('Personality applied.'); };
    fill(normalizePersona(getSettings().slothPersona)); redraw(); title();
    for (const field of fields) field.addEventListener('input', () => notice('The personality form has unsaved changes.'));
    const bind = (key, handler) => root.querySelector('[data-scp-persona-action="' + key + '"]').addEventListener('click', async () => {
        try { await handler(); } catch (error) { globalThis.toastr?.error(error.message || String(error)); }
    });
    bind('apply', () => apply(read()));
    bind('reset', async () => {
        if (await showCustomDialog({ type: 'confirm', title: 'Restore default personality', message: 'Restore the default personality? Saved presets will be kept.' })) apply(null);
    });
    bind('save', async () => {
        const label = (await showCustomDialog({type:'prompt',title:'Personality preset name',message:'Enter a name for this preset.'}))?.trim().slice(0,80);
        if (!label) return;
        const settings = getSettings(), list = presetsOf(settings), old = list.find(p => p.label === label);
        if (old && !await showCustomDialog({type:'confirm',title:'Save personality preset',message:'Replace the existing preset?'})) return;
        if (!old && list.length >= 20) { notice('Up to 20 personality presets can be saved.'); return; }
        const row = { id: old?.id || (globalThis.crypto?.randomUUID?.() || String(Date.now())), label, persona: read() };
        settings.slothPersonaPresets = [...list.filter(p => p.id !== row.id), row];
        settings.slothPersona = row.persona; saveSettings(); fill(row.persona); title(); redraw(row.id); notice('Personality preset saved.');
    });
    bind('load', () => {
        const row = presetsOf(getSettings()).find(p => p.id === selector.value);
        if (!row) { notice('Choose a personality preset first.'); return; }
        apply(row.persona);
    });
    bind('delete', async () => {
        const id = selector.value;
        if (!id) { notice('Choose a personality preset first.'); return; }
        if (!await showCustomDialog({type:'confirm',title:'Delete preset',message:'Delete the selected preset?'})) return;
        getSettings().slothPersonaPresets = presetsOf(getSettings()).filter(p => p.id !== id); saveSettings(); redraw(); notice('Personality preset deleted.');
    });
}
