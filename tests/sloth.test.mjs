import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCompleteToolCalls, normalizeLanguage } from '../src/utils/sloth-runtime.js';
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
