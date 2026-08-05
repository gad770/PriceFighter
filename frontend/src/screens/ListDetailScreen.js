import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, FlatList, StyleSheet, RefreshControl, TouchableOpacity, ScrollView, Linking } from 'react-native';
import { MaterialCommunityIcons } from 'react-native-vector-icons';
import { useLocation } from '../context/LocationContext';
import { listsApi } from '../api/client';
import { theme, formatPrice, formatDistance } from '../theme';

export function ListDetailScreen({ route }) {
  const { id } = route.params;
  const { location } = useLocation();
  const [list, setList] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadList = useCallback(async () => {
    try {
      const params = {};
      if (location) {
        params.lat = location.lat;
        params.lng = location.lng;
      }
      const res = await listsApi.get(id, params);
      setList(res);
    } catch (err) {
      console.error('List detail error:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [id, location]);

  useEffect(() => {
    loadList();
  }, [loadList]);

  const onRefresh = () => {
    setRefreshing(true);
    loadList();
  };

  if (loading) {
    return <View style={styles.center}><Text style={styles.loadingText}>טוען...</Text></View>;
  }

  if (!list) {
    return <View style={styles.center}><Text>רשימה לא נמצאה</Text></View>;
  }

  return (
    <ScrollView
      style={styles.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      <View style={styles.header}>
        <Text style={styles.listName}>{list.name}</Text>
        {list.description && <Text style={styles.listDesc}>{list.description}</Text>}
        <Text style={styles.itemCount}>{list.items.length} מוצרים ברשימה</Text>
      </View>

      {/* Cheapest chain for full list */}
      {list.cheapestChains?.length > 0 && (
        <View style={styles.cheapestSection}>
          <Text style={styles.sectionTitle}>💰 הרשת הזולה לכל הסל</Text>
          {list.cheapestChains.slice(0, 3).map((chain, i) => (
            <View key={i} style={[styles.chainResult, i === 0 && styles.bestChain]}>
              {i === 0 && (
                <View style={styles.bestBadge}>
                  <Text style={styles.bestBadgeText}>הכי זול!</Text>
                </View>
              )}
              <View style={styles.chainResultInfo}>
                <Text style={styles.chainResultName}>{chain.chainName}</Text>
                {chain.distance !== null && (
                  <Text style={styles.chainResultDistance}>{formatDistance(chain.distance)}</Text>
                )}
              </View>
              <Text style={styles.chainResultTotal}>{formatPrice(chain.total)}</Text>
              {chain.chainId && location && (
                <TouchableOpacity
                  style={styles.navBtn}
                  onPress={() => Linking.openURL(`https://waze.com/ul?ll=${chain.chainLat || ''},${chain.chainLng || ''}&navigate=yes`)}
                >
                  <MaterialCommunityIcons name="navigation-variant" size={16} color="#fff" />
                </TouchableOpacity>
              )}
            </View>
          ))}
        </View>
      )}

      {/* Products in list */}
      <Text style={styles.sectionTitle}>מוצרים ברשימה</Text>
      <FlatList
        data={list.items}
        scrollEnabled={false}
        keyExtractor={(item, i) => `${item.productId}-${i}`}
        ListEmptyComponent={<Text style={styles.emptyText}>הרשימה ריקה</Text>}
        renderItem={({ item }) => (
          <View style={styles.productRow}>
            <View style={styles.productInfo}>
              <Text style={styles.productName}>{item.productName}</Text>
              {item.unitSize && <Text style={styles.productUnit}>{item.unitSize}</Text>}
            </View>
            <View style={styles.productPrice}>
              {item.cheapestPrice !== null ? (
                <Text style={styles.cheapestPrice}>{formatPrice(item.cheapestPrice)}</Text>
              ) : (
                <Text style={styles.noPrice}>אין מחיר</Text>
              )}
              {item.votes > 0 && (
                <View style={styles.voteRow}>
                  <MaterialCommunityIcons name="thumb-up-outline" size={12} color={theme.colors.textLight} />
                  <Text style={styles.voteText}>{item.votes}</Text>
                </View>
              )}
            </View>
          </View>
        )}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loadingText: { fontSize: theme.fontSize.lg, color: theme.colors.textSecondary },
  header: { backgroundColor: theme.colors.primary, padding: theme.spacing.lg },
  listName: { fontSize: theme.fontSize.xxl, fontWeight: 'bold', color: '#fff' },
  listDesc: { fontSize: theme.fontSize.sm, color: theme.colors.primaryLight, marginTop: theme.spacing.xs },
  itemCount: { fontSize: theme.fontSize.xs, color: theme.colors.primaryLight, marginTop: theme.spacing.sm },
  cheapestSection: { padding: theme.spacing.md },
  sectionTitle: { fontSize: theme.fontSize.lg, fontWeight: 'bold', color: theme.colors.text, paddingHorizontal: theme.spacing.md, marginTop: theme.spacing.md, marginBottom: theme.spacing.sm },
  chainResult: { flexDirection: 'row', alignItems: 'center', backgroundColor: theme.colors.surface, borderRadius: theme.borderRadius.md, padding: theme.spacing.md, marginBottom: theme.spacing.sm, marginHorizontal: theme.spacing.md },
  bestChain: { backgroundColor: theme.colors.successLight, borderWidth: 2, borderColor: theme.colors.success },
  bestBadge: { position: 'absolute', top: -8, right: theme.spacing.md, backgroundColor: theme.colors.success, borderRadius: 6, paddingHorizontal: theme.spacing.sm },
  bestBadgeText: { color: '#fff', fontSize: 10, fontWeight: 'bold' },
  chainResultInfo: { flex: 1 },
  chainResultName: { fontSize: theme.fontSize.md, fontWeight: 'bold', color: theme.colors.text },
  chainResultDistance: { fontSize: theme.fontSize.xs, color: theme.colors.textSecondary, marginTop: 2 },
  chainResultTotal: { fontSize: theme.fontSize.xl, fontWeight: 'bold', color: theme.colors.success },
  navBtn: { backgroundColor: theme.colors.primary, borderRadius: 8, padding: theme.spacing.sm, marginLeft: theme.spacing.sm },
  productRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: theme.colors.surface, marginHorizontal: theme.spacing.md, marginBottom: theme.spacing.xs, borderRadius: theme.borderRadius.sm, padding: theme.spacing.md },
  productInfo: { flex: 1 },
  productName: { fontSize: theme.fontSize.md, color: theme.colors.text },
  productUnit: { fontSize: theme.fontSize.xs, color: theme.colors.textLight, marginTop: 2 },
  productPrice: { alignItems: 'flex-end' },
  cheapestPrice: { fontSize: theme.fontSize.lg, fontWeight: 'bold', color: theme.colors.success },
  noPrice: { fontSize: theme.fontSize.sm, color: theme.colors.textLight },
  voteRow: { flexDirection: 'row', alignItems: 'center', gap: 2, marginTop: 2 },
  voteText: { fontSize: 10, color: theme.colors.textLight },
  emptyText: { padding: theme.spacing.lg, textAlign: 'center', color: theme.colors.textSecondary },
});
