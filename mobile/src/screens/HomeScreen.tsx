/**
 * Home Main Screen v1.5 — 초슬림 핵심 가치 중심 메인
 *
 * - 비로그인: "왜 입주해를 써야 하는가" 3가지 핵심 이유 + 바로 가입 CTA + 비로그인 10초 점검 체험 (한 화면 완결)
 * - 로그인 후: 역할별 다음 1단계 가이드 카드 + 필요할 때만 시트로 여는 2×2 실무 도구 (계산기·특약·체크리스트)
 * - 저장한 후보 집 / 계약 만기일 알림은 실제 등록된 경우에만 깔끔하게 노출
 */

import React, { useState, useCallback, useRef, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  TextInput,
} from 'react-native';
import * as RN from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { CompositeNavigationProp, useFocusEffect } from '@react-navigation/native';
import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { RootStackParamList, MainTabParamList } from '../navigation/AppNavigator';
import { useAuth } from '../contexts/AuthContext';
import { ROLE_LABELS } from '../lib/roles';
import {
  LEASE_EXPIRY_STORAGE_KEY,
  computeLeaseExpiryStatus,
} from '../lib/lease-tools';
import { calculateDepositRisk, manwon, RiskLevel } from '../lib/depositRisk';
import { calculateHugEligibility } from '../lib/hugCheck';
import {
  addDepositCandidate,
  parseSavedCandidates,
  SavedDepositCandidate,
} from '../lib/depositCandidates';
import {
  calculateBrokerFee,
  calculateRenewal5Pct,
  CONTRACT_DAY_CHECKLIST,
  ESSENTIAL_SPECIAL_TERMS,
  MOVEOUT_SHARE_TEXT,
  MOVEOUT_STANDARDS,
} from '../lib/quickCalculators';
import { DEPOSIT_CANDIDATES_KEY } from '../services/storageKeys';
import LeaseReminderToggle from '../components/LeaseReminderToggle';
import { AppGlyph, GlyphName, IconBadge } from '../components/AppIcons';
import * as api from '../services/api';
import { disableLeaseReminders } from '../services/notificationService';
import { DashboardStats, DataScore } from '../types';

type HomeScreenNavigationProp = CompositeNavigationProp<
  BottomTabNavigationProp<MainTabParamList, 'Home'>,
  NativeStackNavigationProp<RootStackParamList>
>;

interface Props {
  navigation: HomeScreenNavigationProp;
}

type HomeVariant = 'guest' | 'tenant' | 'landlord' | 'other';
type CalcTab = 'deposit' | 'hug' | 'renewal' | 'fee';
type SheetType = null | 'calculator' | 'terms' | 'checklist';

export function homeVariantFor(userType: string | null | undefined): HomeVariant {
  if (!userType) return 'guest';
  if (userType === 'tenant') return 'tenant';
  if (userType === 'landlord') return 'landlord';
  return 'other';
}

const RISK_META: Record<RiskLevel, { label: string; bg: string; fg: string }> = {
  safe: { label: '여유 있음', bg: '#E3EFE9', fg: '#2F6F52' },
  caution: { label: '주의 구간', bg: '#FFF5E0', fg: '#B7791F' },
  danger: { label: '위험 구간', bg: '#FEE2E2', fg: '#C0392B' },
  critical: { label: '매우 위험', bg: '#FEE2E2', fg: '#991B1B' },
};

const CORE_REASONS: readonly {
  id: string;
  icon: GlyphName;
  color: string;
  tint: string;
  title: string;
  badge?: string;
  desc: string;
  action: 'deposit' | 'register';
}[] = [
  {
    id: 'deposit',
    icon: 'shield',
    color: '#2F6F52',
    tint: '#E8F3EE',
    title: '보증금 · HUG 126% 안전점검',
    desc: '근저당과 시세만 넣으면 10초 만에 위험도를 판정해요.',
    action: 'deposit',
  },
  {
    id: 'trust',
    icon: 'card',
    color: '#F0663F',
    tint: '#FFF0EA',
    title: '양방향 신뢰 점수 · 신뢰카드',
    badge: '특허 출원 중',
    desc: '임차인·임대인 모두 신뢰 점수를 산정하고 민감 서류 없이 공유해요.',
    action: 'register',
  },
  {
    id: 'toolkit',
    icon: 'doc',
    color: '#3182F6',
    tint: '#EEF4FF',
    title: '계약 현장 실무 툴킷',
    desc: '필수 특약 3줄 · 법정 복비 · 재계약 5% 상한을 바로 확인해요.',
    action: 'register',
  },
];

function shareMessage(message: string, onDone: (text: string) => void) {
  const shareApi = (
    RN as unknown as Record<string, { share?: (o: { message: string }) => Promise<unknown> } | undefined>
  )['Share'];
  if (typeof shareApi?.share === 'function') {
    Promise.resolve(shareApi.share({ message })).catch(() => undefined);
  }
  onDone('공유 시트를 열었습니다.');
}

