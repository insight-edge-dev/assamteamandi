import { spawnSync } from 'node:child_process';
import { evidenceScanArguments } from '../src/studio/private-evidence.store';

const image = 'clamav/clamav:1.4';
const volume = process.argv[2];
if (volume && !/^[a-zA-Z0-9][a-zA-Z0-9_.-]+$/.test(volume))
  throw new Error('Provide a Docker signature volume name.');
const runScanner = (args: readonly string[], input?: Buffer) =>
  spawnSync(
    'docker',
    [
      'run',
      '--rm',
      '--pull=never',
      '--network',
      'none',
      '--interactive',
      ...(volume
        ? [
            '--mount',
            `type=volume,source=${volume},target=/var/lib/clamav,readonly`,
          ]
        : []),
      '--entrypoint',
      'clamscan',
      image,
      ...args,
    ],
    { encoding: 'utf8', input, timeout: 45000, windowsHide: true },
  );

const version = runScanner(['--version']);
const installed = version.stdout?.trim();
if (
  version.status !== 0 ||
  !installed ||
  !/^ClamAV [\d.]+\/\d+\//.test(installed)
) {
  console.error('ClamAV engine or official signature version is unavailable.');
  process.exitCode = 1;
} else {
  console.log(installed);
  // The standard EICAR test pattern is an inert scanner fixture. Keep it in memory.
  const eicar = Buffer.from(
    String.raw`X5O!P%@AP[4\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*`,
    'ascii',
  );
  const clean = runScanner(
    evidenceScanArguments,
    Buffer.from('Synthetic clean verification checkpoint.\n'),
  );
  const rejected = runScanner(evidenceScanArguments, eicar);
  const missingDatabase = runScanner(
    [
      ...evidenceScanArguments.slice(0, -1),
      '--database=/unavailable/evidence-signatures',
      '-',
    ],
    Buffer.from('Synthetic scanner unavailable fixture.\n'),
  );
  const cleanAccepted =
    clean.status === 0 && /stdin: OK\b/i.test(clean.stdout ?? '');
  const eicarRejected =
    rejected.status === 1 && /Eicar[^\r\n]*FOUND/i.test(rejected.stdout ?? '');
  console.log(
    JSON.stringify({
      cleanExit: clean.status,
      rejectedExit: rejected.status,
      unavailableExit: missingDatabase.status,
      cleanAccepted,
      eicarRejected,
      signatureAgeRejected: /out.of.date|older than/i.test(clean.stderr ?? ''),
    }),
  );
  if (!cleanAccepted || !eicarRejected || missingDatabase.status !== 2)
    process.exitCode = 1;
}
