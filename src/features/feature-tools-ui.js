import { normalizeToolRoundLimit } from '../utils/sloth-runtime.js';
import { openToolReference } from './feature-tool-reference.js';
import { DEFAULT_TOOLS_PROMPT, TOOL_DEFINITIONS } from '../constants.js';
import { escHtml } from '../utils/util-dom.js';
import { _dbgAdd } from '../utils/util-debug.js';
import { getSettings, saveSettings } from '../session.js';
import { t } from '../utils/sloth-i18n.js';
const catalogUpdates = new WeakMap();

export function createToolCallEl(tc) {
    const item = document.createElement('div');
    item.className = 'scp-tool-call-item scp-inline-tool-call';
    item.dataset.toolId = tc.id;
    const def = TOOL_DEFINITIONS.find(d => d.name === tc.name);
    const iconClass = def?.icon || 'fa-screwdriver-wrench';

    const isWarning = tc.status === 'warning';
    const statusClass = tc.status === 'running' ? 'running' : tc.status === 'error' ? 'error' : isWarning ? 'warning' : 'done';
    const warningText = String(tc.result?.warning || (typeof tc.result === 'string' ? tc.result : ''));
    const skipped = /identical|duplicate|already.*(?:looked|read)|repeat/i.test(warningText) ? 'Repeated lookup' : /limit|rounds/i.test(warningText) ? 'Call limit reached' : /cancel/i.test(warningText) ? 'Lookup cancelled' : /stream/i.test(warningText) ? 'Needs streaming' : 'Unavailable';
    const statusLabel = tc.status === 'running' ? 'Running' : tc.status === 'error' ? 'Error' : isWarning ? skipped : 'Done';
    const colorStyle = isWarning ? 'color: var(--scp-warning, #ffb432);' : '';

    const spinnerHtml = tc.status === 'running' ? '<span class="scp-tool-spin">⟳</span> ' : '';
    const iconHtml = tc.status === 'running'
        ? '<span class="scp-tool-spin" style="font-size:11px">⟳</span>'
        : `<i class="fa-solid ${iconClass}" style="font-size:11px"></i>`;

    item.innerHTML = `<div class="scp-tool-call-header">
<div class="scp-tool-call-icon ${statusClass}" ${isWarning ? `style="${colorStyle}"` : ''}>${iconHtml}</div>
<div class="scp-tool-call-name">${escHtml(t(def?.label || tc.name))}</div>
<div class="scp-tool-call-status ${statusClass}" ${isWarning ? `style="${colorStyle}"` : ''}>${spinnerHtml}${escHtml(t(statusLabel))}</div>
<div class="scp-tool-call-chevron">▸</div>
</div>
<div class="scp-tool-call-body">
<div class="scp-tool-call-section-label">${t('Input')}</div>
<pre class="scp-tool-call-args">${escHtml(JSON.stringify(tc.input, null, 2))}</pre>
${tc.result !== undefined ? `<div class="scp-tool-call-section-label" style="margin-top:8px">${t('Result')}</div><pre class="scp-tool-call-result${tc.status === 'error' ? ' error-result' : ''}" ${isWarning ? `style="${colorStyle}"` : ''}>${escHtml(typeof tc.result === 'string' ? tc.result : JSON.stringify(tc.result, null, 2))}</pre>` : ''}
</div>`;
    item.querySelector('.scp-tool-call-header').addEventListener('click', () => {
        const isOpen = !item.classList.contains('open');
        _dbgAdd('TOOL_CALL_HEADER_TOGGLE', { toolId: tc.id, open: isOpen });
        item.classList.toggle('open');
    });
    return item;
}

export function postProcessToolCalls(containerEl, toolCalls) {
    if (!toolCalls || !toolCalls.length) return;
    containerEl.querySelectorAll('.scp-tool-call-ph').forEach((ph) => {
        const idx = parseInt(ph.dataset.tcid, 10);
        const tc = toolCalls[idx];
        if (tc) ph.replaceWith(createToolCallEl(tc));
    });

    const allTCs = [...containerEl.querySelectorAll('.scp-inline-tool-call')];
    allTCs.forEach(tc => tc.classList.remove('scp-tc-chain-start','scp-tc-chain-mid','scp-tc-chain-end'));

    let i = 0;
    while (i < allTCs.length) {
        let end = i;
        while (end + 1 < allTCs.length) {
            let sib = allTCs[end].nextSibling;
            while (sib && ((sib.nodeType === Node.TEXT_NODE && !sib.textContent.trim()) || sib.tagName === 'BR')) {
                sib = sib.nextSibling;
            }
            if (sib === allTCs[end + 1]) end++; else break;
        }
        if (end > i) {
            for (let j = i; j <= end; j++) {
                if (j === i) allTCs[j].classList.add('scp-tc-chain-start');
                else if (j === end) allTCs[j].classList.add('scp-tc-chain-end');
                else allTCs[j].classList.add('scp-tc-chain-mid');
            }
        } else {
            allTCs[i].classList.add('scp-tc-chain-start', 'scp-tc-chain-end');
        }
        i = end + 1;
    }
}

