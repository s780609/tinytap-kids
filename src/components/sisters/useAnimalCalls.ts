"use client";

import { useCallback, useEffect, useRef } from "react";
import { VoiceBus } from "@/components/baby/babyAudio";
import { audioManager } from "@/lib/audio/AudioManager";
import { voiceForAnimal } from "@/lib/piano/animalSets";

const MIDI = 67;

/** 動物叫聲（跟動物鍵盤同一套）。animals 要是固定的清單，會先把錄音載好；沒有叫聲的動物就不出聲 */
export function useAnimalCalls(animals: readonly string[]) {
  const bus = useRef<VoiceBus | null>(null);

  useEffect(() => {
    const voices = new VoiceBus(5);
    bus.current = voices;
    for (const a of animals) {
      const v = voiceForAnimal(a);
      if (v && "sample" in v) void voices.load(v.sample);
    }
    return () => voices.stopAll();
  }, [animals]);

  return useCallback((animal: string) => {
    const v = voiceForAnimal(animal);
    if (!v) return;
    if ("recipe" in v) bus.current?.play(v.recipe, MIDI, { maxDur: 1.4 });
    else if (bus.current?.hasSample(v.sample)) bus.current.playSample(v.sample, 1, { maxDur: 1.8 });
    else void audioManager.playFile(v.sample);
  }, []);
}
