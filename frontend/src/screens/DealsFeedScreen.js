import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity, Image, TextInput, ActivityIndicator } from 'react-native';
import { MaterialCommunityIcons } from 'react-native-vector-icons';
import { useLocation } from '../context/LocationContext';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { dealsApi } from '../api/client';
import { theme, formatPrice, formatDistance, formatTimeAgo } from '../theme';

export function DealsFeedScreen({ navigation }) {
  const dynamicTheme = useTheme();
  const { canUpload } = useAuth();
  const { location } = useLocation();
  const [deals, setDeals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);

  const loadDeals = useCallback(async (pageNum = 1, append = false) => {
    try {
      const params = {
        page: pageNum,
        limit: 20,
        sort: 'recent',
      };
      if (location) {
        params.lat = location.lat;
        params.lng = location.lng;
        params.radius = 25;
      }
      if (filter === 'hot') params.hot = 'true';
      if (filter === 'verified') params.source = 'USER';

      const res = await dealsApi.list(params);
      const newDeals = res.deals || [];
      setDeals(prev => append ? [...prev, ...newDeals] : newDeals);
      setHasMore(res.hasMore);
      setPage(pageNum);
    } catch (err) {
      console.error('Deals feed error:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [location, filter]);

  useEffect(() => {
    setLoading(true);
    loadDeals(1, false);
  }, [loadDeals]);

  const onRefresh = () => {
    setRefreshing(true);
    loadDeals(1, false);
  };

  const loadMore = () => {
    if (hasMore && !loading) {
      loadDeals(page + 1, true);
    }
  };

  if (loading && deals.length === 0) {
    return (
      <View style={[styles.center, { backgroundColor: dynamicTheme.colors?.background }]}>
        <ActivityIndicator size="large" color={theme.colors.primary} />
        <Text style={styles.loadingText}>טוען מבצעים...</Text>
      </View>
    );
  }

  const filteredDeals = search
    ? deals.filter((d) =>
      d.title.includes(search) ||
      d.businessName.includes(search) ||
      (d.description && d.description.includes(search))
    )
    : deals;

  const filters = [
    { label: 'הכל', value: 'all' },
    { label: '🔥 חמים', value: 'hot' },
    { label: '✅ מאומתים', value: 'verified' },
  ];

  const getDealTypeLabel = (type) => {
    const labels = {
      SALE: 'מבצע',
      ONE_PLUS_ONE: '1+1',
      CLEARANCE: 'סגירה',
      FLASH_SALE: 'בזק',
      CLUB_PRICE: 'מועדון',
      BULK_DISCOUNT: 'כמות',
      SEASONAL: 'עונתי',
      OTHER: 'אחר',
    };
    return labels[type] || 'מבצע';
  };

  return (
    <View style={[styles.container, { backgroundColor: dynamicTheme.colors?.background }]}>
      {/* Search bar */}
      <View style={styles.searchBar}>
        <MaterialCommunityIcons name="magnify" size={20} color={theme.colors.textLight} />
        <TextInput
          style={styles.searchInput}
          placeholder="חפש מבצע או עסק..."
          placeholderTextColor={theme.colors.textLight}
          value={search}
          onChangeText={setSearch}
          textAlign="right"
        />
      </View>

      {/* Filters */}
      <View style={styles.filtersRow}>
        {filters.map((f) => (
          <TouchableOpacity
            key={f.value}
            style={[styles.filterChip, filter === f.value && styles.filterChipActive]}
            onPress={() => { setFilter(f.value); setLoading(true); }}
          >
            <Text style={[styles.filterChipText, filter === f.value && styles.filterChipTextActive]}>
              {f.label}
            </Text>
          </TouchableOpacity>
        ))}
        {location && (
          <View style={styles.locationBadge}>
            <MaterialCommunityIcons name="map-marker" size={14} color={theme.colors.primary} />
            <Text style={styles.locationText}>מבצעים בקרבתך</Text>
          </View>
        )}
      </View>

      {/* Upload button */}
      {canUpload && (
        <TouchableOpacity
          style={styles.uploadButton}
          onPress={() => navigation.navigate('UploadDeal')}
        >
          <MaterialCommunityIcons name="plus-circle" size={24} color="#fff" />
          <Text style={styles.uploadButtonText}>העלה מבצע חדש</Text>
        </TouchableOpacity>
      )}

      {/* Deals list */}
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 20 }}>
        {filteredDeals.length === 0 && (
          <View style={styles.empty}>
            <MaterialCommunityIcons name="tag-off" size={48} color={theme.colors.textLight} />
            <Text style={styles.emptyText}>אין עדיין מבצעים</Text>
            <Text style={styles.emptySubtext}>היה הראשון להעלות מבצע באזורך!</Text>
          </View>
        )}
        {filteredDeals.map((item) => (
          <TouchableOpacity
            key={item.id}
            style={styles.dealCard}
            onPress={() => navigation.navigate('DealDetail', { id: item.id })}
          >
            {/* Photo */}
            {item.photos?.length > 0 && (
              <Image
                source={{ uri: item.photos[0].url }}
                style={styles.dealPhoto}
                resizeMode="cover"
              />
            )}

            {/* Content */}
            <View style={styles.dealContent}>
              <View style={styles.dealHeader}>
                <Text style={styles.dealTitle} numberOfLines={2}>{item.title}</Text>
                {item.isHot && (
                  <View style={styles.hotBadge}>
                    <Text style={styles.hotBadgeText}>🔥</Text>
                  </View>
                )}
              </View>

              <View style={styles.businessRow}>
                <MaterialCommunityIcons name="store" size={16} color={theme.colors.primary} />
                <Text style={styles.businessName}>{item.businessName}</Text>
              </View>

              {item.businessAddress && (
                <Text style={styles.businessAddress} numberOfLines={1}>{item.businessAddress}</Text>
              )}

              {/* Price info */}
              {(item.salePrice || item.regularPrice || item.discountPercent) && (
                <View style={styles.priceRow}>
                  {item.discountPercent && (
                    <View style={styles.discountBadge}>
                      <Text style={styles.discountText}>-{item.discountPercent}%</Text>
                    </View>
                  )}
                  {item.regularPrice && (
                    <Text style={styles.oldPrice}>{formatPrice(item.regularPrice)}</Text>
                  )}
                  {item.salePrice && (
                    <Text style={styles.salePrice}>{formatPrice(item.salePrice)}</Text>
                  )}
                </View>
              )}

              {/* Deal type badge */}
              <View style={styles.tagsRow}>
                <View style={styles.dealTypeBadge}>
                  <Text style={styles.dealTypeText}>{getDealTypeLabel(item.dealType)}</Text>
                </View>
                {item.isVerified && (
                  <View style={styles.verifiedBadge}>
                    <MaterialCommunityIcons name="check-decagram" size={14} color={theme.colors.success} />
                    <Text style={styles.verifiedText}>מאומת</Text>
                  </View>
                )}
                {item.source === 'FACEBOOK' && (
                  <View style={styles.fbBadge}>
                    <MaterialCommunityIcons name="facebook" size={14} color="#1877F2" />
                    <Text style={styles.fbText}>פייסבוק</Text>
                  </View>
                )}
              </View>

              {/* Footer */}
              <View style={styles.dealFooter}>
                <View style={styles.reportersRow}>
                  <MaterialCommunityIcons name="account-group" size={16} color={theme.colors.textSecondary} />
                  <Text style={styles.reportersText}>{item.reportCount} דיווחו</Text>
                </View>
                {item.distance !== null && (
                  <Text style={styles.distance}>{formatDistance(item.distance)}</Text>
                )}
                <Text style={styles.timeAgo}>{formatTimeAgo(item.createdAt)}</Text>
              </View>
            </View>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loadingText: { marginTop: theme.spacing.md, color: theme.colors.textSecondary },
  searchBar: { flexDirection: 'row', alignItems: 'center', backgroundColor: theme.colors.surface, margin: theme.spacing.md, paddingHorizontal: theme.spacing.md, borderRadius: theme.borderRadius.md, borderWidth: 1, borderColor: theme.colors.border },
  searchInput: { flex: 1, padding: theme.spacing.md, fontSize: theme.fontSize.md, color: theme.colors.text },
  filtersRow: { flexDirection: 'row', paddingHorizontal: theme.spacing.md, marginBottom: theme.spacing.sm, gap: theme.spacing.xs, alignItems: 'center' },
  filterChip: { paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.xs, borderRadius: 20, backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.border },
  filterChipActive: { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary },
  filterChipText: { fontSize: theme.fontSize.xs, color: theme.colors.textSecondary },
  filterChipTextActive: { color: '#fff', fontWeight: 'bold' },
  locationBadge: { flexDirection: 'row', alignItems: 'center', gap: 2, marginLeft: 'auto', paddingHorizontal: theme.spacing.sm },
  locationText: { fontSize: theme.fontSize.xs, color: theme.colors.primary },
  uploadButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: theme.spacing.sm, marginHorizontal: theme.spacing.md, marginBottom: theme.spacing.md, backgroundColor: theme.colors.primary, borderRadius: theme.borderRadius.md, padding: theme.spacing.md, elevation: 2 },
  uploadButtonText: { color: '#fff', fontSize: theme.fontSize.md, fontWeight: 'bold' },
  dealCard: { backgroundColor: theme.colors.surface, marginHorizontal: theme.spacing.md, marginBottom: theme.spacing.sm, borderRadius: theme.borderRadius.lg, overflow: 'hidden', elevation: 1, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.1, shadowRadius: 3 },
  dealPhoto: { width: '100%', height: 180 },
  dealContent: { padding: theme.spacing.md },
  dealHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  dealTitle: { flex: 1, fontSize: theme.fontSize.md, fontWeight: 'bold', color: theme.colors.text },
  hotBadge: { backgroundColor: theme.colors.danger, borderRadius: 12, paddingHorizontal: theme.spacing.xs, paddingVertical: 2, marginLeft: theme.spacing.sm },
  hotBadgeText: { fontSize: 12 },
  businessRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs, marginTop: theme.spacing.sm },
  businessName: { fontSize: theme.fontSize.sm, color: theme.colors.primary, fontWeight: '600' },
  businessAddress: { fontSize: theme.fontSize.xs, color: theme.colors.textSecondary, marginTop: 2 },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, marginTop: theme.spacing.sm },
  discountBadge: { backgroundColor: theme.colors.danger, borderRadius: 6, paddingHorizontal: theme.spacing.sm, paddingVertical: 2 },
  discountText: { color: '#fff', fontSize: theme.fontSize.sm, fontWeight: 'bold' },
  oldPrice: { fontSize: theme.fontSize.sm, color: theme.colors.textLight, textDecorationLine: 'line-through' },
  salePrice: { fontSize: theme.fontSize.xl, fontWeight: 'bold', color: theme.colors.success },
  tagsRow: { flexDirection: 'row', gap: theme.spacing.xs, marginTop: theme.spacing.sm, flexWrap: 'wrap' },
  dealTypeBadge: { backgroundColor: theme.colors.primaryLight, borderRadius: 6, paddingHorizontal: theme.spacing.sm, paddingVertical: 2 },
  dealTypeText: { fontSize: theme.fontSize.xs, color: theme.colors.primary, fontWeight: '600' },
  verifiedBadge: { flexDirection: 'row', alignItems: 'center', gap: 2, backgroundColor: theme.colors.successLight, borderRadius: 6, paddingHorizontal: theme.spacing.sm, paddingVertical: 2 },
  verifiedText: { fontSize: theme.fontSize.xs, color: theme.colors.success, fontWeight: '600' },
  fbBadge: { flexDirection: 'row', alignItems: 'center', gap: 2, backgroundColor: '#E7F0FF', borderRadius: 6, paddingHorizontal: theme.spacing.sm, paddingVertical: 2 },
  fbText: { fontSize: theme.fontSize.xs, color: '#1877F2' },
  dealFooter: { flexDirection: 'row', alignItems: 'center', marginTop: theme.spacing.md, gap: theme.spacing.md },
  reportersRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  reportersText: { fontSize: theme.fontSize.xs, color: theme.colors.textSecondary },
  distance: { fontSize: theme.fontSize.xs, color: theme.colors.primary },
  timeAgo: { fontSize: theme.fontSize.xs, color: theme.colors.textLight, marginLeft: 'auto' },
  empty: { alignItems: 'center', padding: theme.spacing.xl, marginTop: theme.spacing.xl },
  emptyText: { fontSize: theme.fontSize.lg, color: theme.colors.text, marginTop: theme.spacing.md },
  emptySubtext: { fontSize: theme.fontSize.sm, color: theme.colors.textSecondary, marginTop: theme.spacing.xs, textAlign: 'center' },
});
