/**
 * Verification Management Screen
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import { RootStackParamList } from '../navigation/AppNavigator';
import * as api from '../services/api';
import { VerificationStatus } from '../types';
import { pickImage, takePhoto } from '../services/imageService';

type Props = {
  navigation: NativeStackNavigationProp<RootStackParamList, 'Verification'>;
};

const VERIF_ITEMS = [
  {
    key: 'employment' as const,
    title: '재직 인증',
    description: '재직증명서 또는 건강보험자격득실확인서를 제출합니다',
    icon: '🏢',
    points: 15,
  },
  {
    key: 'income' as const,
    title: '소득 인증',
    description: '소득금액증명원 또는 급여명세서를 제출합니다',
    icon: '💰',
    points: 15,
  },
  {
    key: 'credit' as const,
    title: '신용 인증',
    description: '신용등급 확인서를 제출합니다',
    icon: '📊',
    points: 15,
  },
];

type VerificationType = 'employment' | 'income' | 'credit';
type ImageSource = 'camera' | 'library';

const VerificationScreen: React.FC<Props> = ({ navigation }) => {
  const [verifications, setVerifications] = useState<VerificationStatus | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [uploading, setUploading] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const hasLoadedRef = useRef(false);

  const loadVerifications = useCallback(async () => {
    if (!hasLoadedRef.current) {
      setLoading(true);
    }
    try {
      // GET /api/verifications returns { verification } (snake_case row)
      setVerifications(await api.fetchVerificationStatus());
      hasLoadedRef.current = true;
      setLoadError(null);
    } catch (error) {
      console.log('Failed to load verifications:', error);
      setLoadError('인증 정보를 불러오지 못했습니다');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadVerifications();
  }, [loadVerifications]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadVerifications();
    setRefreshing(false);
  }, [loadVerifications]);

  const handleUpload = async (type: VerificationType, source: ImageSource) => {
    setUploading(type);
    try {
      const image = source === 'camera' ? await takePhoto() : await pickImage();
      if (!image) return;

      // The server has no binary upload endpoint for verification documents:
      // POST /api/verifications/documents takes JSON { documentType, fileName }
      // and queues the document for review (same as the web flow).
      await api.submitVerificationDocument(type, `${type}_doc.jpg`);
      Alert.alert('완료', '서류가 제출되었습니다. 검토 후 인증이 완료됩니다.');
      await loadVerifications();
    } catch {
      Alert.alert('오류', '서류 제출에 실패했습니다.');
    } finally {
      setUploading(null);
    }
  };

  const chooseImageSource = (type: VerificationType) => {
    Alert.alert('서류 제출', '서류를 가져올 방법을 선택해주세요.', [
      {
        text: '카메라 촬영',
        onPress: () => handleUpload(type, 'camera'),
      },
      {
        text: '갤러리 선택',
        onPress: () => handleUpload(type, 'library'),
      },
      { text: '취소', style: 'cancel' },
    ]);
  };

  const isVerified = (key: string) => {
    if (!verifications) return false;
    switch (key) {
      case 'employment': return verifications.employmentVerified;
      case 'income': return verifications.incomeVerified;
      case 'credit': return verifications.creditVerified;
      default: return false;
    }
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#F0663F" />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['bottom']}>
    <ScrollView
      style={styles.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      {loadError && (
        <View style={styles.loadErrorBanner}>
          <Text style={styles.loadErrorTitle}>인증 정보를 불러오지 못했습니다</Text>
          <Text style={styles.loadErrorSubtitle}>
            제출한 서류가 없는 상태가 아니라 조회에 실패했습니다.
          </Text>
          <TouchableOpacity style={styles.retryButton} onPress={loadVerifications}>
            <Text style={styles.retryText}>다시 시도</Text>
          </TouchableOpacity>
        </View>
      )}

      <View style={styles.header}>
        <Text style={styles.title}>인증 관리</Text>
        <Text style={styles.subtitle}>
          인증을 완료하면 신뢰 점수가 올라갑니다
        </Text>
      </View>

      {VERIF_ITEMS.map((item) => {
        const done = isVerified(item.key);
        const isUploading = uploading === item.key;
        return (
          <View key={item.key} style={styles.card}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardIcon}>{item.icon}</Text>
              <View style={styles.cardInfo}>
                <Text style={styles.cardTitle}>{item.title}</Text>
                <Text style={styles.cardDescription}>{item.description}</Text>
              </View>
              <View style={[styles.statusBadge, done && styles.statusDone]}>
                <Text style={[styles.statusText, done && styles.statusTextDone]}>
                  {done ? '완료' : '미인증'}
                </Text>
              </View>
            </View>
            <View style={styles.cardFooter}>
              <Text style={styles.pointsText}>+{item.points}점</Text>
              {!done && (
                <TouchableOpacity
                  style={[styles.uploadButton, isUploading && styles.uploadButtonDisabled]}
                  onPress={() => chooseImageSource(item.key)}
                  disabled={isUploading}
                >
                  <Text style={styles.uploadButtonText}>
                    {isUploading ? '제출 중...' : '서류 제출'}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        );
      })}

      <View style={styles.bottomPadding} />
    </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FBF6EF' },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#FBF6EF' },
  header: { padding: 24, paddingTop: 16 },
  title: { fontSize: 22, fontWeight: 'bold', color: '#262220' },
  subtitle: { fontSize: 14, color: '#6B625C', marginTop: 4 },
  card: {
    backgroundColor: '#fff',
    marginHorizontal: 16,
    marginBottom: 12,
    borderRadius: 12,
    padding: 16,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center' },
  cardIcon: { fontSize: 28, marginRight: 12 },
  cardInfo: { flex: 1 },
  cardTitle: { fontSize: 16, fontWeight: '600', color: '#262220' },
  cardDescription: { fontSize: 13, color: '#6B625C', marginTop: 2 },
  statusBadge: {
    backgroundColor: '#F3EEE6',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  statusDone: { backgroundColor: '#E3EFE9' },
  statusText: { fontSize: 12, fontWeight: '600', color: '#9A8F87' },
  statusTextDone: { color: '#3F7A5E' },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: '#F3EEE6',
  },
  pointsText: { fontSize: 14, fontWeight: '600', color: '#C2451F' },
  uploadButton: {
    backgroundColor: '#F0663F',
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 8,
  },
  uploadButtonDisabled: { opacity: 0.6 },
  uploadButtonText: { fontSize: 14, fontWeight: '600', color: '#fff' },
  bottomPadding: { height: 48 },
  loadErrorBanner: {
    margin: 16,
    padding: 16,
    borderRadius: 12,
    backgroundColor: '#FFF3DC',
    borderWidth: 1,
    borderColor: '#F4977B',
    alignItems: 'center',
  },
  loadErrorTitle: { fontSize: 16, fontWeight: '600', color: '#4A423C' },
  loadErrorSubtitle: { fontSize: 14, color: '#9A8F87', marginTop: 4, textAlign: 'center' },
  retryButton: {
    marginTop: 12,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: '#F0663F',
  },
  retryText: { fontSize: 14, fontWeight: '600', color: '#fff' },
});

export default VerificationScreen;