const HomeScreen: React.FC<Props> = ({ navigation }) => {
  const { user } = useAuth();
  const variant = homeVariantFor(user?.userType);
  const isGuest = variant === 'guest';
  const isBroker = user?.userType === 'broker';

  const [refreshing, setRefreshing] = useState(false);
  const [trustScore, setTrustScore] = useState(0);
  const [profileComplete, setProfileComplete] = useState(false);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [landlordDataScore, setLandlordDataScore] = useState<DataScore | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(variant === 'tenant' || variant === 'landlord');
  const hasLoadedRef = useRef(false);

  // On-demand bottom sheet & toast
  const [activeSheet, setActiveSheet] = useState<SheetType>(null);
  const [checklistTab, setChecklistTab] = useState<'contract' | 'moveout'>('contract');
  const [checkedMap, setCheckedMap] = useState<Record<string, boolean>>({});
  const [toast, setToast] = useState<string | null>(null);

  // On-demand 4-in-1 calculator state (opened inside sheet)
  const [calcTab, setCalcTab] = useState<CalcTab>('deposit');
  const [marketPrice, setMarketPrice] = useState('30000');
  const [depositAmt, setDepositAmt] = useState('18000');
  const [mortgageAmt, setMortgageAmt] = useState('5000');
  const [hugOfficial, setHugOfficial] = useState('16000');
  const [hugDeposit, setHugDeposit] = useState('19000');
  const [hugDebt, setHugDebt] = useState('0');
  const [renewDeposit, setRenewDeposit] = useState('20000');
  const [renewRent, setRenewRent] = useState('60');
  const [feeDeposit, setFeeDeposit] = useState('1000');
  const [feeRent, setFeeRent] = useState('50');

  // Saved candidates (only rendered when user actually saved >= 1)
  const [candidates, setCandidates] = useState<SavedDepositCandidate[]>([]);

  // Lease expiry reminder (rendered cleanly when saved or editing)
  const [savedExpiry, setSavedExpiry] = useState<string | null>(null);
  const [editingExpiry, setEditingExpiry] = useState(false);
  const [expiryInput, setExpiryInput] = useState('');
  const [expiryError, setExpiryError] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 2200);
    return () => clearTimeout(timer);
  }, [toast]);

  const navigateToAuth = useCallback(
    (screen: 'Login' | 'Register') => {
      const nav = navigation as unknown as {
        navigate: (name: string, params?: Record<string, unknown>) => void;
      };
      nav.navigate('Auth', { screen });
    },
    [navigation]
  );

  // Load saved expiry & saved candidates from local AsyncStorage
  useEffect(() => {
    let active = true;
    Promise.all([
      AsyncStorage.getItem(LEASE_EXPIRY_STORAGE_KEY),
      AsyncStorage.getItem(DEPOSIT_CANDIDATES_KEY),
    ])
      .then(([expiryRaw, candRaw]) => {
        if (!active) return;
        if (expiryRaw && computeLeaseExpiryStatus(expiryRaw)) {
          setSavedExpiry(expiryRaw);
          setExpiryInput(expiryRaw);
        }
        setCandidates(parseSavedCandidates(candRaw));
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const loadData = useCallback(async () => {
    if (variant === 'guest' || variant === 'other') {
      setLoadError(null);
      setLoading(false);
      hasLoadedRef.current = true;
      return;
    }
    try {
      if (variant === 'tenant') {
        const profile = await api.fetchTenantProfile();
        setTrustScore(profile?.trustScore ?? 0);
        setProfileComplete(Boolean(profile?.isComplete));
      } else {
        const fetchScoreFn = (
          api as unknown as Record<string, (() => Promise<DataScore>) | undefined>
        )['fetchDataScore'];
        const [data, scoreRes] = await Promise.all([
          api.fetchLandlordStats(),
          typeof fetchScoreFn === 'function' ? fetchScoreFn().catch(() => null) : Promise.resolve(null),
        ]);
        setStats(data);
        setLandlordDataScore(scoreRes);
      }
      setLoadError(null);
      hasLoadedRef.current = true;
    } catch {
      setLoadError('홈 정보를 불러오지 못했습니다.');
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

  // Derived calculator results
  const depositResult = useMemo(
    () =>
      calculateDepositRisk({
        marketPriceManwon: Number(marketPrice.replace(/[^0-9]/g, '') || 0),
        depositManwon: Number(depositAmt.replace(/[^0-9]/g, '') || 0),
        mortgageMaxManwon: Number(mortgageAmt.replace(/[^0-9]/g, '') || 0),
        priorDepositsManwon: 0,
      }),
    [marketPrice, depositAmt, mortgageAmt]
  );

  const hugResult = useMemo(
    () =>
      calculateHugEligibility({
        basis: 'official_price',
        basePriceManwon: Number(hugOfficial.replace(/[^0-9]/g, '') || 0),
        depositManwon: Number(hugDeposit.replace(/[^0-9]/g, '') || 0),
        seniorDebtManwon: Number(hugDebt.replace(/[^0-9]/g, '') || 0),
        region: 'metro',
      }),
    [hugOfficial, hugDeposit, hugDebt]
  );

  const renewalResult = useMemo(
    () =>
      calculateRenewal5Pct(
        Number(renewDeposit.replace(/[^0-9]/g, '') || 0),
        Number(renewRent.replace(/[^0-9]/g, '') || 0)
      ),
    [renewDeposit, renewRent]
  );

  const brokerFeeResult = useMemo(
    () =>
      calculateBrokerFee(
        Number(feeDeposit.replace(/[^0-9]/g, '') || 0),
        Number(feeRent.replace(/[^0-9]/g, '') || 0)
      ),
    [feeDeposit, feeRent]
  );

  const handleSaveCandidate = useCallback(async () => {
    const mp = Number(marketPrice.replace(/[^0-9]/g, '') || 0);
    const dep = Number(depositAmt.replace(/[^0-9]/g, '') || 0);
    const mtg = Number(mortgageAmt.replace(/[^0-9]/g, '') || 0);
    if (mp <= 0 || dep <= 0) {
      showToast('시세와 보증금을 입력해 주세요.');
      return;
    }
    const next = addDepositCandidate(candidates, {
      label: isBroker ? `상담 매물 #${candidates.length + 1}` : `점검한 집 #${candidates.length + 1}`,
      marketPriceManwon: mp,
      depositManwon: dep,
      mortgageMaxManwon: mtg,
      priorDepositsManwon: 0,
      level: depositResult.level,
      burdenRatio: depositResult.burdenRatio,
      auctionCushionManwon: depositResult.auctionCushionManwon,
    });
    setCandidates(next);
    try {
      await AsyncStorage.setItem(DEPOSIT_CANDIDATES_KEY, JSON.stringify(next));
    } catch {
      // ignore storage error
    }
    showToast('후보 집에 저장했습니다.');
  }, [marketPrice, depositAmt, mortgageAmt, candidates, isBroker, depositResult, showToast]);

  const handleSaveExpiry = useCallback(async () => {
    const trimmed = expiryInput.trim();
    const parsed = computeLeaseExpiryStatus(trimmed);
    if (!parsed) {
      setExpiryError('YYYY-MM-DD 형식으로 입력해 주세요. (예: 2027-08-15)');
      return;
    }
    try {
      await AsyncStorage.setItem(LEASE_EXPIRY_STORAGE_KEY, trimmed);
      setSavedExpiry(trimmed);
      setEditingExpiry(false);
      setExpiryError(null);
      showToast('계약 만기일이 저장되었습니다.');
    } catch {
      setExpiryError('만기일을 저장하지 못했습니다.');
    }
  }, [expiryInput, showToast]);

  const handleRemoveExpiry = useCallback(async () => {
    try {
      await disableLeaseReminders();
      await AsyncStorage.removeItem(LEASE_EXPIRY_STORAGE_KEY);
      setSavedExpiry(null);
      setExpiryInput('');
      setEditingExpiry(false);
      setExpiryError(null);
    } catch {
      // ignore
    }
  }, []);

  const expiryStatus = useMemo(
    () => (savedExpiry ? computeLeaseExpiryStatus(savedExpiry) : null),
    [savedExpiry]
  );

  const riskBadge = RISK_META[depositResult.level];
  const ratioPct = Number.isFinite(depositResult.burdenRatio)
    ? Math.round(depositResult.burdenRatio * 100)
    : 0;
  const displayName = user?.name?.trim() || '회원';
  const roleLabel =
    user?.userType && user.userType in ROLE_LABELS ? ROLE_LABELS[user.userType] : '회원';

  const renderLeaseReminderSection = () => {
    if (savedExpiry && expiryStatus && !editingExpiry) {
      return (
        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <View>
              <Text style={styles.cardEyebrow}>계약 만기 알림</Text>
              <Text style={styles.leaseTitle}>
                {expiryStatus.daysUntilExpiry > 0
                  ? `만기까지 D-${expiryStatus.daysUntilExpiry}`
                  : expiryStatus.daysUntilExpiry === 0
                    ? '오늘이 계약 만기일입니다'
                    : `만기 후 ${Math.abs(expiryStatus.daysUntilExpiry)}일 경과`}
              </Text>
              <Text style={styles.leaseSub}>만기일 {savedExpiry}</Text>
            </View>
            <View style={styles.inlineActions}>
              <TouchableOpacity
                style={styles.textBtn}
                onPress={() => {
                  setExpiryInput(savedExpiry);
                  setEditingExpiry(true);
                }}
              >
                <Text style={styles.textBtnLabel}>변경</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.textBtn} onPress={handleRemoveExpiry}>
                <Text style={[styles.textBtnLabel, styles.dangerLabel]}>삭제</Text>
              </TouchableOpacity>
            </View>
          </View>
          <View style={styles.leaseToggleWrap}>
            <LeaseReminderToggle expiryIso={savedExpiry} />
          </View>
        </View>
      );
    }

    if (editingExpiry) {
      return (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>계약 만기일 등록</Text>
          <Text style={styles.cardSub}>갱신·해지 통보 시점을 D-90·D-60·D-30에 알려드려요.</Text>
          <TextInput
            style={styles.dateInput}
            placeholder="YYYY-MM-DD (예: 2027-08-15)"
            placeholderTextColor="#9CA3AF"
            value={expiryInput}
            onChangeText={(v) => {
              setExpiryInput(v);
              if (expiryError) setExpiryError(null);
            }}
            autoCapitalize="none"
          />
          {expiryError ? <Text style={styles.errorText}>{expiryError}</Text> : null}
          <View style={styles.sheetBtnRow}>
            <TouchableOpacity
              style={[styles.secondaryBtn, styles.flex1]}
              onPress={() => {
                setEditingExpiry(false);
                setExpiryError(null);
              }}
            >
              <Text style={styles.secondaryBtnText}>취소</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.primaryBtn, styles.flex1]} onPress={handleSaveExpiry}>
              <Text style={styles.primaryBtnText}>저장</Text>
            </TouchableOpacity>
          </View>
        </View>
      );
    }

    if (isGuest) return null;

    return (
      <TouchableOpacity
        style={styles.slimLinkRow}
        onPress={() => setEditingExpiry(true)}
        activeOpacity={0.8}
      >
        <View style={styles.rowCenter}>
          <AppGlyph name="calendar" color="#6B7280" size={16} />
          <Text style={styles.slimLinkText}>계약 만기일 등록하고 D-90 알림 받기</Text>
        </View>
        <Text style={styles.chevron}>›</Text>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.root}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          !isGuest ? (
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#F0663F" />
          ) : undefined
        }
      >
        {/* ================= GUEST: 한 화면 완결, 핵심 이유 + 바로 가입 ================= */}
        {isGuest ? (
          <>
            <View style={styles.topBar}>
              <View style={styles.brandRow}>
                <View style={styles.brandDot} />
                <Text style={styles.brandName}>입주해</Text>
              </View>
              <TouchableOpacity
                style={styles.loginPill}
                onPress={() => navigateToAuth('Login')}
                activeOpacity={0.8}
              >
                <Text style={styles.loginPillText}>로그인</Text>
              </TouchableOpacity>
            </View>

            {/* Hero */}
            <View style={styles.heroCard}>
              <View style={styles.heroBadge}>
                <Text style={styles.heroBadgeText}>전월세 계약 전 필수 확인</Text>
              </View>
              <Text style={styles.heroTitle}>계약 전 10초,{'\n'}내 보증금부터 지키세요</Text>
              <Text style={styles.heroDesc}>
                임차인·임대인 양쪽 신뢰 점수와 보증금·HUG 위험도까지{'\n'}
                한 번에 확인하고 안전하게 계약하는 앱입니다.
              </Text>

              <TouchableOpacity
                style={styles.primaryBtnLarge}
                onPress={() => navigateToAuth('Register')}
                activeOpacity={0.88}
              >
                <Text style={styles.primaryBtnLargeText}>무료로 시작하기</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.guestTryBtn}
                onPress={() => navigation.navigate('DepositCheck')}
                activeOpacity={0.8}
              >
                <Text style={styles.guestTryText}>로그인 없이 10초 보증금 점검해보기 ›</Text>
              </TouchableOpacity>
            </View>

            {/* Why Ipjuhae: 3 concise value rows */}
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>입주해가 해결하는 3가지</Text>
              {CORE_REASONS.map((item, idx) => (
                <TouchableOpacity
                  key={item.id}
                  style={[styles.reasonRow, idx > 0 && styles.reasonRowBorder]}
                  activeOpacity={0.8}
                  onPress={() =>
                    item.action === 'deposit'
                      ? navigation.navigate('DepositCheck')
                      : navigateToAuth('Register')
                  }
                >
                  <IconBadge name={item.icon} color={item.color} tint={item.tint} size={40} />
                  <View style={styles.reasonBody}>
                    <View style={styles.reasonTitleRow}>
                      <Text style={styles.reasonTitle}>{item.title}</Text>
                      {item.badge ? (
                        <View style={styles.patentPill}>
                          <Text style={styles.patentPillText}>{item.badge}</Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={styles.reasonDesc}>{item.desc}</Text>
                  </View>
                  <Text style={styles.chevron}>›</Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.footnote}>
              가입 후 임차인·임대인·공인중개사 역할에 맞춰{'\n'}
              필요한 기능만 차근차근 안내해 드립니다.
            </Text>

            {renderLeaseReminderSection()}
          </>
        ) : (
          /* ================= AUTHENTICATED: 역할별 1단계 가이드 + 온디맨드 도구 ================= */
          <>
            <View style={styles.topBar}>
              <View>
                <Text style={styles.greetingSub}>입주해</Text>
                <Text style={styles.greetingTitle}>{displayName}님, 안녕하세요</Text>
              </View>
              <View style={styles.rolePill}>
                <Text style={styles.rolePillText}>{roleLabel}</Text>
              </View>
            </View>

            {/* Role Status / Next Step Card */}
            {variant === 'tenant' && (
              <View style={styles.card}>
                {loading && !hasLoadedRef.current ? (
                  <View style={styles.loadingBox}>
                    <ActivityIndicator
                      accessibilityRole="progressbar"
                      size="small"
                      color="#F0663F"
                    />
                    <Text style={styles.loadingText}>내 정보를 불러오는 중입니다...</Text>
                  </View>
                ) : loadError ? (
                  <View style={styles.errorBox}>
                    <Text style={styles.errorTitle}>홈 정보를 불러오지 못했습니다</Text>
                    <Text style={styles.errorSub}>잠시 후 다시 시도해 주세요.</Text>
                    <TouchableOpacity style={styles.retryBtn} onPress={loadData}>
                      <Text style={styles.retryBtnText}>다시 시도</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <>
                    <View style={styles.rowBetween}>
                      <View>
                        <Text style={styles.cardEyebrow}>내 신뢰 현황</Text>
                        <Text style={styles.scoreLabel}>신뢰 점수</Text>
                      </View>
                      <TouchableOpacity
                        style={styles.scoreTapWrap}
                        onPress={() => navigation.navigate('TrustCenter')}
                        activeOpacity={0.8}
                      >
                        <Text style={styles.scoreValue}>{trustScore}점</Text>
                        <Text style={styles.trustLinkMini}>신뢰센터 ›</Text>
                      </TouchableOpacity>
                    </View>
                    <Text style={styles.stepGuide}>
                      {profileComplete
                        ? '신뢰카드가 준비되었습니다. 계약 전 후보 집 보증금을 점검해 보세요.'
                        : '1단계: 프로필을 완성하면 민감 서류 없이 공유하는 최소공개 신뢰카드를 쓸 수 있어요.'}
                    </Text>
                    <TouchableOpacity
                      style={styles.primaryBtn}
                      onPress={() =>
                        profileComplete
                          ? navigation.navigate('DepositCheck')
                          : navigation.navigate('Profile')
                      }
                      activeOpacity={0.88}
                    >
                      <Text style={styles.primaryBtnText}>
                        {profileComplete ? '보증금 10초 점검하기' : '신뢰카드 설정하기'}
                      </Text>
                    </TouchableOpacity>
                  </>
                )}
              </View>
            )}

            {variant === 'landlord' && (
              <View style={styles.card}>
                {loading && !hasLoadedRef.current ? (
                  <View style={styles.loadingBox}>
                    <ActivityIndicator
                      accessibilityRole="progressbar"
                      size="small"
                      color="#F0663F"
                    />
                    <Text style={styles.loadingText}>매물 현황을 불러오는 중입니다...</Text>
                  </View>
                ) : loadError ? (
                  <View style={styles.errorBox}>
                    <Text style={styles.errorTitle}>홈 정보를 불러오지 못했습니다</Text>
                    <TouchableOpacity style={styles.retryBtn} onPress={loadData}>
                      <Text style={styles.retryBtnText}>다시 시도</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <>
                    <View style={styles.rowBetween}>
                      <View>
                        <Text style={styles.cardEyebrow}>임대인 신뢰 현황</Text>
                        <Text style={styles.scoreLabel}>임대인 신뢰 점수</Text>
                      </View>
                      <TouchableOpacity
                        style={styles.scoreTapWrap}
                        onPress={() => navigation.navigate('TrustCenter')}
                        activeOpacity={0.8}
                      >
                        <Text style={styles.scoreValue}>
                          {landlordDataScore ? `${Math.round(landlordDataScore.score)}점` : '산정 준비'}
                        </Text>
                        <Text style={styles.trustLinkMini}>신뢰센터 ›</Text>
                      </TouchableOpacity>
                    </View>
                    <View style={styles.statRow}>
                      <View style={styles.statItem}>
                        <Text style={styles.statValue}>{stats?.propertyCount ?? 0}</Text>
                        <Text style={styles.statLabel}>등록 매물</Text>
                      </View>
                      <View style={styles.statItem}>
                        <Text style={styles.statValue}>{stats?.totalViews ?? 0}</Text>
                        <Text style={styles.statLabel}>조회수</Text>
                      </View>
                      <View style={styles.statItem}>
                        <Text style={styles.statValue}>{stats?.unreadMessages ?? 0}</Text>
                        <Text style={styles.statLabel}>미확인 메시지</Text>
                      </View>
                    </View>
                    <View style={styles.sheetBtnRow}>
                      <TouchableOpacity
                        style={[styles.primaryBtn, styles.flex1]}
                        onPress={() => navigation.navigate('Properties')}
                      >
                        <Text style={styles.primaryBtnText}>매물 관리</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.secondaryBtn, styles.flex1]}
                        onPress={() => navigation.navigate('TenantBrowse')}
                      >
                        <Text style={styles.secondaryBtnText}>세입자 탐색</Text>
                      </TouchableOpacity>
                    </View>
                  </>
                )}
              </View>
            )}

            {variant === 'other' && (
              <View style={styles.card}>
                <Text style={styles.cardEyebrow}>
                  {isBroker ? '공인중개사 빠른 시작' : '안내'}
                </Text>
                <Text style={styles.cardTitle}>
                  {isBroker ? '손님 상담 자리에서 바로 꺼내 쓰세요' : '커뮤니티와 프로필을 이용해 보세요'}
                </Text>
                {isBroker ? (
                  <Text style={styles.cardSub}>커뮤니티와 프로필을 이용해 보세요</Text>
                ) : null}
                <View style={styles.sheetBtnRow}>
                  <TouchableOpacity
                    style={[styles.primaryBtn, styles.flex1]}
                    onPress={() => {
                      setCalcTab('deposit');
                      setActiveSheet('calculator');
                    }}
                  >
                    <Text style={styles.primaryBtnText}>현장 계산기 열기</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.secondaryBtn, styles.flex1]}
                    onPress={() => setActiveSheet('terms')}
                  >
                    <Text style={styles.secondaryBtnText}>필수 특약 3줄</Text>
                  </TouchableOpacity>
                </View>
                <View style={[styles.sheetBtnRow, { marginTop: 8 }]}>
                  <TouchableOpacity
                    style={[styles.ghostBtn, styles.flex1]}
                    onPress={() => navigation.navigate('Community')}
                  >
                    <Text style={styles.ghostBtnText}>커뮤니티</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.ghostBtn, styles.flex1]}
                    onPress={() => navigation.navigate('Profile')}
                  >
                    <Text style={styles.ghostBtnText}>프로필</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {/* Compact 2x2 On-Demand Tool Grid */}
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>필요할 때 여는 계약 도구</Text>
              <View style={styles.grid}>
                <TouchableOpacity
                  style={styles.gridTile}
                  activeOpacity={0.85}
                  onPress={() => {
                    setCalcTab('deposit');
                    setActiveSheet('calculator');
                  }}
                >
                  <IconBadge name="calculator" color="#F0663F" tint="#FFF0EA" size={36} />
                  <Text style={styles.gridTitle}>4-in-1 계산기</Text>
                  <Text style={styles.gridSub}>보증금·HUG·복비·5%</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.gridTile}
                  activeOpacity={0.85}
                  onPress={() => navigation.navigate('DepositCheck')}
                >
                  <IconBadge name="search" color="#2F6F52" tint="#E8F3EE" size={36} />
                  <Text style={styles.gridTitle}>등기부 상세점검</Text>
                  <Text style={styles.gridSub}>근저당·위험신호 분석</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.gridTile}
                  activeOpacity={0.85}
                  onPress={() => setActiveSheet('terms')}
                >
                  <IconBadge name="doc" color="#3182F6" tint="#EEF4FF" size={36} />
                  <Text style={styles.gridTitle}>필수 특약 3줄</Text>
                  <Text style={styles.gridSub}>전월세 핵심 문구 공유</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.gridTile}
                  activeOpacity={0.85}
                  onPress={() => {
                    setChecklistTab('contract');
                    setActiveSheet('checklist');
                  }}
                >
                  <IconBadge name="checklist" color="#7C3AED" tint="#F3EEFF" size={36} />
                  <Text style={styles.gridTitle}>계약·퇴실 체크</Text>
                  <Text style={styles.gridSub}>당일 확인·원상복구</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Saved Candidates — ONLY visible when user saved >= 1 house */}
            {candidates.length > 0 && (
              <View style={styles.card}>
                <View style={styles.rowBetween}>
                  <Text style={styles.sectionTitle}>저장한 후보 집 ({candidates.length})</Text>
                  <TouchableOpacity onPress={() => navigation.navigate('DepositCheck')}>
                    <Text style={styles.linkText}>전체 보기</Text>
                  </TouchableOpacity>
                </View>
                {candidates.slice(0, 3).map((item) => {
                  const meta = RISK_META[item.level];
                  const pct = Number.isFinite(item.burdenRatio)
                    ? Math.round(item.burdenRatio * 100)
                    : 0;
                  return (
                    <View key={item.id} style={styles.candRow}>
                      <View style={styles.flex1}>
                        <Text style={styles.candTitle}>{item.label}</Text>
                        <Text style={styles.candSub}>
                          보증금 {manwon(item.depositManwon)} · 부담률 {pct}%
                        </Text>
                      </View>
                      <View style={[styles.levelBadge, { backgroundColor: meta.bg }]}>
                        <Text style={[styles.levelBadgeText, { color: meta.fg }]}>{meta.label}</Text>
                      </View>
                    </View>
                  );
                })}
              </View>
            )}

            {/* Lease Expiry Reminder */}
            {renderLeaseReminderSection()}
          </>
        )}
      </ScrollView>

      {/* ================= ON-DEMAND IN-APP BOTTOM SHEETS (No Modal for test shim compatibility) ================= */}
      {activeSheet !== null && (
        <View style={styles.sheetBackdrop}>
          <TouchableOpacity
            style={styles.sheetDismissArea}
            activeOpacity={1}
            onPress={() => setActiveSheet(null)}
          />
          <View style={styles.sheetContainer}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>
                {activeSheet === 'calculator'
                  ? '현장 4-in-1 계산기'
                  : activeSheet === 'terms'
                    ? '전월세 필수 특약 3줄'
                    : '계약 당일 · 퇴실 원상복구 체크'}
              </Text>
              <TouchableOpacity onPress={() => setActiveSheet(null)} style={styles.closeBtn}>
                <Text style={styles.closeBtnText}>닫기</Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.sheetScroll} showsVerticalScrollIndicator={false}>
              {/* Sheet 1: 4-in-1 Live Calculator */}
              {activeSheet === 'calculator' && (
                <View>
                  <View style={styles.segRow}>
                    {(
                      [
                        ['deposit', '보증금'],
                        ['hug', 'HUG 126%'],
                        ['renewal', '재계약 5%'],
                        ['fee', '법정 복비'],
                      ] as const
                    ).map(([key, label]) => (
                      <TouchableOpacity
                        key={key}
                        style={[styles.segBtn, calcTab === key && styles.segBtnActive]}
                        onPress={() => setCalcTab(key)}
                      >
                        <Text style={[styles.segText, calcTab === key && styles.segTextActive]}>
                          {label}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  {calcTab === 'deposit' && (
                    <View>
                      <View style={styles.inputRow}>
                        <View style={styles.inputCell}>
                          <Text style={styles.inputLabel}>매매 시세 (만원)</Text>
                          <TextInput
                            style={styles.numInput}
                            keyboardType="numeric"
                            value={marketPrice}
                            onChangeText={setMarketPrice}
                          />
                        </View>
                        <View style={styles.inputCell}>
                          <Text style={styles.inputLabel}>보증금 (만원)</Text>
                          <TextInput
                            style={styles.numInput}
                            keyboardType="numeric"
                            value={depositAmt}
                            onChangeText={setDepositAmt}
                          />
                        </View>
                        <View style={styles.inputCell}>
                          <Text style={styles.inputLabel}>근저당 (만원)</Text>
                          <TextInput
                            style={styles.numInput}
                            keyboardType="numeric"
                            value={mortgageAmt}
                            onChangeText={setMortgageAmt}
                          />
                        </View>
                      </View>
                      <View style={styles.resultCard}>
                        <View style={styles.rowBetween}>
                          <Text style={styles.resultLabel}>선순위+보증금 비율</Text>
                          <View style={[styles.levelBadge, { backgroundColor: riskBadge.bg }]}>
                            <Text style={[styles.levelBadgeText, { color: riskBadge.fg }]}>
                              {riskBadge.label}
                            </Text>
                          </View>
                        </View>
                        <Text style={styles.bigMetric}>{ratioPct}%</Text>
                        <Text style={styles.metricSub}>
                          경매 80% 가정 시 여유 {manwon(depositResult.auctionCushionManwon)}
                        </Text>
                      </View>
                      <View style={styles.sheetBtnRow}>
                        <TouchableOpacity
                          style={[styles.secondaryBtn, styles.flex1]}
                          onPress={handleSaveCandidate}
                        >
                          <Text style={styles.secondaryBtnText}>+ 후보 집 저장</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[styles.primaryBtn, styles.flex1]}
                          onPress={() =>
                            shareMessage(
                              `[입주해 보증금 안전점검]\n• 시세 ${manwon(Number(marketPrice || 0))} / 보증금 ${manwon(Number(depositAmt || 0))} / 근저당 ${manwon(Number(mortgageAmt || 0))}\n• 부담률 ${ratioPct}% (${riskBadge.label})`,
                              showToast
                            )
                          }
                        >
                          <Text style={styles.primaryBtnText}>결과 공유</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  )}

                  {calcTab === 'hug' && (
                    <View>
                      <View style={styles.inputRow}>
                        <View style={styles.inputCell}>
                          <Text style={styles.inputLabel}>공시가격 (만원)</Text>
                          <TextInput
                            style={styles.numInput}
                            keyboardType="numeric"
                            value={hugOfficial}
                            onChangeText={setHugOfficial}
                          />
                        </View>
                        <View style={styles.inputCell}>
                          <Text style={styles.inputLabel}>전세금 (만원)</Text>
                          <TextInput
                            style={styles.numInput}
                            keyboardType="numeric"
                            value={hugDeposit}
                            onChangeText={setHugDeposit}
                          />
                        </View>
                        <View style={styles.inputCell}>
                          <Text style={styles.inputLabel}>선순위 (만원)</Text>
                          <TextInput
                            style={styles.numInput}
                            keyboardType="numeric"
                            value={hugDebt}
                            onChangeText={setHugDebt}
                          />
                        </View>
                      </View>
                      <View style={styles.resultCard}>
                        <Text style={styles.resultLabel}>HUG 126% 가입 가능 한도</Text>
                        <Text style={styles.bigMetric}>
                          최대 {manwon(hugResult.maxEligibleDepositManwon)}
                        </Text>
                        <Text style={styles.metricSub}>{hugResult.headline}</Text>
                      </View>
                      <TouchableOpacity
                        style={styles.primaryBtn}
                        onPress={() =>
                          shareMessage(
                            `[입주해 HUG 126% 판정]\n• 공시가격 ${manwon(Number(hugOfficial || 0))} / 전세금 ${manwon(Number(hugDeposit || 0))}\n• 최대 가능 보증금: ${manwon(hugResult.maxEligibleDepositManwon)}`,
                            showToast
                          )
                        }
                      >
                        <Text style={styles.primaryBtnText}>HUG 판정 공유</Text>
                      </TouchableOpacity>
                    </View>
                  )}

                  {calcTab === 'renewal' && (
                    <View>
                      <View style={styles.inputRow}>
                        <View style={styles.inputCell}>
                          <Text style={styles.inputLabel}>현재 보증금 (만원)</Text>
                          <TextInput
                            style={styles.numInput}
                            keyboardType="numeric"
                            value={renewDeposit}
                            onChangeText={setRenewDeposit}
                          />
                        </View>
                        <View style={styles.inputCell}>
                          <Text style={styles.inputLabel}>현재 월세 (만원)</Text>
                          <TextInput
                            style={styles.numInput}
                            keyboardType="numeric"
                            value={renewRent}
                            onChangeText={setRenewRent}
                          />
                        </View>
                      </View>
                      <View style={styles.resultCard}>
                        <Text style={styles.resultLabel}>계약갱신요구권 5% 법정 상한</Text>
                        <Text style={styles.bigMetric}>
                          {manwon(renewalResult.maxDepositManwon)} / 월{' '}
                          {renewalResult.maxRentManwon.toLocaleString('ko-KR')}만
                        </Text>
                        <Text style={styles.metricSub}>
                          최대 증액: 보증금 +{manwon(renewalResult.depositIncreaseMaxManwon)} · 월세 +
                          {renewalResult.rentIncreaseMaxManwon.toLocaleString('ko-KR')}만
                        </Text>
                      </View>
                    </View>
                  )}

                  {calcTab === 'fee' && (
                    <View>
                      <View style={styles.inputRow}>
                        <View style={styles.inputCell}>
                          <Text style={styles.inputLabel}>보증금 (만원)</Text>
                          <TextInput
                            style={styles.numInput}
                            keyboardType="numeric"
                            value={feeDeposit}
                            onChangeText={setFeeDeposit}
                          />
                        </View>
                        <View style={styles.inputCell}>
                          <Text style={styles.inputLabel}>월세 (만원)</Text>
                          <TextInput
                            style={styles.numInput}
                            keyboardType="numeric"
                            value={feeRent}
                            onChangeText={setFeeRent}
                          />
                        </View>
                      </View>
                      <View style={styles.resultCard}>
                        <Text style={styles.resultLabel}>법정 중개보수 상한 (VAT 별도)</Text>
                        <Text style={styles.bigMetric}>
                          최대 {brokerFeeResult.maxFeeManwon.toLocaleString('ko-KR')}만 원
                        </Text>
                        <Text style={styles.metricSub}>
                          환산액 {manwon(brokerFeeResult.convertedBaseManwon)} ·{' '}
                          {brokerFeeResult.appliedRuleLabel}
                        </Text>
                      </View>
                    </View>
                  )}
                </View>
              )}

              {/* Sheet 2: Essential Special Terms */}
              {activeSheet === 'terms' && (
                <View>
                  {ESSENTIAL_SPECIAL_TERMS.map((clause, idx) => (
                    <View key={idx} style={styles.termCard}>
                      <Text style={styles.termBody}>{clause}</Text>
                    </View>
                  ))}
                  <TouchableOpacity
                    style={[styles.primaryBtn, { marginTop: 8 }]}
                    onPress={() =>
                      shareMessage(
                        `[입주해 전월세 필수 특약 3줄]\n\n${ESSENTIAL_SPECIAL_TERMS.join('\n\n')}`,
                        showToast
                      )
                    }
                  >
                    <Text style={styles.primaryBtnText}>전체 특약 한 번에 공유</Text>
                  </TouchableOpacity>
                </View>
              )}

              {/* Sheet 3: Contract Day + Move-out Checklist */}
              {activeSheet === 'checklist' && (
                <View>
                  <View style={styles.segRow}>
                    <TouchableOpacity
                      style={[styles.segBtn, checklistTab === 'contract' && styles.segBtnActive]}
                      onPress={() => setChecklistTab('contract')}
                    >
                      <Text
                        style={[
                          styles.segText,
                          checklistTab === 'contract' && styles.segTextActive,
                        ]}
                      >
                        계약 당일 체크
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.segBtn, checklistTab === 'moveout' && styles.segBtnActive]}
                      onPress={() => setChecklistTab('moveout')}
                    >
                      <Text
                        style={[
                          styles.segText,
                          checklistTab === 'moveout' && styles.segTextActive,
                        ]}
                      >
                        퇴실 원상복구 기준
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {checklistTab === 'contract' ? (
                    CONTRACT_DAY_CHECKLIST.map((item) => {
                      const checked = Boolean(checkedMap[item.id]);
                      return (
                        <TouchableOpacity
                          key={item.id}
                          style={styles.checkRow}
                          onPress={() =>
                            setCheckedMap((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                          }
                        >
                          <View style={[styles.checkBox, checked && styles.checkBoxChecked]}>
                            {checked ? <Text style={styles.checkMark}>✓</Text> : null}
                          </View>
                          <View style={styles.flex1}>
                            <Text style={[styles.checkTitle, checked && styles.checkDone]}>
                              {item.text}
                            </Text>
                          </View>
                        </TouchableOpacity>
                      );
                    })
                  ) : (
                    <View>
                      {MOVEOUT_STANDARDS.map((row, idx) => (
                        <View key={idx} style={styles.termCard}>
                          <Text style={styles.termTitle}>{row.item}</Text>
                          <Text style={styles.termBody}>{row.verdict}</Text>
                        </View>
                      ))}
                      <TouchableOpacity
                        style={[styles.primaryBtn, { marginTop: 8 }]}
                        onPress={() => shareMessage(MOVEOUT_SHARE_TEXT, showToast)}
                      >
                        <Text style={styles.primaryBtnText}>원상복구 기준 공유</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              )}
            </ScrollView>
          </View>
        </View>
      )}

      {toast ? (
        <View style={styles.toastBar}>
          <Text style={styles.toastText}>{toast}</Text>
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F7F8FA' },
  scroll: { flex: 1 },
  content: { paddingHorizontal: 18, paddingTop: 14, paddingBottom: 36, gap: 14 },

  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  brandDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#F0663F' },
  brandName: { fontSize: 19, fontWeight: '800', color: '#191F28', letterSpacing: -0.3 },
  loginPill: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E8EB',
  },
  loginPillText: { fontSize: 13, fontWeight: '700', color: '#333D4B' },

  greetingSub: { fontSize: 12, fontWeight: '700', color: '#F0663F' },
  greetingTitle: { fontSize: 20, fontWeight: '800', color: '#191F28', marginTop: 2 },
  rolePill: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: '#FFF0EA',
  },
  rolePillText: { fontSize: 12, fontWeight: '700', color: '#F0663F' },

  heroCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 22,
    borderWidth: 1,
    borderColor: '#EEF0F4',
  },
  heroBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: '#FFF0EA',
    marginBottom: 12,
  },
  heroBadgeText: { fontSize: 12, fontWeight: '700', color: '#F0663F' },
  heroTitle: {
    fontSize: 25,
    fontWeight: '800',
    color: '#191F28',
    lineHeight: 33,
    letterSpacing: -0.5,
  },
  heroDesc: {
    fontSize: 14,
    color: '#4E5968',
    lineHeight: 21,
    marginTop: 10,
    marginBottom: 20,
  },
  primaryBtnLarge: {
    backgroundColor: '#F0663F',
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
  },
  primaryBtnLargeText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  guestTryBtn: { marginTop: 13, alignItems: 'center', paddingVertical: 4 },
  guestTryText: { fontSize: 13, fontWeight: '600', color: '#6B7684' },

  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: '#EEF0F4',
  },
  cardEyebrow: { fontSize: 12, fontWeight: '700', color: '#8B95A1', marginBottom: 4 },
  cardTitle: { fontSize: 16, fontWeight: '800', color: '#191F28', marginBottom: 6 },
  cardSub: { fontSize: 13, color: '#6B7684', marginBottom: 12, lineHeight: 19 },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: '#191F28', marginBottom: 12 },

  reasonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    gap: 12,
  },
  reasonRowBorder: { borderTopWidth: 1, borderTopColor: '#F2F4F6' },
  reasonBody: { flex: 1 },
  reasonTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  reasonTitle: { fontSize: 15, fontWeight: '700', color: '#191F28' },
  reasonDesc: { fontSize: 13, color: '#6B7684', marginTop: 3, lineHeight: 18 },
  patentPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: '#FFF0EA',
  },
  patentPillText: { fontSize: 10, fontWeight: '700', color: '#F0663F' },
  chevron: { fontSize: 20, color: '#B0B8C1', fontWeight: '600' },

  footnote: {
    textAlign: 'center',
    fontSize: 12,
    color: '#8B95A1',
    lineHeight: 18,
    paddingVertical: 4,
  },

  loadingBox: { alignItems: 'center', paddingVertical: 18, gap: 8 },
  loadingText: { fontSize: 13, color: '#6B7684' },
  errorBox: { alignItems: 'center', paddingVertical: 12, gap: 6 },
  errorTitle: { fontSize: 14, fontWeight: '700', color: '#191F28' },
  errorSub: { fontSize: 12, color: '#6B7684' },
  retryBtn: {
    marginTop: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#F2F4F6',
  },
  retryBtnText: { fontSize: 13, fontWeight: '700', color: '#191F28' },

  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  rowCenter: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex1: { flex: 1 },

  scoreLabel: { fontSize: 16, fontWeight: '800', color: '#191F28' },
  scoreTapWrap: { alignItems: 'flex-end' },
  scoreValue: { fontSize: 24, fontWeight: '800', color: '#F0663F' },
  trustLinkMini: { fontSize: 11, fontWeight: '700', color: '#6B7684', marginTop: 2 },
  stepGuide: { fontSize: 13, color: '#4E5968', lineHeight: 19, marginTop: 10, marginBottom: 14 },

  statRow: { flexDirection: 'row', justifyContent: 'space-between', marginVertical: 12 },
  statItem: { flex: 1, alignItems: 'center' },
  statValue: { fontSize: 20, fontWeight: '800', color: '#191F28' },
  statLabel: { fontSize: 12, color: '#6B7684', marginTop: 2 },

  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  gridTile: {
    width: '48%',
    backgroundColor: '#F9FAFB',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#F0F2F5',
    gap: 6,
  },
  gridTitle: { fontSize: 14, fontWeight: '800', color: '#191F28', marginTop: 2 },
  gridSub: { fontSize: 12, color: '#6B7684' },

  candRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: '#F2F4F6',
    gap: 10,
  },
  candTitle: { fontSize: 14, fontWeight: '700', color: '#191F28' },
  candSub: { fontSize: 12, color: '#6B7684', marginTop: 2 },
  linkText: { fontSize: 13, fontWeight: '700', color: '#F0663F' },

  leaseTitle: { fontSize: 16, fontWeight: '800', color: '#191F28' },
  leaseSub: { fontSize: 12, color: '#6B7684', marginTop: 2 },
  leaseToggleWrap: { marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#F2F4F6' },
  inlineActions: { flexDirection: 'row', gap: 10 },
  textBtn: { paddingVertical: 4, paddingHorizontal: 4 },
  textBtnLabel: { fontSize: 13, fontWeight: '700', color: '#4E5968' },
  dangerLabel: { color: '#DC2626' },
  dateInput: {
    borderWidth: 1,
    borderColor: '#E5E8EB',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 14,
    color: '#191F28',
    marginBottom: 10,
  },
  errorText: { fontSize: 12, color: '#DC2626', marginBottom: 8 },
  slimLinkRow: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: '#EEF0F4',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  slimLinkText: { fontSize: 13, fontWeight: '600', color: '#4E5968' },

  primaryBtn: {
    backgroundColor: '#F0663F',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  secondaryBtn: {
    backgroundColor: '#F2F4F6',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  secondaryBtnText: { color: '#191F28', fontSize: 14, fontWeight: '700' },
  ghostBtn: {
    borderWidth: 1,
    borderColor: '#E5E8EB',
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
  },
  ghostBtnText: { color: '#4E5968', fontSize: 13, fontWeight: '700' },
  sheetBtnRow: { flexDirection: 'row', gap: 8 },

  // In-app bottom sheet (pure RN View overlay)
  sheetBackdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  sheetDismissArea: { flex: 1 },
  sheetContainer: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 28,
    maxHeight: '82%',
  },
  sheetHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#D1D5DB',
    alignSelf: 'center',
    marginBottom: 12,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sheetTitle: { fontSize: 17, fontWeight: '800', color: '#191F28' },
  closeBtn: { paddingVertical: 4, paddingHorizontal: 8 },
  closeBtnText: { fontSize: 14, fontWeight: '700', color: '#6B7684' },
  sheetScroll: { flexGrow: 0 },

  segRow: {
    flexDirection: 'row',
    backgroundColor: '#F2F4F6',
    borderRadius: 12,
    padding: 3,
    marginBottom: 14,
  },
  segBtn: { flex: 1, paddingVertical: 8, borderRadius: 9, alignItems: 'center' },
  segBtnActive: { backgroundColor: '#FFFFFF' },
  segText: { fontSize: 12, fontWeight: '700', color: '#6B7684' },
  segTextActive: { color: '#191F28' },

  inputRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  inputCell: { flex: 1 },
  inputLabel: { fontSize: 11, fontWeight: '700', color: '#6B7684', marginBottom: 4 },
  numInput: {
    borderWidth: 1,
    borderColor: '#E5E8EB',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 9,
    fontSize: 14,
    fontWeight: '700',
    color: '#191F28',
    backgroundColor: '#F9FAFB',
  },
  resultCard: {
    backgroundColor: '#F9FAFB',
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#EEF0F4',
  },
  resultLabel: { fontSize: 12, fontWeight: '700', color: '#6B7684' },
  bigMetric: { fontSize: 22, fontWeight: '800', color: '#191F28', marginTop: 4 },
  metricSub: { fontSize: 12, color: '#4E5968', marginTop: 4, lineHeight: 17 },
  levelBadge: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 },
  levelBadgeText: { fontSize: 11, fontWeight: '800' },

  termCard: {
    backgroundColor: '#F9FAFB',
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#EEF0F4',
  },
  termTitle: { fontSize: 13, fontWeight: '800', color: '#191F28', marginBottom: 4 },
  termBody: { fontSize: 12, color: '#4E5968', lineHeight: 18 },

  checkRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F2F4F6',
  },
  checkBox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  checkBoxChecked: { backgroundColor: '#F0663F', borderColor: '#F0663F' },
  checkMark: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  checkTitle: { fontSize: 14, fontWeight: '700', color: '#191F28' },
  checkDone: { color: '#9CA3AF', textDecorationLine: 'line-through' },
  checkDetail: { fontSize: 12, color: '#6B7684', marginTop: 2 },

  toastBar: {
    position: 'absolute',
    left: 20,
    right: 20,
    bottom: 20,
    backgroundColor: '#191F28',
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 14,
    alignItems: 'center',
  },
  toastText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
});

export default HomeScreen;
