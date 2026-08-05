import React, { useState, useEffect } from 'react';
import { Platform, View, Text, TextInput, Button, StyleSheet, Alert } from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { theme } from '../../theme';

function showAlert(title, message) {
  if (Platform.OS === 'web') {
    window.alert(title + ': ' + message);
  } else {
    Alert.alert(title, message);
  }
}

export function OtpScreen({ route, navigation }) {
  const { phone, displayName, devCode } = route.params;
  const [code, setCode] = useState(devCode || '');
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();

  const handleVerify = async (verifyCode) => {
    const c = verifyCode || code;
    if (!c || c.length !== 6) {
      showAlert('שגיאה', 'הזן קוד בן 6 ספרות');
      return;
    }

    setLoading(true);
    try {
      await login(phone, c, displayName);
    } catch (err) {
      showAlert('שגיאה', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (devCode) {
      handleVerify(devCode);
    }
  }, []);

  return (
    <View style={styles.container}>
      <Text style={styles.title}>קוד אימות</Text>
      <Text style={styles.subtitle}>הזן את הקוד שנשלח ל-{phone}</Text>
      <TextInput
        style={styles.codeInput}
        placeholder="000000"
        placeholderTextColor={theme.colors.textLight}
        value={code}
        onChangeText={setCode}
        keyboardType="number-pad"
        maxLength={6}
        textAlign="center"
      />
      <Button
        title={loading ? 'מאמת...' : 'אימות'}
        onPress={handleVerify}
        disabled={loading}
        color={theme.colors.primary}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
    justifyContent: 'center',
    padding: theme.spacing.xl,
  },
  title: {
    fontSize: theme.fontSize.xxl,
    fontWeight: 'bold',
    color: theme.colors.text,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: theme.fontSize.md,
    color: theme.colors.textSecondary,
    textAlign: 'center',
    marginBottom: theme.spacing.xl,
  },
  codeInput: {
    borderWidth: 2,
    borderColor: theme.colors.primary,
    borderRadius: theme.borderRadius.md,
    padding: theme.spacing.lg,
    marginBottom: theme.spacing.lg,
    fontSize: 28,
    letterSpacing: 8,
    color: theme.colors.text,
    backgroundColor: theme.colors.surface,
  },
});
