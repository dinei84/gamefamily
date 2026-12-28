import { expect, test } from 'vitest';
import { cleanCode, codeFromLocation, shareUrl } from '../../src/platform/roomUrl';

test('lê o código do caminho ou da busca', () => {
  expect(codeFromLocation({ pathname: '/sala/abcd', search: '' })).toBe('ABCD');
  expect(codeFromLocation({ pathname: '/sala/ABCD/', search: '' })).toBe('ABCD');
  expect(codeFromLocation({ pathname: '/', search: '?sala=abcd' })).toBe('ABCD');
  expect(codeFromLocation({ pathname: '/', search: '' })).toBe('');
  expect(codeFromLocation({ pathname: '/sala/AB', search: '' })).toBe('');
});

test('limpa o que não pode ser código', () => {
  expect(cleanCode(' ab-c0d ef')).toBe('ABCD');
});

const at = (href: string) => new URL(href);

test('em localhost o convite usa o endereço da rede', () => {
  expect(shareUrl('ABCD', at('http://localhost:3000/'), ['http://192.168.0.5:3000', 'http://10.0.0.1:3000'])).toBe('http://192.168.0.5:3000/sala/ABCD');
  expect(shareUrl('ABCD', at('http://127.0.0.1:3000/'), [])).toBeNull();
});

test('em desenvolvimento mantém a porta do Vite', () => {
  expect(shareUrl('ABCD', at('http://localhost:5173/'), ['http://192.168.0.5:3000'], true)).toBe('http://192.168.0.5:5173/sala/ABCD');
});

test('fora de localhost usa o endereço que já funcionou', () => {
  expect(shareUrl('ABCD', at('http://192.168.0.9:3000/x'), ['http://10.0.0.1:3000'])).toBe('http://192.168.0.9:3000/sala/ABCD');
});
