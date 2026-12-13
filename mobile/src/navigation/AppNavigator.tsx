/**
 * App Navigator for Ipjuhae Mobile
 *
 * v1.1 UX 다이어트:
 * - 로그인 후 하단 탭을 6개 → 핵심 4개(홈 · 안전점검 · 커뮤니티 · 내 정보)로 단순화.
 * - 매물(Listings)·메시지(Messages)는 Stack 화면으로 이동해 홈·내 정보에서 깔끔하게 진입.
 * - 이모지 아이콘 대신 미니멀 인디케이터 + 정돈된 타이포 탭바로 시각적 잡음 제거.
 */

import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { View, Text, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../contexts/AuthContext';
import SessionExpiredBanner from '../components/SessionExpiredBanner';

// Screens
import ContractTalkScreen from '../screens/ContractTalkScreen';
import LoginScreen from '../screens/LoginScreen';
import RegisterScreen from '../screens/RegisterScreen';
import HomeScreen from '../screens/HomeScreen';
import ListingsScreen from '../screens/ListingsScreen';
import MessagesScreen from '../screens/MessagesScreen';
import ProfileScreen from '../screens/ProfileScreen';
import ListingDetailScreen from '../screens/ListingDetailScreen';
import MatchesScreen from '../screens/MatchesScreen';
import VerificationScreen from '../screens/VerificationScreen';
import PropertiesScreen from '../screens/PropertiesScreen';
import TenantBrowseScreen from '../screens/TenantBrowseScreen';
import ChatRoomScreen from '../screens/ChatRoomScreen';
import SettingsScreen from '../screens/SettingsScreen';
import CommunityScreen from '../screens/CommunityScreen';
import CommunityPostScreen from '../screens/CommunityPostScreen';
import DepositCheckScreen from '../screens/DepositCheckScreen';
import NotificationSettingsScreen from '../screens/NotificationSettingsScreen';
import TrustCenterScreen from '../screens/TrustCenterScreen';

// Types
export type RootStackParamList = {
  ContractTalk: undefined;
  TrustCenter: undefined;
  Auth: undefined;
  Main: undefined;
  Listings: undefined;
  Messages: undefined;
  ListingDetail: { listingId: string };
  Matches: undefined;
  Verification: undefined;
  Properties: undefined;
  TenantBrowse: undefined;
  ChatRoom: { conversationId: string; otherUserName: string };
  NotificationSettings: undefined;
  Settings: undefined;
  CommunityPost: { postId: string };
};

export type AuthStackParamList = {
  Login: undefined;
  Register: undefined;
};

export type MainTabParamList = {
  Home: undefined;
  DepositCheck: undefined;
  Community: undefined;
  Profile: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();
const AuthStack = createNativeStackNavigator<AuthStackParamList>();
const Tab = createBottomTabNavigator<MainTabParamList>();
const GuestTab = createBottomTabNavigator<{
  DepositCheck: undefined;
  Community: undefined;
  Auth: undefined;
}>();

const TabIndicator = ({ focused }: { focused: boolean }) => (
  <View style={[styles.tabDot, focused && styles.tabDotActive]} />
);

const AuthNavigator = () => (
  <AuthStack.Navigator screenOptions={{ headerShown: false }}>
    <AuthStack.Screen name="Login" component={LoginScreen} />
    <AuthStack.Screen name="Register" component={RegisterScreen} />
  </AuthStack.Navigator>
);

const MainTabNavigator = () => {
  const insets = useSafeAreaInsets();
  const bottomPad = Math.max(10, insets.bottom);
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: '#191F28',
        tabBarInactiveTintColor: '#8B95A1',
        tabBarStyle: {
          paddingBottom: bottomPad,
          paddingTop: 8,
          height: 54 + bottomPad,
          backgroundColor: '#FFFFFF',
          borderTopWidth: 1,
          borderTopColor: '#EAECEF',
        },
        tabBarLabelStyle: { fontSize: 12, fontWeight: '600', marginTop: 2 },
        tabBarIcon: ({ focused }) => <TabIndicator focused={focused} />,
      }}
    >
      <Tab.Screen name="Home" component={HomeScreen} options={{ tabBarLabel: '홈' }} />
      <Tab.Screen name="DepositCheck" component={DepositCheckScreen} options={{ tabBarLabel: '안전점검' }} />
      <Tab.Screen name="Community" component={CommunityScreen} options={{ tabBarLabel: '커뮤니티' }} />
      <Tab.Screen name="Profile" component={ProfileScreen} options={{ tabBarLabel: '내 정보' }} />
    </Tab.Navigator>
  );
};

/**
 * 로그인 전 화면 (3탭): 가입 없이 안전점검·커뮤니티를 바로 이용한다.
 */
