// The map under both map pages (contract 9): OpenStreetMap tiles drawn by MapLibre, so no key, with the
// "© OpenStreetMap" credit. Pages put pins on it and move its camera through the ref.
import { MaterialCommunityIcons } from '@expo/vector-icons';
import {
  Camera,
  Map,
  Marker,
  NativeUserLocation,
  TransformRequestManager,
  type CameraRef,
  type LngLatBounds,
  type MapRef,
  type StyleSpecification,
} from '@maplibre/maplibre-react-native';
import * as Location from 'expo-location';
import { useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from 'react';
import { Linking, Pressable, View } from 'react-native';

import { AppText } from '@/components/ui';
import { formatNumber } from '@/lib/format';
import { useTheme } from '@/theme';

import type { Point } from './rules';
import { userAgent } from './userAgent';

const OSM_STYLE: StyleSpecification = {
  version: 8,
  sources: {
    osm: {
      type: 'raster',
      tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      tileSize: 256,
      maxzoom: 19,
      attribution: '© OpenStreetMap contributors',
    },
  },
  layers: [{ id: 'osm', type: 'raster', source: 'osm' }],
};

const RIYADH: Point = { latitude: 24.7136, longitude: 46.6753 };
const MOVE_MS = 600;

const PIN_TAP_MS = 400;
let pinPressedAt = 0;
const pinPress = (onPress: () => void) => () => {
  pinPressedAt = Date.now();
  onPress();
};

// OpenStreetMap's tile rules ask every app to name itself in the User-Agent.
let named = false;
function nameTheApp() {
  if (named) return;
  named = true;
  TransformRequestManager.addHeader({
    match: 'tile\\.openstreetmap\\.org',
    name: 'User-Agent',
    value: userAgent(),
  });
}

export type MapCanvasRef = {
  /** Shows the whole box [west, south, east, north]. */
  fit: (bounds: LngLatBounds) => void;
  focus: (point: Point, zoom: number) => void;
  /** Flies to the user's own fix and shows the blue dot from then on. */
  showMe: (fix: Point) => void;
  zoomBy: (step: 1 | -1) => Promise<void>;
};

/** `onPress`: the map itself was tapped, not a pin on it. */
export function MapCanvas({ initial, onPress, children, ref }: { initial: LngLatBounds | null; onPress?: () => void; children?: ReactNode; ref?: Ref<MapCanvasRef> }) {
  const map = useRef<MapRef>(null);
  const camera = useRef<CameraRef>(null);
  const [userShown, setUserShown] = useState(false);
  const { colors, radius, spacing } = useTheme();

  nameTheApp();

  // The blue dot only when the app may already read the location; the map never asks by itself.
  useEffect(() => {
    let live = true;
    Location.getForegroundPermissionsAsync().then(
      (p) => live && setUserShown(p?.granted === true),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, []);

  const flyTo = (p: Point, zoom: number) => camera.current?.flyTo({ center: [p.longitude, p.latitude], zoom, duration: MOVE_MS });

  useImperativeHandle(ref, () => ({
    fit: (bounds) => camera.current?.fitBounds(bounds, { duration: MOVE_MS }),
    focus: flyTo,
    showMe: (fix) => {
      setUserShown(true);
      flyTo(fix, 15);
    },
    zoomBy: async (step) => {
      const zoom = await map.current?.getZoom();
      if (zoom !== undefined) camera.current?.zoomTo(zoom + step, { duration: 300 });
    },
  }));

  return (
    <View style={{ flex: 1 }}>
      <Map
        ref={map}
        style={{ flex: 1 }}
        mapStyle={OSM_STYLE}
        logo={false}
        attribution={false}
        compass={false}
        touchPitch={false}
        onPress={() => {
          // A tap on a pin may reach the map too.
          if (Date.now() - pinPressedAt > PIN_TAP_MS) onPress?.();
        }}
      >
        <Camera
          ref={camera}
          minZoom={3}
          maxZoom={19}
          initialViewState={initial ? { bounds: initial } : { center: [RIYADH.longitude, RIYADH.latitude], zoom: 10 }}
        />
        {userShown ? <NativeUserLocation /> : null}
        {children}
      </Map>
      {/* Always in sight: OpenStreetMap does not allow its credit behind a button, as the library shows it. */}
      <Pressable
        accessibilityRole="link"
        accessibilityLabel="خرائط OpenStreetMap"
        hitSlop={8}
        onPress={() => void Linking.openURL('https://www.openstreetmap.org/copyright').catch(() => undefined)}
        style={{ position: 'absolute', bottom: 4, end: 4, paddingHorizontal: spacing.xs, borderRadius: radius.sm, backgroundColor: `${colors.surface}D9` }}
      >
        <AppText variant="caption" style={{ fontSize: 10, lineHeight: 16 }}>
          © OpenStreetMap contributors
        </AppText>
      </Pressable>
    </View>
  );
}

/** The first app's red pin; larger with a count when several cars share the spot, lit when chosen. */
export function MapPin({ point, count = 1, selected = false, label, onPress }: { point: Point; count?: number; selected?: boolean; label: string; onPress: () => void }) {
  const { colors } = useTheme();
  const many = count > 1;
  const size = many ? 48 : 40;
  return (
    <Marker lngLat={[point.longitude, point.latitude]} anchor="bottom" accessibilityLabel={label} onPress={pinPress(onPress)}>
      <View style={{ width: size + 12, height: size + 6, alignItems: 'center', justifyContent: 'flex-end' }}>
        {selected ? <View style={{ position: 'absolute', bottom: 0, width: size, height: size, borderRadius: size / 2, backgroundColor: `${colors.danger}59` }} /> : null}
        {/* The hole of the pin, white over any map. */}
        <View style={{ position: 'absolute', bottom: size * 0.44, width: size * 0.34, height: size * 0.34, borderRadius: size, backgroundColor: '#FFFFFF' }} />
        <MaterialCommunityIcons name="map-marker" size={size} color={colors.danger} />
        {many ? (
          <View
            style={{
              position: 'absolute',
              top: 0,
              end: 0,
              minWidth: 24,
              height: 24,
              paddingHorizontal: 4,
              borderRadius: 12,
              borderWidth: 1.5,
              borderColor: '#FFFFFF',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: colors.teal,
            }}
          >
            <AppText variant="caption" weight="bold" color="textOnPrimary" style={{ lineHeight: 18 }}>
              {formatNumber(count)}
            </AppText>
          </View>
        ) : null}
      </View>
    </Marker>
  );
}

const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => Array.from(word)[0] ?? '')
    .join('');

/** A member of the team: the name over a round mark with its first letters. */
export function MemberPin({ point, name, selected, onPress }: { point: Point; name: string; selected: boolean; onPress: () => void }) {
  const { colors, radius, spacing, shadows } = useTheme();
  const edge = selected ? colors.primary : colors.teal;
  return (
    <Marker lngLat={[point.longitude, point.latitude]} anchor="bottom" accessibilityLabel={`موقع ${name}`} onPress={pinPress(onPress)}>
      <View style={{ alignItems: 'center', gap: spacing.xs }}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.xs,
            paddingHorizontal: spacing.sm,
            paddingVertical: spacing.xxs,
            borderRadius: radius.sm,
            borderWidth: selected ? 2 : 1,
            borderColor: selected ? colors.primary : colors.border,
            backgroundColor: colors.surface,
            boxShadow: shadows.card,
          }}
        >
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary }} />
          <AppText variant="caption" weight="bold">
            {name}
          </AppText>
        </View>
        <View style={{ width: 40, height: 40, borderRadius: 20, borderWidth: 3, borderColor: edge, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface }}>
          <AppText variant="label" weight="bold" color="primaryText">
            {initials(name)}
          </AppText>
        </View>
      </View>
    </Marker>
  );
}
