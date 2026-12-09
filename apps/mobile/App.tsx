import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { DarkTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StatusBar } from 'expo-status-bar';
import React, { useState } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Icon, IconName } from './src/components/Icon';
import { Button, Chip, Gap, Row, StateView, T, Screen } from './src/components/ui';
import { t } from './src/i18n';
import AlertEditorScreen from './src/screens/AlertEditorScreen';
import AuthScreen from './src/screens/AuthScreen';
import ExploreScreen from './src/screens/ExploreScreen';
import HomeScreen from './src/screens/HomeScreen';
import { LegalScreen, ProvidersScreen } from './src/screens/InfoScreens';
import MarketsScreen from './src/screens/MarketsScreen';
import ProductScreen from './src/screens/ProductScreen';
import ProfileScreen from './src/screens/ProfileScreen';
import SavedScreen from './src/screens/SavedScreen';
import { ScanImageScreen, ScanUrlScreen } from './src/screens/ScanScreens';
import ValuationScreen from './src/screens/ValuationScreen';
import { AppStateProvider, useApp } from './src/state/AppState';
import { AuthProvider } from './src/state/auth';
import { colors, space } from './src/theme/tokens';

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

const navTheme = {
  ...DarkTheme,
  colors: { ...DarkTheme.colors, background: colors.bg, card: colors.bg2, text: colors.text, border: colors.border, primary: colors.accent, notification: colors.accent },
};

const TAB_ICONS: Record<string, IconName> = { Home: 'home', Explore: 'explore', Markets: 'markets', Saved: 'saved', Profile: 'profile' };

function Tabs() {
  return (
    <Tab.Navigator screenOptions={({ route }) => ({
      headerShown: false,
      tabBarActiveTintColor: colors.accent, tabBarInactiveTintColor: colors.text2,
      tabBarStyle: { backgroundColor: colors.bg2, borderTopColor: colors.border, minHeight: 60, paddingTop: 6 },
      tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
      tabBarIcon: ({ color }) => <Icon name={TAB_ICONS[route.name]} color={color} />,
      tabBarAccessibilityLabel: t(`tab.${route.name.toLowerCase()}` as any),
    })}>
      <Tab.Screen name="Home" component={HomeScreen} options={{ title: t('tab.home') }} />
      <Tab.Screen name="Explore" component={ExploreScreen} options={{ title: t('tab.explore') }} />
      <Tab.Screen name="Markets" component={MarketsScreen} options={{ title: t('tab.markets') }} />
      <Tab.Screen name="Saved" component={SavedScreen} options={{ title: t('tab.saved') }} />
      <Tab.Screen name="Profile" component={ProfileScreen} options={{ title: t('tab.profile') }} />
    </Tab.Navigator>
  );
}

function Onboarding() {
  const { meta, prefs, setPrefs, completeOnboarding } = useApp();
  const [step, setStep] = useState(0);
  return (
    <Screen>
      <View style={{ marginTop: space.xxl }}>
        <T v="display">PRICE<T v="display" color={colors.accent}>X</T></T>
        <T v="small" style={{ marginTop: 4 }}>{t('onboard.tagline')}</T>
      </View>
      <Gap h={space.xl} />
      {step === 0 ? (
        <View>
          {(['onboard.p1', 'onboard.p2', 'onboard.p3', 'onboard.p4'] as const).map(k => (
            <Row key={k} gap={space.md} style={{ marginBottom: space.lg, alignItems: 'flex-start' }}>
              <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: colors.glow, alignItems: 'center', justifyContent: 'center' }}><Icon name="check" size={16} color={colors.accent} /></View>
              <T style={{ flex: 1 }}>{t(k)}</T>
            </Row>
          ))}
          <Button label={t('onboard.next')} onPress={() => setStep(1)} />
        </View>
      ) : (
        <View>
          <T v="heading">{t('onboard.country')}</T><Gap h={space.sm} />
          {!meta ? <StateView kind="loading" /> : (
            <Row gap={6} style={{ flexWrap: 'wrap' }}>
              {meta.countries.map(c => <Chip key={c.code} label={`${c.name}${c.supported ? '' : ' · ' + t('common.noCoverage')}`} selected={prefs.country === c.code}
                onPress={() => setPrefs({ country: c.code, destination: c.code, currency: meta.currencies.includes(c.currency) ? c.currency : prefs.currency })} />)}
            </Row>
          )}
          <Gap />
          <T v="heading">{t('onboard.currency')}</T><Gap h={space.sm} />
          <Row gap={6} style={{ flexWrap: 'wrap' }}>{meta?.currencies.map(c => <Chip key={c} label={c} selected={prefs.currency === c} onPress={() => setPrefs({ currency: c })} />)}</Row>
          <T v="small" style={{ marginTop: space.sm }}>{t('onboard.separate')}</T>
          <Gap h={space.xl} />
          <Button label={t('onboard.start')} onPress={completeOnboarding} />
        </View>
      )}
    </Screen>
  );
}

function Root() {
  const { ready, onboarded } = useApp();
  if (!ready) return <View style={{ flex: 1, backgroundColor: colors.bg }}><StateView kind="loading" /></View>;
  if (!onboarded) return <Onboarding />;
  return (
    <NavigationContainer theme={navTheme}>
      <Stack.Navigator screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg }, animation: 'slide_from_right' }}>
        <Stack.Screen name="Tabs" component={Tabs} />
        <Stack.Screen name="Product" component={ProductScreen} />
        <Stack.Screen name="Search" component={ExploreScreen} />
        <Stack.Screen name="ScanImage" component={ScanImageScreen} />
        <Stack.Screen name="ScanUrl" component={ScanUrlScreen} />
        <Stack.Screen name="Valuation" component={ValuationScreen} />
        <Stack.Screen name="AlertEditor" component={AlertEditorScreen} />
        <Stack.Screen name="Auth" component={AuthScreen} options={{ presentation: 'modal' }} />
        <Stack.Screen name="Legal" component={LegalScreen} />
        <Stack.Screen name="Providers" component={ProvidersScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

export default function App() {
  return (
    <SafeAreaProvider style={{ backgroundColor: colors.bg }}>
      <AuthProvider>
        <AppStateProvider>
          <StatusBar style="light" />
          <Root />
        </AppStateProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
