/**
 * Single-Cell Thematic Unity & Phrase-Wide Viterbi DP Melody Generator.
 *
 * Non-recursive O(S * P^2) dynamic programming (zero exponential backtracking,
 * zero audio-thread risk!) with:
 *  - Abstract 3-note cell transformations across form sections (hint, state, sequence, climax, callback)
 *  - Tendency-tone resolution (♭6→5, 4→3, 7→8, 9→8)
 *  - Controlled appoggiatura / passing-tone allowance
 *  - Single golden-ratio phrase apex (~64%) with +42ms agogic accent
 *  - Contrary motion against the bass
 *  - Arvo Pärt Tintinnabuli accompanying T-voice (nearest triad tone below M-voice)
 */
import {
  clamp,
  mod,
  MODE_SPECS,
  type ComposedChord,
  type ComposedNote,
  type FormSection,
  type MotifCell,
} from './model';

const MOTIF_CELLS: number[][] = [
  [0, 2, -1, -1],
  [0, 1, 2, -1],
  [0, -1, 2, -1],
  [0, 3, -1, -1],
  [0, 2, 1, -2],
];

export function createMotifCell(seed: number, rnd: () => number): MotifCell {
  const steps = MOTIF_CELLS[Math.floor(rnd() * MOTIF_CELLS.length)];
  return { id: seed, steps };
}

function nearestTriadToneBelow(midi: number, triadPcs: number[]): number {
  for (let m = midi - 2; m >= midi - 12; m--) {
    if (triadPcs.includes(mod(m))) return m;
  }
  return midi - 5;
}

