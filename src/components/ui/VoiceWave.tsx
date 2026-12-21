import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { VoiceMeter } from '@/lib/voiceMeter';
import { toneColors, useTheme, type Tone } from '@/theme';

const BARS = 44;
const EVERY_MS = 80;
const HEIGHT = { rest: 3, full: 26 };
const FLAT: number[] = Array(BARS).fill(0);

/** Shown while paused when nothing was heard yet: the shape of a voice. */
const still = (i: number) => 0.18 + 0.42 * Math.abs(Math.sin(i * 0.45)) + 0.35 * Math.abs(Math.cos(i * 0.82));

/**
 * The first app's voice wave: dots at rest, bars that rise with the voice and move along. `level` reads the
 * microphone (0 to 1); paused, the wave stays as it was.
 */
export function VoiceWave({ level, paused = false, tone }: { level?: () => number; paused?: boolean; tone: Tone }) {
  const { colors, radius, spacing } = useTheme();
  const { strong, soft } = toneColors(colors, tone);
  const [samples, setSamples] = useState(FLAT);

  useEffect(() => {
    if (paused || !level) return undefined;
    const meter = new VoiceMeter();
    const timer = setInterval(() => {
      let heard = 0;
      try {
        heard = level();
      } catch {
        // The microphone is being released.
      }
      const next = meter.next(heard);
      setSamples((s) => [...s.slice(1), next]);
    }, EVERY_MS);
    return () => clearInterval(timer);
  }, [level, paused]);

  const silent = samples.every((s) => s < 0.05);
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        alignSelf: 'stretch',
        height: 40,
        flexDirection: 'row',
        direction: 'ltr',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: spacing.lg,
        borderRadius: radius.sm + 2,
        borderWidth: 1,
        borderColor: `${strong}40`,
        backgroundColor: soft,
      }}
    >
      {samples.map((s, i) => {
        const height = paused && silent ? still(i) * 0.75 : s;
        return <View key={i} style={{ width: 3, height: HEIGHT.rest + Math.min(1, height) * (HEIGHT.full - HEIGHT.rest), borderRadius: 1.5, backgroundColor: strong }} />;
      })}
    </View>
  );
}
