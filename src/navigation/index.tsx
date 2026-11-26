import { navigationRef } from '../navigationRef';
import React from 'react';
import { Platform, View, Text, Pressable, useWindowDimensions } from 'react-native';
import { NavigationContainer, DefaultTheme } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C, F, T, alpha } from '../theme';
import { useApp } from '../state/appStore';
import { useExec } from '../state/execStore';
import { Avatar, Row } from '../components/ui';
import Logo from '../components/Logo';
import ChatPresence from '../components/ChatPresence';
import { haptic } from '../services/native';


import Dashboard from '../screens/coach/Dashboard';
import Students from '../screens/coach/Students';
import Workouts from '../screens/coach/Workouts';
import Builder from '../screens/coach/Builder';
import Settings from '../screens/coach/Settings';
import StudentHome from '../screens/student/Home';
import Plans from '../screens/student/Plans';
import History from '../screens/student/History';
import StudentProfile from '../screens/student/Profile';
import Messages from '../screens/Messages';
import Progress from '../screens/Progress';
import Execution from '../screens/Execution';

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

const navTheme = {
  ...DefaultTheme,
  dark: true,
  colors: { ...DefaultTheme.colors, background: C.bg, card: C.s1, text: C.tx, border: C.line, primary: C.orange, notification: C.orange },
};

export function AppHeader() {
  const insets = useSafeAreaInsets();
  const role = useApp((s) => s.role);
  const coach = useApp((s) => s.coach);
  const students = useApp((s) => s.students);
  const activeId = useApp((s) => s.activeStudentId);
  const sound = useApp((s) => s.settings.sound);
  const updateSettings = useApp((s) => s.updateSettings);
  const { width } = useWindowDimensions();
  const st = students.find((s) => s.id === activeId) ?? students[0];
  const who = role === 'coach' ? { n: coach.name, s: 'Personal · Pro', id: 'coach' } : { n: st?.name ?? 'Aluno', s: 'Aluna(o)', id: st?.id ?? 'al' };

  return (
    <View style={{ paddingTop: insets.top + 8, paddingBottom: 10, paddingHorizontal: 14, backgroundColor: 'rgba(8,9,26,0.94)', borderBottomWidth: 1, borderBottomColor: C.line }}>
      <Row gap={10}>
        <Row gap={8}>
          <Logo size={48} />
          {width > 380 && (
            <Text style={{ fontFamily: F.dispX, fontSize: 17, letterSpacing: 0.5 }}>
              <Text style={{ color: C.orange }}>VSFIT</Text>
              <Text style={{ color: C.tx }}> Personal</Text>
            </Text>
          )}
        </Row>
        <View style={{ flex: 1 }} />
        <Pressable
          onPress={() => { haptic.tap(); updateSettings({ sound: !sound }); }}
          style={{ width: 36, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: C.s1, borderWidth: 1, borderColor: sound ? C.line : alpha(C.orange, 0.4) }}
          accessibilityLabel={sound ? 'Silenciar sons' : 'Ativar sons'}
        >
          <Ionicons name={sound ? 'volume-high' : 'volume-mute'} size={17} color={sound ? C.mut : C.orange} />
        </Pressable>
        {width > 620 && (
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={{ fontFamily: F.bodyS, fontSize: 12.5, color: C.tx }}>{who.n}</Text>
            <Text style={[T.label, { fontSize: 9 }]}>{who.s}</Text>
          </View>
        )}
        <Avatar name={who.n} id={who.id} size={34} />
      </Row>
    </View>
  );
}

function Tabs({ routes }: { routes: { name: string; component: React.ComponentType<any>; icon: keyof typeof Ionicons.glyphMap; label: string }[] }) {
  const insets = useSafeAreaInsets();
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: 'rgba(15,16,36,0.97)', borderTopColor: C.line, borderTopWidth: 1,
          height: 62 + insets.bottom, paddingBottom: insets.bottom + 6, paddingTop: 6,
        },
        tabBarActiveTintColor: C.orange,
        tabBarInactiveTintColor: C.dim,
        tabBarLabelStyle: { fontFamily: F.bodyS, fontSize: 10.5 },
        tabBarHideOnKeyboard: true,
      }}
    >
      {routes.map((r) => (
        <Tab.Screen
          key={r.name}
          name={r.name}
          component={r.component}
          options={{
            tabBarLabel: r.label,
            tabBarIcon: ({ color, focused }) => (
              <View style={{ alignItems: 'center' }}>
                {focused && <View style={{ position: 'absolute', top: -6, width: 4, height: 4, borderRadius: 2, backgroundColor: C.orange }} />}
                <Ionicons name={r.icon} size={21} color={color} />
              </View>
            ),
          }}
        />
      ))}
    </Tab.Navigator>
  );
}

const CoachTabs = () => (
  <Tabs routes={[
    { name: 'Dash', component: Dashboard, icon: 'grid-outline', label: 'Visão geral' },
    { name: 'Students', component: Students, icon: 'people-outline', label: 'Alunos' },
    { name: 'Workouts', component: Workouts, icon: 'barbell-outline', label: 'Treinos' },
    { name: 'Progress', component: Progress, icon: 'stats-chart-outline', label: 'Evolução' },
    { name: 'Messages', component: Messages, icon: 'chatbubble-ellipses-outline', label: 'Mensagens' },
    { name: 'Settings', component: Settings, icon: 'settings-outline', label: 'Ajustes' },
  ]} />
);

const StudentTabs = () => (
  <Tabs routes={[
    { name: 'Home', component: StudentHome, icon: 'flame-outline', label: 'Início' },
    { name: 'Plans', component: Plans, icon: 'barbell-outline', label: 'Treinos' },
    { name: 'History', component: History, icon: 'time-outline', label: 'Histórico' },
    { name: 'Progress', component: Progress, icon: 'stats-chart-outline', label: 'Evolução' },
    { name: 'Messages', component: Messages, icon: 'chatbubble-ellipses-outline', label: 'Mensagens' },
    { name: 'Profile', component: StudentProfile, icon: 'person-circle-outline', label: 'Perfil' },
  ]} />
);

export default function Navigation() {
  const role = useApp((s) => s.role);
  const execActive = useExec((s) => s.active);

  return (
    <>
      <ChatPresence />
      <NavigationContainer ref={navigationRef} theme={navTheme} linking={{ prefixes: ['vsfit://'], config: { screens: {} } }}>
        <AppHeader />
        <Stack.Navigator screenOptions={{ headerShown: false, animation: 'slide_from_right', contentStyle: { backgroundColor: C.bg } }}>
          <Stack.Screen name="Tabs" component={role === 'coach' ? CoachTabs : StudentTabs} key={role} />
          <Stack.Screen name="Builder" component={Builder} options={{ animation: 'slide_from_bottom' }} />
        </Stack.Navigator>
        {execActive && <Execution />}
      </NavigationContainer>
    </>
  );
}
