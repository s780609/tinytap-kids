import { audioManager } from "@/lib/audio/AudioManager";
import { STATIONS, radioBar } from "@/lib/city/radio";
import { CAR_SPECS, findCar, type GameState } from "@/lib/city/sim";

/** 城市狂飆一直在響的聲音：引擎、警笛（兩個一直開著的振盪器，平常音量是 0）與車上的收音機 */

interface Motor {
  bus: GainNode;
  engine: OscillatorNode;
  engineGain: GainNode;
  siren: OscillatorNode;
  sirenGain: GainNode;
}

function createMotor(): Motor | null {
  const ctx = audioManager.context;
  const bus = audioManager.createMusicBus();
  if (!ctx || !bus) return null;
  /** 振盪器 → 低通濾波 → 音量 → 總線 */
  const voice = (type: OscillatorType, freq: number, cutoff: number) => {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = cutoff;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(bus);
    osc.start();
    return { osc, gain };
  };
  const engine = voice("sawtooth", 45, 380);
  const siren = voice("square", 700, 1600);
  return { bus, engine: engine.osc, engineGain: engine.gain, siren: siren.osc, sirenGain: siren.gain };
}

export interface CityAudio {
  /** 每一格呼叫；station 是收音機第幾台，-1 是關掉 */
  update(g: GameState, now: number, station: number): void;
  /** 暫停、切到背景：馬上安靜 */
  silence(): void;
  dispose(): void;
}

export function createCityAudio(): CityAudio {
  const motor = createMotor();
  const radio = { station: -1, bar: 0, nextTime: 0, bus: null as GainNode | null };
  const stopRadio = () => {
    radio.bus?.disconnect();
    radio.bus = null;
  };
  return {
    update(g, now, stationNo) {
      const actx = audioManager.context;
      if (!actx) return;
      const t = actx.currentTime;
      const car = findCar(g, g.player.car);
      const driving = car !== undefined && g.bustedTicks === 0;
      if (motor) {
        const ratio = car ? Math.min(1, Math.hypot(car.vx, car.vy) / CAR_SPECS[car.kind].maxSpeed) : 0;
        motor.engine.frequency.setTargetAtTime(42 + ratio * 92, t, 0.06);
        motor.engineGain.gain.setTargetAtTime(driving ? 0.035 + ratio * 0.05 : 0, t, 0.08);
        // 自己鳴笛，或是追捕的警車靠近
        let vol = car?.siren ? 0.03 : 0;
        if (g.bustedTicks === 0) {
          const px = car?.x ?? g.player.x;
          const py = car?.y ?? g.player.y;
          for (const c of g.cars) {
            if (!c.chase || c.wrecked) continue;
            const d = Math.hypot(c.x - px, c.y - py);
            if (d < 560) vol = Math.max(vol, 0.035 * (1 - d / 560));
          }
        }
        motor.siren.frequency.setTargetAtTime(Math.floor(now / 380) % 2 === 0 ? 620 : 830, t, 0.04);
        motor.sirenGain.gain.setTargetAtTime(vol, t, 0.1);
      }
      // 收音機：坐在車上才有，提前一點把下一小節排進去
      if (radio.station !== stationNo) {
        radio.station = stationNo;
        stopRadio();
      }
      const station = STATIONS[stationNo];
      if (driving && station && actx.state === "running") {
        if (!radio.bus) {
          radio.bus = audioManager.createMusicBus();
          if (radio.bus) radio.bus.gain.value = 0.3;
          radio.bar = 0;
          radio.nextTime = t + 0.08;
        }
        if (radio.nextTime < t) radio.nextTime = t + 0.05;
        while (radio.bus && radio.nextTime < t + 0.3) {
          const bar = radioBar(station, radio.bar++);
          for (const n of bar.notes) audioManager.scheduleNote(radio.bus, n.freq, radio.nextTime + n.at, n.dur);
          for (const b of bar.beats) audioManager.scheduleBeat(radio.bus, radio.nextTime + b.at, b.kind);
          radio.nextTime += bar.length;
        }
      } else stopRadio();
    },
    silence() {
      const actx = audioManager.context;
      if (motor && actx) {
        motor.engineGain.gain.setTargetAtTime(0, actx.currentTime, 0.02);
        motor.sirenGain.gain.setTargetAtTime(0, actx.currentTime, 0.02);
      }
      stopRadio();
    },
    dispose() {
      stopRadio();
      if (motor) {
        motor.engine.stop();
        motor.siren.stop();
        motor.bus.disconnect();
      }
    },
  };
}

export function honk() {
  const ctx = audioManager.context;
  const bus = audioManager.createMusicBus();
  if (!ctx || !bus) return;
  const t = ctx.currentTime;
  audioManager.scheduleNote(bus, 349, t, 0.32);
  audioManager.scheduleNote(bus, 440, t, 0.32);
  setTimeout(() => bus.disconnect(), 700);
}
