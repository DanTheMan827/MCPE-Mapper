import { describe, expect, it } from 'vitest';
import { WorldReader } from '../WorldReader';

function buildBlockEntityKey(chunkX: number, chunkZ: number, extraByte?: number): Buffer {
  const key = Buffer.alloc(extraByte === undefined ? 9 : 10);
  key.writeInt32LE(chunkX, 0);
  key.writeInt32LE(chunkZ, 4);
  key[8] = 0x31;
  if (extraByte !== undefined) key[9] = extraByte & 0xff;
  return key;
}

function buildBannerBlockEntityNBT(
  id: string,
  x: number,
  y: number,
  z: number,
  customName?: string
): Buffer {
  const nameEncoder = new TextEncoder();
  const bytes: number[] = [0x0A, 0x00, 0x00];

  const pushIntTag = (name: string, value: number): void => {
    const nameBytes = nameEncoder.encode(name);
    bytes.push(0x03, nameBytes.length & 0xff, (nameBytes.length >> 8) & 0xff, ...nameBytes);
    bytes.push(value & 0xff, (value >> 8) & 0xff, (value >> 16) & 0xff, (value >> 24) & 0xff);
  };

  const pushStringTag = (name: string, value: string): void => {
    const nameBytes = nameEncoder.encode(name);
    const valueBytes = nameEncoder.encode(value);
    bytes.push(0x08, nameBytes.length & 0xff, (nameBytes.length >> 8) & 0xff, ...nameBytes);
    bytes.push(valueBytes.length & 0xff, (valueBytes.length >> 8) & 0xff, ...valueBytes);
  };

  pushStringTag('id', id);
  pushIntTag('x', x);
  pushIntTag('y', y);
  pushIntTag('z', z);
  if (customName !== undefined) pushStringTag('CustomName', customName);
  bytes.push(0x00);

  return Buffer.from(bytes);
}

describe('WorldReader marker extraction', () => {
  it('detects lowercase banner ids, deduplicates by position, and preserves coordinates', async () => {
    const reader = new WorldReader('/tmp/nonexistent');
    const r = reader as any;
    r.loaded = true;

    const chunkX = 3;
    const chunkZ = -1;
    const bannerData = buildBannerBlockEntityNBT(
      'minecraft:wall_banner',
      55,
      72,
      -20,
      '{"text":"Nether Hub"}'
    );

    r.parsedKeys.set(buildBlockEntityKey(chunkX, chunkZ).toString('hex'), bannerData);
    r.parsedKeys.set(buildBlockEntityKey(chunkX, chunkZ, 7).toString('hex'), bannerData);

    const markers = await reader.getMarkers(true, false);
    const bannerMarkers = markers.filter(m => m.type === 'banner');

    expect(bannerMarkers).toHaveLength(1);
    expect(bannerMarkers[0]).toMatchObject({
      id: 'banner_55_72_-20_0',
      x: 55,
      y: 72,
      z: -20,
      label: 'Nether Hub',
    });
  });

  it('creates marker for unnamed banner with default label', async () => {
    const reader = new WorldReader('/tmp/nonexistent');
    const r = reader as any;
    r.loaded = true;

    r.parsedKeys.set(
      buildBlockEntityKey(0, 0).toString('hex'),
      buildBannerBlockEntityNBT('minecraft:banner', 8, 64, 8)
    );

    const markers = await reader.getMarkers(true, false);
    const bannerMarkers = markers.filter(m => m.type === 'banner');

    expect(bannerMarkers).toHaveLength(1);
    expect(bannerMarkers[0].label).toBe('Banner');
  });
});
