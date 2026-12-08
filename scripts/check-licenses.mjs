// Lizenzprüfung (NF-71): Alle Laufzeit-Abhängigkeiten müssen eine freizügige Lizenz haben.
// Aufruf: node scripts/check-licenses.mjs [--prod]
// Standard: alle Pakete (Build-Abhängigkeiten werden im Bundle ausgeliefert). --prod prüft nur `dependencies`.
import { init } from 'license-checker-rseidelsohn';

const ALLOWED = [
  'MIT',
  'ISC',
  'BSD-2-Clause',
  'BSD-3-Clause',
  '0BSD',
  'Apache-2.0',
  'BlueOak-1.0.0',
  'Python-2.0',
  'CC0-1.0',
  'CC-BY-4.0',
  'Unlicense',
  'Zlib',
  'MPL-2.0',
  '(MIT OR CC0-1.0)',
  '(MPL-2.0 OR Apache-2.0)',
  '(BSD-2-Clause OR MIT OR Apache-2.0)',
];
// Ausnahmen mit Begründung (Paket@Version-Präfix → Grund)
const EXCEPTIONS = {
  'spdx-exceptions@': 'Datenpaket des Lizenzprüfers (CC-BY-3.0), nur Entwicklungswerkzeug, wird nicht ausgeliefert',
  'spdx-ranges@': 'Datenpaket des Lizenzprüfers (CC-BY-3.0), nur Entwicklungswerkzeug, wird nicht ausgeliefert',
};

const dev = !process.argv.includes('--prod');

const packages = await new Promise((resolve, reject) => {
  init({ start: process.cwd(), production: !dev, excludePrivatePackages: true }, (err, res) =>
    err ? reject(err) : resolve(res),
  );
});

const bad = [];
let count = 0;
for (const [id, info] of Object.entries(packages)) {
  count++;
  const lic = [info.licenses].flat().join(' ');
  const ok =
    ALLOWED.some(
      (a) =>
        lic === a ||
        lic
          .replace(/[()*]/g, '')
          .split(/ OR | AND /)
          .every((p) => ALLOWED.includes(p.trim())),
    ) || Object.keys(EXCEPTIONS).some((e) => id.startsWith(e));
  if (!ok) bad.push(`${id}: ${lic}`);
}
console.log(`${count} Pakete geprüft (${dev ? 'inkl. Entwicklung' : 'nur Laufzeit'}).`);
if (bad.length) {
  console.error('Nicht erlaubte Lizenzen:\n' + bad.join('\n'));
  process.exit(1);
}
console.log('Alle Lizenzen erlaubt.');