export function setupToolsSettingsUI() {
    const s = getSettings();
    const listEl = document.getElementById('scp-sp-tools-list');
    if (!listEl) return;

    const existing = catalogUpdates.get(listEl);
    if (existing) {
        const ta = document.getElementById('scp-sp-tools-prompt');
        if (ta) ta.value = s.toolsSystemPrompt || DEFAULT_TOOLS_PROMPT;
        const enabled = document.getElementById('scp-sp-tools-enabled');
        if (enabled) enabled.checked = !!s.toolsEnabled;
        const rounds = document.getElementById('scp-sp-tools-max-rounds');
        if (rounds) rounds.value = normalizeToolRoundLimit(s.toolsMaxRounds);
        existing();
        return;
    }
    const ta = document.getElementById('scp-sp-tools-prompt');
    if (ta) {
        ta.value = s.toolsSystemPrompt || DEFAULT_TOOLS_PROMPT;
        // Storing the default text would freeze users on it: keep '' (= "use built-in default") instead.
        ta.addEventListener('input', () => { getSettings().toolsSystemPrompt = ta.value.trim() === DEFAULT_TOOLS_PROMPT.trim() ? '' : ta.value; saveSettings(); });
    }



    const setC = (id, val) => { const el = document.getElementById(id); if (el) el.checked = !!val; };
    const setV = (id, val) => { const el = document.getElementById(id); if (el) el.value = val ?? ''; };
    setC('scp-sp-tools-enabled', s.toolsEnabled);
    setV('scp-sp-tools-max-rounds', normalizeToolRoundLimit(s.toolsMaxRounds));

    document.getElementById('scp-sp-tools-max-rounds')?.addEventListener('change', e => {
        const next = normalizeToolRoundLimit(e.target.value);
        e.target.value = next;
        if (getSettings().toolsMaxRounds !== next) { getSettings().toolsMaxRounds = next; saveSettings(); }
    });

    listEl.replaceChildren();
    const toolbar=document.createElement('div');toolbar.className='scp-tools-catalog-toolbar';
    const search=document.createElement('input');search.type='search';search.className='scp-sp-input';search.placeholder=t('Find a tool…');search.setAttribute('aria-label',t('Find an available tool'));
    const count=document.createElement('span');count.className='scp-tools-catalog-count';count.setAttribute('role','status');toolbar.append(search,count);listEl.append(toolbar);
    const cards=[];
    const update=()=>{
        const settings=getSettings(),streamingOff=settings.forceStreaming==='off',query=search.value.toLocaleLowerCase().trim();let visible=0,enabled=0,unavailableCount=0;
        for(const {tool,row,box,status,description} of cards){
            const unavailable=tool.id==='ask_user'&&streamingOff;
            box.disabled=unavailable||!settings.toolsEnabled;box.checked=settings[tool.settingKey]!==false;
            row.classList.toggle('is-enabled',settings.toolsEnabled&&box.checked&&!unavailable);row.classList.toggle('is-unavailable',unavailable||!settings.toolsEnabled);
            status.textContent=t(!settings.toolsEnabled?'Tools off':unavailable?'Needs streaming':box.checked?'Enabled':'Disabled');
            description.textContent=t(unavailable?'Enable streaming to let Copilot pause and ask you a question.':tool.description);
            row.hidden=!!query&&!(tool.label+' '+tool.description+' '+t(tool.label)+' '+t(tool.description)).toLocaleLowerCase().includes(query);
            if(!row.hidden)visible++;if(settings.toolsEnabled&&box.checked&&!unavailable)enabled++;if(settings.toolsEnabled&&unavailable&&box.checked)unavailableCount++;
        }
        count.textContent=(!settings.toolsEnabled?t('Tools off'):enabled+' / '+TOOL_DEFINITIONS.length+' '+t('available'))+(unavailableCount?' / '+unavailableCount+' '+t('needs streaming'):'')+(query?' / '+visible+' '+t('found'):'');
    };
    for (const tool of TOOL_DEFINITIONS) {
        const row=document.createElement('div');row.className='scp-tool-toggle-row scp-tool-card';
        row.innerHTML='<span class="scp-tool-card-icon" aria-hidden="true"><i class="fa-solid '+tool.icon+'"></i></span><span class="scp-tool-card-content"><span class="scp-tool-toggle-name">'+escHtml(t(tool.label))+'</span><span class="scp-tool-toggle-desc"></span><span class="scp-tool-card-status"></span></span><span class="scp-tool-card-switch"><input type="checkbox" id="scp-sp-tool-'+tool.id+'" aria-label="'+escHtml(t(tool.label))+'"><span aria-hidden="true"></span></span>';
        const box=row.querySelector('input'),status=row.querySelector('.scp-tool-card-status'),description=row.querySelector('.scp-tool-toggle-desc');
        box.addEventListener('change',()=>{getSettings()[tool.settingKey]=box.checked;saveSettings();});
        const details = document.createElement('button');
        details.type = 'button'; details.className = 'scp-action-btn scp-tool-reference-btn scp-purpose-info';
        details.title = t('View sent parameters and returned fields'); details.setAttribute('aria-label', t(tool.label) + ': ' + t('Parameters'));
        details.innerHTML = '<i class="fa-solid fa-circle-info" aria-hidden="true"></i>';

        details.addEventListener('click', event => { event.stopPropagation(); openToolReference(tool.name); });
        const actions = document.createElement('div'); actions.className = 'scp-tool-card-actions';
        actions.append(row.querySelector('.scp-tool-card-switch'), details);
        row.append(actions);
        row.querySelector('.scp-tool-card-content').addEventListener('click', () => { if (!box.disabled) { box.checked = !box.checked; box.dispatchEvent(new Event('change', { bubbles: true })); } });
        cards.push({tool,row,box,status,description});listEl.append(row);
    }
    search.addEventListener('input',update);
    document.addEventListener('scp-settings-updated',()=>{ if(listEl.getClientRects().length)update(); });
    for(const button of document.querySelectorAll('.scp-stream-btn:not(.scp-ov-stream-btn)'))button.addEventListener('click',update);
    catalogUpdates.set(listEl, update);
    update();
}

