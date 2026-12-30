/**
 * Optional Web MIDI Output Bridge.
 * Streams Vesper's composed chords, cantabile melody, and CC64 sustain to external
 * virtual pianos (Pianoteq, Spitfire Felt, Keyscape) or hardware synths.
 */

export interface MidiDeviceInfo {
  id: string;
  name: string;
}

export class MidiOutBridge {
  private access: MIDIAccess | null = null;
  private output: MIDIOutput | null = null;
  enabled = false;

  get supported(): boolean {
    return typeof navigator !== 'undefined' && typeof navigator.requestMIDIAccess === 'function';
  }

  async connect(): Promise<MidiDeviceInfo[]> {
    if (!this.supported) return [];
    try {
      this.access = await navigator.requestMIDIAccess();
      const list = this.listOutputs();
      if (!this.output && list.length) this.select(list[0].id);
      return list;
    } catch {
      return [];
    }
  }

  listOutputs(): MidiDeviceInfo[] {
    if (!this.access) return [];
    const out: MidiDeviceInfo[] = [];
    this.access.outputs.forEach((port) => {
      out.push({ id: port.id, name: port.name || 'MIDI Output' });
    });
    return out;
  }

  select(id: string | null): void {
    if (!this.access || !id) {
      this.output = null;
      return;
    }
    this.output = this.access.outputs.get(id) ?? null;
  }

  sendNote(midi: number, vel: number, durSec: number, delayMs: number, channel = 0): void {
    if (!this.enabled || !this.output) return;
    const m = Math.max(0, Math.min(127, Math.round(midi)));
    const v = Math.max(1, Math.min(127, Math.round(vel * 115)));
    const ch = channel & 0x0f;
    const tOn = performance.now() + Math.max(0, delayMs);
    const tOff = tOn + Math.max(80, durSec * 1000);
    try {
      this.output.send([0x90 | ch, m, v], tOn);
      this.output.send([0x80 | ch, m, 0], tOff);
    } catch {
      // Output disconnected
    }
  }

  allNotesOff(): void {
    if (!this.output) return;
    try {
      for (let ch = 0; ch < 4; ch++) {
        this.output.send([0xb0 | ch, 123, 0]); // All Notes Off
        this.output.send([0xb0 | ch, 64, 0]); // Sustain Off
      }
    } catch {
      // Ignore
    }
  }
}
