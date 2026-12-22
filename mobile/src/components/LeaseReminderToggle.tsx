/**
 * 만기일 카드의 "알림 받기" 토글.
 *
 * 나타날 때, 만기일이 바뀔 때, 앱이 다시 앞으로 나올 때 예약을 맞춘다.
 * 권한 팝업은 사용자가 토글을 켤 때만 뜬다.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { AppState, StyleSheet, Switch, Text, TouchableOpacity, View } from 'react-native';
import { buildLeaseReminders } from '../lib/lease-reminders';
import {
  disableLeaseReminders,
  enableLeaseReminders,
  LeaseReminderState,
  openNotificationSettings,
  syncLeaseReminders,
} from '../services/notificationService';

interface Props {
  expiryIso: string;
}

const LeaseReminderToggle: React.FC<Props> = ({ expiryIso }) => {
  const [state, setState] = useState<LeaseReminderState | null>(null);
  // 처리 중인 동안 사용자가 고른 값을 보여 준다.
  const [pending, setPending] = useState<boolean | null>(null);

  const sync = useCallback(async () => {
    const next = await syncLeaseReminders(expiryIso);
    // 권한 팝업이 닫힐 때도 복귀 이벤트가 온다. 권한이 생기기 전까지 안내를 유지한다.
    setState((prev) => ({
      ...next,
      blocked: next.blocked || (next.permission !== 'granted' && !!prev?.blocked),
    }));
  }, [expiryIso]);

  useEffect(() => {
    void sync();
    const subscription = AppState.addEventListener('change', (status) => {
      if (status === 'active') void sync();
    });
    return () => subscription.remove();
  }, [sync]);

  const handleChange = async (value: boolean) => {
    setPending(value);
    setState(await (value ? enableLeaseReminders(expiryIso) : disableLeaseReminders()));
    setPending(null);
  };

  const next = buildLeaseReminders(expiryIso)[0];
  if (!next) {
    return (
      <View style={styles.container}>
        <Text style={styles.description}>이 만기일로 보낼 통보 알림은 더 없습니다.</Text>
      </View>
    );
  }

  const enabled = pending ?? state?.enabled ?? false;
  const [, month, day] = next.dateIso.split('-').map(Number);

  return (
    <View style={styles.container}>
      <View style={styles.row}>
        <View style={styles.copy}>
          <Text style={styles.title}>알림 받기</Text>
          <Text style={styles.description}>
            {enabled
              ? `다음 알림: ${month}월 ${day}일 오전 10시쯤`
              : '통보 기간 시작일, 마감 14일 전과 3일 전에 알려 드려요.'}
          </Text>
        </View>
        <Switch
          accessibilityLabel="만기일 알림 받기"
          value={enabled}
          disabled={state === null || pending !== null}
          onValueChange={(value) => void handleChange(value)}
          trackColor={{ false: '#DFE3E8', true: '#F4977B' }}
          thumbColor={enabled ? '#F0663F' : '#FFFFFF'}
        />
      </View>
      {state?.blocked && (
        <>
          <Text style={styles.error}>
            기기에서 알림이 꺼져 있어요. 설정에서 허용한 뒤 다시 켜 주세요.
          </Text>
          <TouchableOpacity
            style={styles.settingsBtn}
            onPress={() => void openNotificationSettings()}
          >
            <Text style={styles.settingsBtnText}>기기 설정 열기</Text>
          </TouchableOpacity>
        </>
      )}
      {state?.error && <Text style={styles.error}>{state.error}</Text>}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { marginTop: 14, paddingTop: 14, borderTopWidth: 1, borderTopColor: '#F2F4F6' },
  row: { flexDirection: 'row', alignItems: 'center' },
  copy: { flex: 1, paddingRight: 12 },
  title: { fontSize: 14, fontWeight: '600', color: '#191F28' },
  description: { fontSize: 12, color: '#6B7684', lineHeight: 18, marginTop: 2 },
  error: { fontSize: 12, color: '#D94A22', lineHeight: 18, marginTop: 8 },
  settingsBtn: {
    alignSelf: 'flex-start',
    marginTop: 8,
    borderWidth: 1,
    borderColor: '#DFE3E8',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  settingsBtnText: { fontSize: 12, fontWeight: '600', color: '#4E5968' },
});

export default LeaseReminderToggle;
