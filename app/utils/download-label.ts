import type { Download } from '../../shared/docs.ts';

/** The computer each system's package runs on, by its chip. */
const RUNS_ON: Record<Download['system'], Record<Download['chip'], string>> = {
  mac: { arm64: 'Mac with Apple silicon', x64: 'Mac with an Intel chip' },
  windows: { arm64: 'Windows on Arm', x64: 'Windows' },
  linux: { arm64: 'Linux on Arm', x64: 'Linux' },
};

/** A download's label: the computer that its package runs on. */
export const downloadLabel = ({ system, chip }: Download): string => RUNS_ON[system][chip];
