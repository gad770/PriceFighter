import React, { useState, useEffect, useCallback, useRef } from 'react';
import { View, Text, ScrollView, StyleSheet, RefreshControl, TouchableOpacity, FlatList, Image, Dimensions, TextInput, ActivityIndicator } from 'react-native';
import { MaterialCommunityIcons } from 'react-native-vector-icons';
import { useLocation } from '../context/LocationContext';
import { useTheme } from '../context/ThemeContext';
import { homeApi, productsApi, scraperApi } from '../api/client';
import { theme, formatPrice, formatDistance } from '../theme';

const { width } = Dimensions.get('window');
const CARD_WIDTH = (width - 48) / 2;

const CATEGORY_ICONS = {
  Dairy: { icon: 'cup-water', color: '#3B82F6', bg: '#DBEAFE' },
  Eggs: { icon: 'egg', color: '#F59E0B', bg: '#FEF3C7' },
  Meat: { icon: 'food-drumstick', color: '#DC2626', bg: '#FEE2E2' },
  Fish: { icon: 'fish', color: '#06B6D4', bg: '#CFFAFE' },
  Bakery: { icon: 'bread-slice', color: '#D97706', bg: '#FEF3C7' },
  Vegetables: { icon: 'carrot', color: '#16A34A', bg: '#DCFCE7' },
  Fruits: { icon: 'fruit-cherries', color: '#EC4899', bg: '#FCE7F3' },
  Beverages: { icon: 'bottle-soda', color: '#8B5CF6', bg: '#EDE9FE' },
  Pantry: { icon: 'package-variant', color: '#78350F', bg: '#FEF3C7' },
  Snacks: { icon: 'cookie', color: '#F97316', bg: '#FFEDD5' },
  Cereal: { icon: 'bowl-mix', color: '#EA580C', bg: '#FFF7ED' },
  Frozen: { icon: 'snowflake', color: '#0EA5E9', bg: '#E0F2FE' },
  Health: { icon: 'medical-bag', color: '#DC2626', bg: '#FEE2E2' },
  PersonalCare: { icon: 'lipstick', color: '#E11D48', bg: '#FFE4E6' },
  Cleaning: { icon: 'spray-bottle', color: '#0891B2', bg: '#CFFAFE' },
  Baby: { icon: 'baby-carriage', color: '#C084FC', bg: '#F3E8FF' },
  Pets: { icon: 'paw', color: '#A16207', bg: '#FEF9C3' },
  Other: { icon: 'package-variant-closed', color: '#64748B', bg: '#F1F5F9' },
};

const CATEGORY_LABELS = {
  Dairy: 'דברי חלב',
  Eggs: 'ביצים',
  Meat: 'בשר ועוף',
  Fish: 'דגים',
  Bakery: 'מאפים',
  Vegetables: 'ירקות',
  Fruits: 'פירות',
  Beverages: 'משקאות',
  Pantry: 'מזווה',
  Snacks: 'חטיפים',
  Cereal: 'דגנים',
  Frozen: 'קפואים',
  Health: 'בריאות',
  PersonalCare: 'טיפוח וקוסמטיקה',
  Cleaning: 'ניקוי',
  Baby: 'תינוקות',
  Pets: 'חיות מחמד',
  Other: 'אחר',
};

