// Only complete tool blocks may execute. Never invent missing input.
export function parseCompleteToolCalls(text) {
    const results = [];
    const valid = call => call && typeof call.name === 'string' && call.name.trim() &&
        (call.input === undefined || (call.input && typeof call.input === 'object' && !Array.isArray(call.input)));
    const add = value => {
        const calls = Array.isArray(value) ? value : [value];
        if (!calls.every(valid)) return;
        for (const call of calls) results.push({ name: call.name, input: call.input || {} });
    };
    const re = /```tool_call[ \t]*\r?\n?([\s\S]*?)```/gi;
    for (const match of String(text || '').matchAll(re)) {
        const raw = match[1].trim();
        if (!raw) continue;
        try { add(JSON.parse(raw)); continue; } catch {}
        try { add(raw.split(/\r?\n/).filter(line => line.trim()).map(line => JSON.parse(line))); } catch {}
    }
    return results;
}
export function normalizeLanguage(preference, hostLanguage) {
    return String(preference === 'auto' || !preference ? hostLanguage || 'en' : preference).toLowerCase().startsWith('ko') ? 'ko' : 'en';
}
