import { describe, expect, it } from 'vitest';
import { getMobileScorePlatform } from '@/utils/scorePlatform';

describe('getMobileScorePlatform', () => {
  it.each([
    ['MajdataPlay Android/2.1', 'Android'],
    ['Mozilla/5.0 (Linux; Android 14)', 'Android'],
    ['MajdataPlay iOS/2.1', 'iOS'],
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', 'iOS'],
    ['Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)', 'iOS'],
    ['MajdataPlay/2.1 (iPadOS)', 'iOS'],
  ])('identifies %s as %s', (agent, expected) => {
    expect(getMobileScorePlatform(agent)).toBe(expected);
  });

  it.each([
    'MajdataPlay Win/2.1', 'MajdataPlay/2.1 (WindowsPlayer)', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)',
    'MajdataPlay Linux/2.1', 'MajdataPlay/2.1 (LinuxPlayer)', 'Mozilla/5.0 (X11; Linux x86_64)',
    'MajdataPlay macOS/2.1', 'MajdataPlay/2.1 (OSXPlayer)', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
    undefined, null, '', '  ', 'MajdataPlay/2.0.5', 'MajdataPlay/2.1 (test client)', 'BIOS', 'Machine/1',
  ])('leaves %s unlabelled', agent => {
    expect(getMobileScorePlatform(agent)).toBeNull();
  });
});
