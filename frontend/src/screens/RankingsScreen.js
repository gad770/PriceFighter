import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, FlatList, StyleSheet, RefreshControl, TouchableOpacity } from 'react-native';
import { MaterialCommunityIcons } from 'react-native-vector-icons';
import { rankingsApi } from '../api/client';
import { useTheme } from '../context/ThemeContext';
import { theme } from '../theme';

export function RankingsScreen() {
  const dynamicTheme = useTheme();
  const [period, setPeriod] = useState('weekly');
  const [rankings, setRankings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadRankings = useCallback(async () => {
    try {
      const res = await rankingsApi.get({ period });
      setRankings(res.rankings || []);
    } catch (err) {
      console.error('Rankings error:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [period]);

  useEffect(() => {
    loadRankings();
  }, [loadRankings]);

  const onRefresh = () => {
    setRefreshing(true);
    loadRankings();
  };

  const periods = [
    { label: 'שבועי', value: 'weekly' },
    { label: 'חודשי', value: 'monthly' },
    { label: 'רבעוני', value: 'quarterly' },
  ];

  const getMedalColor = (rank) => {
    if (rank === 1) return '#FFD700';
    if (rank === 2) return '#C0C0C0';
    if (rank === 3) return '#CD7F32';
    return theme.colors.textLight;
  };

  return (
    <View style={[styles.container, { backgroundColor: dynamicTheme.colors?.background }]}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>🏆 דירוג רשתות</Text>
        <Text style={styles.headerSubtitle}>מי הכי זולה באזורך?</Text>
      </View>

      <View style={styles.periodRow}>
        {periods.map((p) => (
          <TouchableOpacity
            key={p.value}
            style={[styles.periodChip, period === p.value && styles.periodChipActive]}
            onPress={() => { setPeriod(p.value); setLoading(true); }}
          >
            <Text style={[styles.periodText, period === p.value && styles.periodTextActive]}>
              {p.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <FlatList
        data={rankings}
        keyExtractor={(item) => item.chainId}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        ListEmptyComponent={
          <View style={styles.empty}>
            <MaterialCommunityIcons name="trophy-outline" size={48} color={theme.colors.textLight} />
            <Text style={styles.emptyText}>אין עדיין נתוני דירוג</Text>
            <Text style={styles.emptySubtext}>הדירוג מתעדכן ככל שעולים מחירים מאומתים</Text>
          </View>
        }
        renderItem={({ item }) => (
          <View style={styles.rankCard}>
            <View style={[styles.rankBadge, { backgroundColor: getMedalColor(item.rank) }]}>
              <Text style={styles.rankNumber}>{item.rank}</Text>
            </View>
            <View style={styles.rankInfo}>
              <Text style={styles.chainName}>{item.chainName}</Text>
              <Text style={styles.productsTracked}>{item.productsTracked} מוצרים במעקב</Text>
            </View>
            <View style={styles.scoreContainer}>
              <Text style={[styles.score, item.score <= 100 && styles.scoreGood, item.score > 100 && styles.scoreBad]}>
                {item.score}
              </Text>
              <Text style={styles.scoreLabel}>נקודות</Text>
            </View>
          </View>
        )}
      />

      <View style={styles.legend}>
        <Text style={styles.legendTitle}>איך מחושב הדירוג?</Text>
        <Text style={styles.legendText}>• 100 = ממוצע השוק</Text>
        <Text style={styles.legendText}>• מתחת ל-100 = זול יותר מהממוצע 🟢</Text>
        <Text style={styles.legendText}>• מעל 100 = יקר יותר מהממוצר 🔴</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  header: { backgroundColor: theme.colors.primary, padding: theme.spacing.lg, alignItems: 'center' },
  headerTitle: { fontSize: theme.fontSize.xxl, fontWeight: 'bold', color: '#fff' },
  headerSubtitle: { fontSize: theme.fontSize.sm, color: theme.colors.primaryLight, marginTop: theme.spacing.xs },
  periodRow: { flexDirection: 'row', justifyContent: 'center', padding: theme.spacing.md, gap: theme.spacing.sm },
  periodChip: { paddingHorizontal: theme.spacing.lg, paddingVertical: theme.spacing.sm, borderRadius: 20, backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.border },
  periodChipActive: { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary },
  periodText: { fontSize: theme.fontSize.sm, color: theme.colors.textSecondary },
  periodTextActive: { color: '#fff', fontWeight: 'bold' },
  rankCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surface,
    marginHorizontal: theme.spacing.md,
    marginBottom: theme.spacing.sm,
    borderRadius: theme.borderRadius.lg,
    padding: theme.spacing.md,
  },
  rankBadge: { width: 44, height: 44, borderRadius: 22, justifyContent: 'center', alignItems: 'center' },
  rankNumber: { fontSize: theme.fontSize.lg, fontWeight: 'bold', color: '#fff' },
  rankInfo: { flex: 1, marginLeft: theme.spacing.md },
  chainName: { fontSize: theme.fontSize.md, fontWeight: 'bold', color: theme.colors.text },
  productsTracked: { fontSize: theme.fontSize.xs, color: theme.colors.textSecondary, marginTop: 2 },
  scoreContainer: { alignItems: 'center' },
  score: { fontSize: theme.fontSize.xl, fontWeight: 'bold', color: theme.colors.text },
  scoreGood: { color: theme.colors.success },
  scoreBad: { color: theme.colors.danger },
  scoreLabel: { fontSize: 10, color: theme.colors.textLight },
  empty: { alignItems: 'center', padding: theme.spacing.xl, marginTop: theme.spacing.xl },
  emptyText: { fontSize: theme.fontSize.lg, color: theme.colors.text, marginTop: theme.spacing.md },
  emptySubtext: { fontSize: theme.fontSize.sm, color: theme.colors.textSecondary, marginTop: theme.spacing.xs, textAlign: 'center' },
  legend: { padding: theme.spacing.lg, margin: theme.spacing.md, backgroundColor: theme.colors.surface, borderRadius: theme.borderRadius.md },
  legendTitle: { fontSize: theme.fontSize.sm, fontWeight: 'bold', color: theme.colors.text, marginBottom: theme.spacing.xs },
  legendText: { fontSize: theme.fontSize.xs, color: theme.colors.textSecondary, marginTop: 2 },
});
