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
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../contexts/AuthContext';
import SessionExpiredBanner from '../components/SessionExpiredBanner';
import { AppGlyph, GlyphName } from '../components/AppIcons';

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
  Home: undefined;
  DepositCheck: undefined;
  Community: undefined;
  Auth: undefined;
}>();

const TabIcon = ({ name, focused }: { name: GlyphName; focused: boolean }) => (
  <AppGlyph name={name} color={focused ? '#F0663F' : '#8B95A1'} size={20} />
);

/**
 * iOS/iPadOS 27 네이티브 스택 뒤로가기(Return) 버튼 무응답 이슈를 원천 차단하기 위해
 * 명시적인 JS 터치 영역(headerLeft)으로 뒤로가기를 제공한다.
 */
const HeaderBackButton = ({
  onPress,
  label = '뒤로',
}: {
  onPress: () => void;
  label?: string;
}) => (
  <TouchableOpacity
    onPress={onPress}
    hitSlop={{ top: 12, bottom: 12, left: 12, right: 16 }}
    style={styles.headerBackBtn}
    accessibilityRole="button"
    accessibilityLabel={label}
  >
    <Text style={styles.headerBackArrow}>‹</Text>
    <Text style={styles.headerBackLabel}>{label}</Text>
  </TouchableOpacity>
);

const buildStackHeaderOptions =
  (title: string, backLabel = '뒤로') =>
  ({ navigation }: { navigation: { canGoBack: () => boolean; goBack: () => void; navigate: (name: 'Main') => void } }) => ({
    headerShown: true,
    headerTitle: title,
    headerTintColor: '#191F28',
    headerBackVisible: false,
    headerLeft: () => (
      <HeaderBackButton
        label={backLabel}
        onPress={() => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('Main'))}
      />
    ),
  });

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
          height: 58 + bottomPad,
          backgroundColor: '#FFFFFF',
          borderTopWidth: 1,
          borderTopColor: '#EEF0F3',
          shadowColor: '#191F28',
          shadowOffset: { width: 0, height: -2 },
          shadowOpacity: 0.04,
          shadowRadius: 8,
          elevation: 6,
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600', marginTop: 3 },
      }}
    >
      <Tab.Screen
        name="Home"
        component={HomeScreen}
        options={{
          tabBarLabel: '홈',
          tabBarIcon: ({ focused }) => <TabIcon name="home" focused={focused} />,
        }}
      />
      <Tab.Screen
        name="DepositCheck"
        component={DepositCheckScreen}
        options={{
          tabBarLabel: '안전점검',
          tabBarIcon: ({ focused }) => <TabIcon name="shield" focused={focused} />,
        }}
      />
      <Tab.Screen
        name="Community"
        component={CommunityScreen}
        options={{
          tabBarLabel: '커뮤니티',
          tabBarIcon: ({ focused }) => <TabIcon name="chat" focused={focused} />,
        }}
      />
      <Tab.Screen
        name="Profile"
        component={ProfileScreen}
        options={{
          tabBarLabel: '내 정보',
          tabBarIcon: ({ focused }) => <TabIcon name="user" focused={focused} />,
        }}
      />
    </Tab.Navigator>
  );
};

/**
 * 로그인 전 화면 (4탭): 비로그인도 홈(메인)에서 바로 4-in-1 계산기·Trust Card 체험·실전 시트를 이용한다.
 */
