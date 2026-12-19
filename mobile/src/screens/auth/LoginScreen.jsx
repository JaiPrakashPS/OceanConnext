import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ActivityIndicator,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import {
  Compass,
  Mail,
  Lock,
  Eye,
  EyeOff,
  LogIn,
  AlertCircle,
  ShieldCheck,
  Anchor,
  BadgeCheck,
  Info,
} from 'lucide-react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from '../../store/AuthContext';
import { setLanguage } from '../../i18n';
import { COLORS, RADIUS, SHADOWS } from '../../constants/colors';

export default function LoginScreen({ navigation }) {
  const { login, logout } = useAuth();
  const [lang, setLang] = useState('ta');
  const [role, setRole] = useState('fisherman');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const labels = {
    en: {
      welcome: 'Welcome Back',
      subtitle: 'Sign in to access marine navigation & safety',
      emailPlaceholder: 'Enter your email',
      passwordPlaceholder: 'Enter your password',
      signIn: 'Sign In',
      forgotPassword: 'Forgot Password?',
      noAccount: "Don't have an account?",
      register: 'Register',
      fisherman: 'Fisherman',
      officer: 'Officer',
      emailLabel: 'Email Address',
      passwordLabel: 'Password',
    },
    ta: {
      welcome: 'மீண்டும் வரவேற்கிறோம்',
      subtitle: 'தொடர உள்நுழைக',
      emailPlaceholder: 'மின்னஞ்சல் உள்ளிடுக',
      passwordPlaceholder: 'கடவுச்சொல் உள்ளிடுக',
      signIn: 'உள்நுழை',
      forgotPassword: 'கடவுச்சொல் மறந்தீர்களா?',
      noAccount: 'கணக்கு இல்லையா?',
      register: 'பதிவு செய்யுங்கள்',
      fisherman: 'மீனவர்',
      officer: 'அதிகாரி',
      emailLabel: 'மின்னஞ்சல்',
      passwordLabel: 'கடவுச்சொல்',
    },
  };
  const L = labels[lang];

  const switchLang = async (l) => {
    setLang(l);
    await setLanguage(l);
    await AsyncStorage.setItem('preferredLanguage', l);
  };

  const handleLogin = async () => {
    setError('');
    if (!email.trim()) { setError('Please enter your email.'); return; }
    if (!password) { setError('Please enter your password.'); return; }
    try {
      setLoading(true);
      const user = await login(email.trim().toLowerCase(), password);
      if (role === 'officer' && user.role !== 'officer') {
        await logout();
        setError('This account is not authorized for the Fisheries Officer app.');
        return;
      }
      if (role === 'fisherman' && user.role !== 'fisherman') {
        await logout();
        setError('Select the Officer option to sign in with this account.');
        return;
      }
    } catch (err) {
      setError(err?.response?.data?.message || err?.message || 'Login failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {/* Marine Gradient Hero */}
          <LinearGradient colors={[COLORS.navy, COLORS.oceanBlue]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.heroBanner}>
            <View style={styles.langRow}>
              <TouchableOpacity style={[styles.langBtn, lang === 'en' && styles.langBtnActive]} onPress={() => switchLang('en')}>
                <Text style={[styles.langText, lang === 'en' && styles.langTextActive]}>ENG</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.langBtn, lang === 'ta' && styles.langBtnActive]} onPress={() => switchLang('ta')}>
                <Text style={[styles.langText, lang === 'ta' && styles.langTextActive]}>தமிழ்</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.heroCenter}>
              <View style={styles.logoCircle}>
                <Image source={require('../../../assets/logo1.png')} style={{ width: 58, height: 58 }} resizeMode="contain" />
              </View>
              <Text style={styles.appName}>OceanConnect</Text>
              <Text style={[styles.appTagline, { textAlign: 'center', paddingHorizontal: 16 }]}>A Smart Fisheries Resource Management and Fishermen Safety System</Text>
            </View>
          </LinearGradient>

          <View style={styles.body}>
            {/* Role Selector */}
            <View style={styles.roleRow}>
              <TouchableOpacity
                style={[styles.roleBtn, role === 'fisherman' && styles.roleBtnActive]}
                onPress={() => setRole('fisherman')}
              >
                <Anchor size={18} color={role === 'fisherman' ? COLORS.oceanBlue : COLORS.slate} />
                <Text style={[styles.roleText, role === 'fisherman' && styles.roleTextActive]}>{L.fisherman}</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.roleBtn, role === 'officer' && styles.roleBtnOfficer]}
                onPress={() => setRole('officer')}
              >
                <BadgeCheck size={18} color={role === 'officer' ? COLORS.teal : COLORS.slate} />
                <Text style={[styles.roleText, role === 'officer' && styles.roleTextOfficer]}>{L.officer}</Text>
              </TouchableOpacity>
            </View>

            {/* Login Card */}
            <View style={styles.card}>
              <Text style={styles.cardTitle}>{L.welcome}</Text>
              <Text style={styles.cardSubtitle}>{L.subtitle}</Text>

              {!!error && (
                <View style={styles.errorBanner}>
                  <AlertCircle size={16} color={COLORS.danger} />
                  <Text style={styles.errorText}>{error}</Text>
                </View>
              )}

              <View style={styles.inputGroup}>
                <Text style={styles.label}>{L.emailLabel}</Text>
                <View style={styles.inputWrapper}>
                  <Mail size={18} color={COLORS.slate} />
                  <TextInput
                    style={styles.input}
                    placeholder={L.emailPlaceholder}
                    placeholderTextColor={COLORS.slate}
                    value={email}
                    onChangeText={(v) => { setEmail(v); setError(''); }}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                  />
                </View>
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.label}>{L.passwordLabel}</Text>
                <View style={styles.inputWrapper}>
                  <Lock size={18} color={COLORS.slate} />
                  <TextInput
                    style={[styles.input, { flex: 1 }]}
                    placeholder={L.passwordPlaceholder}
                    placeholderTextColor={COLORS.slate}
                    value={password}
                    onChangeText={(v) => { setPassword(v); setError(''); }}
                    secureTextEntry={!showPassword}
                    autoCapitalize="none"
                    onSubmitEditing={handleLogin}
                  />
                  <TouchableOpacity onPress={() => setShowPassword((p) => !p)} style={styles.eyeBtn}>
                    {showPassword ? <Eye size={18} color={COLORS.slate} /> : <EyeOff size={18} color={COLORS.slate} />}
                  </TouchableOpacity>
                </View>
              </View>

              <TouchableOpacity style={styles.forgotRow} onPress={() => navigation.navigate('ForgotPassword')}>
                <Text style={styles.forgotText}>{L.forgotPassword}</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.loginBtn, role === 'officer' && styles.loginBtnOfficer, loading && { opacity: 0.65 }]}
                onPress={handleLogin}
                disabled={loading}
                activeOpacity={0.85}
              >
                {loading ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <>
                    <LogIn size={18} color="#fff" />
                    <Text style={styles.loginBtnText}>{L.signIn}</Text>
                  </>
                )}
              </TouchableOpacity>

              {role === 'fisherman' && (
                <View style={styles.registerRow}>
                  <Text style={styles.registerPrompt}>{L.noAccount} </Text>
                  <TouchableOpacity onPress={() => navigation.navigate('Register')}>
                    <Text style={styles.registerLink}>{L.register}</Text>
                  </TouchableOpacity>
                </View>
              )}

              {role === 'officer' && (
                <View style={styles.officerNote}>
                  <Info size={14} color={COLORS.slate} />
                  <Text style={styles.officerNoteText}>
                    {lang === 'ta' ? 'அதிகாரி கணக்கை நிர்வாகி உருவாக்குவார்' : 'Officer accounts are created by admin'}
                  </Text>
                </View>
              )}
            </View>

            <View style={styles.footer}>
              <ShieldCheck size={14} color={COLORS.slate} />
              <Text style={styles.footerText}>
                {lang === 'ta' ? 'பாதுகாப்பான கடல்சார் இணைப்பு' : 'Secured Marine-Tech Connectivity'}
              </Text>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.iceWhite },
  flex: { flex: 1 },
  scroll: { flexGrow: 1, paddingBottom: 32 },
  heroBanner: {
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 38,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  langRow: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
  langBtn: {
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  langBtnActive: { backgroundColor: COLORS.pureWhite, borderColor: COLORS.pureWhite },
  langText: { color: '#E2E8F0', fontSize: 12, fontWeight: '700' },
  langTextActive: { color: COLORS.navy },
  heroCenter: { alignItems: 'center', marginTop: 14 },
  logoCircle: {
    width: 68,
    height: 68,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  appName: { fontSize: 26, fontWeight: '800', color: '#FFFFFF', letterSpacing: 0.4 },
  appTagline: { fontSize: 13, fontWeight: '500', color: COLORS.seaMist, marginTop: 4 },
  body: { paddingHorizontal: 20, marginTop: -20 },
  roleRow: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  roleBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    backgroundColor: COLORS.pureWhite,
    ...SHADOWS.sm,
  },
  roleBtnActive: { borderColor: COLORS.oceanBlue, backgroundColor: COLORS.seaMist },
  roleBtnOfficer: { borderColor: COLORS.teal, backgroundColor: COLORS.seaMist },
  roleText: { fontSize: 14, fontWeight: '700', color: COLORS.slate },
  roleTextActive: { color: COLORS.navy },
  roleTextOfficer: { color: COLORS.navy },
  card: {
    backgroundColor: COLORS.pureWhite,
    borderRadius: RADIUS.lg,
    padding: 22,
    borderWidth: 1,
    borderColor: COLORS.border,
    ...SHADOWS.md,
  },
  cardTitle: { fontSize: 20, fontWeight: '700', color: COLORS.navy, marginBottom: 2 },
  cardSubtitle: { fontSize: 13, color: COLORS.slate, marginBottom: 18 },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    borderRadius: RADIUS.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 14,
    gap: 8,
  },
  errorText: { color: '#991B1B', fontSize: 13, flex: 1, fontWeight: '500' },
  inputGroup: { marginBottom: 14 },
  label: { fontSize: 12, fontWeight: '700', color: COLORS.textPrimary, marginBottom: 6 },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.iceWhite,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    height: 50,
    gap: 10,
  },
  input: { flex: 1, color: COLORS.textPrimary, fontSize: 15, height: '100%' },
  eyeBtn: { padding: 4 },
  forgotRow: { alignSelf: 'flex-end', marginBottom: 18, marginTop: -2 },
  forgotText: { color: COLORS.oceanBlue, fontSize: 13, fontWeight: '600' },
  loginBtn: {
    backgroundColor: COLORS.oceanBlue,
    borderRadius: RADIUS.md,
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    ...SHADOWS.primary,
    marginBottom: 14,
  },
  loginBtnOfficer: { backgroundColor: COLORS.teal },
  loginBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  registerRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginTop: 4 },
  registerPrompt: { color: COLORS.slate, fontSize: 13 },
  registerLink: { color: COLORS.oceanBlue, fontSize: 13, fontWeight: '700' },
  officerNote: { flexDirection: 'row', alignItems: 'center', gap: 6, justifyContent: 'center', marginTop: 8 },
  officerNoteText: { color: COLORS.slate, fontSize: 12 },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 20 },
  footerText: { color: COLORS.slate, fontSize: 12 },
});
