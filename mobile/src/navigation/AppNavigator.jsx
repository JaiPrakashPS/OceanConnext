import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useAuth } from '../store/AuthContext';
import { ActivityIndicator, View, Image, Text } from 'react-native';
import { COLORS } from '../constants/colors';

import AuthNavigator from './AuthNavigator';
import FishermanNavigator from './FishermanNavigator';
import OfficerNavigator from './OfficerNavigator';

const Stack = createNativeStackNavigator();

export default function AppNavigator() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0A1628' }}>
        <Image source={require('../../assets/logo1.png')} style={{ width: 96, height: 96, marginBottom: 16 }} resizeMode="contain" />
        <Text style={{ color: '#FFFFFF', fontSize: 24, fontWeight: '800', letterSpacing: 0.5, marginBottom: 6 }}>OceanConnect</Text>
        <Text style={{ color: '#94A3B8', fontSize: 13, marginBottom: 20, textAlign: 'center', paddingHorizontal: 24 }}>A Smart Fisheries Resource Management and Fishermen Safety System</Text>
        <ActivityIndicator size="large" color="#12A6A6" />
      </View>
    );
  }

  return (
    <NavigationContainer>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {!user ? (
          <Stack.Screen name="Auth" component={AuthNavigator} />
        ) : user.role === 'officer' || user.role === 'admin' ? (
          <Stack.Screen name="Officer" component={OfficerNavigator} />
        ) : (
          <Stack.Screen name="Fisherman" component={FishermanNavigator} />
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}