const GuestNavigator = () => {
  const insets = useSafeAreaInsets();
  const bottomPad = Math.max(10, insets.bottom);
  return (
    <GuestTab.Navigator
      initialRouteName="Home"
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: '#191F28',
        tabBarInactiveTintColor: '#8B95A1',
        tabBarStyle: {
          paddingBottom: bottomPad,
          paddingTop: 8,
          height: 58 + bottomPad,
          backgroundColor: '#FFFFFF',
          borderTopWidth: 1,
          borderTopColor: '#EEF0F3',
          shadowColor: '#191F28',
          shadowOffset: { width: 0, height: -2 },
          shadowOpacity: 0.04,
          shadowRadius: 8,
          elevation: 6,
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600', marginTop: 3 },
      }}
    >
      <GuestTab.Screen
        name="Home"
        component={HomeScreen}
        options={{
          tabBarLabel: '홈',
          tabBarIcon: ({ focused }) => <TabIcon name="home" focused={focused} />,
        }}
      />
      <GuestTab.Screen
        name="DepositCheck"
        component={DepositCheckScreen}
        options={{
          tabBarLabel: '안전점검',
          tabBarIcon: ({ focused }) => <TabIcon name="shield" focused={focused} />,
        }}
      />
      <GuestTab.Screen
        name="Community"
        component={CommunityScreen}
        options={{
          tabBarLabel: '커뮤니티',
          tabBarIcon: ({ focused }) => <TabIcon name="chat" focused={focused} />,
        }}
      />
      <GuestTab.Screen
        name="Auth"
        component={AuthNavigator}
        options={{
          tabBarLabel: '로그인',
          tabBarIcon: ({ focused }) => <TabIcon name="key" focused={focused} />,
        }}
      />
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
                options={buildStackHeaderOptions('매물 검색')}
              />
              <Stack.Screen
                name="Messages"
                component={MessagesScreen}
                options={buildStackHeaderOptions('메시지')}
              />
              <Stack.Screen
                name="ContractTalk"
                component={ContractTalkScreen}
                options={buildStackHeaderOptions('계약 전 대화')}
              />
              <Stack.Screen
                name="TrustCenter"
                component={TrustCenterScreen}
                options={buildStackHeaderOptions('신뢰센터 · Trust Card')}
              />
              <Stack.Screen
                name="ListingDetail"
                component={ListingDetailScreen}
                options={buildStackHeaderOptions('매물 상세')}
              />
              <Stack.Screen
                name="Matches"
                component={MatchesScreen}
                options={buildStackHeaderOptions('AI 매칭')}
              />
              <Stack.Screen
                name="Verification"
                component={VerificationScreen}
                options={buildStackHeaderOptions('인증 관리')}
              />
              <Stack.Screen
                name="Properties"
                component={PropertiesScreen}
                options={buildStackHeaderOptions('매물 관리')}
              />
              <Stack.Screen
                name="TenantBrowse"
                component={TenantBrowseScreen}
                options={buildStackHeaderOptions('세입자 탐색')}
              />
              <Stack.Screen
                name="ChatRoom"
                component={ChatRoomScreen}
                options={({ route, navigation }) => ({
                  headerShown: true,
                  headerTitle: route.params.otherUserName || '대화',
                  headerTintColor: '#191F28',
                  headerBackVisible: false,
                  headerLeft: () => (
                    <HeaderBackButton
                      label="뒤로"
                      onPress={() => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('Main'))}
                    />
                  ),
                })}
              />
              <Stack.Screen
                name="NotificationSettings"
                component={NotificationSettingsScreen}
                options={buildStackHeaderOptions('알림 설정')}
              />
              <Stack.Screen
                name="Settings"
                component={SettingsScreen}
                options={buildStackHeaderOptions('설정')}
              />
              <Stack.Screen
                name="CommunityPost"
                component={CommunityPostScreen}
                options={buildStackHeaderOptions('', '커뮤니티')}
              />
            </>
          ) : (
            <>
              <Stack.Screen name="Main" component={GuestNavigator} />
              <Stack.Screen
                name="CommunityPost"
                component={CommunityPostScreen}
                options={buildStackHeaderOptions('', '커뮤니티')}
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
  headerBackBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingRight: 12,
  },
  headerBackArrow: {
    fontSize: 26,
    lineHeight: 28,
    color: '#191F28',
    marginRight: 2,
    marginTop: -2,
  },
  headerBackLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#191F28',
  },
});

export default AppNavigator;
