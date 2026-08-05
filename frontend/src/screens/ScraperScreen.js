import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, FlatList, StyleSheet, RefreshControl, TouchableOpacity, ActivityIndicator, ScrollView, Alert } from 'react-native';
import { MaterialCommunityIcons } from 'react-native-vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { scraperApi } from '../api/client';
import { useTheme } from '../context/ThemeContext';
import { theme as staticTheme } from '../theme';

const PRIORITY_STORAGE_KEY = 'scraper_priority_order';

export function ScraperScreen() {
  const theme = useTheme();
  const [tab, setTab] = useState('networks'); // networks | priority
  const [chains, setChains] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [running, setRunning] = useState(null);
  const [priorityOrder, setPriorityOrder] = useState([]);

  const loadData = useCallback(async () => {
    try {
      const [chainsRes, statusRes] = await Promise.all([
        scraperApi.chains(),
        scraperApi.status(),
      ]);
      setChains(chainsRes.chains || []);
      setJobs(statusRes.latestJobs || []);
      setStats(statusRes.stats || null);

      // Load saved priority order from AsyncStorage
      const saved = await AsyncStorage.getItem(PRIORITY_STORAGE_KEY);
      if (saved) {
        const savedOrder = JSON.parse(saved);
        const allKeys = (chainsRes.chains || []).map((c) => c.key);
        // Put saved order first, then any new chains not in saved order
        const ordered = savedOrder.filter((k) => allKeys.includes(k));
        const remaining = allKeys.filter((k) => !ordered.includes(k));
        setPriorityOrder([...ordered, ...remaining]);
      } else {
        setPriorityOrder((chainsRes.chains || []).map((c) => c.key));
      }
    } catch (err) {
      console.error('Scraper load error:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const runChain = async (chainKey) => {
    setRunning(chainKey);
    try {
      await scraperApi.runChain(chainKey, { maxFiles: 0, fileType: 'PriceFull' });
      setTimeout(() => loadData(), 3000);
    } catch (err) {
      console.error('Run error:', err);
    } finally {
      setRunning(null);
    }
  };

  const runAll = async () => {
    setRunning('all');
    try {
      await scraperApi.runAll({ maxFiles: 0, fileType: 'PriceFull' });
      setTimeout(() => loadData(), 5000);
    } catch (err) {
      console.error('Run all error:', err);
    } finally {
      setRunning(null);
    }
  };

  const runOrdered = async () => {
    setRunning('ordered');
    try {
      await scraperApi.runOrdered({ maxFiles: 0, fileType: 'PriceFull', order: priorityOrder });
      Alert.alert('התחילה שאיבה', `שאיבת נתונים לפי הסדר שהגדרת:\n${priorityOrder.map((k, i) => `${i + 1}. ${chains.find((c) => c.key === k)?.name || k}`).join('\n')}`);
      setTimeout(() => loadData(), 5000);
    } catch (err) {
      console.error('Run ordered error:', err);
    } finally {
      setRunning(null);
    }
  };

  const moveUp = (index) => {
    if (index === 0) return;
    const newOrder = [...priorityOrder];
    [newOrder[index - 1], newOrder[index]] = [newOrder[index], newOrder[index - 1]];
    setPriorityOrder(newOrder);
    AsyncStorage.setItem(PRIORITY_STORAGE_KEY, JSON.stringify(newOrder));
  };

  const moveDown = (index) => {
    if (index === priorityOrder.length - 1) return;
    const newOrder = [...priorityOrder];
    [newOrder[index], newOrder[index + 1]] = [newOrder[index + 1], newOrder[index]];
    setPriorityOrder(newOrder);
    AsyncStorage.setItem(PRIORITY_STORAGE_KEY, JSON.stringify(newOrder));
  };

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: theme.colors?.background }]}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
      </View>
    );
  }

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.colors?.background }]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadData(); }} />}
    >
      <View style={styles.header}>
        <Text style={styles.title}>שאיבת נתונים</Text>
        <Text style={styles.subtitle}>הורדת מחירים מרשתות השיווק</Text>
      </View>

      {/* Tabs */}
      <View style={styles.tabsRow}>
        <TouchableOpacity
          style={[styles.tab, tab === 'networks' && styles.tabActive]}
          onPress={() => setTab('networks')}
        >
          <MaterialCommunityIcons name="format-list-bulleted" size={16} color={tab === 'networks' ? '#fff' : theme.colors.textSecondary} />
          <Text style={[styles.tabText, tab === 'networks' && styles.tabTextActive]}>רשתות</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, tab === 'priority' && styles.tabActive]}
          onPress={() => setTab('priority')}
        >
          <MaterialCommunityIcons name="order-alphabetical-descending" size={16} color={tab === 'priority' ? '#fff' : theme.colors.textSecondary} />
          <Text style={[styles.tabText, tab === 'priority' && styles.tabTextActive]}>סדר שאיבה</Text>
        </TouchableOpacity>
      </View>

      {stats && (
        <View style={styles.statsContainer}>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{stats.totalProducts || 0}</Text>
            <Text style={styles.statLabel}>מוצרים</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{stats.totalPrices || 0}</Text>
            <Text style={styles.statLabel}>מחירים</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statValue}>{stats.totalHistoryRecords || 0}</Text>
            <Text style={styles.statLabel}>היסטוריה</Text>
          </View>
        </View>
      )}

      {tab === 'networks' && (
        <>
          <TouchableOpacity style={styles.runAllBtn} onPress={runAll} disabled={running !== null}>
            {running === 'all' ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <View style={styles.runAllContent}>
                <MaterialCommunityIcons name="download" size={20} color="#fff" />
                <Text style={styles.runAllText}>שאב את כל הרשתות</Text>
              </View>
            )}
          </TouchableOpacity>

          <Text style={styles.sectionTitle}>רשתות זמינות</Text>
          <FlatList
            data={chains}
            keyExtractor={(item) => item.key}
            scrollEnabled={false}
            renderItem={({ item }) => (
              <View style={styles.chainCard}>
                <View style={styles.chainInfo}>
                  <Text style={styles.chainName}>{item.name}</Text>
                  <Text style={styles.chainCode}>{item.chainCode}</Text>
                </View>
                <TouchableOpacity
                  style={styles.runBtn}
                  onPress={() => runChain(item.key)}
                  disabled={running !== null}
                >
                  {running === item.key ? (
                    <ActivityIndicator size="small" color={theme.colors.primary} />
                  ) : (
                    <MaterialCommunityIcons name="download" size={18} color={theme.colors.primary} />
                  )}
                </TouchableOpacity>
              </View>
            )}
          />
        </>
      )}

      {tab === 'priority' && (
        <>
          <View style={styles.priorityInfo}>
            <MaterialCommunityIcons name="information" size={20} color={theme.colors.info} />
            <Text style={styles.priorityInfoText}>
              קבע את סדר שאיבת הנתונים. הרשת הראשונה תישאב ראשונה.
            </Text>
          </View>

          <TouchableOpacity style={styles.runAllBtn} onPress={runOrdered} disabled={running !== null}>
            {running === 'ordered' ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <View style={styles.runAllContent}>
                <MaterialCommunityIcons name="download" size={20} color="#fff" />
                <Text style={styles.runAllText}>שאב לפי הסדר שהגדרתי</Text>
              </View>
            )}
          </TouchableOpacity>

          <Text style={styles.sectionTitle}>סדר עדיפות</Text>
          {priorityOrder.map((chainKey, index) => {
            const chain = chains.find((c) => c.key === chainKey);
            if (!chain) return null;
            return (
              <View key={chainKey} style={styles.priorityCard}>
                <View style={styles.priorityRank}>
                  <Text style={styles.priorityRankText}>{index + 1}</Text>
                </View>
                <View style={styles.chainInfo}>
                  <Text style={styles.chainName}>{chain.name}</Text>
                  <Text style={styles.chainCode}>{chain.chainCode}</Text>
                </View>
                <View style={styles.arrowButtons}>
                  <TouchableOpacity
                    onPress={() => moveUp(index)}
                    disabled={index === 0}
                    style={[styles.arrowBtn, index === 0 && styles.arrowBtnDisabled]}
                  >
                    <MaterialCommunityIcons name="chevron-up" size={20} color={index === 0 ? theme.colors.textLight : theme.colors.primary} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => moveDown(index)}
                    disabled={index === priorityOrder.length - 1}
                    style={[styles.arrowBtn, index === priorityOrder.length - 1 && styles.arrowBtnDisabled]}
                  >
                    <MaterialCommunityIcons name="chevron-down" size={20} color={index === priorityOrder.length - 1 ? theme.colors.textLight : theme.colors.primary} />
                  </TouchableOpacity>
                </View>
              </View>
            );
          })}
        </>
      )}

      {jobs.length > 0 && (
        <>
          <Text style={styles.sectionTitle}>פעולות אחרונות</Text>
          <FlatList
            data={jobs}
            keyExtractor={(item) => item.id}
            scrollEnabled={false}
            renderItem={({ item }) => (
              <View style={styles.jobCard}>
                <View style={styles.jobHeader}>
                  <Text style={styles.jobChain}>{item.chain?.name || '—'}</Text>
                  <View style={[
                    styles.jobStatus,
                    { backgroundColor: item.status === 'COMPLETED' ? theme.colors.successLight : item.status === 'FAILED' ? theme.colors.dangerLight : theme.colors.warningLight }
                  ]}>
                    <Text style={[
                      styles.jobStatusText,
                      { color: item.status === 'COMPLETED' ? theme.colors.success : item.status === 'FAILED' ? theme.colors.danger : theme.colors.warning }
                    ]}>
                      {item.status === 'COMPLETED' ? 'הושלם' : item.status === 'FAILED' ? 'נכשל' : item.status === 'RUNNING' ? 'רץ' : 'ממתין'}
                    </Text>
                  </View>
                </View>
                <View style={styles.jobStats}>
                  <Text style={styles.jobStat}>קבצים: {item.filesFound}</Text>
                  <Text style={styles.jobStat}>מוצרים: {item.productsAdded}</Text>
                  <Text style={styles.jobStat}>מחירים: {item.pricesUpdated}</Text>
                </View>
                {item.error && <Text style={styles.jobError}>{item.error}</Text>}
              </View>
            )}
          />
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: staticTheme.colors.background },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: { padding: staticTheme.spacing.lg, alignItems: 'center' },
  title: { fontSize: staticTheme.fontSize.xxl, fontWeight: 'bold', color: staticTheme.colors.text },
  subtitle: { fontSize: staticTheme.fontSize.sm, color: staticTheme.colors.textSecondary, marginTop: 4 },
  tabsRow: { flexDirection: 'row', paddingHorizontal: staticTheme.spacing.md, marginBottom: staticTheme.spacing.md, gap: 8 },
  tab: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10, borderRadius: staticTheme.borderRadius.md, backgroundColor: staticTheme.colors.surface },
  tabActive: { backgroundColor: staticTheme.colors.primary },
  tabText: { fontSize: staticTheme.fontSize.sm, color: staticTheme.colors.textSecondary, fontWeight: '600' },
  tabTextActive: { color: '#fff' },
  statsContainer: { flexDirection: 'row', justifyContent: 'space-around', paddingHorizontal: staticTheme.spacing.md, marginBottom: staticTheme.spacing.md },
  statCard: { alignItems: 'center', backgroundColor: staticTheme.colors.surface, borderRadius: staticTheme.borderRadius.md, padding: staticTheme.spacing.md, flex: 1, marginHorizontal: 4 },
  statValue: { fontSize: staticTheme.fontSize.xxl, fontWeight: 'bold', color: staticTheme.colors.primary },
  statLabel: { fontSize: staticTheme.fontSize.xs, color: staticTheme.colors.textSecondary, marginTop: 4 },
  runAllBtn: { backgroundColor: staticTheme.colors.primary, borderRadius: staticTheme.borderRadius.md, padding: staticTheme.spacing.md, marginHorizontal: staticTheme.spacing.md, marginBottom: staticTheme.spacing.lg, alignItems: 'center', justifyContent: 'center' },
  runAllContent: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  runAllText: { color: '#fff', fontSize: staticTheme.fontSize.md, fontWeight: 'bold', marginLeft: 8 },
  sectionTitle: { fontSize: staticTheme.fontSize.lg, fontWeight: 'bold', color: staticTheme.colors.text, paddingHorizontal: staticTheme.spacing.md, marginBottom: staticTheme.spacing.sm },
  chainCard: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: staticTheme.colors.surface, marginHorizontal: staticTheme.spacing.md, marginBottom: staticTheme.spacing.xs, borderRadius: staticTheme.borderRadius.md, padding: staticTheme.spacing.md },
  chainInfo: { flex: 1 },
  chainName: { fontSize: staticTheme.fontSize.md, fontWeight: 'bold', color: staticTheme.colors.text },
  chainCode: { fontSize: staticTheme.fontSize.xs, color: staticTheme.colors.textLight, marginTop: 2 },
  runBtn: { padding: staticTheme.spacing.sm },
  priorityInfo: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#DBEAFE', marginHorizontal: staticTheme.spacing.md, marginBottom: staticTheme.spacing.md, borderRadius: staticTheme.borderRadius.md, padding: staticTheme.spacing.md },
  priorityInfoText: { flex: 1, fontSize: staticTheme.fontSize.sm, color: staticTheme.colors.textSecondary },
  priorityCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: staticTheme.colors.surface, marginHorizontal: staticTheme.spacing.md, marginBottom: staticTheme.spacing.xs, borderRadius: staticTheme.borderRadius.md, padding: staticTheme.spacing.md },
  priorityRank: { width: 32, height: 32, borderRadius: 16, backgroundColor: staticTheme.colors.primary, alignItems: 'center', justifyContent: 'center', marginRight: staticTheme.spacing.sm },
  priorityRankText: { fontSize: staticTheme.fontSize.md, fontWeight: 'bold', color: '#fff' },
  arrowButtons: { flexDirection: 'row', gap: 4 },
  arrowBtn: { padding: 10, backgroundColor: staticTheme.colors.background, borderRadius: 8, minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  arrowBtnDisabled: { opacity: 0.3 },
  jobCard: { backgroundColor: staticTheme.colors.surface, marginHorizontal: staticTheme.spacing.md, marginBottom: staticTheme.spacing.xs, borderRadius: staticTheme.borderRadius.md, padding: staticTheme.spacing.md },
  jobHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  jobChain: { fontSize: staticTheme.fontSize.md, fontWeight: 'bold', color: staticTheme.colors.text },
  jobStatus: { borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2 },
  jobStatusText: { fontSize: staticTheme.fontSize.xs, fontWeight: 'bold' },
  jobStats: { flexDirection: 'row', gap: 12, marginTop: 8 },
  jobStat: { fontSize: staticTheme.fontSize.xs, color: staticTheme.colors.textSecondary },
  jobError: { fontSize: staticTheme.fontSize.xs, color: staticTheme.colors.danger, marginTop: 4 },
});
