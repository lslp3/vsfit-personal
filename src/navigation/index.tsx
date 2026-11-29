import { goBack, navigate, navigationRef } from '../navigationRef';
import React from 'react';
import { NavigationContainer, DefaultTheme, useNavigationState } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { StyleSheet } from 'react-native';
import { C, F } from '../theme';
import { useApp } from '../state/appStore';
import { useExec } from '../state/execStore';
import { openModal } from '../state/uiStore';
import { flushPendingPush } from '../services/native';
import AppBar, { AppBarAction } from '../components/AppBar';
import ChatPresence from '../components/ChatPresence';

import Dashboard from '../screens/coach/Dashboard';
import Students from '../screens/coach/Students';
import Workouts from '../screens/coach/Workouts';
import Programs from '../screens/coach/Programs';
import ProgramDetail from '../screens/coach/ProgramDetail';
import Builder from '../screens/coach/Builder';
import Agenda from '../screens/coach/Agenda';
import Settings from '../screens/coach/Settings';
import StudentHome from '../screens/student/Home';
import StudentDetailScreen from '../screens/student/StudentDetail';
import WorkoutDetailScreen from '../screens/student/WorkoutDetail';
import Plans from '../screens/student/Plans';
import History from '../screens/student/History';
import SessionDetailScreen from '../screens/student/SessionDetail';
import StudentProfile from '../screens/student/Profile';
import Messages from '../screens/Messages';
import ChatRoom from '../screens/ChatRoom';
import Progress from '../screens/Progress';
import Execution from '../screens/Execution';

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

const navTheme = {
  ...DefaultTheme,
  dark: true,
  colors: { ...DefaultTheme.colors, background: C.background, card: C.card, text: C.text, border: C.border, primary: C.brand, notification: C.brand },
};

const ns = StyleSheet.create({
  tabBar: {
    position: 'absolute',
    bottom: 20,
    left: 20,
    right: 20,
    borderRadius: 30,
    height: 65,
    backgroundColor: '#141519',
    borderTopWidth: 0,
    paddingBottom: 10,
    paddingHorizontal: 15,
    elevation: 15,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.4,
    shadowRadius: 10,
  },
  tabBarLabel: { fontFamily: F.bodyM, fontSize: 11 },
});

type NavStateRef = { routes: RouteRef[]; index?: number };
type RouteRef = { name: string; state?: NavStateRef };
type MaybeNavState = Partial<NavStateRef> | null | undefined;

/** Retorna a rota folha. O estado pode nao existir durante a inicializacao do navegador. */
function activeRouteName(state: MaybeNavState): string | null {
  const routes = state?.routes;
  if (!Array.isArray(routes) || routes.length === 0) return null;

  const rawIndex = typeof state?.index === 'number' ? state.index : routes.length - 1;
  const index = rawIndex >= 0 && rawIndex < routes.length ? rawIndex : routes.length - 1;
  const route = routes[index];
  if (!route) return null;
  if (route.state) return activeRouteName(route.state) ?? route.name;
  return route.name;
}

/** Substitui o antigo AppHeader global por um cabecalho contextual por rota. */
function AppBarHost() {
  const role = useApp((s) => s.role);
  const execActive = useExec((s) => s.active);
  const route = useNavigationState((s) => activeRouteName(s as unknown as MaybeNavState));

  // Builder, execucao e telas com cabecalho proprio evitam duplicacao.
  if (execActive || route === 'Builder' || route === 'Students' || route === 'Home' || route === 'Plans'
    || route === 'History' || route === 'Profile' || route === 'Messages' || route === 'ChatRoom'
    || (!route && role === 'student')
    || (role === 'coach' && (!route || route === 'Profile' || route === 'Dash' || route === 'Agenda' || route === 'Workouts' || route === 'Programs'))) return null;

  let title = 'VSFIT Personal';
  let action: AppBarAction | undefined;

  switch (route) {
    case 'Students':
      title = 'Alunos';
      action = { icon: 'person-add-outline', label: 'Convidar aluno', onPress: () => openModal({ type: 'studentForm' }) };
      break;
    case 'Workouts':
      title = 'Treinos';
      action = { icon: 'add', label: 'Novo treino', onPress: () => navigate('Builder', {}) };
      break;
    case 'Agenda':
      title = 'Agenda';
      break;
    case 'Plans':
      title = 'Meus treinos';
      break;
    case 'History':
      title = 'Histórico';
      break;
    case 'Profile':
      title = role === 'coach' ? 'Ajustes' : 'Perfil';
      break;
    case 'Progress':
      title = 'Evolução';
      break;
    case 'StudentDetail':
      title = 'Detalhes do aluno';
      break;
    case 'WorkoutDetail':
      title = 'Seu treino';
      break;
    case 'SessionDetail':
      title = 'Detalhes da sessão';
      break;
    case 'ProgramDetail':
      title = 'Detalhes do programa';
      break;
    default:
      break;
  }

  const isPush = route === 'Progress' || route === 'StudentDetail' || route === 'WorkoutDetail' || route === 'ProgramDetail' || route === 'SessionDetail';

  return (
    <AppBar
      variant={isPush ? 'back' : 'action'}
      title={title}
      onBack={isPush ? goBack : undefined}
      action={action}
    />
  );
}

