// Run with: node userscripts/test-multiselect.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

async function run(responses) {
    const calls = [];
    const errors = [];
    let refreshed = false;
    const source = fs.readFileSync(`${__dirname}/reactflux-multiselect-categories.user.js`, 'utf8')
        .replace('    installControls();\n})();', '    globalThis.testHooks = { markCategories, selected };\n})();');
    const context = {
        document: {
            head: { appendChild() {} },
            body: {},
            createElement: () => ({}),
            querySelectorAll: (selector) => selector === 'button:has(svg.arco-icon-refresh)'
                ? [{ disabled: false, closest: () => null, click() { refreshed = true; } }]
                : [],
        },
        MutationObserver: class { observe() {} },
        localStorage: { getItem: () => JSON.stringify({ server: 'https://example.test/', token: 'secret' }) },
        console: { error: (...args) => errors.push(args) },
        fetch: async (url, options) => {
            calls.push({ url, options });
            return responses[calls.length - 1];
        },
    };
    vm.runInNewContext(source, context);
    const { markCategories, selected } = context.testHooks;
    selected.set('1', 'One');
    selected.set('2', 'Two');
    await markCategories([{ id: '1', name: 'One' }, { id: '2', name: 'Two' }]);
    return { calls, errors, refreshed, selected };
}

(async () => {
    const success = await run([{ ok: true }, { ok: true }]);
    assert.equal(success.calls[0].url, 'https://example.test/v1/categories/1/mark-all-as-read');
    assert.equal(success.calls[0].options.method, 'PUT');
    assert.equal(success.calls[0].options.headers['X-Auth-Token'], 'secret');
    assert.equal(success.calls.length, 2);
    assert.equal(success.selected.size, 0);
    assert.equal(success.refreshed, true);

    const failure = await run([{ ok: true }, { ok: false, status: 500 }]);
    assert.equal(failure.selected.size, 2);
    assert.equal(failure.refreshed, false);
    assert.equal(failure.errors.length, 2);
    assert.match(failure.errors[0][0], /Two/);
    console.log('Multiselect API success and partial failure tests passed.');
})().catch((error) => { console.error(error); process.exitCode = 1; });
