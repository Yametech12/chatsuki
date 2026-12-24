/*
  Cycle 2 Phase B: counter QR standee for the owner's web desk.

  The QR payload is the desk URL and nothing else: no payment QR,
  no external QR service. Encoding happens in the browser with the
  MIT-licensed uqr encoder, imported only through the dashboard
  chunk (RealDashboard is lazy), so the landing bundle never pays
  for it. Error correction Q and a four-module quiet zone keep the
  printed card scannable under counter glare and light wear.
*/

import { encode } from 'uqr';

export interface DeskQr {
  /* The exact string encoded in the QR. */
  payload: string;
  /* Modules per side, quiet zone included. */
  size: number;
  /* Row-major modules, true for black. */
  modules: boolean[][];
}

export function deskQrFor(url: string): DeskQr {
  const qr = encode(url, { ecc: 'Q', border: 4 });
  return { payload: url, size: qr.size, modules: qr.data };
}

/*
  One SVG path for every black module, run-length merged per row so
  the markup stays small and prints crisp at any size.
*/
export function deskQrSvgPath(qr: DeskQr): string {
  const parts: string[] = [];
  for (let y = 0; y < qr.size; y += 1) {
    const row = qr.modules[y];
    let x = 0;
    while (x < qr.size) {
      if (!row[x]) {
        x += 1;
        continue;
      }
      let run = 1;
      while (x + run < qr.size && row[x + run]) run += 1;
      parts.push(`M${x} ${y}h${run}v1h-${run}z`);
      x += run;
    }
  }
  return parts.join('');
}