const GuestNavigator = () => {
  const insets = useSafeAreaInsets();
  const bottomPad = Math.max(10, insets.bottom);
  return (
    <GuestTab.Navigator
      initialRouteName="DepositCheck"
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: '#191F28',
        tabBarInactiveTintColor: '#8B95A1',
        tabBarStyle: {
          paddingBottom: bottomPad,
          paddingTop: 8,
          height: 54 + bottomPad,
          backgroundColor: '#FFFFFF',
          borderTopWidth: 1,
          borderTopColor: '#EAECEF',
        },
        tabBarLabelStyle: { fontSize: 12, fontWeight: '600', marginTop: 2 },
        tabBarIcon: ({ focused }) => <TabIndicator focused={focused} />,
      }}
    >
      <GuestTab.Screen
        name="DepositCheck"
        component={DepositCheckScreen}
        options={{ tabBarLabel: '안전점검' }}
      />
      <GuestTab.Screen name="Community" component={CommunityScreen} options={{ tabBarLabel: '커뮤니티' }} />
      <GuestTab.Screen name="Auth" component={AuthNavigator} options={{ tabBarLabel: '로그인' }} />
    </GuestTab.Navigator>
  );
};

const AppNavigator = () => {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <View style={styles.loadingContainer}>
        <Text style={styles.loadingText}>입주해</Text>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <SessionExpiredBanner />
      <NavigationContainer>
        <Stack.Navigator screenOptions={{ headerShown: false }}>
          {isAuthenticated ? (
            <>
              <Stack.Screen name="Main" component={MainTabNavigator} />
              <Stack.Screen
                name="Listings"
                component={ListingsScreen}
                options={{
                  headerShown: true,
                  headerTitle: '매물 검색',
                  headerBackTitle: '뒤로',
                  headerTintColor: '#191F28',
                }}
              />
              <Stack.Screen
                name="Messages"
                component={MessagesScreen}
                options={{
                  headerShown: true,
                  headerTitle: '메시지',
                  headerBackTitle: '뒤로',
                  headerTintColor: '#191F28',
                }}
              />
              <Stack.Screen
                name="ContractTalk"
                component={ContractTalkScreen}
                options={{
                  headerShown: true,
                  headerTitle: '계약 전 대화',
                  headerBackTitle: '뒤로',
                  headerTintColor: '#191F28',
                }}
              />
              <Stack.Screen
                name="TrustCenter"
                component={TrustCenterScreen}
                options={{
                  headerShown: true,
                  headerTitle: '신뢰센터 · Trust Card',
                  headerBackTitle: '뒤로',
                  headerTintColor: '#191F28',
                }}
              />
              <Stack.Screen
                name="ListingDetail"
                component={ListingDetailScreen}
                options={{
                  headerShown: true,
                  headerTitle: '매물 상세',
                  headerBackTitle: '뒤로',
                  headerTintColor: '#191F28',
                }}
              />
              <Stack.Screen
                name="Matches"
                component={MatchesScreen}
                options={{
                  headerShown: true,
                  headerTitle: 'AI 매칭',
                  headerBackTitle: '뒤로',
                  headerTintColor: '#191F28',
                }}
              />
              <Stack.Screen
                name="Verification"
                component={VerificationScreen}
                options={{
                  headerShown: true,
                  headerTitle: '인증 관리',
                  headerBackTitle: '뒤로',
                  headerTintColor: '#191F28',
                }}
              />
              <Stack.Screen
                name="Properties"
                component={PropertiesScreen}
                options={{
                  headerShown: true,
                  headerTitle: '매물 관리',
                  headerBackTitle: '뒤로',
                  headerTintColor: '#191F28',
                }}
              />
              <Stack.Screen
                name="TenantBrowse"
                component={TenantBrowseScreen}
                options={{
                  headerShown: true,
                  headerTitle: '세입자 탐색',
                  headerBackTitle: '뒤로',
                  headerTintColor: '#191F28',
                }}
              />
              <Stack.Screen
                name="ChatRoom"
                component={ChatRoomScreen}
                options={({ route }) => ({
                  headerShown: true,
                  headerTitle: route.params.otherUserName || '대화',
                  headerBackTitle: '뒤로',
                  headerTintColor: '#191F28',
                })}
              />
              <Stack.Screen
                name="NotificationSettings"
                component={NotificationSettingsScreen}
                options={{
                  headerShown: true,
                  headerTitle: '알림 설정',
                  headerBackTitle: '뒤로',
                  headerTintColor: '#191F28',
                }}
              />
              <Stack.Screen
                name="Settings"
                component={SettingsScreen}
                options={{
                  headerShown: true,
                  headerTitle: '설정',
                  headerBackTitle: '뒤로',
                  headerTintColor: '#191F28',
                }}
              />
              <Stack.Screen
                name="CommunityPost"
                component={CommunityPostScreen}
                options={{
                  headerShown: true,
                  headerTitle: '',
                  headerBackTitle: '커뮤니티',
                  headerTintColor: '#191F28',
                }}
              />
            </>
          ) : (
            <>
              <Stack.Screen name="Main" component={GuestNavigator} />
              <Stack.Screen
                name="CommunityPost"
                component={CommunityPostScreen}
                options={{
                  headerShown: true,
                  headerTitle: '',
                  headerBackTitle: '커뮤니티',
                  headerTintColor: '#191F28',
                }}
              />
              <Stack.Screen name="Auth" component={AuthNavigator} />
            </>
          )}
        </Stack.Navigator>
      </NavigationContainer>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1 },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
  loadingText: { fontSize: 28, fontWeight: '800', color: '#F0663F', letterSpacing: -0.5 },
  tabDot: {
    width: 18,
    height: 3,
    borderRadius: 999,
    backgroundColor: 'transparent',
  },
  tabDotActive: {
    backgroundColor: '#F0663F',
  },
});

export default AppNavigator;
