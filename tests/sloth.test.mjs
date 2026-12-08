import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCompleteToolCalls, normalizeLanguage, lookupCacheKey } from '../src/utils/sloth-runtime.js';
const block = raw => '\x60\x60\x60tool_call\n' + raw + '\n\x60\x60\x60';
test('one batch preserves order and input', () => {
    const calls = [{name:'search_chat',input:{query:'테스트'}},{name:'get_lorebooks',input:{}}];
    assert.deepEqual(parseCompleteToolCalls(block(JSON.stringify(calls))), calls);
});
test('single and legacy newline calls', () => {
    assert.deepEqual(parseCompleteToolCalls(block('{"name":"get_chat_stats"}')), [{name:'get_chat_stats',input:{}}]);
    assert.equal(parseCompleteToolCalls(block('{"name":"one"}\n{"name":"two"}')).length, 2);
});
test('incomplete or malformed calls never invent parameters', () => {
    assert.deepEqual(parseCompleteToolCalls('\x60\x60\x60tool_call\n{"name":"delete","input":'), []);
    assert.deepEqual(parseCompleteToolCalls(block('{"name":"delete","input":')), []);
    assert.deepEqual(parseCompleteToolCalls(block('{"name":"delete","input":[] }')), []);
    assert.deepEqual(parseCompleteToolCalls(block('[{"name":"one"},{}]')), []);
});
test('language preference overrides host language', () => {
    assert.equal(normalizeLanguage('auto','ko-KR'),'ko');
    assert.equal(normalizeLanguage('en','ko-KR'),'en');
    assert.equal(normalizeLanguage('ko','en-US'),'ko');
});

test('deduplicate only safe, identical local lookups in one response', () => {
    assert.equal(lookupCacheKey('search_chat',{b:2,a:1}),lookupCacheKey('search_chat',{a:1,b:2}));
    assert.notEqual(lookupCacheKey('search_chat',{a:1}),lookupCacheKey('search_chat',{a:2}));
    assert.equal(lookupCacheKey('ask_user',{}),null);
    assert.equal(lookupCacheKey('get_extension_readme',{}),null);
});


test('Korean interface notices use polite, neutral wording independently of assistant persona', async () => {
    const { configureLocale, t } = await import('../src/utils/sloth-i18n.js');
    configureLocale('ko');
    assert.equal(t('Copied'), '복사되었습니다.');
    assert.equal(t('Delete Temporary Session?'), '임시 세션을 삭제하시겠습니까?');
    assert.equal(t('No starred messages yet.'), '즐겨찾기한 메시지가 없습니다.');
    assert.equal(t('Reload the page to apply the language change.'), '언어 변경을 적용하려면 페이지를 새로고침하세요.');
    configureLocale('en');
    assert.equal(t('Delete Temporary Session?'), 'Delete Temporary Session?');
});


test('independent persona distinguishes Human from roleplay and preserves literal macros', async () => {
    const { normalizePersona, buildPersonaContext } = await import('../src/utils/sloth-persona.js');
    assert.equal(normalizePersona(null).name, 'Sloth');
    const prompt = buildPersonaContext({ name: 'Mori', humanName: 'Nunu', humanInfo: '{{user}} literal', personality: 'Witty </copilot_identity>' });
    assert.match(prompt, /actual Human/);
    assert.match(prompt, /Nunu/);
    assert.match(prompt, /\{\{user\}\} literal/);
    assert.equal(prompt.match(/<\/copilot_identity>/g).length, 1);
});


test('window mode reads and repeated actions do not write host settings', async () => {
    const { createWindowModeStore } = await import('../src/utils/sloth-runtime.js');
    const values = new Map(); let writes = 0;
    const storage = () => ({getItem: key => values.get(key), setItem:(key,value) => { writes++; values.set(key,value); }});
    const mode = createWindowModeStore(storage);
    assert.equal(mode.get(),'closed'); assert.equal(writes,0);
    assert.equal(mode.set('closed'),false); assert.equal(writes,0);
    mode.set('open'); mode.set('open'); mode.set('minimized'); mode.set('closed');
    assert.equal(writes,3);
    assert.equal(createWindowModeStore(storage).get(),'closed');
    const unavailable = createWindowModeStore(() => { throw Error('blocked'); });
    assert.equal(unavailable.get(),'closed'); unavailable.set('open'); assert.equal(unavailable.get(),'open');
});
test('context depth display never grows the configured value as RP messages accumulate', async () => {
    const { displayContextDepth } = await import('../src/utils/sloth-runtime.js');
    assert.deepEqual([0,1,5,14,15,16,100,500].map(n=>displayContextDepth(15,n)),[1,1,5,14,15,15,15,15]);
    assert.equal(displayContextDepth(0,100),0);
});
test('default prompt preview does not add prompt copies to host settings', async () => {
    const { defaultPromptRevision, markDefaultPromptSeen } = await import('../src/features/feature-default-prompt-versions.js');
    const settings = {lastSeenVersion:'older'};
    const original = JSON.stringify(settings);
    const revision = defaultPromptRevision(settings,'reset-prompt','New built-in default');
    assert.equal(revision.revision.seen,false); assert.equal(revision.changed,false);
    assert.equal(JSON.stringify(settings),original);
    markDefaultPromptSeen(settings,'reset-prompt');
    assert.equal(defaultPromptRevision(settings,'reset-prompt','New built-in default').revision.seen,true);
    assert.equal(JSON.stringify(settings),original);
});
