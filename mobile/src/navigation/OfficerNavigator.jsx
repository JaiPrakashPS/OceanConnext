import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { LayoutGrid, AlertTriangle, Settings, User } from 'lucide-react-native';
import { COLORS } from '../constants/colors';
import { useLanguage } from '../store/LanguageContext';

import OfficerHomeScreen from '../screens/officer/OfficerHomeScreen';
import FishermenListScreen from '../screens/officer/FishermenListScreen';
import BoatMonitorScreen from '../screens/officer/BoatMonitorScreen';
import SOSMonitorScreen from '../screens/officer/SOSMonitorScreen';
import OfflineMapsScreen from '../screens/fisherman/OfflineMapsScreen';
import ComplaintResolveScreen from '../screens/officer/ComplaintResolveScreen';
import SchemePublishScreen from '../screens/officer/SchemePublishScreen';
import PriceManageScreen from '../screens/officer/PriceManageScreen';
import BroadcastScreen from '../screens/officer/BroadcastScreen';
import AnalyticsScreen from '../screens/officer/AnalyticsScreen';
import CatchMonitorScreen from '../screens/officer/CatchMonitorScreen';
import FishingZonesScreen from '../screens/officer/FishingZonesScreen';
import MapViewScreen from '../screens/officer/MapViewScreen';
import CrewStatusScreen from '../screens/officer/CrewStatusScreen';
import FishingZoneScreen from '../screens/fisherman/FishingZoneScreen';
import ProfileScreen from '../screens/fisherman/ProfileScreen';

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

function DashboardStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="OfficerHomeMain" component={OfficerHomeScreen} />
      <Stack.Screen name="FishermenList" component={FishermenListScreen} />
      <Stack.Screen name="BoatMonitor" component={BoatMonitorScreen} />
      <Stack.Screen name="CatchMonitor" component={CatchMonitorScreen} />
      <Stack.Screen name="FishingZones" component={FishingZonesScreen} />
      <Stack.Screen name="MapView" component={MapViewScreen} />
      <Stack.Screen name="CrewStatus" component={CrewStatusScreen} />
      <Stack.Screen name="FishRecommendations" component={FishingZoneScreen} />
      <Stack.Screen name="Analytics" component={AnalyticsScreen} />
    </Stack.Navigator>
  );
}

function AlertStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="SOSMonitor" component={SOSMonitorScreen} />
      <Stack.Screen name="OfflineMaps" component={OfflineMapsScreen} />
      <Stack.Screen name="ComplaintResolve" component={ComplaintResolveScreen} />
    </Stack.Navigator>
  );
}

function ManageStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="SchemePublish" component={SchemePublishScreen} />
      <Stack.Screen name="PriceManage" component={PriceManageScreen} />
      <Stack.Screen name="Broadcast" component={BroadcastScreen} />
    </Stack.Navigator>
  );
}

export default function OfficerNavigator() {
  const { t } = useLanguage();
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarStyle: {
          backgroundColor: COLORS.pureWhite,
          borderTopColor: COLORS.border,
          borderTopWidth: 1,
          height: 66,
          paddingBottom: 8,
          paddingTop: 6,
        },
        tabBarActiveTintColor: COLORS.oceanBlue,
        tabBarInactiveTintColor: COLORS.slate,
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
        tabBarIcon: ({ color, size }) => {
          const map = {
            Dashboard: LayoutGrid,
            Alerts: AlertTriangle,
            Manage: Settings,
            OfficerProfile: User,
          };
          const IconComp = map[route.name] || LayoutGrid;
          return <IconComp size={size - 2} color={color} strokeWidth={2.1} />;
        },
      })}
    >
      <Tab.Screen name="Dashboard" component={DashboardStack} options={{ tabBarLabel: t('nav.dashboard') || 'Dashboard' }} />
      <Tab.Screen name="Alerts" component={AlertStack} options={{ tabBarLabel: t('nav.alerts') || 'Alerts' }} />
      <Tab.Screen name="Manage" component={ManageStack} options={{ tabBarLabel: t('nav.manage') || 'Manage' }} />
      <Tab.Screen name="OfficerProfile" component={ProfileScreen} options={{ tabBarLabel: t('nav.profile') || 'Profile' }} />
    </Tab.Navigator>
  );
}