interface TabRoute {
  name: string;
  component: React.ComponentType<any>;
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
}

function Tabs({ routes }: { routes: TabRoute[] }) {
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarStyle: ns.tabBar,
        tabBarActiveTintColor: C.brand,
        tabBarInactiveTintColor: C.muted,
        tabBarLabelStyle: ns.tabBarLabel,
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
            tabBarIcon: ({ color }) => <Ionicons name={r.icon} size={24} color={color} />,
          }}
        />
      ))}
    </Tab.Navigator>
  );
}

const CoachTabs = () => (
  <Tabs routes={[
    { name: 'Dash', component: Dashboard, icon: 'home-outline', label: 'Início' },
    { name: 'Workouts', component: Workouts, icon: 'barbell-outline', label: 'Treinos' },
    { name: 'Programs', component: Programs, icon: 'layers-outline', label: 'Programas' },
    { name: 'Students', component: Students, icon: 'people-outline', label: 'Alunos' },
    { name: 'Agenda', component: Agenda, icon: 'calendar-outline', label: 'Agenda' },
    { name: 'Profile', component: Settings, icon: 'person-circle-outline', label: 'Perfil' },
  ]} />
);

const StudentTabs = () => (
  <Tabs routes={[
    { name: 'Home', component: StudentHome, icon: 'home-outline', label: 'Início' },
    { name: 'Plans', component: Plans, icon: 'barbell-outline', label: 'Treinos' },
    { name: 'History', component: History, icon: 'time-outline', label: 'Histórico' },
    { name: 'Profile', component: StudentProfile, icon: 'person-circle-outline', label: 'Perfil' },
  ]} />
);

export default function Navigation() {
  const role = useApp((s) => s.role);
  const execActive = useExec((s) => s.active);

  return (
    <>
      <ChatPresence />
      <NavigationContainer
        ref={navigationRef}
        theme={navTheme}
        onReady={flushPendingPush}
        linking={{ prefixes: ['vsfit://'], config: { screens: {} } }}
      >
        <AppBarHost />
        <Stack.Navigator screenOptions={{ headerShown: false, animation: 'slide_from_right', contentStyle: { backgroundColor: C.background } }}>
          <Stack.Screen name="Tabs" component={role === 'coach' ? CoachTabs : StudentTabs} key={role} />
          <Stack.Screen name="Builder" component={Builder} options={{ animation: 'slide_from_bottom' }} />
          <Stack.Screen name="ProgramDetail" component={ProgramDetail} />
          <Stack.Screen name="Progress" component={Progress} />
          <Stack.Screen name="Messages" component={Messages} />
          <Stack.Screen name="ChatRoom" component={ChatRoom} />
          <Stack.Screen name="StudentDetail" component={StudentDetailScreen} />
          <Stack.Screen name="WorkoutDetail" component={WorkoutDetailScreen} />
          <Stack.Screen name="SessionDetail" component={SessionDetailScreen} />
          <Stack.Screen name="History" component={History} />
        </Stack.Navigator>
        {execActive && <Execution />}
      </NavigationContainer>
    </>
  );
}