export async function executeAskUser(input, msgEl, { signal, isCurrent } = {}) {
    const question = input.question || t('Do you have any additional information?');
    const context = input.context || '';
    return new Promise(resolve => {
        const wrap = document.createElement('div');
        wrap.className = 'scp-tool-ask-wrap';
        let settled = false;
        let staleTimer = null;
        const settle = answer => {
            if (settled) return;
            settled = true;
            signal?.removeEventListener('abort', onAbort);
            if (staleTimer !== null) clearInterval(staleTimer);
            wrap.remove();
            resolve(answer);
        };
        const onAbort = () => settle(null);
        if (context) {
            const ctx = document.createElement('div');
            ctx.style.cssText = 'font-size:10px;color:var(--scp-text-muted);margin-bottom:6px;font-style:italic';
            ctx.textContent = context;
            wrap.appendChild(ctx);
        }
        const q = document.createElement('div');
        q.className = 'scp-tool-ask-question';
        q.textContent = question;
        wrap.appendChild(q);
        const inp = document.createElement('textarea');
        inp.className = 'scp-tool-ask-input';
        inp.placeholder = t('Your answer…');
        inp.rows = 2;
        wrap.appendChild(inp);
        const btn = document.createElement('button');
        btn.className = 'scp-tool-ask-submit';
        btn.textContent = t('Submit Answer');
        btn.addEventListener('click', () => {
            const answer = inp.value.trim();
            if (!answer) return;

            _dbgAdd('ASK_USER_SUBMIT', { question, answer });

            settle(answer);
        });
        inp.addEventListener('keydown', e => {
            if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); btn.click(); }
        });
        wrap.appendChild(btn);
        const body = msgEl?.querySelector('.scp-msg-body');
        if (body) body.appendChild(wrap);
        if (signal?.aborted) { settle(null); return; }
        signal?.addEventListener('abort', onAbort, { once: true });
        if (isCurrent || 'isConnected' in wrap) {
            const stale = () => {
                if ((isCurrent && !isCurrent()) || wrap.isConnected === false) settle(null);
            };
            stale();
            if (!settled) staleTimer = setInterval(stale, 250);
        }
        if (settled) return;
        inp.focus();
    });
}