export function composePhraseMelody(
  chords: ComposedChord[],
  motif: MotifCell,
  sec: FormSection,
  tintinnabuliAmt: number,
  hemiolaAmt: number,
  rnd: () => number,
): ComposedNote[] {
  const base = motif.steps;
  const op = sec.motifOp;
  const desiredSteps =
    op === 'state'
      ? base
      : op === 'sequence'
        ? base.map((s, i) => (i === 0 ? s + 1 : s))
        : op === 'climax'
          ? [base[0] + 2, -base[1], base[2] ?? -1, -1]
          : op === 'callback'
            ? [base[0], base[1], -1]
            : op === 'hint'
              ? [0, base[1]]
              : [0, -1];

  const totalDur = chords.reduce((s, c) => s + c.dur, 0);
  const apexTarget = 0.64;

  interface Slot {
    t: number;
    dur: number;
    chord: ComposedChord;
    pool: number[];
    u: number;
    strong: boolean;
    wantDir: number;
  }

  const slots: Slot[] = [];
  let relT = 0;

  chords.forEach((c, ci) => {
    const scaleAbs = MODE_SPECS[c.modeKey].scale.map((x) => mod(c.tonic + x));
    const pool: number[] = [];
    for (let m = 64; m <= 82; m++) {
      if (scaleAbs.includes(mod(m))) pool.push(m);
    }
    // 3-against-2 hemiola phrasing on build/sequence sections when enabled
    const useHemiola = hemiolaAmt > 0.35 && (op === 'sequence' || op === 'climax') && ci < chords.length - 1 && c.dur >= 4.2;
    const nSlots = op === 'hint' || op === 'fade' ? 1 : ci === chords.length - 1 ? 1 : useHemiola ? 3 : 2;
    for (let s = 0; s < nSlots; s++) {
      const frac = s / nSlots;
      const u = (relT + frac * c.dur) / Math.max(1, totalDur);
      slots.push({
        t: c.at + (s === 0 ? 0.08 : frac * c.dur * c.rubato),
        dur: (c.dur / nSlots) * (s === nSlots - 1 ? 1.15 : 0.92),
        chord: c,
        pool,
        u,
        strong: s === 0,
        wantDir: Math.sign(desiredSteps[slots.length % desiredSteps.length] || 0),
      });
    }
    relT += c.dur;
  });

  if (!slots.length) return [];

  const S = slots.length;
  const dp = Array.from({ length: S }, (_, i) => new Float64Array(slots[i].pool.length).fill(-1e9));
  const back = Array.from({ length: S }, (_, i) => new Int16Array(slots[i].pool.length).fill(-1));

  const registerAim = op === 'climax' ? 76 : op === 'callback' || op === 'fade' ? 68 : 71;

  for (let j = 0; j < slots[0].pool.length; j++) {
    const m = slots[0].pool[j];
    const inChord = slots[0].chord.pcs.includes(mod(m));
    dp[0][j] = (inChord ? 2.2 : -0.5) - Math.abs(m - registerAim) * 0.18 + (rnd() - 0.5) * 0.35;
  }

  for (let i = 1; i < S; i++) {
    const cur = slots[i];
    const prev = slots[i - 1];
    const apexWeight = Math.exp(-Math.pow((cur.u - apexTarget) / 0.18, 2));
    const rootPc = mod(cur.chord.tonic + cur.chord.root);
    const thirdPc = mod(rootPc + (cur.chord.quality === 'm' || cur.chord.quality === 'hdim' ? 3 : cur.chord.quality === 'sus2' ? 2 : 4));

    for (let j = 0; j < cur.pool.length; j++) {
      const m = cur.pool[j];
      const pc = mod(m);
      const inChord = cur.chord.pcs.includes(pc);
      const tonicRel = mod(pc - cur.chord.tonic);
      // Avoid harsh minor-2nd / minor-9th clashes against chord root or third when not itself a chord tone
      const clashesChord = !inChord && (mod(pc - rootPc) === 1 || mod(pc - thirdPc) === 1);

      let emit =
        (inChord ? 2.4 : cur.strong ? -1.4 : 0.15) -
        (clashesChord ? 3.8 : 0) +
        apexWeight * (m - 68) * 0.16 -
        Math.abs(m - (registerAim + apexWeight * 4)) * 0.14;

      if (i === S - 1 && (sec.cadence === 'plagal' || sec.cadence === 'authentic')) {
        if (tonicRel === 0 || tonicRel === 3 || tonicRel === 4 || tonicRel === 7) emit += 2.4;
      }

      let bestSc = -1e9;
      let bestP = 0;

      for (let p = 0; p < prev.pool.length; p++) {
        const pm = prev.pool[p];
        const diff = m - pm;
        const ad = Math.abs(diff);

        let tr = 0;
        if (ad === 0) tr -= 0.72;
        else if (ad <= 2) tr += 1.55;
        else if (ad <= 4) tr += 0.65;
        else if (ad <= 7) tr += 0.10;
        else tr -= 2.4;

        // Non-chord passing/neighbor tones MUST be approached by step (<= 2 st), never leaped onto!
        if (!inChord && ad > 2) tr -= 3.6;

        // Motif contour adherence
        if (cur.wantDir !== 0 && Math.sign(diff) === cur.wantDir) tr += 0.85;

        // Tendency-tone pull (♭6→5, 4→3, 7→8, 9→8)
        const prevRel = mod(pm - prev.chord.tonic);
        if (
          (prevRel === 8 && tonicRel === 7 && diff === -1) ||
          (prevRel === 5 && (tonicRel === 3 || tonicRel === 4) && diff < 0 && ad <= 2) ||
          (prevRel === 11 && tonicRel === 0 && diff === 1) ||
          (prevRel === 2 && tonicRel === 0 && diff === -2)
        ) {
          tr += 1.65;
        }

        // Contrary motion against outer bass voice
        const bassMove = cur.chord.bassPc - prev.chord.bassPc;
        if (bassMove !== 0 && Math.sign(diff) === -Math.sign(bassMove)) tr += 0.45;

        const total = dp[i - 1][p] + tr + emit + (rnd() - 0.5) * 0.24;
        if (total > bestSc) {
          bestSc = total;
          bestP = p;
        }
      }

      dp[i][j] = bestSc;
      back[i][j] = bestP;
    }
  }

  let bestJ = 0;
  for (let j = 1; j < slots[S - 1].pool.length; j++) {
    if (dp[S - 1][j] > dp[S - 1][bestJ]) bestJ = j;
  }

  const chosen = new Array<number>(S);
  for (let i = S - 1; i >= 0; i--) {
    chosen[i] = slots[i].pool[bestJ];
    bestJ = Math.max(0, back[i][bestJ]);
  }

  let apexIdx = 0;
  for (let i = 1; i < S; i++) {
    if (chosen[i] > chosen[apexIdx]) apexIdx = i;
  }

  const out: ComposedNote[] = [];
  for (let i = 0; i < S; i++) {
    const s = slots[i];
    const isApex = i === apexIdx && S >= 4;
    const midi = chosen[i];
    const triadPcs = s.chord.pcs.slice(0, 3);
    const tintinnabuliMidi = tintinnabuliAmt > 0.2 && s.chord.density > 0.3 ? nearestTriadToneBelow(midi, triadPcs) : undefined;
    out.push({
      t: s.t + (isApex ? 0.042 : 0),
      midi,
      dur: s.dur * (isApex ? 1.15 : 1.0),
      vel: clamp(0.62 + s.chord.density * 0.22 + (isApex ? 0.14 : 0) + (s.strong ? 0.06 : -0.05), 0.35, 0.96),
      isApex,
      chordIdx: s.chord.index,
      role: 'lead',
      tintinnabuliMidi,
    });
  }

  // Chamber Call-and-Response Counter-Melody: strictly consonant tenor/cello answering 2-note motif echo!
  if (op !== 'fade' && op !== 'hint') {
    const invStep = -(base[1] || 1);
    chords.forEach((c, ci) => {
      if (c.dur < 5.6 || c.density < 0.28 || ci % 2 === 1) return;
      const scaleAbs = MODE_SPECS[c.modeKey].scale.map((x) => mod(c.tonic + x));
      // Pick a warm tenor/cello-register chord tone in [52..64]
      const cands: number[] = [];
      for (let m = 52; m <= 64; m++) {
        if (c.pcs.includes(mod(m))) cands.push(m);
      }
      if (!cands.length) return;
      const startM = cands[Math.floor(cands.length * 0.55)];
      // Step gently in inverted motif direction to a strictly consonant chord tone or clash-free scale tone
      let ansM = startM;
      const dir = Math.sign(invStep || -1);
      for (let step = 1; step <= 4; step++) {
        const tryM = startM + dir * step;
        const pc = mod(tryM);
        const noSemitoneClash = c.pcs.every((cp) => {
          const d = Math.min(mod(pc - cp), mod(cp - pc));
          return d !== 1;
        });
        if (c.pcs.includes(pc) || (scaleAbs.includes(pc) && step <= 2 && noSemitoneClash)) {
          ansM = tryM;
          break;
        }
      }
      if (ansM === startM && cands.length > 1) {
        ansM = cands[(cands.indexOf(startM) + 1) % cands.length];
      }
      const aVel = clamp(0.46 + c.density * 0.20, 0.36, 0.70);
      out.push({
        t: c.at + c.dur * 0.52,
        midi: startM,
        dur: c.dur * 0.25,
        vel: aVel,
        isApex: false,
        chordIdx: c.index,
        role: 'answer',
      });
      out.push({
        t: c.at + c.dur * 0.75,
        midi: ansM,
        dur: c.dur * 0.32,
        vel: aVel * 0.88,
        isApex: false,
        chordIdx: c.index,
        role: 'answer',
      });
    });
    out.sort((a, b) => a.t - b.t);
  }

  return out;
}
