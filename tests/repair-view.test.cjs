const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function view() {
  const elements = {};

  const el = id => (elements[id] ??= {});

  const calls = [];
  const views = [];
  const Homey = {
    __: k => k,
    emit: (name, args, callback) => calls.push({name, callback}),
    showView: v => views.push(v),
    error: () => {},
  };
  const context = {document: {getElementById: el}, Homey};
  for (const file of ['token_and_key', 'login_credentials']) {
    const html = fs.readFileSync(
      __dirname + '/../drivers/airco/repair/' + file + '.html',
      'utf8',
    );
    vm.runInNewContext(
      html.match(/<script[^>]*>([\s\S]*?)<\/script>/)[1],
      context,
    );
  }
  return {el, calls, views, context, button: el('repair-connect')};
}

test('repair waits for user, avoids duplicate discovery and supports retry', () => {
  const {button, calls, el} = view();
  assert.equal(calls.length, 0);
  button.onclick();
  button.onclick();
  assert.equal(calls.length, 1);
  assert.equal(calls[0].name, 'reinitializeDevice');
  calls[0].callback(null, null);
  assert.equal(button.disabled, false);
  button.onclick();
  calls[1].callback(new Error('offline'));
  assert.equal(button.disabled, false);
  button.onclick();
  calls[2].callback(null, {repaired: true});
  assert.equal(el('repair-status').textContent, 'repair.connected');
});
test('repair routes rejected credentials to account login', () => {
  const {button, calls, views} = view();
  button.onclick();
  calls[0].callback(null, {credentialsRejected: true});
  assert.deepEqual(views, ['login_credentials']);
});
test('manual repair offers account login without overlay when both fields are empty', () => {
  const {button, calls, views, el, context} = view();
  button.onclick();
  calls[0].callback(null, {host: '192.0.2.1'});
  assert.equal(el('token-and-key').hidden, false);
  assert.equal(el('ipaddress').value, '192.0.2.1');
  context.enterTokenAndKey({preventDefault() {}});
  assert.deepEqual(views, ['login_credentials']);
});
