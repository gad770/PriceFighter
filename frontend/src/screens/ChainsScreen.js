import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity, TextInput, ActivityIndicator } from 'react-native';
import { MaterialCommunityIcons } from 'react-native-vector-icons';
import { useLocation } from '../context/LocationContext';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { chainsApi } from '../api/client';
import { theme, formatDistance } from '../theme';

export function ChainsScreen({ navigation }) {
  const dynamicTheme = useTheme();
  const { canModerate } = useAuth();
  const { location } = useLocation();
  const [chains, setChains] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');

  const loadChains = useCallback(async () => {
    try {
      const params = {};
      if (location) {
        params.lat = location.lat;
        params.lng = location.lng;
        params.radius = 25;
        params.sort = 'distance';
      }
      if (search) params.search = search;
      const res = await chainsApi.list(params);
      setChains(res.chains || []);
    } catch (err) {
      console.error('Chains error:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [location, search]);

  useEffect(() => {
    const timer = setTimeout(loadChains, 300);
    return () => clearTimeout(timer);
  }, [loadChains]);

  const onRefresh = () => {
    setRefreshing(true);
    loadChains();
  };

  return (
    <View style={[styles.container, { backgroundColor: dynamicTheme.colors?.background }]}>
      <View style={styles.searchBar}>
        <MaterialCommunityIcons name="magnify" size={20} color={theme.colors.textLight} />
        <TextInput
          style={styles.searchInput}
          placeholder="חפש רשת..."
          placeholderTextColor={theme.colors.textLight}
          value={search}
          onChangeText={setSearch}
          textAlign="right"
        />
      </View>

      {canModerate && (
        <TouchableOpacity
          style={styles.addButton}
          onPress={() => navigation.navigate('AddChain')}
        >
          <MaterialCommunityIcons name="plus" size={20} color={theme.colors.primary} />
          <Text style={styles.addButtonText}>הוסף רשת חדשה</Text>
        </TouchableOpacity>
      )}

      {loading ? (
        <ActivityIndicator size="large" color={theme.colors.primary} style={{ marginTop: theme.spacing.xl }} />
      ) : (
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 20 }}>
          {chains.length === 0 && (
            <View style={styles.empty}>
              <Text style={styles.emptyText}>לא נמצאו רשתות</Text>
            </View>
          )}
          {chains.map((item) => (
            <TouchableOpacity
              key={item.id}
              style={styles.chainCard}
              onPress={() => navigation.navigate('ChainDetail', { id: item.id, name: item.name })}
            >
              <View style={styles.chainIcon}>
                <MaterialCommunityIcons name="store" size={28} color={theme.colors.primary} />
              </View>
              <View style={styles.chainInfo}>
                <Text style={styles.chainName}>{item.name}</Text>
                <Text style={styles.chainMeta}>{item.productCount} מוצרים מאומתים</Text>
                {item.distance !== null && (
                  <Text style={styles.chainDistance}>{formatDistance(item.distance)} ממך</Text>
                )}
              </View>
              {item.isOfficial && (
                <View style={styles.officialBadge}>
                  <Text style={styles.officialText}>רשמי</Text>
                </View>
              )}
              <MaterialCommunityIcons name="chevron-left" size={24} color={theme.colors.textLight} />
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surface,
    margin: theme.spacing.md,
    paddingHorizontal: theme.spacing.md,
    borderRadius: theme.borderRadius.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  searchInput: { flex: 1, padding: theme.spacing.md, fontSize: theme.fontSize.md, color: theme.colors.text },
  addButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: theme.spacing.md,
    marginBottom: theme.spacing.md,
    padding: theme.spacing.md,
    borderWidth: 2,
    borderColor: theme.colors.primary,
    borderRadius: theme.borderRadius.md,
    borderStyle: 'dashed',
    gap: theme.spacing.xs,
  },
  addButtonText: { color: theme.colors.primary, fontSize: theme.fontSize.md, fontWeight: 'bold' },
  chainCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surface,
    marginHorizontal: theme.spacing.md,
    marginBottom: theme.spacing.sm,
    borderRadius: theme.borderRadius.lg,
    padding: theme.spacing.md,
  },
  chainIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: theme.colors.primaryLight,
    justifyContent: 'center',
    alignItems: 'center',
  },
  chainInfo: { flex: 1, marginLeft: theme.spacing.md },
  chainName: { fontSize: theme.fontSize.md, fontWeight: 'bold', color: theme.colors.text },
  chainMeta: { fontSize: theme.fontSize.xs, color: theme.colors.textSecondary, marginTop: 2 },
  chainDistance: { fontSize: theme.fontSize.xs, color: theme.colors.primary, marginTop: 2 },
  officialBadge: { backgroundColor: theme.colors.gold, borderRadius: 6, paddingHorizontal: theme.spacing.xs, paddingVertical: 2, marginRight: theme.spacing.sm },
  officialText: { color: '#fff', fontSize: 10, fontWeight: 'bold' },
  empty: { alignItems: 'center', padding: theme.spacing.xl, marginTop: theme.spacing.xl },
  emptyText: { fontSize: theme.fontSize.lg, color: theme.colors.textSecondary },
});
