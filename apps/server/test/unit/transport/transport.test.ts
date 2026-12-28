import type { NetworkInterfaceInfo } from 'node:os';
import { describe, expect, it } from 'vitest';
import { listLanAddresses } from '../../../src/transport/lan';
import { LatencyTracker } from '../../../src/transport/latency';
import { RateLimiter } from '../../../src/transport/rate-limiter';

describe('endereços da rede local', () => {
  const ipv4 = (address: string, internal = false) => ({ address, family: 'IPv4', internal }) as NetworkInterfaceInfo;
  const ipv6 = { address: 'fe80::1', family: 'IPv6', internal: false } as NetworkInterfaceInfo;

  it('prioriza redes domésticas e deixa interfaces virtuais por último', () => {
    const addresses = listLanAddresses({
      lo: [ipv4('127.0.0.1', true)],
      docker0: [ipv4('172.17.0.1')],
      'vEthernet (WSL)': [ipv4('192.168.200.1')],
      'Ethernet 2': [ipv4('192.168.56.1')],
      vpn: [ipv4('100.64.0.5')],
      eth1: [ipv4('172.20.0.8')],
      eth0: [ipv4('10.0.0.7')],
      'Wi-Fi': [ipv6, ipv4('192.168.0.10')],
      desligada: [ipv4('169.254.3.4')],
    });
    expect(addresses.slice(0, 4)).toEqual(['192.168.0.10', '10.0.0.7', '172.20.0.8', '100.64.0.5']);
    expect(addresses.slice(4).sort()).toEqual(['172.17.0.1', '192.168.200.1', '192.168.56.1']);
  });

  it('sem rede, devolve lista vazia', () => {
    expect(listLanAddresses({ lo: [ipv4('127.0.0.1', true)], nada: undefined })).toEqual([]);
  });
});

describe('medição de latência', () => {
  it('usa metade da mediana das últimas cinco idas e voltas', () => {
    const latency = new LatencyTracker();
    expect(latency.oneWayMs()).toBe(0);
    latency.pongReceived(10);
    expect(latency.oneWayMs()).toBe(0);
    for (const roundTrip of [900, 900, 40, 1000, 60, 50, 45]) {
      latency.pingSent(0);
      latency.pongReceived(roundTrip);
    }
    expect(latency.oneWayMs()).toBe(25);
  });
});

describe('limite de taxa', () => {
  it('aceita a rajada, bloqueia o excesso e se recupera com o tempo', () => {
    const limiter = new RateLimiter(5, 3, 0);
    expect([1, 2, 3, 4].map(() => limiter.allow(0))).toEqual([true, true, true, false]);
    expect(limiter.allow(200)).toBe(true);
    expect(limiter.allow(200)).toBe(false);
    expect([1, 2, 3, 4].map(() => limiter.allow(60_000))).toEqual([true, true, true, false]);
  });
});
