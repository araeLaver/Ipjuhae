/**
 * Home Dashboard Screen — v1.3 Toss + Karrot(SEED) Proptech Redesign
 *
 * 디자인 토큰 기준:
 * - 토스(Toss)형 캔버스 대비(#F2F4F6 바탕 + 테두리 없는 #FFFFFF radius-20 소프트 카드)
 * - 당근(SEED)형 4px 간격 그리드 + 입주해 오렌지(#F0663F) + 풀-필(9999px) 칩·배지
 * - 역할별(임차인·임대인·공인중개사) 맞춤 다크 포레스트 히어로 카드
 * - '보증금·등기부 분석'은 외부 Safari 이탈 없이 네이티브 DepositCheck 탭으로 직행
 * - 미등록 만기일 입력창은 슬림 배너로 접어 홈 시각적 잡음 제거
 * - 하단 최신 커뮤니티 질문 3건 라이브 피드 (비차단 조회)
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
  MobileFreeTool,
} from '../lib/lease-tools';
import LeaseReminderToggle from '../components/LeaseReminderToggle';
import { GlyphName, IconBadge } from '../components/AppIcons';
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

const TOOL_VISUALS: Record<string, { glyph: GlyphName; tint: string; color: string }> = {
  'deposit-check': { glyph: 'shield', tint: '#FFF0EB', color: '#E04F26' },
  'move-out': { glyph: 'wrench', tint: '#EEF6F1', color: '#2F6F52' },
  'renewal-5pct': { glyph: 'percent', tint: '#EEF3FF', color: '#2F66D0' },
  'hug-check': { glyph: 'checklist', tint: '#FFF5E0', color: '#B7791F' },
  'broker-fee': { glyph: 'calculator', tint: '#F3EEFF', color: '#6B46C1' },
  'rent-convert': { glyph: 'swap', tint: '#E8F7F9', color: '#0E7490' },
  'special-terms': { glyph: 'doc', tint: '#FFF0EB', color: '#C2451F' },
  'contract-day': { glyph: 'calendar', tint: '#EEF6F1', color: '#2F6F52' },
};

const HERO_CHIPS = ['빌라 126% 판정', '근저당 계산', '필수 특약 복사'] as const;

const HomeScreen: React.FC<Props> = ({ navigation }) => {
  const { user } = useAuth();
  const [refreshing, setRefreshing] = useState(false);
  const [trustScore, setTrustScore] = useState(0);
  const [profileComplete, setProfileComplete] = useState(false);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [recentPosts, setRecentPosts] = useState<api.CommunityPost[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [savedExpiry, setSavedExpiry] = useState<string | null>(null);
  const [expiryInput, setExpiryInput] = useState('');
  const [editingExpiry, setEditingExpiry] = useState(false);
  const [expiryError, setExpiryError] = useState<string | null>(null);
  const [showAllTools, setShowAllTools] = useState(false);
  const hasLoadedRef = useRef(false);

  const variant = homeVariantFor(user?.userType);
  const isBroker = user?.userType === 'broker';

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

  const handleToolPress = useCallback(
    (tool: MobileFreeTool) => {
      // 보증금·등기부 분석은 앱 네이티브 안전점검 탭으로 바로 이동한다.
      if (tool.id === 'deposit-check') {
        navigation.navigate('DepositCheck');
        return;
      }
      openExternalTool(tool.url);
    },
    [navigation, openExternalTool]
  );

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

    // 최신 커뮤니티 질문 피드는 보조 정보이므로 실패해도 홈 로딩을 막지 않는다.
    if (typeof api.fetchCommunityPosts === 'function') {
      try {
        const posts = await api.fetchCommunityPosts('all');
        setRecentPosts((posts ?? []).slice(0, 3));
      } catch {
        // Ignore community pulse errors on home
      }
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
  const avatarInitial = (user?.name?.trim()?.[0] || '입').toUpperCase();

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
      {/* Top Bar: 컴팩트 브랜드 헤더 + 역할 배지 + 프로필 바로가기 */}
      <View style={styles.topBar}>
        <View style={styles.topBarLeft}>
          <View style={styles.brandRow}>
            <Text style={styles.brandWordmark}>입주해</Text>
            {roleLabel ? (
              <View style={styles.rolePill}>
                <Text style={styles.rolePillText}>{roleLabel}</Text>
              </View>
            ) : null}
          </View>
          <Text style={styles.greetingTitle}>{user?.name || '회원'}님, 안녕하세요</Text>
          <Text style={styles.greetingSubtitle}>
            {variant === 'tenant'
              ? '보증금 점검부터 재계약·퇴실까지 한곳에서'
              : variant === 'landlord'
                ? '매물과 세입자 확인을 간편하게 관리하세요'
                : '커뮤니티와 프로필을 이용해 보세요'}
          </Text>
        </View>
        <TouchableOpacity
          style={styles.avatarBtn}
          onPress={() => navigation.navigate('Profile' as any)}
          accessibilityRole="button"
          accessibilityLabel="내 정보"
        >
          <Text style={styles.avatarText}>{avatarInitial}</Text>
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

      {/* Block 1: 역할별 다크 포레스트 히어로 카드 */}
      {isTenant && (
        <View style={styles.heroCard}>
          <View style={styles.heroBadge}>
            <Text style={styles.heroBadgeText}>10초 무료 안전점검</Text>
          </View>
          <Text style={styles.heroTitle}>계약할 집, 보증금 안전한가요?</Text>
          <Text style={styles.heroSubtitle}>
            등기부 텍스트만 붙여넣으면 위험도·HUG 126%·필수 특약을 기기에서 바로 계산합니다.
          </Text>
          <TouchableOpacity
            style={styles.heroPrimaryBtn}
            onPress={() => navigation.navigate('DepositCheck')}
          >
            <Text style={styles.heroPrimaryBtnText}>보증금 · 등기부 바로 점검하기</Text>
          </TouchableOpacity>
          <View style={styles.heroChipRow}>
            {HERO_CHIPS.map((chip) => (
              <TouchableOpacity
                key={chip}
                style={styles.heroChip}
                onPress={() => navigation.navigate('DepositCheck')}
              >
                <Text style={styles.heroChipText}>{chip}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      )}

      {isBroker && (
        <View style={styles.heroCard}>
          <View style={[styles.heroBadge, styles.heroBadgeWarm]}>
            <Text style={styles.heroBadgeWarmText}>공인중개사 상담 툴킷</Text>
          </View>
          <Text style={styles.heroTitle}>손님 상담, 10초 만에 안심 검증</Text>
          <Text style={styles.heroSubtitle}>
            보증금 위험도·HUG 126%·법정 복비를 바로 계산하고 최소공개 신뢰카드(특허 출원 중)를 확인하세요.
          </Text>
          <View style={styles.heroDualRow}>
            <TouchableOpacity
              style={[styles.heroPrimaryBtn, styles.flexOne]}
              onPress={() => navigation.navigate('DepositCheck')}
            >
              <Text style={styles.heroPrimaryBtnText}>보증금 10초 점검</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.heroSecondaryBtn}
              onPress={() => navigation.navigate('TrustCenter')}
            >
              <Text style={styles.heroSecondaryBtnText}>신뢰센터</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {variant === 'landlord' && (
        <View style={styles.heroCard}>
          <View style={styles.heroBadge}>
            <Text style={styles.heroBadgeText}>임대인 현황</Text>
          </View>
          <Text style={styles.heroTitle}>내 매물과 문의를 한눈에</Text>
          {stats ? (
            <View style={styles.heroStatsStrip}>
              <HeroStatCell label="매물" value={stats.propertyCount} />
              <HeroStatCell label="조회수" value={stats.totalViews} />
              <HeroStatCell label="관심" value={stats.totalFavorites} />
              <HeroStatCell label="메시지" value={stats.unreadMessages} />
            </View>
          ) : (
            <Text style={styles.heroSubtitle}>
              등록한 매물 상태를 관리하고 검증된 세입자와 안전하게 소통하세요.
            </Text>
          )}
          <View style={styles.heroDualRow}>
            <TouchableOpacity
              style={[styles.heroPrimaryBtn, styles.flexOne]}
              onPress={() => navigation.navigate('Properties')}
            >
              <Text style={styles.heroPrimaryBtnText}>매물 관리</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.heroSecondaryBtn}
              onPress={() => navigation.navigate('TenantBrowse')}
            >
              <Text style={styles.heroSecondaryBtnText}>세입자 탐색</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Block 2: 토스형 슬림 만기일 D-Day 카드 (미등록 시 입력창 접힘) */}
      <View style={styles.card}>
        {leaseStatus && !editingExpiry ? (
          <>
            <View style={styles.cardHeaderRow}>
              <View style={styles.titleWithIcon}>
                <IconBadge name="calendar" tint="#FFF0EB" color="#E04F26" size={34} />
                <Text style={styles.cardTitle}>내 전월세 만기일</Text>
              </View>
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
            </View>
            <Text style={styles.leaseHeadline}>{leaseStatus.headline}</Text>
            <Text style={styles.leaseDetail}>{leaseStatus.detail}</Text>
            <View style={styles.inlineActions}>
              <TouchableOpacity
                style={styles.primaryPillBtn}
                onPress={() =>
                  openExternalTool('https://www.ipjuhae.com/tools/renewal-5pct?from=app_dday')
                }
              >
                <Text style={styles.primaryPillBtnText}>재계약 5% 계산</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.ghostPillBtn} onPress={() => setEditingExpiry(true)}>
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
        ) : (
          <TouchableOpacity
            style={styles.slimBannerRow}
            onPress={() => setEditingExpiry(true)}
            accessibilityRole="button"
          >
            <IconBadge name="calendar" tint="#FFF0EB" color="#E04F26" size={40} />
            <View style={styles.slimBannerText}>
              <Text style={styles.slimBannerTitle}>내 전월세 만기일 등록</Text>
              <Text style={styles.slimBannerSub}>6~2개월 전 갱신 통보 기간 자동 알림</Text>
            </View>
            <View style={styles.slimBannerCta}>
              <Text style={styles.slimBannerCtaText}>등록</Text>
            </View>
          </TouchableOpacity>
        )}
      </View>

      {/* Block 3: 컬러 아이콘 배지 기반 무료 임대차 도구 그리드 */}
      <View style={styles.card}>
        <View style={styles.cardHeaderRow}>
          <Text style={styles.cardTitle}>무료 임대차 도구</Text>
          <View style={styles.softTag}>
            <Text style={styles.softTagText}>가입 없이 바로</Text>
          </View>
        </View>

        <View style={styles.toolsGrid}>
          {visibleTools.map((tool) => {
            const visual = TOOL_VISUALS[tool.id] ?? {
              glyph: 'doc' as GlyphName,
              tint: '#F2F4F6',
              color: '#333D4B',
            };
            return (
              <TouchableOpacity
                key={tool.id}
                style={styles.toolTile}
                onPress={() => handleToolPress(tool)}
              >
                <View style={styles.toolTileTop}>
                  <IconBadge name={visual.glyph} tint={visual.tint} color={visual.color} size={36} />
                  {tool.id === 'deposit-check' ? (
                    <View style={styles.inAppPill}>
                      <Text style={styles.inAppPillText}>앱 바로실행</Text>
                    </View>
                  ) : null}
                </View>
                <Text style={styles.toolTitle}>{tool.title}</Text>
                <Text style={styles.toolSubtitle} numberOfLines={1}>
                  {tool.subtitle}
                </Text>
              </TouchableOpacity>
            );
          })}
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

      {/* Block 4: 실시간 커뮤니티 질문 펄스 (있을 때만 표시) */}
      {recentPosts.length > 0 && (
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <Text style={styles.cardTitle}>방금 올라온 전월세 질문</Text>
            <TouchableOpacity onPress={() => navigation.navigate('Community' as any)}>
              <Text style={styles.seeAllLink}>전체 보기 ›</Text>
            </TouchableOpacity>
          </View>
          {recentPosts.map((post, idx) => (
            <TouchableOpacity
              key={post.id}
              style={[styles.pulseRow, idx < recentPosts.length - 1 && styles.rowBorder]}
              onPress={() => navigation.navigate('CommunityPost', { postId: post.id })}
            >
              <View style={styles.pulseBody}>
                <Text style={styles.pulseTitle} numberOfLines={1}>
                  {post.title}
                </Text>
                <Text style={styles.pulseMeta}>
                  댓글 {post.commentCount} · 조회 {post.viewCount}
                </Text>
              </View>
              <Text style={styles.menuArrow}>›</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      {/* Block 5: 역할별 핵심 메뉴 카드 */}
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
          <View style={styles.trustBar}>
            <View style={[styles.trustFill, { width: `${Math.min(trustScore, 100)}%` }]} />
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
          <Text style={styles.cardTitle}>임대인 바로가기</Text>
          <View style={styles.sectionGap} />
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
              ? '매물·고객 관리는 웹(ipjuhae.com/broker)과 함께 연동해 사용할 수 있습니다.'
              : `${roleLabel ?? '이 역할'} 계정의 커뮤니티·메시지·프로필을 바로 이용할 수 있습니다.`}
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

      <View style={styles.bottomPadding} />
    </ScrollView>
  );
};

const HeroStatCell: React.FC<{ label: string; value: number }> = ({ label, value }) => (
  <View style={styles.heroStatCell}>
    <Text style={styles.heroStatNum}>{value}</Text>
    <Text style={styles.heroStatLabel}>{label}</Text>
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
  <TouchableOpacity
    style={[styles.menuRow, !isLast && styles.rowBorder]}
    onPress={onPress}
  >
    <IconBadge name={glyph} tint={tint} color={color} size={38} />
    <View style={styles.menuRowBody}>
      <Text style={styles.menuRowTitle}>{title}</Text>
      <Text style={styles.menuRowSub}>{subtitle}</Text>
    </View>
    <Text style={styles.menuArrow}>›</Text>
  </TouchableOpacity>
);

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F2F4F6' },
  content: { paddingBottom: 36 },
  flexOne: { flex: 1 },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F2F4F6',
  },

  /* Top Bar */
  topBar: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 58,
    paddingBottom: 16,
  },
  topBarLeft: { flex: 1, paddingRight: 12 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  brandWordmark: {
    fontSize: 15,
    fontWeight: '800',
    color: '#F0663F',
    letterSpacing: -0.3,
  },
  rolePill: {
    backgroundColor: '#FFE8DF',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 9999,
  },
  rolePillText: { fontSize: 11, fontWeight: '700', color: '#C2451F' },
  greetingTitle: {
    fontSize: 23,
    fontWeight: '800',
    color: '#191F28',
    letterSpacing: -0.5,
  },
  greetingSubtitle: {
    fontSize: 13,
    color: '#6B7684',
    marginTop: 4,
    lineHeight: 18,
  },
  avatarBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
    shadowColor: '#191F28',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  avatarText: { fontSize: 15, fontWeight: '700', color: '#191F28' },

  /* Hero Card (Deep Trust Forest) */
  heroCard: {
    backgroundColor: '#16302B',
    marginHorizontal: 16,
    marginBottom: 12,
    borderRadius: 22,
    padding: 20,
    shadowColor: '#16302B',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.14,
    shadowRadius: 16,
    elevation: 4,
  },
  heroBadge: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.14)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 9999,
    marginBottom: 10,
  },
  heroBadgeText: { fontSize: 11, fontWeight: '700', color: '#B7E4D5' },
  heroBadgeWarm: { backgroundColor: 'rgba(240,102,63,0.22)' },
  heroBadgeWarmText: { fontSize: 11, fontWeight: '700', color: '#FFB094' },
  heroTitle: {
    fontSize: 21,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: -0.4,
    lineHeight: 28,
  },
  heroSubtitle: {
    fontSize: 13,
    color: '#CFE0DA',
    marginTop: 6,
    lineHeight: 19,
  },
  heroPrimaryBtn: {
    marginTop: 16,
    backgroundColor: '#F0663F',
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroPrimaryBtnText: { fontSize: 15, fontWeight: '700', color: '#FFFFFF' },
  heroDualRow: { flexDirection: 'row', gap: 10, alignItems: 'stretch' },
  heroSecondaryBtn: {
    marginTop: 16,
    backgroundColor: 'rgba(255,255,255,0.14)',
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroSecondaryBtnText: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
  heroChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  heroChip: {
    backgroundColor: 'rgba(255,255,255,0.1)',
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 9999,
  },
  heroChipText: { fontSize: 12, fontWeight: '600', color: '#E4F0EC' },
  heroStatsStrip: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 8,
    marginTop: 14,
  },
  heroStatCell: { flex: 1, alignItems: 'center' },
  heroStatNum: { fontSize: 19, fontWeight: '800', color: '#FFFFFF' },
  heroStatLabel: { fontSize: 11, color: '#B7CFC7', marginTop: 2 },

  /* Soft Toss-style Cards (borderless white on #F2F4F6) */
  card: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: 16,
    marginBottom: 12,
    borderRadius: 20,
    padding: 20,
    shadowColor: '#191F28',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 10,
    elevation: 1,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  titleWithIcon: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cardTitle: { fontSize: 17, fontWeight: '700', color: '#191F28', letterSpacing: -0.3 },
  softTag: {
    backgroundColor: '#F2F4F6',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 9999,
  },
  softTagText: { fontSize: 11, fontWeight: '600', color: '#4E5968' },
  mutedCopy: { fontSize: 13, color: '#6B7684', lineHeight: 19, marginTop: 2 },
  cancelLink: { fontSize: 13, fontWeight: '600', color: '#6B7684' },
  seeAllLink: { fontSize: 13, fontWeight: '600', color: '#4E5968' },
  sectionGap: { height: 6 },

  /* Slim Lease Expiry Banner */
  slimBannerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  slimBannerText: { flex: 1 },
  slimBannerTitle: { fontSize: 15, fontWeight: '700', color: '#191F28' },
  slimBannerSub: { fontSize: 12, color: '#6B7684', marginTop: 2 },
  slimBannerCta: {
    backgroundColor: '#F2F4F6',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 9999,
  },
  slimBannerCtaText: { fontSize: 13, fontWeight: '700', color: '#333D4B' },

  statusPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 9999 },
  statusPillCalm: { backgroundColor: '#F2F4F6' },
  statusPillUrgent: { backgroundColor: '#FFF0EB' },
  statusPillText: { fontSize: 11, fontWeight: '700' },
  statusPillTextCalm: { color: '#333D4B' },
  statusPillTextUrgent: { color: '#D94A22' },
  leaseHeadline: { fontSize: 17, fontWeight: '800', color: '#191F28', letterSpacing: -0.3 },
  leaseDetail: { fontSize: 13, color: '#6B7684', marginTop: 5, lineHeight: 19 },
  inlineActions: { flexDirection: 'row', gap: 8, marginTop: 14, flexWrap: 'wrap' },
  primaryPillBtn: {
    backgroundColor: '#F0663F',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
  },
  primaryPillBtnText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },
  ghostPillBtn: {
    backgroundColor: '#F2F4F6',
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderRadius: 12,
  },
  ghostPillBtnText: { fontSize: 13, fontWeight: '600', color: '#4E5968' },
  inputRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  input: {
    flex: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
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
  saveBtnText: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
  errorText: { fontSize: 12, color: '#D94A22', marginTop: 8 },

  /* Tools Grid */
  toolsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 10,
  },
  toolTile: {
    width: '48%',
    backgroundColor: '#F9FAFB',
    borderRadius: 16,
    padding: 14,
  },
  toolTileTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  inAppPill: {
    backgroundColor: '#FFE8DF',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 9999,
  },
  inAppPillText: { fontSize: 10, fontWeight: '700', color: '#C2451F' },
  toolTitle: { fontSize: 14, fontWeight: '700', color: '#191F28', letterSpacing: -0.2 },
  toolSubtitle: { fontSize: 12, color: '#6B7684', marginTop: 3 },
  expandBtn: {
    marginTop: 14,
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: '#F2F4F6',
    alignItems: 'center',
  },
  expandBtnText: { fontSize: 13, fontWeight: '600', color: '#4E5968' },

  /* Community Pulse */
  pulseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
  },
  pulseBody: { flex: 1, paddingRight: 10 },
  pulseTitle: { fontSize: 14, fontWeight: '600', color: '#191F28' },
  pulseMeta: { fontSize: 12, color: '#8B95A1', marginTop: 3 },

  /* Role Card & Menu Rows */
  trustRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  trustScorePill: {
    backgroundColor: '#FFF0EB',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 9999,
  },
  trustScore: { fontSize: 18, fontWeight: '800', color: '#E04F26' },
  trustBar: { height: 7, backgroundColor: '#F2F4F6', borderRadius: 9999, overflow: 'hidden' },
  trustFill: { height: 7, backgroundColor: '#F0663F', borderRadius: 9999 },
  divider: { height: 1, backgroundColor: '#F2F4F6', marginVertical: 14 },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
  },
  rowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: '#F2F4F6',
  },
  menuRowBody: { flex: 1 },
  menuRowTitle: { fontSize: 15, fontWeight: '600', color: '#191F28' },
  menuRowSub: { fontSize: 12, color: '#8B95A1', marginTop: 2 },
  menuArrow: { fontSize: 20, color: '#B0B8C1' },
  bottomPadding: { height: 24 },

  /* Load Error */
  loadErrorBanner: {
    marginHorizontal: 16,
    marginBottom: 12,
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
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: '#F0663F',
  },
  retryText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },
});

export default HomeScreen;
