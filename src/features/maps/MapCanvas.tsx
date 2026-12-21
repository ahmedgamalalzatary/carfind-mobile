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
import * as Application from 'expo-application';
import * as Location from 'expo-location';
import { useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from 'react';
import { View } from 'react-native';

import { AppText } from '@/components/ui';
import { formatNumber } from '@/lib/format';
import { useTheme } from '@/theme';

import type { Point } from './rules';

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

// OpenStreetMap's tile rules ask every app to name itself in the User-Agent.
let named = false;
function nameTheApp() {
  if (named) return;
  named = true;
  TransformRequestManager.addHeader({
    match: 'tile\\.openstreetmap\\.org',
    name: 'User-Agent',
    value: `CarFind/${Application.nativeApplicationVersion ?? '1'} (${Application.applicationId ?? 'com.bittech.carfind'})`,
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

export function MapCanvas({ initial, children, ref }: { initial: LngLatBounds | null; children?: ReactNode; ref?: Ref<MapCanvasRef> }) {
  const map = useRef<MapRef>(null);
  const camera = useRef<CameraRef>(null);
  const [userShown, setUserShown] = useState(false);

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
    <Map
      ref={map}
      style={{ flex: 1 }}
      mapStyle={OSM_STYLE}
      logo={false}
      attribution
      attributionPosition={{ bottom: 8, right: 8 }}
      compass={false}
      touchPitch={false}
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
  );
}

/** A pin in its colour (red: a car); amber with the count when several share the spot. */
export function MapPin({
  point,
  count = 1,
  color = 'danger',
  label,
  onPress,
}: {
  point: Point;
  count?: number;
  color?: 'danger' | 'primary';
  label: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const many = count > 1;
  return (
    <Marker lngLat={[point.longitude, point.latitude]} anchor="bottom" accessibilityLabel={label} onPress={onPress}>
      <View style={{ alignItems: 'center' }}>
        {many ? (
          <View style={{ minWidth: 22, paddingHorizontal: 4, borderRadius: 11, backgroundColor: colors.warning, marginBottom: -6, zIndex: 1 }}>
            <AppText variant="caption" weight="bold" color="textOnPrimary" align="center">
              {formatNumber(count)}
            </AppText>
          </View>
        ) : null}
        <MaterialCommunityIcons name="map-marker" size={40} color={many ? colors.warning : colors[color]} />
      </View>
    </Marker>
  );
}
