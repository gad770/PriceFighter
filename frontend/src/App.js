import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer } from '@react-navigation/native';
import { Provider as PaperProvider } from 'react-native-paper';
import { View, Text, ActivityIndicator, Platform, TouchableOpacity, StyleSheet } from 'react-native';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LocationProvider } from './context/LocationContext';
import { ThemeProvider } from './context/ThemeContext';
import { AppNavigator } from './navigation/AppNavigator';
import { AuthNavigator } from './navigation/AuthNavigator';
import { theme } from './theme';

if (Platform.OS === 'web') {
  const style = document.createElement('style');
  style.textContent = `
    html, body { margin: 0; padding: 0; height: 100vh; overflow: hidden; }
    #root { height: 100vh; overflow: hidden; }
  `;
  document.head.appendChild(style);
}

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('App Error:', error, errorInfo);
    this.setState({ errorInfo });
  }

  render() {
    if (this.state.hasError) {
      return React.createElement('div', { style: { padding: 20, fontFamily: 'monospace', fontSize: 14 } },
        React.createElement('h2', { style: { color: 'red' } }, 'App Error'),
        React.createElement('pre', { style: { whiteSpace: 'pre-wrap', color: 'red' } }, String(this.state.error)),
        React.createElement('pre', { style: { whiteSpace: 'pre-wrap', fontSize: 12 } }, String(this.state.errorInfo?.componentStack || '')),
        React.createElement('button', { onClick: () => this.setState({ hasError: false, error: null, errorInfo: null }) }, 'Retry')
      );
    }
    return this.props.children;
  }
}

const DB_CREATED_DATE = new Date('2026-08-05');
const DB_EXPIRY_DAYS = 90;
const REMINDER_DAYS_BEFORE = 7;

function DbExpiryBanner() {
  const [dismissed, setDismissed] = React.useState(false);
  if (dismissed) return null;

  const now = new Date();
  const expiryDate = new Date(DB_CREATED_DATE);
  expiryDate.setDate(expiryDate.getDate() + DB_EXPIRY_DAYS);
  const reminderDate = new Date(expiryDate);
  reminderDate.setDate(reminderDate.getDate() - REMINDER_DAYS_BEFORE);

  if (now < reminderDate || now > expiryDate) return null;

  const daysLeft = Math.ceil((expiryDate - now) / (1000 * 60 * 60 * 24));

  return (
    <View style={styles.banner}>
      <Text style={styles.bannerText}>
        אזהרה: מסד הנתונים יפוג בעוד {daysLeft} ימים! יש לשדרג את Render למנוע מחיקת נתונים.
      </Text>
      <TouchableOpacity onPress={() => setDismissed(true)}>
        <Text style={styles.bannerClose}>X</Text>
      </TouchableOpacity>
    </View>
  );
}

function RootNavigator() {
  const { user, loading } = useAuth();

  if (loading) {
    return React.createElement(View, { style: { flex: 1, justifyContent: 'center', alignItems: 'center' } },
      React.createElement(ActivityIndicator, { size: 'large', color: '#2563EB' }),
      React.createElement(Text, { style: { marginTop: 10 } }, 'Loading...')
    );
  }

  return (
    <>
      <DbExpiryBanner />
      {user ? <AppNavigator /> : <AuthNavigator />}
    </>
  );
}

export default function App() {
  const wrapperStyle = Platform.OS === 'web' ? { height: '100vh' } : { flex: 1 };
  return (
    <View style={wrapperStyle}>
      <ErrorBoundary>
        <PaperProvider>
          <ThemeProvider>
            <AuthProvider>
              <LocationProvider>
                <NavigationContainer>
                  <StatusBar style="light" />
                  <RootNavigator />
                </NavigationContainer>
              </LocationProvider>
            </AuthProvider>
          </ThemeProvider>
        </PaperProvider>
      </ErrorBoundary>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    backgroundColor: '#dc2626',
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  bannerText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: 'bold',
    flex: 1,
  },
  bannerClose: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
    paddingHorizontal: 8,
  },
});
