/**
 * 순수 React Native 기하학 아이콘 & 도구 배지 컴포넌트.
 *
 * 외부 아이콘 폰트(@expo/vector-icons 등) 없이도 iOS·Android·테스트 번들에서
 * 동일한 해상도로 선명하게 렌더링된다. 토스·당근(SEED) 스타일의 부드러운
 * 컬러 아이콘 배지와 미니멀 하단 탭 아이콘을 제공한다.
 */

import React from 'react';
import { StyleSheet, View } from 'react-native';

export type GlyphName =
  | 'home'
  | 'shield'
  | 'chat'
  | 'user'
  | 'key'
  | 'calendar'
  | 'wrench'
  | 'percent'
  | 'calculator'
  | 'swap'
  | 'doc'
  | 'checklist'
  | 'card'
  | 'building'
  | 'search';

interface GlyphProps {
  name: GlyphName;
  color: string;
  size?: number;
}

export const AppGlyph: React.FC<GlyphProps> = ({ name, color, size = 20 }) => {
  const s = size;
  const stroke = Math.max(1.8, Math.round(s * 0.1));

  switch (name) {
    case 'home':
      return (
        <View style={[styles.box, { width: s, height: s }]}>
          <View
            style={{
              width: s * 0.56,
              height: s * 0.56,
              borderTopWidth: stroke,
              borderLeftWidth: stroke,
              borderColor: color,
              transform: [{ rotate: '45deg' }],
              marginTop: s * 0.16,
            }}
          />
          <View
            style={{
              position: 'absolute',
              bottom: s * 0.12,
              width: s * 0.62,
              height: s * 0.44,
              borderLeftWidth: stroke,
              borderRightWidth: stroke,
              borderBottomWidth: stroke,
              borderBottomLeftRadius: 3,
              borderBottomRightRadius: 3,
              borderColor: color,
            }}
          />
        </View>
      );

    case 'shield':
      return (
        <View style={[styles.box, { width: s, height: s }]}>
          <View
            style={{
              width: s * 0.72,
              height: s * 0.8,
              borderWidth: stroke,
              borderColor: color,
              borderTopLeftRadius: 4,
              borderTopRightRadius: 4,
              borderBottomLeftRadius: s * 0.36,
              borderBottomRightRadius: s * 0.36,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <View
              style={{
                width: s * 0.28,
                height: s * 0.16,
                borderLeftWidth: stroke,
                borderBottomWidth: stroke,
                borderColor: color,
                transform: [{ rotate: '-45deg' }],
                marginBottom: 2,
              }}
            />
          </View>
        </View>
      );

    case 'chat':
      return (
        <View style={[styles.box, { width: s, height: s }]}>
          <View
            style={{
              width: s * 0.82,
              height: s * 0.66,
              borderWidth: stroke,
              borderColor: color,
              borderRadius: s * 0.22,
              borderBottomLeftRadius: 3,
              alignItems: 'center',
              justifyContent: 'center',
              gap: 3,
            }}
          >
            <View style={{ width: s * 0.4, height: stroke, backgroundColor: color, borderRadius: 2 }} />
            <View style={{ width: s * 0.26, height: stroke, backgroundColor: color, borderRadius: 2, alignSelf: 'flex-start', marginLeft: s * 0.14 }} />
          </View>
        </View>
      );

    case 'user':
      return (
        <View style={[styles.box, { width: s, height: s }]}>
          <View
            style={{
              width: s * 0.34,
              height: s * 0.34,
              borderRadius: s * 0.17,
              borderWidth: stroke,
              borderColor: color,
              marginBottom: 2,
            }}
          />
          <View
            style={{
              width: s * 0.68,
              height: s * 0.34,
              borderTopLeftRadius: s * 0.34,
              borderTopRightRadius: s * 0.34,
              borderWidth: stroke,
              borderBottomWidth: 0,
              borderColor: color,
            }}
          />
        </View>
      );

    case 'key':
      return (
        <View style={[styles.box, { width: s, height: s, flexDirection: 'row' }]}>
          <View
            style={{
              width: s * 0.36,
              height: s * 0.36,
              borderRadius: s * 0.18,
              borderWidth: stroke,
              borderColor: color,
            }}
          />
          <View
            style={{
              width: s * 0.42,
              height: stroke,
              backgroundColor: color,
              marginLeft: -1,
            }}
          />
          <View
            style={{
              position: 'absolute',
              right: s * 0.14,
              top: s * 0.5,
              width: stroke,
              height: s * 0.18,
              backgroundColor: color,
            }}
          />
        </View>
      );

    case 'calendar':
      return (
        <View style={[styles.box, { width: s, height: s }]}>
          <View
            style={{
              width: s * 0.78,
              height: s * 0.72,
              borderWidth: stroke,
              borderColor: color,
              borderRadius: 4,
              overflow: 'hidden',
            }}
          >
            <View style={{ height: s * 0.22, backgroundColor: color }} />
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
              <View style={{ width: s * 0.22, height: s * 0.22, borderRadius: 2, backgroundColor: color }} />
            </View>
          </View>
        </View>
      );

    case 'percent':
      return (
        <View style={[styles.box, { width: s, height: s }]}>
          <View
            style={{
              position: 'absolute',
              top: s * 0.18,
              left: s * 0.2,
              width: s * 0.22,
              height: s * 0.22,
              borderRadius: s * 0.11,
              borderWidth: stroke,
              borderColor: color,
            }}
          />
          <View
            style={{
              width: s * 0.72,
              height: stroke,
              backgroundColor: color,
              transform: [{ rotate: '-45deg' }],
              borderRadius: 2,
            }}
          />
          <View
            style={{
              position: 'absolute',
              bottom: s * 0.18,
              right: s * 0.2,
              width: s * 0.22,
              height: s * 0.22,
              borderRadius: s * 0.11,
              borderWidth: stroke,
              borderColor: color,
            }}
          />
        </View>
      );

    case 'calculator':
      return (
        <View style={[styles.box, { width: s, height: s }]}>
          <View
            style={{
              width: s * 0.68,
              height: s * 0.82,
              borderWidth: stroke,
              borderColor: color,
              borderRadius: 4,
              padding: 2,
              justifyContent: 'space-between',
            }}
          >
            <View style={{ height: s * 0.18, backgroundColor: color, borderRadius: 1 }} />
            <View style={{ flexDirection: 'row', justifyContent: 'space-around' }}>
              <View style={{ width: stroke + 1, height: stroke + 1, backgroundColor: color, borderRadius: 1 }} />
              <View style={{ width: stroke + 1, height: stroke + 1, backgroundColor: color, borderRadius: 1 }} />
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-around' }}>
              <View style={{ width: stroke + 1, height: stroke + 1, backgroundColor: color, borderRadius: 1 }} />
              <View style={{ width: stroke + 1, height: stroke + 1, backgroundColor: color, borderRadius: 1 }} />
            </View>
          </View>
        </View>
      );

    case 'swap':
      return (
        <View style={[styles.box, { width: s, height: s, gap: 4 }]}>
          <View style={{ width: s * 0.64, height: stroke, backgroundColor: color, borderRadius: 2 }} />
          <View style={{ width: s * 0.44, height: stroke, backgroundColor: color, borderRadius: 2, alignSelf: 'flex-end', marginRight: s * 0.16 }} />
          <View style={{ width: s * 0.64, height: stroke, backgroundColor: color, borderRadius: 2 }} />
        </View>
      );

    case 'wrench':
      return (
        <View style={[styles.box, { width: s, height: s }]}>
          <View
            style={{
              width: s * 0.72,
              height: s * 0.72,
              borderRadius: s * 0.36,
              borderWidth: stroke,
              borderColor: color,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <View style={{ width: s * 0.3, height: stroke, backgroundColor: color, borderRadius: 2 }} />
            <View style={{ position: 'absolute', width: stroke, height: s * 0.3, backgroundColor: color, borderRadius: 2 }} />
          </View>
        </View>
      );

    case 'doc':
      return (
        <View style={[styles.box, { width: s, height: s }]}>
          <View
            style={{
              width: s * 0.66,
              height: s * 0.8,
              borderWidth: stroke,
              borderColor: color,
              borderRadius: 4,
              justifyContent: 'center',
              paddingHorizontal: 3,
              gap: 3,
            }}
          >
            <View style={{ height: stroke, backgroundColor: color, borderRadius: 1 }} />
            <View style={{ height: stroke, width: '75%', backgroundColor: color, borderRadius: 1 }} />
            <View style={{ height: stroke, width: '55%', backgroundColor: color, borderRadius: 1 }} />
          </View>
        </View>
      );

    case 'checklist':
      return (
        <View style={[styles.box, { width: s, height: s }]}>
          <View
            style={{
              width: s * 0.74,
              height: s * 0.74,
              borderWidth: stroke,
              borderColor: color,
              borderRadius: 5,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <View
              style={{
                width: s * 0.34,
                height: s * 0.2,
                borderLeftWidth: stroke,
                borderBottomWidth: stroke,
                borderColor: color,
                transform: [{ rotate: '-45deg' }],
                marginBottom: 2,
              }}
            />
          </View>
        </View>
      );

    case 'card':
      return (
        <View style={[styles.box, { width: s, height: s }]}>
          <View
            style={{
              width: s * 0.82,
              height: s * 0.6,
              borderWidth: stroke,
              borderColor: color,
              borderRadius: 4,
              paddingTop: s * 0.12,
            }}
          >
            <View style={{ height: stroke + 0.5, backgroundColor: color }} />
            <View
              style={{
                width: s * 0.22,
                height: stroke,
                backgroundColor: color,
                marginTop: s * 0.12,
                marginLeft: s * 0.1,
                borderRadius: 1,
              }}
            />
          </View>
        </View>
      );

    case 'building':
      return (
        <View style={[styles.box, { width: s, height: s }]}>
          <View
            style={{
              width: s * 0.62,
              height: s * 0.8,
              borderWidth: stroke,
              borderColor: color,
              borderRadius: 3,
              padding: 3,
              justifyContent: 'space-around',
            }}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <View style={{ width: stroke + 1, height: stroke + 1, backgroundColor: color }} />
              <View style={{ width: stroke + 1, height: stroke + 1, backgroundColor: color }} />
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <View style={{ width: stroke + 1, height: stroke + 1, backgroundColor: color }} />
              <View style={{ width: stroke + 1, height: stroke + 1, backgroundColor: color }} />
            </View>
          </View>
        </View>
      );

    case 'search':
      return (
        <View style={[styles.box, { width: s, height: s }]}>
          <View
            style={{
              width: s * 0.52,
              height: s * 0.52,
              borderRadius: s * 0.26,
              borderWidth: stroke,
              borderColor: color,
              marginRight: s * 0.14,
              marginBottom: s * 0.14,
            }}
          />
          <View
            style={{
              position: 'absolute',
              right: s * 0.16,
              bottom: s * 0.18,
              width: s * 0.28,
              height: stroke,
              backgroundColor: color,
              transform: [{ rotate: '45deg' }],
              borderRadius: 2,
            }}
          />
        </View>
      );
  }
};

export const IconBadge: React.FC<{
  name: GlyphName;
  tint: string;
  color: string;
  size?: number;
}> = ({ name, tint, color, size = 38 }) => (
  <View
    style={[
      styles.badge,
      {
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.32),
        backgroundColor: tint,
      },
    ]}
  >
    <AppGlyph name={name} color={color} size={Math.round(size * 0.52)} />
  </View>
);

const styles = StyleSheet.create({
  box: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
