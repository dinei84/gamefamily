import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { MIN_NODE, buildStamp, explainInstallError, installStamp, isNodeSupported, isUpToDate, parseArgs } from '../lib/launcher.mjs';

describe('versão do Node', () => {
  it('compara por número, não por texto', () => {
    assert.equal(isNodeSupported('v22.12.0', '22.12.0'), true);
    assert.equal(isNodeSupported('22.9.0', '22.12.0'), false);
    assert.equal(isNodeSupported('9.99.0', '22.12.0'), false);
    assert.equal(isNodeSupported('24.0.0', '22.12.0'), true);
    assert.equal(isNodeSupported('26.0.0-nightly', '22.12.0'), true);
  });

  it('exige o mesmo mínimo que o package.json', () => {
    const packageFile = fileURLToPath(new URL('../../package.json', import.meta.url));
    const { engines } = JSON.parse(fs.readFileSync(packageFile, 'utf8'));
    assert.equal(`${engines.node.replace('>=', '')}.0`, MIN_NODE);
  });
});

it('reconhece as opções e aponta as desconhecidas', () => {
  assert.deepEqual(parseArgs([]), { dev: false, reinstall: false, unknown: [] });
  assert.deepEqual(parseArgs(['--dev', '--reinstall', '--x']), { dev: true, reinstall: true, unknown: ['--x'] });
});

describe('o que precisa ser refeito', () => {
  let root;
  const write = (file, content) => {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), content);
  };

  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'game family '));
    write('package-lock.json', '{}');
    write('apps/web/src/main.tsx', 'a');
    write('packages/shared/src/index.ts', 'b');
  });
  afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

  it('reinstala quando o lock ou o sistema muda', () => {
    const before = installStamp(root, 'linux-x64');
    assert.equal(installStamp(root, 'linux-x64'), before);
    assert.notEqual(installStamp(root, 'win32-x64'), before);
    write('package-lock.json', '{"mudou":true}');
    assert.notEqual(installStamp(root, 'linux-x64'), before);
  });

  for (const file of ['apps/web/src/main.tsx', 'apps/web/src/novo.ts', 'packages/shared/src/index.ts', 'package-lock.json']) {
    it(`recompila quando muda ${file}`, () => {
      const before = buildStamp(root);
      write(file, 'mudou');
      assert.notEqual(buildStamp(root), before);
    });
  }

  it('não recompila por causa de testes, dist, node_modules ou servidor', () => {
    const before = buildStamp(root);
    for (const file of ['apps/web/test/a.test.ts', 'apps/web/dist/x.js', 'apps/web/node_modules/x.js', 'apps/server/src/index.ts']) {
      write(file, 'x');
    }
    assert.equal(buildStamp(root), before);
  });

  it('marcador ausente ou diferente significa desatualizado', () => {
    const marker = path.join(root, 'marcador');
    assert.equal(isUpToDate(marker, 'abc'), false);
    fs.writeFileSync(marker, 'abc\n');
    assert.equal(isUpToDate(marker, 'abc'), true);
    assert.equal(isUpToDate(marker, 'outro'), false);
  });
});

it('explica as falhas comuns de instalação', () => {
  assert.match(explainInstallError('npm error code ENOTFOUND'), /internet/);
  assert.match(explainInstallError('npm error code E407'), /internet/);
  assert.match(explainInstallError('npm error Exit handler never called!'), /internet/);
  assert.match(explainInstallError('npm error code ENOSPC'), /disco/);
  assert.match(explainInstallError('npm error code EPERM'), /gravar/);
  assert.match(explainInstallError('outra coisa'), /detalhes/);
});
