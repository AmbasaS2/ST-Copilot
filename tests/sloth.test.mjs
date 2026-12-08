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
