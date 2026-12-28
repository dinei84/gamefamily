import { networkInterfaces, type NetworkInterfaceInfo } from 'node:os';

type Interfaces = NodeJS.Dict<NetworkInterfaceInfo[]>;

const VIRTUAL_NAME = /docker|veth|wsl|virtualbox|vbox|vmware|vmnet|virbr|^br-|hyper-v|tailscale|zerotier|^zt|^utun|^tun|^tap/i;
/** Faixa padrão do VirtualBox, que no Windows aparece como "Ethernet 2". */
const VIRTUAL_ADDRESS = /^192\.168\.56\./;
const LINK_LOCAL = /^169\.254\./;
const PREFERRED_RANGES = [/^192\.168\./, /^10\./, /^172\.(1[6-9]|2\d|3[01])\./];

/** Endereços IPv4 da máquina na rede, do mais provável de funcionar no celular ao menos provável. */
export function listLanAddresses(interfaces: Interfaces = networkInterfaces()): string[] {
  return Object.entries(interfaces)
    .flatMap(([name, infos = []]) =>
      infos
        .filter(({ family, internal, address }) => family === 'IPv4' && !internal && !LINK_LOCAL.test(address))
        .map(({ address }) => ({ address, rank: rankOf(name, address) })),
    )
    .sort((a, b) => a.rank - b.rank)
    .map(({ address }) => address);
}

function rankOf(name: string, address: string): number {
  if (VIRTUAL_NAME.test(name) || VIRTUAL_ADDRESS.test(address)) return PREFERRED_RANGES.length + 1;
  const range = PREFERRED_RANGES.findIndex((pattern) => pattern.test(address));
  return range === -1 ? PREFERRED_RANGES.length : range;
}
