/**
 * Home Dashboard Screen — v1.1 Calm 3-Block Layout
 *
 * 한 화면에 16개 이상의 카드·버튼이 쏟아지던 복잡함을 덜어내고
 * 3개 핵심 블록(① 만기일 D-Day · ② 무료 도구 4+더보기 · ③ 역할별 리스트 메뉴)으로 정리.
 * 오프화이트(#F6F7F9) + 순백 카드(#FFFFFF) + 절제된 오렌지(#F0663F) 포인트.
 */

import React, { useState, useCallback, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  Linking,
  TextInput,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { CompositeNavigationProp, useFocusEffect } from '@react-navigation/native';
import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { RootStackParamList, MainTabParamList } from '../navigation/AppNavigator';
import { useAuth } from '../contexts/AuthContext';
import { ROLE_LABELS } from '../lib/roles';
import {
  MOBILE_FREE_TOOLS,
  LEASE_EXPIRY_STORAGE_KEY,
  computeLeaseExpiryStatus,
} from '../lib/lease-tools';
import LeaseReminderToggle from '../components/LeaseReminderToggle';
import * as api from '../services/api';
import { disableLeaseReminders } from '../services/notificationService';
import { DashboardStats } from '../types';

type HomeScreenNavigationProp = CompositeNavigationProp<
  BottomTabNavigationProp<MainTabParamList, 'Home'>,
  NativeStackNavigationProp<RootStackParamList>
>;

interface Props {
  navigation: HomeScreenNavigationProp;
}

type HomeVariant = 'tenant' | 'landlord' | 'other';

export function homeVariantFor(userType: string | null | undefined): HomeVariant {
  if (userType === 'tenant') return 'tenant';
  if (userType === 'landlord') return 'landlord';
  return 'other';
}

const DEFAULT_VISIBLE_TOOLS = 4;

const HomeScreen: React.FC<Props> = ({ navigation }) => {
  const { user } = useAuth();
  const [refreshing, setRefreshing] = useState(false);
  const [trustScore, setTrustScore] = useState(0);
  const [profileComplete, setProfileComplete] = useState(false);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [savedExpiry, setSavedExpiry] = useState<string | null>(null);
  const [expiryInput, setExpiryInput] = useState('');
  const [editingExpiry, setEditingExpiry] = useState(false);
  const [expiryError, setExpiryError] = useState<string | null>(null);
  const [showAllTools, setShowAllTools] = useState(false);
  const hasLoadedRef = useRef(false);

  const variant = homeVariantFor(user?.userType);

  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(LEASE_EXPIRY_STORAGE_KEY)
      .then((stored) => {
        if (!mounted || !stored) return;
        if (computeLeaseExpiryStatus(stored)) {
          setSavedExpiry(stored);
          setExpiryInput(stored);
        }
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  const handleSaveExpiry = useCallback(async () => {
    const trimmed = expiryInput.trim();
    const parsed = computeLeaseExpiryStatus(trimmed);
    if (!parsed) {
      setExpiryError('YYYY-MM-DD 형식으로 입력해 주세요 (예: 2027-08-31)');
      return;
    }
    setExpiryError(null);
    setSavedExpiry(parsed.expiryIso);
    setExpiryInput(parsed.expiryIso);
    setEditingExpiry(false);
    try {
      await AsyncStorage.setItem(LEASE_EXPIRY_STORAGE_KEY, parsed.expiryIso);
    } catch {
      // Ignore storage persistence failures
    }
  }, [expiryInput]);

  const handleClearExpiry = useCallback(async () => {
    setSavedExpiry(null);
    setExpiryInput('');
    setEditingExpiry(false);
    setExpiryError(null);
    await disableLeaseReminders();
    try {
      await AsyncStorage.removeItem(LEASE_EXPIRY_STORAGE_KEY);
    } catch {
      // Ignore storage removal failures
    }
  }, []);

  const openExternalTool = useCallback((url: string) => {
    Promise.resolve(Linking.openURL(url)).catch(() => {});
  }, []);

  const loadData = useCallback(async () => {
    if (!hasLoadedRef.current) {
      setLoading(true);
    }
    try {
      if (variant === 'tenant') {
        const profile = await api.fetchTenantProfile();
        setTrustScore(profile?.trustScore ?? 0);
        setProfileComplete(profile?.isComplete ?? false);
      } else if (variant === 'landlord') {
        setStats(await api.fetchLandlordStats());
      }
      hasLoadedRef.current = true;
      setLoadError(null);
    } catch (error) {
      console.log('Failed to load home data:', error);
      setLoadError('홈 정보를 불러오지 못했습니다');
    } finally {
      setLoading(false);
    }
  }, [variant]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  }, [loadData]);

  const isTenant = variant === 'tenant';
  const roleLabel = user?.userType ? ROLE_LABELS[user.userType] : null;
  const leaseStatus = savedExpiry ? computeLeaseExpiryStatus(savedExpiry) : null;
  const visibleTools = showAllTools
    ? MOBILE_FREE_TOOLS
    : MOBILE_FREE_TOOLS.slice(0, DEFAULT_VISIBLE_TOOLS);

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#F0663F" />
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      {/* 깔끔한 화이트 헤더 */}
      <View style={styles.header}>
        <Text style={styles.brandTag}>입주해</Text>
        <Text style={styles.welcomeText}>{user?.name || '회원'}님, 안녕하세요</Text>
        <Text style={styles.welcomeSubtext}>
          {variant === 'tenant'
            ? '보증금 점검부터 재계약·퇴실까지 한곳에서'
            : variant === 'landlord'
              ? '매물과 세입자 확인을 간편하게 관리하세요'
              : '커뮤니티와 프로필을 이용해 보세요'}
        </Text>
      </View>

      {loadError && (
        <View style={styles.loadErrorBanner}>
          <Text style={styles.loadErrorTitle}>홈 정보를 불러오지 못했습니다</Text>
          <Text style={styles.loadErrorSubtitle}>
            신뢰 점수와 통계가 없는 상태가 아니라 조회에 실패했습니다.
          </Text>
          <TouchableOpacity style={styles.retryButton} onPress={loadData}>
            <Text style={styles.retryText}>다시 시도</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Block 1: 내 전월세 만기일 D-Day 카드 */}
      <View style={styles.card}>
        <View style={styles.cardHeaderRow}>
          <Text style={styles.cardTitle}>내 전월세 만기일</Text>
          {leaseStatus && !editingExpiry && (
            <View
              style={[
                styles.statusPill,
                leaseStatus.phase === 'open_now' ? styles.statusPillUrgent : styles.statusPillCalm,
              ]}
            >
              <Text
                style={[
                  styles.statusPillText,
                  leaseStatus.phase === 'open_now'
                    ? styles.statusPillTextUrgent
                    : styles.statusPillTextCalm,
                ]}
              >
                {leaseStatus.badge}
              </Text>
            </View>
          )}
        </View>

        {leaseStatus && !editingExpiry ? (
          <>
            <Text style={styles.leaseHeadline}>{leaseStatus.headline}</Text>
            <Text style={styles.leaseDetail}>{leaseStatus.detail}</Text>
            <View style={styles.inlineActions}>
              <TouchableOpacity
                style={styles.primaryBtn}
                onPress={() =>
                  openExternalTool('https://www.ipjuhae.com/tools/renewal-5pct?from=app_dday')
                }
              >
                <Text style={styles.primaryBtnText}>재계약 5% 계산</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.ghostBtn} onPress={() => setEditingExpiry(true)}>
                <Text style={styles.ghostBtnText}>변경</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.ghostBtn} onPress={handleClearExpiry}>
                <Text style={styles.ghostBtnText}>삭제</Text>
              </TouchableOpacity>
            </View>
            {savedExpiry && <LeaseReminderToggle expiryIso={savedExpiry} />}
          </>
        ) : (
          <>
            <Text style={styles.mutedCopy}>
              만기일을 저장하면 6개월~2개월 전 갱신 통보 기한을 기기에서 바로 계산합니다.
            </Text>
            <View style={styles.inputRow}>
              <TextInput
                style={styles.input}
                value={expiryInput}
                onChangeText={(text) => {
                  setExpiryInput(text);
                  if (expiryError) setExpiryError(null);
                }}
                placeholder="YYYY-MM-DD (예: 2027-08-31)"
                placeholderTextColor="#8B95A1"
                autoCapitalize="none"
                autoCorrect={false}
              />
              <TouchableOpacity style={styles.saveBtn} onPress={handleSaveExpiry}>
                <Text style={styles.saveBtnText}>저장</Text>
              </TouchableOpacity>
            </View>
            {expiryError && <Text style={styles.errorText}>{expiryError}</Text>}
          </>
        )}
      </View>

      {/* Block 2: 무료 임대차 도구 (핵심 4종 + 전체 8종 펼치기) */}
      <View style={styles.card}>
        <View style={styles.cardHeaderRow}>
          <Text style={styles.cardTitle}>무료 임대차 도구</Text>
          <Text style={styles.cardCaption}>가입 없이 바로 사용</Text>
        </View>

        <View style={styles.toolsGrid}>
          {visibleTools.map((tool) => (
            <TouchableOpacity
              key={tool.id}
              style={styles.toolTile}
              onPress={() => openExternalTool(tool.url)}
            >
              <Text style={styles.toolBadge}>{tool.badge}</Text>
              <Text style={styles.toolTitle}>{tool.title}</Text>
              <Text style={styles.toolSubtitle} numberOfLines={1}>
                {tool.subtitle}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <TouchableOpacity
          style={styles.expandBtn}
          onPress={() => setShowAllTools((prev) => !prev)}
        >
          <Text style={styles.expandBtnText}>
            {showAllTools
              ? '핵심 4종만 보기'
              : `나머지 ${MOBILE_FREE_TOOLS.length - DEFAULT_VISIBLE_TOOLS}종 더보기 (복비·전환율·특약·당일체크)`}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Block 3: 역할별 정리된 리스트 메뉴 */}
      {isTenant && (
        <View style={styles.card}>
          <TouchableOpacity
            style={styles.trustRow}
            onPress={() => navigation.navigate('Profile' as any)}
          >
            <View>
              <Text style={styles.cardTitle}>신뢰 점수</Text>
              <Text style={styles.mutedCopy}>
                {profileComplete ? '프로필이 완성되었습니다' : '프로필을 완성하면 점수가 올라갑니다'}
              </Text>
            </View>
            <Text style={styles.trustScore}>{trustScore}점</Text>
          </TouchableOpacity>
          <View style={styles.trustBar}>
            <View style={[styles.trustFill, { width: `${Math.min(trustScore, 100)}%` }]} />
          </View>

          <View style={styles.divider} />
          <MenuRow
            title="신뢰센터 · Trust Card"
            subtitle="최소공개 확인 카드 발급 · 즉시 회수"
            onPress={() => navigation.navigate('TrustCenter')}
          />
          <MenuRow
            title="계약 전 대화"
            subtitle="보낸 요청 · 받은 일정 확인"
            onPress={() => navigation.navigate('ContractTalk')}
          />
          <MenuRow
            title="매물 검색"
            subtitle="등록된 전월세 매물 둘러보기"
            onPress={() => navigation.navigate('Listings')}
          />
          <MenuRow
            title="인증 관리"
            subtitle="재직 · 소득 확인 서류 관리"
            onPress={() => navigation.navigate('Verification')}
            isLast
          />
        </View>
      )}

      {variant === 'landlord' && (
        <View style={styles.card}>
          {stats && (
            <>
              <View style={styles.statsRow}>
                <StatCell label="매물" value={stats.propertyCount} />
                <StatCell label="조회수" value={stats.totalViews} />
                <StatCell label="관심" value={stats.totalFavorites} />
                <StatCell label="메시지" value={stats.unreadMessages} />
              </View>
              <View style={styles.divider} />
            </>
          )}
          <MenuRow
            title="매물 관리"
            subtitle="등록한 매물 상태 변경 · 관리"
            onPress={() => navigation.navigate('Properties')}
          />
          <MenuRow
            title="세입자 탐색"
            subtitle="검증된 임차인 프로필 확인"
            onPress={() => navigation.navigate('TenantBrowse')}
          />
          <MenuRow
            title="메시지"
            subtitle="계약 전 문의 대화 확인"
            onPress={() => navigation.navigate('Messages')}
          />
          <MenuRow
            title="신뢰센터 · Trust Card"
            subtitle="거래 전 최소공개 확인 관리"
            onPress={() => navigation.navigate('TrustCenter')}
            isLast
          />
        </View>
      )}

      {variant === 'other' && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>앱 전용 화면은 아직 준비 중입니다</Text>
          <Text style={styles.mutedCopy}>
            {roleLabel ?? '이 역할'} 계정의 매물·고객 관리 기능은 웹에서 이용해 주세요. 앱에서는
            커뮤니티와 메시지, 프로필을 바로 쓸 수 있습니다.
          </Text>
          <View style={styles.divider} />
          <MenuRow
            title="커뮤니티"
            subtitle="계약 전 질문 · 가이드 보기"
            onPress={() => navigation.navigate('Community' as any)}
          />
          <MenuRow
            title="메시지"
            subtitle="진행 중인 대화 확인"
            onPress={() => navigation.navigate('Messages')}
          />
          <MenuRow
            title="프로필"
            subtitle="계정 · 알림 · 설정 관리"
            onPress={() => navigation.navigate('Profile' as any)}
            isLast
          />
        </View>
      )}

      <View style={styles.bottomPadding} />
    </ScrollView>
  );
};

const StatCell: React.FC<{ label: string; value: number }> = ({ label, value }) => (
  <View style={styles.statCell}>
    <Text style={styles.statNumber}>{value}</Text>
    <Text style={styles.statLabel}>{label}</Text>
  </View>
);

const MenuRow: React.FC<{
  title: string;
  subtitle: string;
  onPress: () => void;
  isLast?: boolean;
}> = ({ title, subtitle, onPress, isLast }) => (
  <TouchableOpacity
    style={[styles.menuRow, !isLast && styles.menuRowBorder]}
    onPress={onPress}
  >
    <View style={styles.menuRowBody}>
      <Text style={styles.menuRowTitle}>{title}</Text>
      <Text style={styles.menuRowSub}>{subtitle}</Text>
    </View>
    <Text style={styles.menuArrow}>›</Text>
  </TouchableOpacity>
);

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F6F7F9' },
  content: { paddingBottom: 32 },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F6F7F9',
  },
  header: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 20,
    paddingTop: 58,
    paddingBottom: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#EAECEF',
    marginBottom: 14,
  },
  brandTag: {
    fontSize: 12,
    fontWeight: '700',
    color: '#F0663F',
    marginBottom: 6,
  },
  welcomeText: { fontSize: 22, fontWeight: '700', color: '#191F28', letterSpacing: -0.3 },
  welcomeSubtext: { fontSize: 13, color: '#6B7684', marginTop: 4 },
  card: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: 16,
    marginBottom: 12,
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: '#EAECEF',
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  cardTitle: { fontSize: 16, fontWeight: '700', color: '#191F28' },
  cardCaption: { fontSize: 12, color: '#8B95A1' },
  mutedCopy: { fontSize: 13, color: '#6B7684', lineHeight: 19, marginTop: 2 },
  statusPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  statusPillCalm: { backgroundColor: '#EEF2F6' },
  statusPillUrgent: { backgroundColor: '#FFF0EB' },
  statusPillText: { fontSize: 11, fontWeight: '700' },
  statusPillTextCalm: { color: '#333D4B' },
  statusPillTextUrgent: { color: '#D94A22' },
  leaseHeadline: { fontSize: 16, fontWeight: '700', color: '#191F28', marginTop: 2 },
  leaseDetail: { fontSize: 13, color: '#6B7684', marginTop: 5, lineHeight: 19 },
  inlineActions: { flexDirection: 'row', gap: 8, marginTop: 14, flexWrap: 'wrap' },
  primaryBtn: {
    backgroundColor: '#F0663F',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
  },
  primaryBtnText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },
  ghostBtn: {
    borderWidth: 1,
    borderColor: '#DFE3E8',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
  },
  ghostBtnText: { fontSize: 13, fontWeight: '600', color: '#4E5968' },
  inputRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#DFE3E8',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: '#191F28',
    backgroundColor: '#F9FAFB',
  },
  saveBtn: {
    backgroundColor: '#191F28',
    paddingHorizontal: 16,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  saveBtnText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },
  errorText: { fontSize: 12, color: '#D94A22', marginTop: 8 },
  toolsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 10,
    marginTop: 4,
  },
  toolTile: {
    width: '48%',
    backgroundColor: '#F9FAFB',
    borderRadius: 12,
    padding: 13,
    borderWidth: 1,
    borderColor: '#ECEEF2',
  },
  toolBadge: { fontSize: 11, fontWeight: '700', color: '#F0663F', marginBottom: 4 },
  toolTitle: { fontSize: 14, fontWeight: '700', color: '#191F28' },
  toolSubtitle: { fontSize: 11, color: '#6B7684', marginTop: 4 },
  expandBtn: {
    marginTop: 12,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: '#F2F4F6',
    alignItems: 'center',
  },
  expandBtnText: { fontSize: 12, fontWeight: '600', color: '#4E5968' },
  trustRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  trustScore: { fontSize: 22, fontWeight: '800', color: '#F0663F' },
  trustBar: { height: 6, backgroundColor: '#ECEEF2', borderRadius: 999 },
  trustFill: { height: 6, backgroundColor: '#F0663F', borderRadius: 999 },
  divider: { height: 1, backgroundColor: '#F2F4F6', marginVertical: 14 },
  statsRow: { flexDirection: 'row', justifyContent: 'space-between' },
  statCell: { flex: 1, alignItems: 'center', paddingVertical: 6 },
  statNumber: { fontSize: 20, fontWeight: '800', color: '#191F28' },
  statLabel: { fontSize: 11, color: '#6B7684', marginTop: 4 },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
  },
  menuRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: '#F2F4F6',
  },
  menuRowBody: { flex: 1, paddingRight: 8 },
  menuRowTitle: { fontSize: 15, fontWeight: '600', color: '#191F28' },
  menuRowSub: { fontSize: 12, color: '#8B95A1', marginTop: 2 },
  menuArrow: { fontSize: 20, color: '#B0B8C1' },
  bottomPadding: { height: 24 },
  loadErrorBanner: {
    marginHorizontal: 16,
    marginBottom: 12,
    padding: 16,
    borderRadius: 14,
    backgroundColor: '#FFF5F2',
    borderWidth: 1,
    borderColor: '#FAD3C6',
    alignItems: 'center',
  },
  loadErrorTitle: { fontSize: 15, fontWeight: '700', color: '#191F28' },
  loadErrorSubtitle: { fontSize: 13, color: '#6B7684', marginTop: 4, textAlign: 'center' },
  retryButton: {
    marginTop: 12,
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 8,
    backgroundColor: '#F0663F',
  },
  retryText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },
});

export default HomeScreen;
