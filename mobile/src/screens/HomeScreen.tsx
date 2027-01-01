/**
 * Home Main Screen v2.0 — 임차인·공인중개사 공용 '10초 현장 툴킷' 메인
 *
 * - 비로그인·로그인 모두 동일한 통합 메인(홈)에서 시작한다.
 * - 홈 최상단 등기부 10초 조회바 + 앱 내부 4-in-1 즉시 계산기(보증금·HUG 126%·재계약 5%·법정 복비)
 * - 가로 스와이프 후보 집 비교함(AsyncStorage 실제 연동)
 * - 지갑형 최소공개 신뢰카드(Trust Card · 특허 출원 중) 실물 쇼케이스 + 즉시 회수 체험
 * - Safari 이탈 없는 앱 내부 바텀시트(필수 특약 3줄 · 계약 당일 체크 · 퇴실 원상복구)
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
  Linking,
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
  MOBILE_FREE_TOOLS,
  LEASE_EXPIRY_STORAGE_KEY,
  computeLeaseExpiryStatus,
} from '../lib/lease-tools';
import { calculateDepositRisk, manwon, RiskLevel } from '../lib/depositRisk';
import { calculateHugEligibility } from '../lib/hugCheck';
import { parseRegistryText } from '../lib/registryParser';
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
import { DashboardStats } from '../types';

type HomeScreenNavigationProp = CompositeNavigationProp<
  BottomTabNavigationProp<MainTabParamList, 'Home'>,
  NativeStackNavigationProp<RootStackParamList>
>;

interface Props {
  navigation: HomeScreenNavigationProp;
}

type HomeVariant = 'guest' | 'tenant' | 'landlord' | 'other';
type CalcTab = 'deposit' | 'hug' | 'renewal' | 'fee';
type SheetType = null | 'terms' | 'checklist' | 'moveout' | 'registry' | 'trustPreview';

export function homeVariantFor(userType: string | null | undefined): HomeVariant {
  if (!userType) return 'guest';
  if (userType === 'tenant') return 'tenant';
  if (userType === 'landlord') return 'landlord';
  return 'other';
}

const RISK_META: Record<RiskLevel, { label: string; bg: string; fg: string; bar: string }> = {
  safe: { label: '여유 있음', bg: '#E3EFE9', fg: '#2F6F52', bar: '#3F7A5E' },
  caution: { label: '주의 구간', bg: '#FFF5E0', fg: '#B7791F', bar: '#E8A33D' },
  danger: { label: '위험 구간', bg: '#FEE2E2', fg: '#C0392B', bar: '#DC2626' },
  critical: { label: '매우 위험', bg: '#FEE2E2', fg: '#991B1B', bar: '#B91C1C' },
};

const STARTER_EXAMPLES: readonly {
  id: string;
  label: string;
  depositManwon: number;
  ratioPct: number;
  level: RiskLevel;
  hugText: string;
  isExample: true;
}[] = [
  {
    id: 'ex-1',
    label: '야탑역 오피스텔 (예시)',
    depositManwon: 18000,
    ratioPct: 63,
    level: 'safe',
    hugText: 'HUG 가능',
    isExample: true,
  },
  {
    id: 'ex-2',
    label: '정자역 원룸 (예시)',
    depositManwon: 15000,
    ratioPct: 77,
    level: 'caution',
    hugText: '조건 확인',
    isExample: true,
  },
];

const SAMPLE_REGISTRY = '【을구】 1번 근저당권설정 채권최고액 금 120,000,000원 근저당권자 ○○은행';

function shareMessage(message: string, onDone: (text: string) => void) {
  const shareApi = (RN as unknown as Record<string, { share?: (o: { message: string }) => Promise<unknown> } | undefined>)['Share'];
  if (typeof shareApi?.share === 'function') {
    Promise.resolve(shareApi.share({ message })).catch(() => undefined);
  }
  onDone('공유 시트를 열었습니다.');
}

const HomeScreen: React.FC<Props> = ({ navigation }) => {
  const { user } = useAuth();
  const variant = homeVariantFor(user?.userType);
  const isGuest = variant === 'guest';
  const isTenant = variant === 'tenant';
  const isBroker = user?.userType === 'broker';

  const [refreshing, setRefreshing] = useState(false);
  const [trustScore, setTrustScore] = useState(0);
  const [profileComplete, setProfileComplete] = useState(false);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(variant === 'tenant' || variant === 'landlord');
  const hasLoadedRef = useRef(false);

  // 4-in-1 Live Calculator state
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

  // Horizontal saved candidates (shared with DepositCheckScreen via AsyncStorage)
  const [candidates, setCandidates] = useState<SavedDepositCandidate[]>([]);

  // Trust Card interactive revoke preview
  const [cardRevoked, setCardRevoked] = useState(false);

  // In-app bottom sheet & checklist & registry quick paste
  const [activeSheet, setActiveSheet] = useState<SheetType>(null);
  const [registryInput, setRegistryInput] = useState(SAMPLE_REGISTRY);
  const [checkedMap, setCheckedMap] = useState<Record<string, boolean>>({ c1: true });
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [showAllWebTools, setShowAllWebTools] = useState(false);

  // Lease expiry D-Day
  const [savedExpiry, setSavedExpiry] = useState<string | null>(null);
  const [expiryInput, setExpiryInput] = useState('');
  const [editingExpiry, setEditingExpiry] = useState(false);
  const [expiryError, setExpiryError] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 2200);
  }, []);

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

    AsyncStorage.getItem(DEPOSIT_CANDIDATES_KEY)
      .then((raw) => {
        if (!mounted) return;
        setCandidates(parseSavedCandidates(raw));
      })
      .catch(() => {});

    return () => {
      mounted = false;
    };
  }, []);

  const loadData = useCallback(async () => {
    if (variant === 'tenant' || variant === 'landlord') {
      if (!hasLoadedRef.current) {
        setLoading(true);
      }
      try {
        if (variant === 'tenant') {
          const profile = await api.fetchTenantProfile();
          setTrustScore(profile?.trustScore ?? 0);
          setProfileComplete(profile?.isComplete ?? false);
        } else {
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
    } else {
      hasLoadedRef.current = true;
      setLoading(false);
      setLoadError(null);
    }

    // Refresh locally saved candidate strip when returning from DepositCheck
    AsyncStorage.getItem(DEPOSIT_CANDIDATES_KEY)
      .then((raw) => setCandidates(parseSavedCandidates(raw)))
      .catch(() => {});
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

  // Live calculator memos
  const depositResult = useMemo(
    () =>
      calculateDepositRisk({
        marketPriceManwon: Number(marketPrice || 0),
        depositManwon: Number(depositAmt || 0),
        mortgageMaxManwon: Number(mortgageAmt || 0),
        priorDepositsManwon: 0,
      }),
    [marketPrice, depositAmt, mortgageAmt]
  );

  const hugResult = useMemo(
    () =>
      calculateHugEligibility({
        basis: 'official_price',
        basePriceManwon: Number(hugOfficial || 0),
        depositManwon: Number(hugDeposit || 0),
        seniorDebtManwon: Number(hugDebt || 0),
        region: 'metro',
      }),
    [hugOfficial, hugDeposit, hugDebt]
  );

  const renewalResult = useMemo(
    () => calculateRenewal5Pct(Number(renewDeposit || 0), Number(renewRent || 0)),
    [renewDeposit, renewRent]
  );

  const feeResult = useMemo(
    () => calculateBrokerFee(Number(feeDeposit || 0), Number(feeRent || 0)),
    [feeDeposit, feeRent]
  );

  const handleSaveCandidate = useCallback(async () => {
    const price = Number(marketPrice || 0);
    const dep = Number(depositAmt || 0);
    const debt = Number(mortgageAmt || 0);
    if (price <= 0 || dep <= 0) {
      showToast('시세와 보증금을 먼저 입력해 주세요.');
      return;
    }
    const next = addDepositCandidate(candidates, {
      label: isBroker ? `상담 매물 #${candidates.length + 1}` : `점검한 집 #${candidates.length + 1}`,
      marketPriceManwon: price,
      depositManwon: dep,
      mortgageMaxManwon: debt,
      priorDepositsManwon: 0,
      level: depositResult.level,
      burdenRatio: depositResult.burdenRatio,
      auctionCushionManwon: depositResult.auctionCushionManwon,
    });
    setCandidates(next);
    try {
      await AsyncStorage.setItem(DEPOSIT_CANDIDATES_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage persistence errors
    }
    showToast('비교함에 후보 집이 저장되었습니다.');
  }, [marketPrice, depositAmt, mortgageAmt, candidates, isBroker, depositResult, showToast]);

  const handleApplyRegistryText = useCallback(() => {
    const parsed = parseRegistryText(registryInput);
    if (parsed.mortgageMaxManwon > 0) {
      setMortgageAmt(String(parsed.mortgageMaxManwon));
      setCalcTab('deposit');
      setActiveSheet(null);
      const flagSuffix = parsed.flags.length > 0 ? ` · 위험신호 ${parsed.flags.length}건` : '';
      showToast(`근저당 ${manwon(parsed.mortgageMaxManwon)} 자동 반영 완료!${flagSuffix}`);
    } else {
      setActiveSheet(null);
      navigation.navigate('DepositCheck');
    }
  }, [registryInput, navigation, showToast]);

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
      // Ignore storage failures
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
      // Ignore storage failures
    }
  }, []);

  const openExternalTool = useCallback((url: string) => {
    Promise.resolve(Linking.openURL(url)).catch(() => {});
  }, []);

  const roleLabel = isGuest
    ? '체험 모드'
    : user?.userType
      ? (ROLE_LABELS[user.userType] ?? '회원')
      : '회원';
  const leaseStatus = savedExpiry ? computeLeaseExpiryStatus(savedExpiry) : null;
  const depositRatioPct = Number.isFinite(depositResult.burdenRatio)
    ? Math.round(depositResult.burdenRatio * 100)
    : 0;
  const riskMeta = RISK_META[depositResult.level];

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#F0663F" />
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {/* 1. Compact Header + Quick Registry Search Trigger */}
        <View style={styles.topSection}>
          <View style={styles.topBar}>
            <View style={styles.brandGroup}>
              <View style={styles.brandMark}>
                <Text style={styles.brandMarkText}>입</Text>
              </View>
              <Text style={styles.brandName}>입주해</Text>
              <View style={[styles.rolePill, isBroker && styles.rolePillBroker]}>
                <Text style={[styles.rolePillText, isBroker && styles.rolePillBrokerText]}>
                  {roleLabel}
                </Text>
              </View>
            </View>

            <View style={styles.topActions}>
              <TouchableOpacity
                style={styles.iconCircleBtn}
                onPress={() => setActiveSheet('checklist')}
                accessibilityRole="button"
                accessibilityLabel="계약 당일 체크"
              >
                <AppGlyph name="checklist" color="#333D4B" size={18} />
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.iconCircleBtn}
                onPress={() =>
                  isGuest
                    ? navigation.navigate('Auth' as any)
                    : navigation.navigate('Profile' as any)
                }
                accessibilityRole="button"
                accessibilityLabel={isGuest ? '로그인' : '내 정보'}
              >
                <AppGlyph name={isGuest ? 'key' : 'user'} color="#333D4B" size={18} />
              </TouchableOpacity>
            </View>
          </View>

          <Text style={styles.greetingSub}>
            {isGuest
              ? '가입 없이 10초 보증금 점검 · 전월세 안전 툴킷'
              : isTenant
                ? `${user?.name || '회원'}님, 계약 전 보증금부터 안전하게 확인하세요`
                : variant === 'landlord'
                  ? '매물과 세입자 확인을 간편하게 관리하세요'
                  : '커뮤니티와 프로필을 이용해 보세요'}
          </Text>

          {/* Quick Registry Inspect Pill Bar */}
          <TouchableOpacity
            style={styles.searchPill}
            onPress={() => setActiveSheet('registry')}
            accessibilityRole="button"
          >
            <AppGlyph name="search" color="#F0663F" size={17} />
            <Text style={styles.searchPillText} numberOfLines={1}>
              {isBroker
                ? '손님 상담 매물 등기부 붙여넣기 · 10초 검증'
                : '등기부 텍스트 붙여넣고 10초 안전 조회'}
            </Text>
            <View style={styles.freeTag}>
              <Text style={styles.freeTagText}>무료</Text>
            </View>
          </TouchableOpacity>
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

        {/* 2. Core Interactive 4-in-1 Live Calculator Card */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <View style={styles.flexOne}>
              <Text style={styles.cardEyebrow}>
                {isBroker ? '공인중개사 상담 보드 · 10초 계산' : '10초 현장 툴킷 · 앱 내부 즉시 계산'}
              </Text>
              <Text style={styles.cardTitle}>
                {isBroker ? '보증금 · HUG · 복비 바로 보여주기' : '계약 전 숫자 바로 확인하기'}
              </Text>
            </View>
            <View style={styles.localPill}>
              <Text style={styles.localPillText}>기기 로컬</Text>
            </View>
          </View>

          {/* 4-in-1 Segmented Control */}
          <View style={styles.segmentRow}>
            {(
              [
                { id: 'deposit', label: '보증금' },
                { id: 'hug', label: 'HUG 126%' },
                { id: 'renewal', label: '재계약 5%' },
                { id: 'fee', label: '법정 복비' },
              ] as const
            ).map((tab) => {
              const active = calcTab === tab.id;
              return (
                <TouchableOpacity
                  key={tab.id}
                  style={[styles.segmentBtn, active && styles.segmentBtnActive]}
                  onPress={() => setCalcTab(tab.id)}
                >
                  <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                    {tab.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Tab 1: Deposit Risk */}
          {calcTab === 'deposit' && (
            <View style={styles.calcBody}>
              <View style={styles.inputGrid3}>
                <NumericTile label="매매시세(만)" value={marketPrice} onChange={setMarketPrice} />
                <NumericTile label="보증금(만)" value={depositAmt} onChange={setDepositAmt} />
                <NumericTile label="근저당(만)" value={mortgageAmt} onChange={setMortgageAmt} />
              </View>
              <View style={styles.resultBox}>
                <View style={styles.resultHeader}>
                  <Text style={styles.resultLabel}>선순위 + 보증금 비율</Text>
                  <View style={[styles.pillBadge, { backgroundColor: riskMeta.bg }]}>
                    <Text style={[styles.pillBadgeText, { color: riskMeta.fg }]}>{riskMeta.label}</Text>
                  </View>
                </View>
                <View style={styles.resultNumbers}>
                  <Text style={styles.bigMetric}>{depositRatioPct}%</Text>
                  <Text style={styles.metricSub}>
                    여유분 {manwon(Math.max(0, depositResult.cushionManwon))}
                  </Text>
                </View>
                <View style={styles.barTrack}>
                  <View
                    style={[
                      styles.barFill,
                      { width: `${Math.min(depositRatioPct, 100)}%`, backgroundColor: riskMeta.bar },
                    ]}
                  />
                </View>
              </View>
              <View style={styles.dualBtnRow}>
                <TouchableOpacity
                  style={[styles.primaryBtn, styles.flexOne]}
                  onPress={() =>
                    shareMessage(
                      `[입주해 보증금 10초 점검]\n• 시세 ${manwon(Number(marketPrice || 0))} / 보증금 ${manwon(Number(depositAmt || 0))} / 근저당 ${manwon(Number(mortgageAmt || 0))}\n• 선순위+보증금 비율 ${depositRatioPct}% (${riskMeta.label})\n• 상세 점검: https://www.ipjuhae.com/check`,
                      showToast
                    )
                  }
                >
                  <Text style={styles.primaryBtnText}>카톡 안내 공유</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.secondaryBtn, styles.flexOne]}
                  onPress={() => setActiveSheet('terms')}
                >
                  <Text style={styles.secondaryBtnText}>필수 특약 보기</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {/* Tab 2: HUG 126% */}
          {calcTab === 'hug' && (
            <View style={styles.calcBody}>
              <View style={styles.inputGrid3}>
                <NumericTile label="공시가격(만)" value={hugOfficial} onChange={setHugOfficial} />
                <NumericTile label="전세금(만)" value={hugDeposit} onChange={setHugDeposit} />
                <NumericTile label="선순위(만)" value={hugDebt} onChange={setHugDebt} />
              </View>
              <View style={styles.resultBox}>
                <View style={styles.resultHeader}>
                  <Text style={styles.resultLabel}>HUG 126% 가입 가능 한도</Text>
                  <View
                    style={[
                      styles.pillBadge,
                      {
                        backgroundColor:
                          hugResult.verdict === 'likely'
                            ? '#E3EFE9'
                            : hugResult.verdict === 'caution'
                              ? '#FFF5E0'
                              : '#FEE2E2',
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.pillBadgeText,
                        {
                          color:
                            hugResult.verdict === 'likely'
                              ? '#2F6F52'
                              : hugResult.verdict === 'caution'
                                ? '#B7791F'
                                : '#C0392B',
                        },
                      ]}
                    >
                      {hugResult.verdict === 'likely'
                        ? '한도 안쪽'
                        : hugResult.verdict === 'caution'
                          ? '조건 확인'
                          : '한도 초과'}
                    </Text>
                  </View>
                </View>
                <Text style={styles.bigMetric}>최대 {manwon(hugResult.maxEligibleDepositManwon)}</Text>
                <Text style={styles.metricSub}>{hugResult.headline}</Text>
              </View>
              <TouchableOpacity
                style={styles.primaryBtn}
                onPress={() =>
                  shareMessage(
                    `[입주해 HUG 126% 판정]\n• 공시가격 ${manwon(Number(hugOfficial || 0))} / 전세금 ${manwon(Number(hugDeposit || 0))}\n• HUG 가입 가능 최대 보증금: ${manwon(hugResult.maxEligibleDepositManwon)}\n• ${hugResult.headline}`,
                    showToast
                  )
                }
              >
                <Text style={styles.primaryBtnText}>HUG 판정 카톡 공유</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Tab 3: Renewal 5% */}
          {calcTab === 'renewal' && (
            <View style={styles.calcBody}>
              <View style={styles.inputGrid2}>
                <NumericTile label="현재 보증금(만)" value={renewDeposit} onChange={setRenewDeposit} />
                <NumericTile label="현재 월세(만)" value={renewRent} onChange={setRenewRent} />
              </View>
              <View style={styles.resultBox}>
                <Text style={styles.resultLabel}>계약갱신요구권 5% 법정 상한</Text>
                <Text style={styles.bigMetric}>
                  {manwon(renewalResult.maxDepositManwon)}
                  {renewalResult.currentRentManwon > 0 ? ` / 월 ${renewalResult.maxRentManwon}만` : ''}
                </Text>
                <Text style={styles.metricSub}>
                  만기 6개월~2개월 전 문자·카톡 통보 필수
                </Text>
              </View>
              <TouchableOpacity
                style={styles.primaryBtn}
                onPress={() => shareMessage(renewalResult.shareText, showToast)}
              >
                <Text style={styles.primaryBtnText}>갱신 요청 카톡 초안 공유</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Tab 4: Broker Fee */}
          {calcTab === 'fee' && (
            <View style={styles.calcBody}>
              <View style={styles.inputGrid2}>
                <NumericTile label="보증금(만)" value={feeDeposit} onChange={setFeeDeposit} />
                <NumericTile label="월세(만)" value={feeRent} onChange={setFeeRent} />
              </View>
              <View style={styles.resultBox}>
                <View style={styles.resultHeader}>
                  <Text style={styles.resultLabel}>법정 중개보수 상한 (VAT 별도)</Text>
                  <View style={[styles.pillBadge, { backgroundColor: '#F3EEFF' }]}>
                    <Text style={[styles.pillBadgeText, { color: '#6B46C1' }]}>
                      {feeResult.appliedRuleLabel}
                    </Text>
                  </View>
                </View>
                <Text style={styles.bigMetric}>최대 {feeResult.maxFeeManwon.toLocaleString()}만 원</Text>
                <Text style={styles.metricSub}>
                  환산보증금 {manwon(feeResult.convertedBaseManwon)} · 상한요율 {feeResult.ratePct}%
                </Text>
              </View>
              <TouchableOpacity
                style={styles.primaryBtn}
                onPress={() => shareMessage(feeResult.shareText, showToast)}
              >
                <Text style={styles.primaryBtnText}>법정 복비 안내 공유</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* 3. Horizontal Swipe: Saved Candidate Comparison Strip */}
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeader}>
            <View style={styles.flexOne}>
              <Text style={styles.sectionTitle}>
                {isBroker ? '최근 손님 상담 비교함' : '비교 중인 후보 집'}
              </Text>
              <Text style={styles.sectionSub}>좌우로 넘겨 안전도를 한눈에 비교하세요</Text>
            </View>
            <TouchableOpacity onPress={handleSaveCandidate}>
              <Text style={styles.orangeAction}>+ 지금 계산 저장</Text>
            </TouchableOpacity>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.horizontalList}
          >
            {(candidates.length > 0
              ? candidates.map((c) => ({
                  id: c.id,
                  label: c.label,
                  depositManwon: c.depositManwon,
                  ratioPct: Number.isFinite(c.burdenRatio) ? Math.round(c.burdenRatio * 100) : 0,
                  level: c.level,
                  hugText: c.burdenRatio <= 0.75 ? 'HUG 가능' : '조건 확인',
                }))
              : STARTER_EXAMPLES
            ).map((item) => {
              const meta = RISK_META[item.level];
              return (
                <TouchableOpacity
                  key={item.id}
                  style={styles.compareCard}
                  onPress={() => navigation.navigate('DepositCheck')}
                >
                  <View style={styles.compareTop}>
                    <View style={[styles.pillBadge, { backgroundColor: meta.bg }]}>
                      <Text style={[styles.pillBadgeText, { color: meta.fg }]}>{meta.label}</Text>
                    </View>
                    <Text style={styles.compareHug}>{item.hugText}</Text>
                  </View>
                  <Text style={styles.compareName} numberOfLines={1}>
                    {item.label}
                  </Text>
                  <Text style={styles.compareDep}>보증금 {manwon(item.depositManwon)}</Text>
                  <View style={styles.compareGaugeRow}>
                    <Text style={styles.compareGaugeLabel}>위험 비율</Text>
                    <Text style={styles.compareGaugeVal}>{item.ratioPct}%</Text>
                  </View>
                  <View style={styles.barTrackSmall}>
                    <View
                      style={[
                        styles.barFillSmall,
                        { width: `${Math.min(item.ratioPct, 100)}%`, backgroundColor: meta.bar },
                      ]}
                    />
                  </View>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        {/* 4. Wallet-Style Trust Card Showcase (Patent Core Visual) */}
        <View style={styles.trustWalletCard}>
          <View style={styles.trustWalletTop}>
            <View style={styles.trustStatusRow}>
              <View
                style={[
                  styles.statusDot,
                  { backgroundColor: cardRevoked ? '#F87171' : '#4ADE80' },
                ]}
              />
              <Text
                style={[
                  styles.trustStatusText,
                  cardRevoked && { color: '#FCA5A5' },
                ]}
              >
                {cardRevoked
                  ? '최소공개 신뢰카드 · 즉시 회수됨 (열람 차단)'
                  : '최소공개 신뢰카드 · 활성'}
              </Text>
            </View>
            <View style={styles.patentPill}>
              <Text style={styles.patentPillText}>특허 출원 중</Text>
            </View>
          </View>

          <Text style={styles.trustWalletTitle}>
            {isBroker
              ? '임차인·임대인 확인, Trust Card 1장으로'
              : '원본 서류 없이, 확인 사실만 전달'}
          </Text>
          <Text style={styles.trustWalletMeta}>
            유효 72시간 · 허용 열람 3회 · 열람 감사로그 기록 (제10-2026-0126389호)
          </Text>

          <View style={styles.claimChipRow}>
            {['✓ 본인확인', '✓ 재직·소득 기준 충족', '✓ 선순위 안전 확인'].map((claim) => (
              <View key={claim} style={styles.claimChip}>
                <Text style={styles.claimChipText}>{claim}</Text>
              </View>
            ))}
          </View>

          <View style={styles.dualBtnRow}>
            <TouchableOpacity
              style={[styles.heroPrimaryBtn, styles.flexOne]}
              onPress={() =>
                isGuest ? setActiveSheet('trustPreview') : navigation.navigate('TrustCenter')
              }
            >
              <Text style={styles.heroPrimaryBtnText}>
                {isGuest ? '상대방 화면 미리보기' : '신뢰센터 열기'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.heroSecondaryBtn, styles.flexOne]}
              onPress={() => {
                setCardRevoked((prev) => {
                  const next = !prev;
                  showToast(
                    next
                      ? '공유 링크 접근이 즉시 차단되었습니다!'
                      : '신뢰카드가 다시 활성 상태로 전환되었습니다.'
                  );
                  return next;
                });
              }}
            >
              <Text style={styles.heroSecondaryBtnText}>
                {cardRevoked ? '다시 활성화' : '즉시 회수 체험'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* 5. Horizontal Swipe: In-App Practical Action Sheets (Zero Safari!) */}
        <View style={styles.sectionBlock}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>현장 1탭 실전 시트</Text>
            <Text style={styles.sectionRightNote}>앱 안에서 바로 열림</Text>
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.horizontalList}
          >
            <TouchableOpacity
              style={styles.sheetCard}
              onPress={() => setActiveSheet('terms')}
            >
              <IconBadge name="doc" tint="#FFF0EB" color="#E04F26" size={38} />
              <Text style={styles.sheetCardTitle}>필수 특약 3줄</Text>
              <Text style={styles.sheetCardSub}>계약서 원클릭 공유</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.sheetCard}
              onPress={() => setActiveSheet('checklist')}
            >
              <IconBadge name="checklist" tint="#EEF6F1" color="#2F6F52" size={38} />
              <Text style={styles.sheetCardTitle}>계약 당일 체크</Text>
              <Text style={styles.sheetCardSub}>잔금·전입 타임라인</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.sheetCard}
              onPress={() => setActiveSheet('moveout')}
            >
              <IconBadge name="wrench" tint="#EEF3FF" color="#2F66D0" size={38} />
              <Text style={styles.sheetCardTitle}>퇴실 원상복구</Text>
              <Text style={styles.sheetCardSub}>벽지·청소비 기준</Text>
            </TouchableOpacity>
          </ScrollView>
        </View>

        {/* 6. Slim Toss-style Lease Expiry D-Day Card */}
        <View style={styles.card}>
          {leaseStatus && !editingExpiry ? (
            <>
              <View style={styles.cardHeaderRow}>
                <View style={styles.titleWithIcon}>
                  <IconBadge name="calendar" tint="#FFF5E0" color="#B7791F" size={34} />
                  <Text style={styles.cardTitle}>내 전월세 만기일</Text>
                </View>
                <View
                  style={[
                    styles.pillBadge,
                    {
                      backgroundColor:
                        leaseStatus.phase === 'open_now' ? '#FFF0EB' : '#F2F4F6',
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.pillBadgeText,
                      { color: leaseStatus.phase === 'open_now' ? '#D94A22' : '#333D4B' },
                    ]}
                  >
                    {leaseStatus.badge}
                  </Text>
                </View>
              </View>
              <Text style={styles.leaseHeadline}>{leaseStatus.headline}</Text>
              <Text style={styles.leaseDetail}>{leaseStatus.detail}</Text>
              <View style={styles.inlineActions}>
                <TouchableOpacity
                  style={styles.primaryPillBtn}
                  onPress={() => setCalcTab('renewal')}
                >
                  <Text style={styles.primaryPillBtnText}>재계약 5% 계산</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.ghostPillBtn}
                  onPress={() => setEditingExpiry(true)}
                >
                  <Text style={styles.ghostPillBtnText}>변경</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.ghostPillBtn} onPress={handleClearExpiry}>
                  <Text style={styles.ghostPillBtnText}>삭제</Text>
                </TouchableOpacity>
              </View>
              {savedExpiry && <LeaseReminderToggle expiryIso={savedExpiry} />}
            </>
          ) : editingExpiry ? (
            <>
              <View style={styles.cardHeaderRow}>
                <Text style={styles.cardTitle}>내 전월세 만기일</Text>
                <TouchableOpacity
                  onPress={() => {
                    setEditingExpiry(false);
                    setExpiryError(null);
                  }}
                >
                  <Text style={styles.cancelLink}>닫기</Text>
                </TouchableOpacity>
              </View>
              <Text style={styles.mutedCopy}>
                만기일을 저장하면 6개월~2개월 전 갱신 통보 기한을 기기에서 바로 계산합니다.
              </Text>
              <View style={styles.expiryInputRow}>
                <TextInput
                  style={styles.expiryInput}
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
          ) : (
            <TouchableOpacity
              style={styles.slimBannerRow}
              onPress={() => setEditingExpiry(true)}
              accessibilityRole="button"
            >
              <IconBadge name="calendar" tint="#FFF5E0" color="#B7791F" size={40} />
              <View style={styles.flexOne}>
                <Text style={styles.slimBannerTitle}>내 전월세 만기일 등록</Text>
                <Text style={styles.slimBannerSub}>6~2개월 전 갱신 통보 기간 자동 알림</Text>
              </View>
              <View style={styles.slimBannerCta}>
                <Text style={styles.slimBannerCtaText}>등록</Text>
              </View>
            </TouchableOpacity>
          )}
        </View>

        {/* 7. Role Action Hub */}
        {isTenant && (
          <View style={styles.card}>
            <TouchableOpacity
              style={styles.trustRow}
              onPress={() => navigation.navigate('Profile' as any)}
            >
              <View style={styles.flexOne}>
                <Text style={styles.cardTitle}>신뢰 점수</Text>
                <Text style={styles.mutedCopy}>
                  {profileComplete ? '프로필이 완성되었습니다' : '프로필을 완성하면 점수가 올라갑니다'}
                </Text>
              </View>
              <View style={styles.trustScorePill}>
                <Text style={styles.trustScore}>{trustScore}점</Text>
              </View>
            </TouchableOpacity>
            <View style={styles.barTrackSmall}>
              <View
                style={[
                  styles.barFillSmall,
                  { width: `${Math.min(trustScore, 100)}%`, backgroundColor: '#F0663F' },
                ]}
              />
            </View>
            <View style={styles.divider} />
            <MenuRow
              glyph="card"
              tint="#FFF0EB"
              color="#E04F26"
              title="신뢰센터 · Trust Card"
              subtitle="최소공개 확인 카드 발급 · 즉시 회수"
              onPress={() => navigation.navigate('TrustCenter')}
            />
            <MenuRow
              glyph="chat"
              tint="#EEF3FF"
              color="#2F66D0"
              title="계약 전 대화"
              subtitle="보낸 요청 · 받은 일정 확인"
              onPress={() => navigation.navigate('ContractTalk')}
            />
            <MenuRow
              glyph="search"
              tint="#EEF6F1"
              color="#2F6F52"
              title="매물 검색"
              subtitle="등록된 전월세 매물 둘러보기"
              onPress={() => navigation.navigate('Listings')}
            />
            <MenuRow
              glyph="checklist"
              tint="#FFF5E0"
              color="#B7791F"
              title="인증 관리"
              subtitle="재직 · 소득 확인 서류 관리"
              onPress={() => navigation.navigate('Verification')}
              isLast
            />
          </View>
        )}

        {variant === 'landlord' && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>임대인 대시보드</Text>
            {stats && (
              <View style={styles.landlordStatsRow}>
                <StatCell label="매물" value={stats.propertyCount} />
                <StatCell label="조회수" value={stats.totalViews} />
                <StatCell label="관심" value={stats.totalFavorites} />
                <StatCell label="메시지" value={stats.unreadMessages} />
              </View>
            )}
            <View style={styles.divider} />
            <MenuRow
              glyph="building"
              tint="#FFF0EB"
              color="#E04F26"
              title="매물 관리"
              subtitle="등록한 매물 상태 변경 · 관리"
              onPress={() => navigation.navigate('Properties')}
            />
            <MenuRow
              glyph="search"
              tint="#EEF6F1"
              color="#2F6F52"
              title="세입자 탐색"
              subtitle="검증된 임차인 프로필 확인"
              onPress={() => navigation.navigate('TenantBrowse')}
            />
            <MenuRow
              glyph="chat"
              tint="#EEF3FF"
              color="#2F66D0"
              title="메시지"
              subtitle="계약 전 문의 대화 확인"
              onPress={() => navigation.navigate('Messages')}
            />
            <MenuRow
              glyph="card"
              tint="#FFF5E0"
              color="#B7791F"
              title="신뢰센터 · Trust Card"
              subtitle="거래 전 최소공개 확인 관리"
              onPress={() => navigation.navigate('TrustCenter')}
              isLast
            />
          </View>
        )}

        {variant === 'other' && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>
              {isBroker ? '중개 현장 바로가기' : '빠른 메뉴'}
            </Text>
            <Text style={styles.mutedCopy}>
              {isBroker
                ? '매물·고객 파일럿 관리는 웹(ipjuhae.com/broker)과 함께 연동해 사용할 수 있습니다.'
                : `${roleLabel} 계정의 커뮤니티·메시지·프로필을 바로 이용할 수 있습니다.`}
            </Text>
            <View style={styles.divider} />
            <MenuRow
              glyph="card"
              tint="#FFF0EB"
              color="#E04F26"
              title="신뢰센터 · Trust Card"
              subtitle="최소공개 신뢰카드 · 열람 로그 확인"
              onPress={() => navigation.navigate('TrustCenter')}
            />
            <MenuRow
              glyph="chat"
              tint="#EEF3FF"
              color="#2F66D0"
              title="메시지"
              subtitle="진행 중인 상담 대화 확인"
              onPress={() => navigation.navigate('Messages')}
            />
            <MenuRow
              glyph="doc"
              tint="#EEF6F1"
              color="#2F6F52"
              title="커뮤니티"
              subtitle="계약 전 질문 · 가이드 보기"
              onPress={() => navigation.navigate('Community' as any)}
            />
            <MenuRow
              glyph="user"
              tint="#F3EEFF"
              color="#6B46C1"
              title="프로필"
              subtitle="계정 · 알림 · 설정 관리"
              onPress={() => navigation.navigate('Profile' as any)}
              isLast
            />
          </View>
        )}

        {isGuest && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>더 많은 웹 도구 & 신뢰카드</Text>
            <Text style={styles.mutedCopy}>
              무료 가입하면 Trust Card 발급·열람 감사로그·메시지까지 모두 이용할 수 있습니다.
            </Text>
            <View style={styles.guestCtaRow}>
              <TouchableOpacity
                style={[styles.primaryBtn, styles.flexOne]}
                onPress={() => navigation.navigate('Auth' as any)}
              >
                <Text style={styles.primaryBtnText}>무료 로그인 · 가입</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.secondaryBtn}
                onPress={() => setShowAllWebTools((v) => !v)}
              >
                <Text style={styles.secondaryBtnText}>
                  {showAllWebTools ? '웹 도구 접기' : '웹 도구 8종'}
                </Text>
              </TouchableOpacity>
            </View>
            {showAllWebTools && (
              <View style={styles.webToolsList}>
                {MOBILE_FREE_TOOLS.map((t) => (
                  <TouchableOpacity
                    key={t.id}
                    style={styles.webToolChip}
                    onPress={() => openExternalTool(t.url)}
                  >
                    <Text style={styles.webToolChipText}>{t.title} ↗</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </View>
        )}

        <View style={styles.bottomPadding} />
      </ScrollView>

      {/* Toast Notification */}
      {toastMsg ? (
        <View style={styles.toastWrap} pointerEvents="none">
          <View style={styles.toastPill}>
            <Text style={styles.toastText}>{toastMsg}</Text>
          </View>
        </View>
      ) : null}

      {/* In-App Bottom Sheet Overlay (Pure RN — Zero Modal / Zero Safari!) */}
      {activeSheet ? (
        <View style={styles.sheetBackdrop}>
          <TouchableOpacity
            style={styles.sheetBackdropTouch}
            activeOpacity={1}
            onPress={() => setActiveSheet(null)}
          />
          <View style={styles.sheetPanel}>
            <View style={styles.sheetHandle} />

            {activeSheet === 'terms' && (
              <ScrollView style={styles.sheetScroll}>
                <View style={styles.sheetHeader}>
                  <Text style={styles.sheetTitle}>전월세 필수 특약 3줄</Text>
                  <TouchableOpacity onPress={() => setActiveSheet(null)}>
                    <Text style={styles.cancelLink}>닫기</Text>
                  </TouchableOpacity>
                </View>
                {ESSENTIAL_SPECIAL_TERMS.map((clause) => (
                  <View key={clause} style={styles.clauseBox}>
                    <Text style={styles.clauseText}>{clause}</Text>
                  </View>
                ))}
                <TouchableOpacity
                  style={[styles.primaryBtn, { marginTop: 12 }]}
                  onPress={() => {
                    shareMessage(ESSENTIAL_SPECIAL_TERMS.join('\n\n'), showToast);
                    setActiveSheet(null);
                  }}
                >
                  <Text style={styles.primaryBtnText}>전체 특약 한 번에 공유</Text>
                </TouchableOpacity>
              </ScrollView>
            )}

            {activeSheet === 'checklist' && (
              <ScrollView style={styles.sheetScroll}>
                <View style={styles.sheetHeader}>
                  <Text style={styles.sheetTitle}>계약 당일 5분 필수 체크</Text>
                  <TouchableOpacity onPress={() => setActiveSheet(null)}>
                    <Text style={styles.cancelLink}>닫기</Text>
                  </TouchableOpacity>
                </View>
                {CONTRACT_DAY_CHECKLIST.map((item) => {
                  const done = !!checkedMap[item.id];
                  return (
                    <TouchableOpacity
                      key={item.id}
                      style={styles.checkRow}
                      onPress={() =>
                        setCheckedMap((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                      }
                    >
                      <View style={[styles.checkBox, done && styles.checkBoxDone]}>
                        <Text style={[styles.checkMark, done && styles.checkMarkDone]}>✓</Text>
                      </View>
                      <Text style={[styles.checkText, done && styles.checkTextDone]}>
                        {item.text}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            )}

            {activeSheet === 'moveout' && (
              <ScrollView style={styles.sheetScroll}>
                <View style={styles.sheetHeader}>
                  <Text style={styles.sheetTitle}>퇴실 원상복구 부담 기준</Text>
                  <TouchableOpacity onPress={() => setActiveSheet(null)}>
                    <Text style={styles.cancelLink}>닫기</Text>
                  </TouchableOpacity>
                </View>
                {MOVEOUT_STANDARDS.map((row) => (
                  <View
                    key={row.item}
                    style={[
                      styles.moveoutRow,
                      { backgroundColor: row.tone === 'safe' ? '#EEF6F1' : '#FFF5E0' },
                    ]}
                  >
                    <Text style={styles.moveoutItem}>{row.item}</Text>
                    <Text
                      style={[
                        styles.moveoutVerdict,
                        { color: row.tone === 'safe' ? '#2F6F52' : '#B7791F' },
                      ]}
                    >
                      {row.verdict}
                    </Text>
                  </View>
                ))}
                <TouchableOpacity
                  style={[styles.primaryBtn, { marginTop: 12 }]}
                  onPress={() => {
                    shareMessage(MOVEOUT_SHARE_TEXT, showToast);
                    setActiveSheet(null);
                  }}
                >
                  <Text style={styles.primaryBtnText}>정중한 퇴실 협의 문자 공유</Text>
                </TouchableOpacity>
              </ScrollView>
            )}

            {activeSheet === 'registry' && (
              <ScrollView style={styles.sheetScroll}>
                <View style={styles.sheetHeader}>
                  <Text style={styles.sheetTitle}>등기부 텍스트 10초 자동 채우기</Text>
                  <TouchableOpacity onPress={() => setActiveSheet(null)}>
                    <Text style={styles.cancelLink}>닫기</Text>
                  </TouchableOpacity>
                </View>
                <Text style={styles.mutedCopy}>
                  등기부등본 갑구·을구 텍스트를 붙여넣으면 근저당 채권최고액을 기기에서 즉시 추출해 계산기에 반영합니다.
                </Text>
                <TextInput
                  style={styles.registryInput}
                  value={registryInput}
                  onChangeText={setRegistryInput}
                  multiline
                  placeholder="등기부등본 을구 텍스트를 붙여넣어 주세요"
                  placeholderTextColor="#8B95A1"
                />
                <View style={[styles.dualBtnRow, { marginTop: 12 }]}>
                  <TouchableOpacity
                    style={[styles.primaryBtn, styles.flexOne]}
                    onPress={handleApplyRegistryText}
                  >
                    <Text style={styles.primaryBtnText}>근저당 자동 추출하기</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.secondaryBtn}
                    onPress={() => {
                      setActiveSheet(null);
                      navigation.navigate('DepositCheck');
                    }}
                  >
                    <Text style={styles.secondaryBtnText}>전체 점검</Text>
                  </TouchableOpacity>
                </View>
              </ScrollView>
            )}

            {activeSheet === 'trustPreview' && (
              <ScrollView style={styles.sheetScroll}>
                <View style={styles.sheetHeader}>
                  <Text style={styles.sheetTitle}>상대방이 보게 되는 검증카드</Text>
                  <TouchableOpacity onPress={() => setActiveSheet(null)}>
                    <Text style={styles.cancelLink}>닫기</Text>
                  </TouchableOpacity>
                </View>
                <View style={styles.previewBox}>
                  <PreviewKv k="원본 서류 노출" v="없음 (최소 사실만 공개)" highlight />
                  <PreviewKv k="재직 · 소득 확인" v="충족 (확인 완료)" />
                  <PreviewKv k="열람 감사로그" v="열람자 · 시각 자동 기록" />
                  <PreviewKv k="즉시 회수" v="거래 중단 시 1탭 차단" />
                </View>
                <TouchableOpacity
                  style={[styles.primaryBtn, { marginTop: 12, backgroundColor: '#16302B' }]}
                  onPress={() => {
                    setActiveSheet(null);
                    navigation.navigate('Auth' as any);
                  }}
                >
                  <Text style={styles.primaryBtnText}>무료 로그인하고 내 카드 발급하기</Text>
                </TouchableOpacity>
              </ScrollView>
            )}
          </View>
        </View>
      ) : null}
    </View>
  );
};

const NumericTile: React.FC<{
  label: string;
  value: string;
  onChange: (v: string) => void;
}> = ({ label, value, onChange }) => (
  <View style={styles.numTile}>
    <Text style={styles.numTileLabel}>{label}</Text>
    <TextInput
      style={styles.numTileInput}
      value={value}
      onChangeText={(t) => onChange(t.replace(/[^0-9]/g, ''))}
      keyboardType="number-pad"
      returnKeyType="done"
      maxLength={7}
      placeholder="0"
      placeholderTextColor="#9AA3AE"
    />
  </View>
);

const StatCell: React.FC<{ label: string; value: number }> = ({ label, value }) => (
  <View style={styles.statCell}>
    <Text style={styles.statNum}>{value}</Text>
    <Text style={styles.statLabel}>{label}</Text>
  </View>
);

const PreviewKv: React.FC<{ k: string; v: string; highlight?: boolean }> = ({
  k,
  v,
  highlight,
}) => (
  <View style={styles.previewRow}>
    <Text style={styles.previewKey}>{k}</Text>
    <Text style={[styles.previewVal, highlight && { color: '#2F6F52' }]}>{v}</Text>
  </View>
);

const MenuRow: React.FC<{
  glyph: GlyphName;
  tint: string;
  color: string;
  title: string;
  subtitle: string;
  onPress: () => void;
  isLast?: boolean;
}> = ({ glyph, tint, color, title, subtitle, onPress, isLast }) => (
  <TouchableOpacity style={[styles.menuRow, !isLast && styles.rowBorder]} onPress={onPress}>
    <IconBadge name={glyph} tint={tint} color={color} size={38} />
    <View style={styles.flexOne}>
      <Text style={styles.menuRowTitle}>{title}</Text>
      <Text style={styles.menuRowSub}>{subtitle}</Text>
    </View>
    <Text style={styles.menuArrow}>›</Text>
  </TouchableOpacity>
);

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F2F4F6' },
  container: { flex: 1, backgroundColor: '#F2F4F6' },
  content: { paddingBottom: 36 },
  flexOne: { flex: 1 },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F2F4F6',
  },

  /* 1. Top Header & Quick Search */
  topSection: {
    paddingHorizontal: 18,
    paddingTop: 56,
    paddingBottom: 14,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandGroup: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  brandMark: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: '#F0663F',
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandMarkText: { fontSize: 14, fontWeight: '900', color: '#FFFFFF' },
  brandName: { fontSize: 19, fontWeight: '800', color: '#191F28', letterSpacing: -0.4 },
  rolePill: {
    backgroundColor: '#FFE8DF',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 9999,
  },
  rolePillBroker: { backgroundColor: '#E3EFE9' },
  rolePillText: { fontSize: 11, fontWeight: '700', color: '#C2451F' },
  rolePillBrokerText: { color: '#16302B' },
  topActions: { flexDirection: 'row', gap: 8 },
  iconCircleBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#191F28',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  greetingSub: {
    fontSize: 13,
    color: '#6B7684',
    marginTop: 8,
    marginBottom: 12,
  },
  searchPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 13,
    shadowColor: '#191F28',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 10,
    elevation: 1,
  },
  searchPillText: { flex: 1, fontSize: 13, fontWeight: '600', color: '#4E5968' },
  freeTag: {
    backgroundColor: '#F2F4F6',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 9999,
  },
  freeTagText: { fontSize: 11, fontWeight: '700', color: '#4E5968' },

  /* Soft Toss Cards */
  card: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: 16,
    marginBottom: 14,
    borderRadius: 22,
    padding: 18,
    shadowColor: '#191F28',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 2,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    gap: 8,
  },
  cardEyebrow: { fontSize: 11, fontWeight: '700', color: '#F0663F', marginBottom: 2 },
  cardTitle: { fontSize: 17, fontWeight: '800', color: '#191F28', letterSpacing: -0.3 },
  localPill: {
    backgroundColor: '#EEF6F1',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 9999,
  },
  localPillText: { fontSize: 11, fontWeight: '700', color: '#2F6F52' },

  /* 4-in-1 Segmented Calculator */
  segmentRow: {
    flexDirection: 'row',
    backgroundColor: '#F2F4F6',
    borderRadius: 12,
    padding: 4,
    gap: 4,
    marginBottom: 14,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 9,
    alignItems: 'center',
  },
  segmentBtnActive: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#191F28',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 1,
  },
  segmentText: { fontSize: 12, fontWeight: '600', color: '#6B7684' },
  segmentTextActive: { fontWeight: '800', color: '#191F28' },
  calcBody: { gap: 12 },
  inputGrid3: { flexDirection: 'row', gap: 8 },
  inputGrid2: { flexDirection: 'row', gap: 8 },
  numTile: {
    flex: 1,
    backgroundColor: '#F6F7F9',
    borderRadius: 13,
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  numTileLabel: { fontSize: 10, fontWeight: '600', color: '#6B7684' },
  numTileInput: {
    fontSize: 15,
    fontWeight: '800',
    color: '#191F28',
    marginTop: 2,
    padding: 0,
  },
  resultBox: {
    backgroundColor: '#F9FAFB',
    borderRadius: 16,
    padding: 14,
    gap: 6,
  },
  resultHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  resultLabel: { fontSize: 12, fontWeight: '600', color: '#4E5968' },
  resultNumbers: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  bigMetric: { fontSize: 24, fontWeight: '900', color: '#191F28', letterSpacing: -0.5 },
  metricSub: { fontSize: 12, fontWeight: '600', color: '#6B7684' },
  barTrack: { height: 8, backgroundColor: '#E5E8EB', borderRadius: 9999, overflow: 'hidden' },
  barFill: { height: 8, borderRadius: 9999 },
  barTrackSmall: { height: 6, backgroundColor: '#ECEEF2', borderRadius: 9999, overflow: 'hidden' },
  barFillSmall: { height: 6, borderRadius: 9999 },
  pillBadge: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: 9999 },
  pillBadgeText: { fontSize: 11, fontWeight: '700' },

  dualBtnRow: { flexDirection: 'row', gap: 8 },
  primaryBtn: {
    backgroundColor: '#F0663F',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },
  secondaryBtn: {
    backgroundColor: '#F2F4F6',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: { fontSize: 13, fontWeight: '700', color: '#333D4B' },

  /* Horizontal Sections */
  sectionBlock: { marginBottom: 14 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    marginBottom: 10,
  },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: '#191F28', letterSpacing: -0.3 },
  sectionSub: { fontSize: 11, color: '#6B7684', marginTop: 2 },
  sectionRightNote: { fontSize: 11, fontWeight: '600', color: '#6B7684' },
  orangeAction: { fontSize: 12, fontWeight: '700', color: '#F0663F' },
  horizontalList: { paddingHorizontal: 16, gap: 10 },

  /* Compare Cards */
  compareCard: {
    width: 190,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 14,
    gap: 6,
    shadowColor: '#191F28',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 1,
  },
  compareTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  compareHug: { fontSize: 10, fontWeight: '600', color: '#6B7684' },
  compareName: { fontSize: 14, fontWeight: '700', color: '#191F28', marginTop: 2 },
  compareDep: { fontSize: 12, fontWeight: '600', color: '#4E5968' },
  compareGaugeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  compareGaugeLabel: { fontSize: 10, color: '#6B7684' },
  compareGaugeVal: { fontSize: 11, fontWeight: '800', color: '#191F28' },

  /* Wallet-Style Trust Card */
  trustWalletCard: {
    backgroundColor: '#142E28',
    marginHorizontal: 16,
    marginBottom: 14,
    borderRadius: 22,
    padding: 18,
    shadowColor: '#142E28',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 18,
    elevation: 4,
  },
  trustWalletTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  trustStatusRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  trustStatusText: { fontSize: 11, fontWeight: '700', color: '#A7F3D0' },
  patentPill: {
    backgroundColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 9999,
  },
  patentPillText: { fontSize: 10, fontWeight: '700', color: '#E2F3EC' },
  trustWalletTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.3,
  },
  trustWalletMeta: { fontSize: 11, color: '#B7DDD0', marginTop: 4, lineHeight: 16 },
  claimChipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12, marginBottom: 14 },
  claimChip: {
    backgroundColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 9999,
  },
  claimChipText: { fontSize: 11, fontWeight: '600', color: '#FFFFFF' },
  heroPrimaryBtn: {
    backgroundColor: '#F0663F',
    paddingVertical: 12,
    borderRadius: 13,
    alignItems: 'center',
  },
  heroPrimaryBtnText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },
  heroSecondaryBtn: {
    backgroundColor: 'rgba(255,255,255,0.14)',
    paddingVertical: 12,
    borderRadius: 13,
    alignItems: 'center',
  },
  heroSecondaryBtnText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },

  /* In-App Action Sheet Cards */
  sheetCard: {
    width: 148,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 14,
    shadowColor: '#191F28',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 1,
  },
  sheetCardTitle: { fontSize: 14, fontWeight: '700', color: '#191F28', marginTop: 10 },
  sheetCardSub: { fontSize: 11, color: '#6B7684', marginTop: 2 },

  /* Lease Expiry & Role Sections */
  titleWithIcon: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  slimBannerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  slimBannerTitle: { fontSize: 14, fontWeight: '700', color: '#191F28' },
  slimBannerSub: { fontSize: 12, color: '#6B7684', marginTop: 2 },
  slimBannerCta: {
    backgroundColor: '#F2F4F6',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 9999,
  },
  slimBannerCtaText: { fontSize: 12, fontWeight: '700', color: '#333D4B' },
  leaseHeadline: { fontSize: 16, fontWeight: '800', color: '#191F28' },
  leaseDetail: { fontSize: 13, color: '#6B7684', marginTop: 4, lineHeight: 19 },
  inlineActions: { flexDirection: 'row', gap: 8, marginTop: 12, flexWrap: 'wrap' },
  primaryPillBtn: {
    backgroundColor: '#F0663F',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 11,
  },
  primaryPillBtnText: { fontSize: 12, fontWeight: '700', color: '#FFFFFF' },
  ghostPillBtn: {
    backgroundColor: '#F2F4F6',
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 11,
  },
  ghostPillBtnText: { fontSize: 12, fontWeight: '600', color: '#4E5968' },
  expiryInputRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  expiryInput: {
    flex: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 14,
    color: '#191F28',
    backgroundColor: '#F2F4F6',
  },
  saveBtn: {
    backgroundColor: '#191F28',
    paddingHorizontal: 18,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  saveBtnText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },
  errorText: { fontSize: 12, color: '#D94A22', marginTop: 8 },
  cancelLink: { fontSize: 13, fontWeight: '600', color: '#6B7684' },
  mutedCopy: { fontSize: 13, color: '#6B7684', lineHeight: 19, marginTop: 2 },

  trustRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  trustScorePill: {
    backgroundColor: '#FFF0EB',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 9999,
  },
  trustScore: { fontSize: 17, fontWeight: '800', color: '#E04F26' },
  divider: { height: 1, backgroundColor: '#F2F4F6', marginVertical: 14 },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11 },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: '#F2F4F6' },
  menuRowTitle: { fontSize: 15, fontWeight: '600', color: '#191F28' },
  menuRowSub: { fontSize: 12, color: '#8B95A1', marginTop: 2 },
  menuArrow: { fontSize: 20, color: '#B0B8C1' },
  landlordStatsRow: { flexDirection: 'row', marginTop: 12 },
  statCell: { flex: 1, alignItems: 'center' },
  statNum: { fontSize: 20, fontWeight: '800', color: '#191F28' },
  statLabel: { fontSize: 11, color: '#6B7684', marginTop: 3 },

  guestCtaRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  webToolsList: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  webToolChip: {
    backgroundColor: '#F2F4F6',
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 9999,
  },
  webToolChipText: { fontSize: 12, fontWeight: '600', color: '#333D4B' },

  /* Error Banner */
  loadErrorBanner: {
    marginHorizontal: 16,
    marginBottom: 14,
    padding: 18,
    borderRadius: 20,
    backgroundColor: '#FFF5F2',
    alignItems: 'center',
  },
  loadErrorTitle: { fontSize: 15, fontWeight: '700', color: '#191F28' },
  loadErrorSubtitle: { fontSize: 13, color: '#6B7684', marginTop: 4, textAlign: 'center' },
  retryButton: {
    marginTop: 12,
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 12,
    backgroundColor: '#F0663F',
  },
  retryText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },

  /* Toast */
  toastWrap: {
    position: 'absolute',
    top: 62,
    left: 20,
    right: 20,
    alignItems: 'center',
  },
  toastPill: {
    backgroundColor: '#191F28',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 9999,
  },
  toastText: { fontSize: 12, fontWeight: '700', color: '#FFFFFF' },

  /* In-App Bottom Sheet Overlay */
  sheetBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  sheetBackdropTouch: { flex: 1 },
  sheetPanel: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 28,
    maxHeight: '78%',
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 9999,
    backgroundColor: '#D8DDE3',
    alignSelf: 'center',
    marginBottom: 14,
  },
  sheetScroll: { maxHeight: 460 },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sheetTitle: { fontSize: 17, fontWeight: '800', color: '#191F28' },
  clauseBox: {
    backgroundColor: '#F6F7F9',
    borderRadius: 14,
    padding: 13,
    marginBottom: 8,
  },
  clauseText: { fontSize: 13, color: '#333D4B', lineHeight: 20 },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#F6F7F9',
    borderRadius: 14,
    padding: 13,
    marginBottom: 8,
  },
  checkBox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: '#C9D0D8',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkBoxDone: { backgroundColor: '#F0663F', borderColor: '#F0663F' },
  checkMark: { fontSize: 12, fontWeight: '800', color: 'transparent' },
  checkMarkDone: { color: '#FFFFFF' },
  checkText: { flex: 1, fontSize: 13, fontWeight: '600', color: '#191F28', lineHeight: 19 },
  checkTextDone: { textDecorationLine: 'line-through', color: '#8B95A1' },
  moveoutRow: {
    borderRadius: 14,
    padding: 13,
    marginBottom: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  moveoutItem: { flex: 1, fontSize: 13, fontWeight: '700', color: '#191F28' },
  moveoutVerdict: { fontSize: 12, fontWeight: '800' },
  registryInput: {
    marginTop: 10,
    backgroundColor: '#F6F7F9',
    borderRadius: 14,
    padding: 12,
    fontSize: 13,
    color: '#191F28',
    minHeight: 88,
    textAlignVertical: 'top',
  },
  previewBox: {
    backgroundColor: '#F6F7F9',
    borderRadius: 16,
    padding: 14,
    gap: 10,
  },
  previewRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  previewKey: { fontSize: 13, color: '#6B7684' },
  previewVal: { fontSize: 13, fontWeight: '700', color: '#191F28' },
  bottomPadding: { height: 24 },
});

export default HomeScreen;
