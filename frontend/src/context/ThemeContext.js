import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { theme as baseTheme } from '../theme';

const THEME_SETTINGS_KEY = 'app_theme_settings';

const ThemeContext = createContext(null);

const FONT_SIZES = {
  small: { xs: 14, sm: 16, md: 18, lg: 20, xl: 24, xxl: 30, title: 34 },
  medium: { xs: 16, sm: 18, md: 20, lg: 22, xl: 26, xxl: 32, title: 38 },
  large: { xs: 18, sm: 20, md: 22, lg: 24, xl: 30, xxl: 38, title: 44 },
};

const FONT_WEIGHTS = {
  normal: 'normal',
  bold: 'bold',
};

const BACKGROUNDS = {
  light: '#F8FAFC',
  warm: '#FFE8D6',
  cool: '#D6E8FF',
  dark: '#1E293B',
  red: '#FECACA',
  yellow: '#FEF08A',
  green: '#BBF7D0',
};

const FONT_COLORS = {
  dark: '#1E293B',
  white: '#FFFFFF',
  blue: '#2563EB',
  red: '#DC2626',
  green: '#16A34A',
  purple: '#7C3AED',
};

export function ThemeProvider({ children }) {
  const [fontSizeKey, setFontSizeKey] = useState('medium');
  const [fontWeightKey, setFontWeightKey] = useState('normal');
  const [backgroundKey, setBackgroundKey] = useState('light');
  const [fontColorKey, setFontColorKey] = useState('dark');

  useEffect(() => {
    (async () => {
      try {
        const saved = await AsyncStorage.getItem(THEME_SETTINGS_KEY);
        if (saved) {
          const s = JSON.parse(saved);
          if (s.fontSizeKey) setFontSizeKey(s.fontSizeKey);
          if (s.fontWeightKey) setFontWeightKey(s.fontWeightKey);
          if (s.backgroundKey) setBackgroundKey(s.backgroundKey);
          if (s.fontColorKey) setFontColorKey(s.fontColorKey);
        }
      } catch (e) {
        console.error('Theme load error:', e);
      }
    })();
  }, []);

  const saveSettings = useCallback(async (key, value) => {
    try {
      const current = {
        fontSizeKey,
        fontWeightKey,
        backgroundKey,
        fontColorKey,
        [key]: value,
      };
      await AsyncStorage.setItem(THEME_SETTINGS_KEY, JSON.stringify(current));
    } catch (e) {
      console.error('Theme save error:', e);
    }
  }, [fontSizeKey, fontWeightKey, backgroundKey, fontColorKey]);

  const changeFontSize = useCallback((key) => {
    setFontSizeKey(key);
    saveSettings('fontSizeKey', key);
  }, [saveSettings]);

  const changeFontWeight = useCallback((key) => {
    setFontWeightKey(key);
    saveSettings('fontWeightKey', key);
  }, [saveSettings]);

  const changeBackground = useCallback((key) => {
    setBackgroundKey(key);
    saveSettings('backgroundKey', key);
  }, [saveSettings]);

  const changeFontColor = useCallback((key) => {
    setFontColorKey(key);
    saveSettings('fontColorKey', key);
  }, [saveSettings]);

  const isDarkBg = backgroundKey === 'dark';
  const dynamicTheme = {
    ...baseTheme,
    colors: {
      ...baseTheme.colors,
      background: BACKGROUNDS[backgroundKey] || BACKGROUNDS.light,
      surface: isDarkBg ? '#334155' : '#FFFFFF',
      text: isDarkBg ? '#F1F5F9' : (FONT_COLORS[fontColorKey] || baseTheme.colors.text),
      textSecondary: isDarkBg ? '#94A3B8' : baseTheme.colors.textSecondary,
      textLight: isDarkBg ? '#64748B' : baseTheme.colors.textLight,
      border: isDarkBg ? '#475569' : baseTheme.colors.border,
    },
    fontSize: FONT_SIZES[fontSizeKey] || FONT_SIZES.medium,
    fontWeight: FONT_WEIGHTS[fontWeightKey] || 'normal',
    settings: {
      fontSizeKey,
      fontWeightKey,
      backgroundKey,
      fontColorKey,
      fontSizes: Object.keys(FONT_SIZES),
      fontWeightOptions: Object.keys(FONT_WEIGHTS),
      backgroundOptions: Object.keys(BACKGROUNDS),
      fontColorOptions: Object.keys(FONT_COLORS),
      backgroundLabels: { light: 'בהיר', warm: 'חם', cool: 'קריר', dark: 'כהה', red: 'אדום', yellow: 'צהוב', green: 'ירוק' },
      fontSizeLabels: { small: 'קטן', medium: 'בינוני', large: 'גדול' },
      fontWeightLabels: { normal: 'רגיל', bold: 'מודגש' },
      fontColorLabels: { dark: 'כהה', white: 'לבן', blue: 'כחול', red: 'אדום', green: 'ירוק', purple: 'סגול' },
    },
    changeFontSize,
    changeFontWeight,
    changeBackground,
    changeFontColor,
  };

  return (
    <ThemeContext.Provider value={dynamicTheme}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    return {
      ...baseTheme,
      settings: {
        fontSizeKey: 'medium',
        fontWeightKey: 'normal',
        backgroundKey: 'light',
        fontColorKey: 'dark',
        fontSizes: ['small', 'medium', 'large'],
        fontWeightOptions: ['normal', 'bold'],
        backgroundOptions: ['light', 'warm', 'cool', 'dark', 'red', 'yellow', 'green'],
        fontColorOptions: ['dark', 'white', 'blue', 'red', 'green', 'purple'],
        backgroundLabels: { light: 'בהיר', warm: 'חם', cool: 'קריר', dark: 'כהה', red: 'אדום', yellow: 'צהוב', green: 'ירוק' },
        fontSizeLabels: { small: 'קטן', medium: 'בינוני', large: 'גדול' },
        fontWeightLabels: { normal: 'רגיל', bold: 'מודגש' },
        fontColorLabels: { dark: 'כהה', white: 'לבן', blue: 'כחול', red: 'אדום', green: 'ירוק', purple: 'סגול' },
      },
      fontWeight: 'normal',
      changeFontSize: () => { },
      changeFontWeight: () => { },
      changeBackground: () => { },
      changeFontColor: () => { },
    };
  }
  return ctx;
}
