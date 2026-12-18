import { describe, expect, it } from 'vite-plus/test';
import { downloadLabel } from './download-label.ts';

const labelOf = (system: 'mac' | 'windows' | 'linux', chip: 'arm64' | 'x64') =>
  downloadLabel({ system, chip, file: 'f', url: 'u' });

describe('a download’s label', () => {
  it('names the computer its package runs on', () => {
    expect(labelOf('mac', 'arm64')).toBe('Mac with Apple silicon');
    expect(labelOf('mac', 'x64')).toBe('Mac with an Intel chip');
    expect(labelOf('windows', 'x64')).toBe('Windows');
    expect(labelOf('windows', 'arm64')).toBe('Windows on Arm');
    expect(labelOf('linux', 'x64')).toBe('Linux');
    expect(labelOf('linux', 'arm64')).toBe('Linux on Arm');
  });
});