export function HomeScreen({ navigation }) {
  const dynamicTheme = useTheme();
  const { location, loading: locLoading } = useLocation();
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [productCount, setProductCount] = useState(0);
  const [categories, setCategories] = useState([]);
  const [recentProducts, setRecentProducts] = useState([]);
  const [chainSummary, setChainSummary] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [showSearchResults, setShowSearchResults] = useState(false);
  const searchTimer = useRef(null);

  const loadDashboard = useCallback(async () => {
    if (location) {
      try {
        const data = await homeApi.dashboard(location.lat, location.lng);
        setDashboard(data);
      } catch (err) {
        console.error('Dashboard error:', err);
      }
    }
    try {
      const cats = await productsApi.categories();
      const sorted = (cats.categories || []).sort((a, b) => b.count - a.count);
      setCategories(sorted);
      const total = sorted.reduce((sum, c) => sum + c.count, 0);
      setProductCount(total);
    } catch (err) {
      console.error('Categories error:', err);
    }
    try {
      const recentRes = await productsApi.recent(6);
      setRecentProducts(recentRes.products || []);
    } catch (err) {
      console.error('Products error:', err);
    }
    try {
      const chainRes = await productsApi.chainSummary();
      setChainSummary(chainRes.chains || []);
    } catch (err) {
      console.error('Chain summary error:', err);
    }
    setLoading(false);
    setRefreshing(false);
  }, [location]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const onRefresh = () => {
    setRefreshing(true);
    loadDashboard();
  };

  const doSmartSearch = async (query) => {
    if (!query || query.length < 2) return;
    setSearching(true);
    setShowSearchResults(true);
    try {
      const params = { query, limit: 20 };
      if (location) {
        params.lat = location.lat;
        params.lng = location.lng;
        params.radius = 10;
      }
      const res = await productsApi.smartSearch(params);
      setSearchResults(res.products || []);
    } catch (err) {
      console.error('Smart search error:', err);
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  };

  if (locLoading) {
    return (
      <View style={[styles.centerContainer, { backgroundColor: dynamicTheme.colors?.background }]}>
        <Text style={styles.loadingText}>טוען...</Text>
      </View>
    );
  }

  if (loading && location) {
    return (
      <View style={[styles.centerContainer, { backgroundColor: dynamicTheme.colors?.background }]}>
        <Text style={styles.loadingText}>טוען...</Text>
      </View>
    );
  }

  const renderCategoryCard = (cat) => {
    const meta = CATEGORY_ICONS[cat.name] || CATEGORY_ICONS.Other;
    return (
      <TouchableOpacity
        key={cat.name}
        style={styles.categoryCard}
        onPress={() => navigation.navigate('ProductSearch', { query: '', category: cat.name })}
      >
        <View style={[styles.categoryIconWrap, { backgroundColor: meta.bg }]}>
          <MaterialCommunityIcons name={meta.icon} size={28} color={meta.color} />
        </View>
        <Text style={styles.categoryName}>{CATEGORY_LABELS[cat.name] || cat.name}</Text>
        <Text style={styles.categoryCount}>{cat.count} מוצרים</Text>
      </TouchableOpacity>
    );
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: dynamicTheme.colors?.background }]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      showsVerticalScrollIndicator={false}
    >
      {/* Hero Header */}
      <View style={styles.heroHeader}>
        <View style={styles.heroContent}>
          <Text style={styles.heroGreeting}>PriceFighter 💪</Text>
          <Text style={styles.heroSubtitle}>
            {productCount > 0 ? `${productCount} מוצרים במאגר` : 'השוואת מחירים חכמה'}
          </Text>
        </View>
        <View style={styles.heroBadge}>
          <MaterialCommunityIcons name="trending-down" size={24} color="#fff" />
        </View>
      </View>

      {/* Smart Search Box */}
      <View style={styles.smartSearchContainer}>
        <View style={styles.smartSearchBox}>
          <MaterialCommunityIcons name="magnify" size={24} color={theme.colors.primary} style={styles.smartSearchIcon} />
          <TextInput
            style={styles.smartSearchInput}
            placeholder="מה אתה מחפש? לדוגמה: חלב, לחם, עגבנייה..."
            placeholderTextColor={theme.colors.textLight}
            value={searchQuery}
            onChangeText={(text) => {
              setSearchQuery(text);
              if (searchTimer.current) clearTimeout(searchTimer.current);
              if (text.length >= 2) {
                searchTimer.current = setTimeout(() => doSmartSearch(text), 500);
                setShowSearchResults(true);
              } else {
                setShowSearchResults(false);
                setSearchResults([]);
              }
            }}
            returnKeyType="search"
            onSubmitEditing={() => doSmartSearch(searchQuery)}
          />
          {searching && <ActivityIndicator size="small" color={theme.colors.primary} style={styles.smartSearchSpinner} />}
          {searchQuery.length > 0 && !searching && (
            <TouchableOpacity onPress={() => { setSearchQuery(''); setShowSearchResults(false); setSearchResults([]); }}>
              <MaterialCommunityIcons name="close-circle" size={20} color={theme.colors.textLight} />
            </TouchableOpacity>
          )}
        </View>
        {location && (
          <View style={styles.smartSearchLocation}>
            <MaterialCommunityIcons name="map-marker-radius" size={14} color={theme.colors.primary} />
            <Text style={styles.smartSearchLocationText}>מציג מחירים עד 10 ק"מ ממך</Text>
          </View>
        )}
      </View>

      {/* Smart Search Results */}
      {showSearchResults && (
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>
              {searching ? 'מחפש...' : `תוצאות חיפוש (${searchResults.length})`}
            </Text>
          </View>
          {searchResults.length === 0 && !searching && (
            <View style={styles.emptySearch}>
              <MaterialCommunityIcons name="package-variant-closed" size={40} color={theme.colors.textLight} />
              <Text style={styles.emptySearchText}>לא נמצאו מוצרים</Text>
              <Text style={styles.emptySearchSub}>נסה לחפש מילה אחרת</Text>
            </View>
          )}
          {searchResults.map((item) => (
            <View key={item.id} style={styles.searchResultCard}>
              <View style={styles.searchResultHeader}>
                <View style={styles.searchResultImageWrap}>
                  {item.imageUrl ? (
                    <Image source={{ uri: item.imageUrl }} style={styles.searchResultImage} />
                  ) : (
                    <View style={styles.searchResultImagePlaceholder}>
                      <MaterialCommunityIcons name="package-variant" size={24} color={theme.colors.textLight} />
                    </View>
                  )}
                </View>
                <View style={styles.searchResultInfo}>
                  <Text style={styles.searchResultName} numberOfLines={2}>{item.name}</Text>
                  <Text style={styles.searchResultMeta}>
                    {CATEGORY_LABELS[item.category] || item.category}
                    {item.brand ? ` · ${item.brand}` : ''}
                    {item.unitSize ? ` · ${item.unitSize}` : ''}
                  </Text>
                </View>
              </View>
              {item.cheapestPrice != null ? (
                <View style={styles.searchResultPrices}>
                  <View style={styles.bestPriceBadge}>
                    <MaterialCommunityIcons name="trophy-variant" size={14} color="#fff" />
                    <Text style={styles.bestPriceBadgeText}>הכי זול</Text>
                  </View>
                  <Text style={styles.bestPriceValue}>{formatPrice(item.cheapestPrice)}</Text>
                  <Text style={styles.bestPriceChain}>{item.cheapestChain?.name}</Text>
                  {item.cheapestDistance != null && (
                    <Text style={styles.bestPriceDistance}>{formatDistance(item.cheapestDistance)} ממך</Text>
                  )}
                  {item.prices.length > 1 && (
                    <View style={styles.otherPricesRow}>
                      {item.prices.slice(1).map((p, i) => (
                        <View key={i} style={styles.otherPriceChip}>
                          <Text style={styles.otherPriceChain}>{p.chainName}</Text>
                          <Text style={styles.otherPriceValue}>{formatPrice(p.effectivePrice)}</Text>
                          {p.distance != null && <Text style={styles.otherPriceDist}>{formatDistance(p.distance)}</Text>}
                        </View>
                      ))}
                    </View>
                  )}
                </View>
              ) : (
                <Text style={styles.noPriceText}>אין מחירים זמינים בקרבתך</Text>
              )}
            </View>
          ))}
        </View>
      )}

      {/* Categories Grid */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>🛒 קטגוריות</Text>
          <Text style={styles.sectionLink}>{categories.length} קטגוריות</Text>
        </View>
        <View style={styles.categoriesGrid}>
          {categories.map((cat) => renderCategoryCard(cat))}
        </View>
      </View>

      {/* Recent Products */}
      {recentProducts.length > 0 && (
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>✨ מוצרים חדשים</Text>
            <TouchableOpacity onPress={() => navigation.navigate('ProductSearch')}>
              <Text style={styles.sectionLink}>הכל →</Text>
            </TouchableOpacity>
          </View>
          <FlatList
            horizontal
            data={recentProducts}
            keyExtractor={(item) => item.id}
            showsHorizontalScrollIndicator={false}
            renderItem={({ item }) => (
              <TouchableOpacity
                style={styles.productCard}
                onPress={() => navigation.navigate('ProductSearch', { query: item.name })}
              >
                {item.imageUrl ? (
                  <Image source={{ uri: item.imageUrl }} style={styles.productImage} resizeMode="contain" />
                ) : (
                  <View style={styles.productImagePlaceholder}>
                    <MaterialCommunityIcons name="package-variant" size={32} color={theme.colors.textLight} />
                  </View>
                )}
                <Text style={styles.productName} numberOfLines={2}>{item.name}</Text>
                <View style={styles.productCardFooter}>
                  {item.cheapestPrice != null && (
                    <Text style={styles.productPrice}>{formatPrice(item.cheapestPrice)}</Text>
                  )}
                  <View style={[styles.categoryTag, { backgroundColor: (CATEGORY_ICONS[item.category] || CATEGORY_ICONS.Other).bg }]}>
                    <Text style={[styles.categoryTagText, { color: (CATEGORY_ICONS[item.category] || CATEGORY_ICONS.Other).color }]}>
                      {CATEGORY_LABELS[item.category] || item.category}
                    </Text>
                  </View>
                </View>
              </TouchableOpacity>
            )}
          />
        </View>
      )}

      {/* Hot Sales (if location) */}
      {dashboard?.hotSales?.length > 0 && (
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>🔥 מבצעים חמים</Text>
          </View>
          <FlatList
            horizontal
            data={dashboard.hotSales}
            keyExtractor={(item) => item.priceId}
            showsHorizontalScrollIndicator={false}
            renderItem={({ item }) => (
              <TouchableOpacity
                style={styles.saleCard}
                onPress={() => navigation.navigate('ProductSearch', { query: item.productName })}
              >
                <View style={styles.saleBadge}>
                  <Text style={styles.saleBadgeText}>-{item.discountPercent}%</Text>
                </View>
                <Text style={styles.saleProductName} numberOfLines={2}>{item.productName}</Text>
                <Text style={styles.saleChainName}>{item.chainName}</Text>
                <View style={styles.salePriceRow}>
                  <Text style={styles.saleOldPrice}>{formatPrice(item.regularPrice)}</Text>
                  <Text style={styles.saleNewPrice}>{formatPrice(item.salePrice)}</Text>
                </View>
                {item.distance != null && <Text style={styles.saleDistance}>{formatDistance(item.distance)}</Text>}
              </TouchableOpacity>
            )}
          />
        </View>
      )}

      {/* Nearby Chains (if location) */}
      {dashboard?.nearbyChains?.length > 0 && (
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>🗺️ רשתות בקרבתך</Text>
          </View>
          {dashboard.nearbyChains.map((chain) => (
            <TouchableOpacity
              key={chain.id}
              style={styles.chainRow}
              onPress={() => navigation.navigate('Chains', { screen: 'ChainDetail', params: { id: chain.id, name: chain.name } })}
            >
              <View style={styles.chainInfo}>
                <Text style={styles.chainName}>{chain.name}</Text>
                <Text style={styles.chainAddress}>{chain.address}</Text>
              </View>
              <View style={styles.chainMeta}>
                <Text style={styles.chainDistance}>{formatDistance(chain.distance)}</Text>
                <Text style={styles.chainProducts}>{chain.productCount} מוצרים</Text>
              </View>
            </TouchableOpacity>
          ))}
        </View>
      )}

      {/* Chain Summary — products per chain */}
      {chainSummary.length > 0 && (
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>🏪 רשתות ומוצרים מאומתים</Text>
          </View>
          {chainSummary.map((chain) => (
            <TouchableOpacity
              key={chain.id}
              style={styles.chainSummaryRow}
              onPress={() => navigation.navigate('Chains', { screen: 'ChainDetail', params: { id: chain.id, name: chain.name } })}
            >
              <View style={styles.chainSummaryIcon}>
                <MaterialCommunityIcons name="store" size={24} color={theme.colors.primary} />
              </View>
              <View style={styles.chainSummaryInfo}>
                <Text style={styles.chainSummaryName}>{chain.name}</Text>
                <Text style={styles.chainSummaryMeta}>{chain.productCount} מוצרים · {chain.priceCount} מחירים מאומתים</Text>
              </View>
              <View style={styles.chainSummaryBadge}>
                <MaterialCommunityIcons name="check-decagram" size={16} color={theme.colors.success} />
                <Text style={styles.chainSummaryBadgeText}>מאומת</Text>
              </View>
              <MaterialCommunityIcons name="chevron-left" size={24} color={theme.colors.textLight} />
            </TouchableOpacity>
          ))}
        </View>
      )}

      {/* Quick Actions */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>⚡ פעולות מהירות</Text>
        <View style={styles.quickActionsGrid}>
          <TouchableOpacity style={styles.quickActionCard} onPress={() => navigation.navigate('Scan')}>
            <View style={[styles.quickActionIcon, { backgroundColor: '#DBEAFE' }]}>
              <MaterialCommunityIcons name="barcode-scan" size={28} color="#2563EB" />
            </View>
            <Text style={styles.quickActionText}>סריקה</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.quickActionCard} onPress={() => navigation.navigate('ProductSearch')}>
            <View style={[styles.quickActionIcon, { backgroundColor: '#DCFCE7' }]}>
              <MaterialCommunityIcons name="magnify" size={28} color="#16A34A" />
            </View>
            <Text style={styles.quickActionText}>חיפוש</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.quickActionCard} onPress={() => navigation.navigate('Deals')}>
            <View style={[styles.quickActionIcon, { backgroundColor: '#FEE2E2' }]}>
              <MaterialCommunityIcons name="fire" size={28} color="#DC2626" />
            </View>
            <Text style={styles.quickActionText}>מבצעים</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.quickActionCard} onPress={() => navigation.navigate('Profile', { screen: 'Scraper' })}>
            <View style={[styles.quickActionIcon, { backgroundColor: '#FEF3C7' }]}>
              <MaterialCommunityIcons name="database" size={28} color="#F59E0B" />
            </View>
            <Text style={styles.quickActionText}>שאיבת נתונים</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={{ height: 24 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  centerContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: theme.colors.background },
  loadingText: { fontSize: theme.fontSize.lg, color: theme.colors.textSecondary },

  // Hero
  heroHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.xl,
    paddingBottom: theme.spacing.lg,
    backgroundColor: '#fff',
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
  },
  heroContent: { flex: 1 },
  heroGreeting: { fontSize: 26, fontWeight: 'bold', color: theme.colors.text },
  heroSubtitle: { fontSize: theme.fontSize.sm, color: theme.colors.textSecondary, marginTop: 4 },
  heroBadge: {
    width: 48, height: 48, borderRadius: 24,
    backgroundColor: theme.colors.primary,
    justifyContent: 'center', alignItems: 'center',
  },

  // Smart Search
  smartSearchContainer: {
    margin: theme.spacing.md,
    marginTop: theme.spacing.sm,
  },
  smartSearchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 16,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    borderWidth: 1.5,
    borderColor: theme.colors.primary,
  },
  smartSearchIcon: { marginRight: theme.spacing.sm },
  smartSearchInput: {
    flex: 1,
    fontSize: theme.fontSize.md,
    color: theme.colors.text,
    paddingVertical: 8,
  },
  smartSearchSpinner: { marginLeft: theme.spacing.sm },
  smartSearchLocation: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 6,
    paddingHorizontal: theme.spacing.xs,
  },
  smartSearchLocationText: { fontSize: 11, color: theme.colors.primary, fontWeight: '500' },

  // Search Results
  searchResultCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: theme.spacing.md,
    marginBottom: theme.spacing.sm,
    elevation: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
  },
  searchResultHeader: { flexDirection: 'row', marginBottom: theme.spacing.sm },
  searchResultImageWrap: { width: 56, height: 56, borderRadius: 12, overflow: 'hidden', marginRight: theme.spacing.md },
  searchResultImage: { width: '100%', height: '100%', borderRadius: 12 },
  searchResultImagePlaceholder: {
    width: '100%', height: '100%', borderRadius: 12,
    backgroundColor: theme.colors.background,
    justifyContent: 'center', alignItems: 'center',
  },
  searchResultInfo: { flex: 1 },
  searchResultName: { fontSize: theme.fontSize.md, fontWeight: 'bold', color: theme.colors.text },
  searchResultMeta: { fontSize: theme.fontSize.xs, color: theme.colors.textSecondary, marginTop: 2 },
  searchResultPrices: { marginTop: theme.spacing.xs },
  bestPriceBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: theme.colors.success, borderRadius: 8,
    paddingHorizontal: 8, paddingVertical: 3, alignSelf: 'flex-start',
  },
  bestPriceBadgeText: { color: '#fff', fontSize: 10, fontWeight: 'bold' },
  bestPriceValue: { fontSize: theme.fontSize.xl, fontWeight: 'bold', color: theme.colors.success, marginTop: 4 },
  bestPriceChain: { fontSize: theme.fontSize.sm, color: theme.colors.text, fontWeight: '500', marginTop: 2 },
  bestPriceDistance: { fontSize: theme.fontSize.xs, color: theme.colors.primary, marginTop: 2 },
  otherPricesRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  otherPriceChip: {
    backgroundColor: theme.colors.background, borderRadius: 8,
    paddingHorizontal: 8, paddingVertical: 4, alignItems: 'center',
  },
  otherPriceChain: { fontSize: 10, color: theme.colors.textSecondary },
  otherPriceValue: { fontSize: theme.fontSize.sm, fontWeight: 'bold', color: theme.colors.text, marginTop: 2 },
  otherPriceDist: { fontSize: 9, color: theme.colors.textLight, marginTop: 1 },
  noPriceText: { fontSize: theme.fontSize.sm, color: theme.colors.textLight, fontStyle: 'italic' },
  emptySearch: { alignItems: 'center', padding: theme.spacing.xl, marginTop: theme.spacing.md },
  emptySearchText: { fontSize: theme.fontSize.lg, color: theme.colors.text, marginTop: theme.spacing.md },
  emptySearchSub: { fontSize: theme.fontSize.sm, color: theme.colors.textSecondary, marginTop: 4 },

  // Main CTA (kept for reference, not used)
  mainCTA: {
    flexDirection: 'row',
    alignItems: 'center',
    margin: theme.spacing.md,
    backgroundColor: theme.colors.primary,
    borderRadius: 20,
    padding: theme.spacing.lg,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
  },
  mainCTAIcon: {
    width: 56, height: 56, borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.2)',
    justifyContent: 'center', alignItems: 'center',
  },
  mainCTAContent: { flex: 1, marginLeft: theme.spacing.md },
  mainCTATitle: { fontSize: theme.fontSize.xl, fontWeight: 'bold', color: '#fff' },
  mainCTASubtitle: { fontSize: theme.fontSize.sm, color: 'rgba(255,255,255,0.8)', marginTop: 2 },

  // Sections
  section: { marginBottom: theme.spacing.lg, paddingHorizontal: theme.spacing.md },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: theme.spacing.md },
  sectionTitle: { fontSize: theme.fontSize.lg, fontWeight: 'bold', color: theme.colors.text },
  sectionLink: { fontSize: theme.fontSize.sm, color: theme.colors.primary },

  // Categories Grid
  categoriesGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm },
  categoryCard: {
    width: CARD_WIDTH,
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: theme.spacing.md,
    alignItems: 'center',
    elevation: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
  },
  categoryIconWrap: {
    width: 52, height: 52, borderRadius: 14,
    justifyContent: 'center', alignItems: 'center',
    marginBottom: theme.spacing.sm,
  },
  categoryName: { fontSize: theme.fontSize.sm, fontWeight: 'bold', color: theme.colors.text },
  categoryCount: { fontSize: theme.fontSize.xs, color: theme.colors.textLight, marginTop: 2 },

  // Product cards
  productCard: {
    width: 140,
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: theme.spacing.sm,
    marginRight: theme.spacing.md,
    elevation: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
  },
  productImage: { width: '100%', height: 80, borderRadius: 10 },
  productImagePlaceholder: {
    width: '100%', height: 80, borderRadius: 10,
    backgroundColor: theme.colors.background,
    justifyContent: 'center', alignItems: 'center',
  },
  productName: { fontSize: theme.fontSize.xs, color: theme.colors.text, marginTop: theme.spacing.xs, minHeight: 32 },
  productCardFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 },
  productPrice: { fontSize: theme.fontSize.md, fontWeight: 'bold', color: theme.colors.success },
  categoryTag: { borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  categoryTagText: { fontSize: 10, fontWeight: 'bold' },

  // Sale cards
  saleCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: theme.spacing.md,
    marginRight: theme.spacing.md,
    width: 160,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  saleBadge: {
    position: 'absolute', top: theme.spacing.sm, left: theme.spacing.sm,
    backgroundColor: theme.colors.danger, borderRadius: 8,
    paddingHorizontal: theme.spacing.sm, paddingVertical: 2,
  },
  saleBadgeText: { color: '#fff', fontSize: theme.fontSize.sm, fontWeight: 'bold' },
  saleProductName: { fontSize: theme.fontSize.sm, color: theme.colors.text, marginTop: theme.spacing.md, minHeight: 40 },
  saleChainName: { fontSize: theme.fontSize.xs, color: theme.colors.textSecondary, marginTop: theme.spacing.xs },
  salePriceRow: { flexDirection: 'row', alignItems: 'center', marginTop: theme.spacing.sm, gap: theme.spacing.sm },
  saleOldPrice: { fontSize: theme.fontSize.sm, color: theme.colors.textLight, textDecorationLine: 'line-through' },
  saleNewPrice: { fontSize: theme.fontSize.xl, fontWeight: 'bold', color: theme.colors.success },
  saleDistance: { fontSize: theme.fontSize.xs, color: theme.colors.textLight, marginTop: theme.spacing.xs },

  // Chains
  chainRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    backgroundColor: '#fff', borderRadius: 14, padding: theme.spacing.md,
    marginBottom: theme.spacing.xs, elevation: 1,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.06, shadowRadius: 4,
  },
  chainInfo: { flex: 1 },
  chainName: { fontSize: theme.fontSize.md, fontWeight: 'bold', color: theme.colors.text },
  chainAddress: { fontSize: theme.fontSize.xs, color: theme.colors.textSecondary, marginTop: 2 },
  chainMeta: { alignItems: 'flex-end' },
  chainDistance: { fontSize: theme.fontSize.sm, color: theme.colors.primary, fontWeight: 'bold' },
  chainProducts: { fontSize: theme.fontSize.xs, color: theme.colors.textLight },

  // Chain Summary
  chainSummaryRow: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#fff', borderRadius: 14, padding: theme.spacing.md,
    marginBottom: theme.spacing.xs, elevation: 1,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.06, shadowRadius: 4,
  },
  chainSummaryIcon: {
    width: 44, height: 44, borderRadius: 12,
    backgroundColor: theme.colors.primaryLight,
    justifyContent: 'center', alignItems: 'center', marginRight: theme.spacing.md,
  },
  chainSummaryInfo: { flex: 1 },
  chainSummaryName: { fontSize: theme.fontSize.md, fontWeight: 'bold', color: theme.colors.text },
  chainSummaryMeta: { fontSize: theme.fontSize.xs, color: theme.colors.textSecondary, marginTop: 2 },
  chainSummaryBadge: { flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: theme.colors.successLight, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3, marginRight: theme.spacing.sm },
  chainSummaryBadgeText: { fontSize: 10, color: theme.colors.success, fontWeight: 'bold' },

  // Quick Actions
  quickActionsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm },
  quickActionCard: {
    width: CARD_WIDTH,
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: theme.spacing.md,
    alignItems: 'center',
    elevation: 1,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.06, shadowRadius: 4,
  },
  quickActionIcon: {
    width: 48, height: 48, borderRadius: 14,
    justifyContent: 'center', alignItems: 'center',
    marginBottom: theme.spacing.xs,
  },
  quickActionText: { fontSize: theme.fontSize.xs, color: theme.colors.text, fontWeight: '600' },
});
