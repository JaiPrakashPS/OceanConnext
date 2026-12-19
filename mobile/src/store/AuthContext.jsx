import React, { createContext, useContext, useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import api from '../api/axios';
import { ENDPOINTS } from '../constants/api';
import { getFriendlyError } from '../utils/errorHandler';
import { setLanguage } from '../i18n';
import {
  authenticateLocalUser,
  clearCachedBoats,
  createLocalUser,
  getLocalUser,
  saveLocalBoat,
  saveLocalProfile,
  upsertLocalUser,
} from '../db/helpers';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // Restore session on app start
  useEffect(() => {
    restoreSession();
  }, []);

  const restoreSession = async () => {
    try {
      const [storedUser] = await AsyncStorage.multiGet(['user']);
      const parsedUser = storedUser[1] ? JSON.parse(storedUser[1]) : null;
      const activeUser = parsedUser ? (getLocalUser(parsedUser.id) || parsedUser) : null;

      if (activeUser) {
        setUser(activeUser);
        if (activeUser.preferredLanguage) {
          await setLanguage(activeUser.preferredLanguage);
        }
      }
    } catch (_) {
    } finally {
      setLoading(false);
    }
  };

  const login = async (email, password) => {
    const normalizedEmail = email.trim().toLowerCase();
    let userData = null;

    try {
      const res = await api.post(ENDPOINTS.LOGIN, {
        email: normalizedEmail,
        password,
      });
      const { user: serverUser, accessToken, refreshToken } = res.data.data;
      userData = serverUser;

      await AsyncStorage.setItem('accessToken', accessToken);
      await AsyncStorage.setItem('refreshToken', refreshToken);

      try {
        upsertLocalUser({ ...serverUser, password });
      } catch (_) {}
    } catch (apiError) {
      // If server responded with an auth/validation error (401/403/400), surface it directly
      if (apiError?.response) {
        throw new Error(getFriendlyError(apiError, 'Incorrect email or password.'));
      }

      // Network unreachable / offline: fall back to local SQLite user cache
      userData = authenticateLocalUser(normalizedEmail, password);
      if (!userData) {
        throw new Error(getFriendlyError(apiError, 'Unable to reach server. Check your Wi-Fi connection.'));
      }
    }

    saveLocalProfile(userData);
    await AsyncStorage.setItem('user', JSON.stringify(userData));

    if (userData.preferredLanguage) {
      await setLanguage(userData.preferredLanguage);
    }

    setUser(userData);
    return userData;
  };

  const register = async (data) => {
    let userData = null;

    try {
      const res = await api.post(ENDPOINTS.REGISTER, data);
      const { user: serverUser, accessToken, refreshToken } = res.data.data;
      userData = serverUser;

      await AsyncStorage.setItem('accessToken', accessToken);
      await AsyncStorage.setItem('refreshToken', refreshToken);

      try {
        upsertLocalUser({ ...serverUser, password: data.password });
      } catch (_) {}
    } catch (apiError) {
      if (apiError?.response) {
        const msg = apiError.response.data?.message || 'Registration failed.';
        throw new Error(msg);
      }

      try {
        userData = createLocalUser(data);
      } catch (error) {
        if (error?.message?.includes('UNIQUE constraint failed')) {
          throw new Error('An account with this email already exists.');
        }
        throw error;
      }
    }

    saveLocalProfile(userData);
    if (data.boat) {
      saveLocalBoat(data.boat, userData.id);
    }
    await AsyncStorage.setItem('user', JSON.stringify(userData));

    setUser(userData);
    return userData;
  };

  const logout = async () => {
    try { clearCachedBoats(); } catch (_) {}
    await AsyncStorage.multiRemove(['accessToken', 'refreshToken', 'user']);
    setUser(null);
  };

  const updateUser = async (updatedUser) => {
    const merged = { ...user, ...updatedUser };
    await AsyncStorage.setItem('user', JSON.stringify(merged));
    setUser(merged);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, updateUser }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
};
