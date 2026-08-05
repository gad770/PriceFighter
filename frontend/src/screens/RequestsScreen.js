import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  RefreshControl,
  TouchableOpacity,
  TextInput,
  Modal,
  Alert,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import { MaterialCommunityIcons } from 'react-native-vector-icons';
import { useAuth } from '../context/AuthContext';
import { useLocation } from '../context/LocationContext';
import { useTheme } from '../context/ThemeContext';
import { requestsApi } from '../api/client';
import { theme, formatPrice } from '../theme';

export function RequestsScreen({ navigation }) {
  const dynamicTheme = useTheme();
  const { user } = useAuth();
  const { location } = useLocation();
  const [tab, setTab] = useState('feed'); // feed | mine | contributed | thanks
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [stats, setStats] = useState(null);
  const [sortBy, setSortBy] = useState('recent');
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);

  const loadData = useCallback(async (reset = false) => {
    const currentPage = reset ? 1 : page;
    try {
      if (tab === 'feed') {
        const res = await requestsApi.list({
          status: 'OPEN',
          sortBy,
          page: currentPage,
          limit: 20,
        });
        setRequests(reset ? res.requests : [...requests, ...res.requests]);
        setHasMore(res.hasMore);
      } else if (tab === 'mine') {
        const res = await requestsApi.myRequests();
        setRequests(res.requests || []);
      } else if (tab === 'contributed') {
        const res = await requestsApi.myContributions();
        setRequests(res.contributions || []);
      } else if (tab === 'thanks') {
        const res = await requestsApi.myThanks();
        setRequests(res.thanks || []);
      }
    } catch (err) {
      console.error('Requests load error:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [tab, sortBy, page, requests]);

  useEffect(() => {
    setLoading(true);
    setPage(1);
    loadData(true);
  }, [tab, sortBy]);

  useEffect(() => {
    requestsApi.stats().then(setStats).catch(() => { });
  }, []);

  const onRefresh = () => {
    setRefreshing(true);
    setPage(1);
    loadData(true);
  };

  const loadMore = () => {
    if (hasMore && tab === 'feed') {
      setPage(page + 1);
      loadData(false);
    }
  };

  const openRequest = (id) => {
    navigation.navigate('RequestDetail', { id });
  };

  const statusColors = {
    OPEN: theme.colors.warning,
    PARTIALLY_FULFILLED: theme.colors.info,
    FULFILLED: theme.colors.success,
    EXPIRED: theme.colors.textLight,
    CANCELLED: theme.colors.danger,
  };

  const statusLabels = {
    OPEN: 'פתוחה',
    PARTIALLY_FULFILLED: 'יש תשובות',
    FULFILLED: 'הושלמה',
    EXPIRED: 'פג תוקף',
    CANCELLED: 'בוטלה',
  };

  // ===== Stats banner =====
  const StatsBanner = () => {
    if (!stats) return null;
    return (
      <View style={styles.statsBanner}>
        <View style={styles.statItem}>
          <Text style={styles.statNumber}>{stats.openRequests}</Text>
          <Text style={styles.statLabel}>פתוחות</Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.statItem}>
          <Text style={styles.statNumber}>{stats.totalContributions}</Text>
          <Text style={styles.statLabel}>עזרו</Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.statItem}>
          <Text style={styles.statNumber}>{stats.totalThanks}</Text>
          <Text style={styles.statLabel}>תודות 🌟</Text>
        </View>
      </View>
    );
  };

  // ===== Feed item =====
  const renderFeedItem = ({ item }) => (
    <TouchableOpacity style={styles.requestCard} onPress={() => openRequest(item.id)}>
      <View style={styles.requestHeader}>
        <View style={[styles.statusBadge, { backgroundColor: statusColors[item.status] + '20' }]}>
          <Text style={[styles.statusText, { color: statusColors[item.status] }]}>
            {statusLabels[item.status] || item.status}
          </Text>
        </View>
        <Text style={styles.requestTime}>{timeAgo(item.createdAt)}</Text>
      </View>

      <Text style={styles.requestTitle}>{item.title}</Text>
      {item.description && (
        <Text style={styles.requestDesc} numberOfLines={2}>{item.description}</Text>
      )}

      <View style={styles.requestMeta}>
        <View style={styles.metaItem}>
          <MaterialCommunityIcons name="account" size={14} color={theme.colors.textSecondary} />
          <Text style={styles.metaText}>{item.requestedBy}</Text>
        </View>
        {item.city && (
          <View style={styles.metaItem}>
            <MaterialCommunityIcons name="map-marker" size={14} color={theme.colors.textSecondary} />
            <Text style={styles.metaText}>{item.city}</Text>
          </View>
        )}
        {item.targetPrice && (
          <View style={styles.metaItem}>
            <MaterialCommunityIcons name="target" size={14} color={theme.colors.primary} />
            <Text style={styles.metaText}>יעד: ₪{item.targetPrice}</Text>
          </View>
        )}
      </View>

      <View style={styles.requestFooter}>
        <View style={styles.footerStat}>
          <MaterialCommunityIcons name="hand-pointing-right" size={16} color={theme.colors.primary} />
          <Text style={styles.footerStatText}>{item.contributionCount || 0} עזרו</Text>
        </View>
        {item.thankYouCount > 0 && (
          <View style={styles.footerStat}>
            <MaterialCommunityIcons name="star" size={16} color="#FFD700" />
            <Text style={styles.footerStatText}>{item.thankYouCount} תודות</Text>
          </View>
        )}
        {item.isMine && (
          <View style={styles.mineBadge}>
            <Text style={styles.mineText}>שלי</Text>
          </View>
        )}
      </View>
    </TouchableOpacity>
  );

  // ===== My requests item =====
  const renderMyItem = ({ item }) => (
    <TouchableOpacity style={styles.requestCard} onPress={() => openRequest(item.id)}>
      <View style={styles.requestHeader}>
        <View style={[styles.statusBadge, { backgroundColor: statusColors[item.status] + '20' }]}>
          <Text style={[styles.statusText, { color: statusColors[item.status] }]}>
            {statusLabels[item.status] || item.status}
          </Text>
        </View>
      </View>
      <Text style={styles.requestTitle}>{item.title}</Text>
      <View style={styles.requestFooter}>
        <View style={styles.footerStat}>
          <MaterialCommunityIcons name="hand-pointing-right" size={16} color={theme.colors.primary} />
          <Text style={styles.footerStatText}>{item.contributionCount || 0} עזרו</Text>
        </View>
        {item.thankYouCount > 0 && (
          <View style={styles.footerStat}>
            <MaterialCommunityIcons name="star" size={16} color="#FFD700" />
            <Text style={styles.footerStatText}>{item.thankYouCount} תודות</Text>
          </View>
        )}
      </View>
    </TouchableOpacity>
  );

  // ===== My contribution item =====
  const renderContributionItem = ({ item }) => (
    <TouchableOpacity
      style={styles.requestCard}
      onPress={() => openRequest(item.requestId)}
    >
      <Text style={styles.requestTitle}>{item.requestTitle}</Text>
      <Text style={styles.contribChain}>{item.chainName}</Text>
      <View style={styles.contribPrices}>
        {item.salePrice && (
          <Text style={styles.contribSale}>₪{item.salePrice}</Text>
        )}
        {item.regularPrice && (
          <Text style={styles.contribRegular}>₪{item.regularPrice}</Text>
        )}
      </View>
      <View style={styles.requestFooter}>
        {item.isThanked ? (
          <View style={styles.footerStat}>
            <MaterialCommunityIcons name="star" size={16} color="#FFD700" />
            <Text style={styles.footerStatText}>
              קיבלת תודה! {item.stars} כוכבים
            </Text>
          </View>
        ) : (
          <Text style={styles.pendingThank}>ממתין לתודה...</Text>
        )}
        {item.confirmCount > 0 && (
          <View style={styles.footerStat}>
            <MaterialCommunityIcons name="check-circle" size={16} color={theme.colors.success} />
            <Text style={styles.footerStatText}>{item.confirmCount} אישרו</Text>
          </View>
        )}
      </View>
    </TouchableOpacity>
  );

  // ===== Thanks item =====
  const renderThanksItem = ({ item }) => (
    <View style={styles.requestCard}>
      <Text style={styles.requestTitle}>{item.requestTitle}</Text>
      <Text style={styles.thankedBy}>תודה מ-{item.thankedBy}</Text>
      <View style={styles.starsRow}>
        {[1, 2, 3, 4, 5].map((s) => (
          <MaterialCommunityIcons
            key={s}
            name={s <= item.stars ? 'star' : 'star-outline'}
            size={20}
            color="#FFD700"
          />
        ))}
      </View>
      <Text style={styles.thankTime}>{timeAgo(item.thankedAt)}</Text>
    </View>
  );

  return (
    <View style={[styles.container, { backgroundColor: dynamicTheme.colors?.background }]}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>בקשת עזרה</Text>
        <Text style={styles.headerSubtitle}>הקהילה עוזרת לך למצוא מחירים</Text>
      </View>

      <StatsBanner />

      {/* Tabs */}
      <View style={styles.tabsRow}>
        {[
          { key: 'feed', label: 'בקשות פתוחות', icon: 'hand-heart' },
          { key: 'mine', label: 'הבקשות שלי', icon: 'account-question' },
          { key: 'contributed', label: 'עזרתי ב...', icon: 'hand-pointing-right' },
          { key: 'thanks', label: 'תודות שקיבלתי', icon: 'star' },
        ].map((t) => (
          <TouchableOpacity
            key={t.key}
            style={[styles.tab, tab === t.key && styles.tabActive]}
            onPress={() => setTab(t.key)}
          >
            <MaterialCommunityIcons
              name={t.icon}
              size={16}
              color={tab === t.key ? '#fff' : theme.colors.textSecondary}
            />
            <Text style={[styles.tabText, tab === t.key && styles.tabTextActive]}>
              {t.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Sort options (feed only) */}
      {tab === 'feed' && (
        <View style={styles.sortRow}>
          {[
            { key: 'recent', label: 'חדשות' },
            { key: 'urgent', label: 'דחופות' },
            { key: 'popular', label: 'פופולריות' },
            { key: 'contributions', label: 'הכי הרבה עזרו' },
          ].map((s) => (
            <TouchableOpacity
              key={s.key}
              style={[styles.sortChip, sortBy === s.key && styles.sortChipActive]}
              onPress={() => setSortBy(s.key)}
            >
              <Text style={[styles.sortChipText, sortBy === s.key && styles.sortChipTextActive]}>
                {s.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      {/* Create button */}
      {tab === 'feed' && (
        <TouchableOpacity
          style={styles.createBtn}
          onPress={() => setShowCreate(true)}
        >
          <MaterialCommunityIcons name="plus" size={24} color="#fff" />
          <Text style={styles.createBtnText}>בקש עזרה מהקהילה</Text>
        </TouchableOpacity>
      )}

      {/* List */}
      <FlatList
        data={requests}
        keyExtractor={(item, index) => item.id || index.toString()}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        onEndReached={loadMore}
        onEndReachedThreshold={0.5}
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator size="large" color={theme.colors.primary} style={{ marginTop: 40 }} />
          ) : (
            <View style={styles.empty}>
              <MaterialCommunityIcons
                name={tab === 'feed' ? 'hand-heart' : tab === 'mine' ? 'account-question' : 'star'}
                size={48}
                color={theme.colors.textLight}
              />
              <Text style={styles.emptyText}>
                {tab === 'feed' && 'אין בקשות פתוחות כרגע'}
                {tab === 'mine' && 'לא פרסמת בקשות עדיין'}
                {tab === 'contributed' && 'עדיין לא עזרת לאף אחד'}
                {tab === 'thanks' && 'עדיין לא קיבלת תודות'}
              </Text>
              {tab === 'feed' && (
                <Text style={styles.emptySubtext}>פרסם בקשה והקהילה תעזור!</Text>
              )}
            </View>
          )
        }
        renderItem={
          tab === 'feed' ? renderFeedItem :
            tab === 'mine' ? renderMyItem :
              tab === 'contributed' ? renderContributionItem :
                renderThanksItem
        }
      />

      {/* Create request modal */}
      <CreateRequestModal
        visible={showCreate}
        onClose={() => setShowCreate(false)}
        location={location}
        onCreated={(newRequest) => {
          setShowCreate(false);
          openRequest(newRequest.id);
        }}
      />
    </View>
  );
}

// ============ Create Request Modal ============

function CreateRequestModal({ visible, onClose, location, onCreated }) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [productName, setProductName] = useState('');
  const [productBrand, setProductBrand] = useState('');
  const [barcode, setBarcode] = useState('');
  const [targetPrice, setTargetPrice] = useState('');
  const [city, setCity] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (!title) {
      Alert.alert('שגיאה', 'נדרשת כותרת');
      return;
    }
    setSubmitting(true);
    try {
      const res = await requestsApi.create({
        title,
        description,
        productName: productName || undefined,
        productBrand: productBrand || undefined,
        barcode: barcode || undefined,
        targetPrice: targetPrice || undefined,
        city: city || undefined,
        lat: location?.lat,
        lng: location?.lng,
      });
      // Reset form
      setTitle('');
      setDescription('');
      setProductName('');
      setProductBrand('');
      setBarcode('');
      setTargetPrice('');
      setCity('');
      onCreated(res.request);
    } catch (err) {
      Alert.alert('שגיאה', err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={styles.modalOverlay}>
        <View style={styles.modalContent}>
          <ScrollView showsVerticalScrollIndicator={false}>
            <Text style={styles.modalTitle}>בקש עזרה מהקהילה</Text>
            <Text style={styles.modalSubtitle}>
              לא מצאת מחיר? פרסם בקשה והקהילה תעזור לך למצוא!
            </Text>

            <Text style={styles.label}>כותרת הבקשה *</Text>
            <TextInput
              style={styles.input}
              value={title}
              onChangeText={setTitle}
              textAlign="right"
              placeholder="לדוגמה: מחפש מחיר לחלב תנובה 1 ליטר"
              placeholderTextColor={theme.colors.textLight}
            />

            <Text style={styles.label}>תיאור (אופציונלי)</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              value={description}
              onChangeText={setDescription}
              textAlign="right"
              multiline
              placeholder="פרטים נוספים — איזה גודל, איזה סניף, וכו'"
              placeholderTextColor={theme.colors.textLight}
            />

            <Text style={styles.label}>שם מוצר</Text>
            <TextInput
              style={styles.input}
              value={productName}
              onChangeText={setProductName}
              textAlign="right"
              placeholder="שם המוצר"
              placeholderTextColor={theme.colors.textLight}
            />

            <View style={styles.formRow}>
              <View style={styles.formField}>
                <Text style={styles.label}>מותג</Text>
                <TextInput
                  style={styles.input}
                  value={productBrand}
                  onChangeText={setProductBrand}
                  textAlign="right"
                  placeholder="מותג"
                  placeholderTextColor={theme.colors.textLight}
                />
              </View>
              <View style={styles.formField}>
                <Text style={styles.label}>ברקוד</Text>
                <TextInput
                  style={styles.input}
                  value={barcode}
                  onChangeText={setBarcode}
                  textAlign="center"
                  placeholder="729..."
                  keyboardType="number-pad"
                  placeholderTextColor={theme.colors.textLight}
                />
              </View>
            </View>

            <View style={styles.formRow}>
              <View style={styles.formField}>
                <Text style={styles.label}>מחיר יעד</Text>
                <TextInput
                  style={styles.input}
                  value={targetPrice}
                  onChangeText={setTargetPrice}
                  textAlign="center"
                  placeholder="₪"
                  keyboardType="decimal-pad"
                  placeholderTextColor={theme.colors.textLight}
                />
              </View>
              <View style={styles.formField}>
                <Text style={styles.label}>עיר</Text>
                <TextInput
                  style={styles.input}
                  value={city}
                  onChangeText={setCity}
                  textAlign="right"
                  placeholder="עיר"
                  placeholderTextColor={theme.colors.textLight}
                />
              </View>
            </View>

            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.cancelBtn} onPress={onClose}>
                <Text style={styles.cancelText}>ביטול</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.confirmBtn}
                onPress={handleSubmit}
                disabled={submitting}
              >
                {submitting ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <Text style={styles.confirmText}>פרסם בקשה</Text>
                )}
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

// ============ Request Detail Screen ============

export function RequestDetailScreen({ navigation, route }) {
  const { user } = useAuth();
  const { location } = useLocation();
  const { id } = route.params;
  const [request, setRequest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showContribute, setShowContribute] = useState(false);
  const [thanking, setThanking] = useState(null);

  const loadRequest = useCallback(async () => {
    try {
      const res = await requestsApi.get(id);
      setRequest(res);
    } catch (err) {
      console.error('Request detail error:', err);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadRequest();
  }, [loadRequest]);

  const handleThank = async (contribId, stars) => {
    setThanking(contribId);
    try {
      await requestsApi.thank(id, contribId, stars);
      Alert.alert('🌟', `אמרת תודה עם ${stars} כוכבים!`);
      loadRequest();
    } catch (err) {
      Alert.alert('שגיאה', err.message);
    } finally {
      setThanking(null);
    }
  };

  const handleConfirm = async (contribId) => {
    try {
      await requestsApi.confirmContribution(id, contribId);
      Alert.alert('✅', 'אישרת את המחיר. תודה על האימות!');
      loadRequest();
    } catch (err) {
      Alert.alert('שגיאה', err.message);
    }
  };

  if (loading) {
    return (
      <View style={styles.container}>
        <ActivityIndicator size="large" color={theme.colors.primary} style={{ marginTop: 40 }} />
      </View>
    );
  }

  if (!request) {
    return (
      <View style={styles.container}>
        <Text style={styles.emptyText}>בקשה לא נמצאה</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 100 }}>
      {/* Request header */}
      <View style={styles.detailHeader}>
        <Text style={styles.detailTitle}>{request.title}</Text>
        {request.description && (
          <Text style={styles.detailDesc}>{request.description}</Text>
        )}

        <View style={styles.detailMeta}>
          <View style={styles.metaItem}>
            <MaterialCommunityIcons name="account" size={16} color={theme.colors.textSecondary} />
            <Text style={styles.metaText}>{request.requestedBy.displayName}</Text>
          </View>
          {request.city && (
            <View style={styles.metaItem}>
              <MaterialCommunityIcons name="map-marker" size={16} color={theme.colors.textSecondary} />
              <Text style={styles.metaText}>{request.city}</Text>
            </View>
          )}
          {request.targetPrice && (
            <View style={styles.metaItem}>
              <MaterialCommunityIcons name="target" size={16} color={theme.colors.primary} />
              <Text style={styles.metaText}>יעד: ₪{request.targetPrice}</Text>
            </View>
          )}
        </View>

        <View style={styles.detailStats}>
          <View style={styles.detailStatBox}>
            <Text style={styles.detailStatNum}>{request.contributionCount}</Text>
            <Text style={styles.detailStatLabel}>עזרו</Text>
          </View>
          <View style={styles.detailStatBox}>
            <Text style={styles.detailStatNum}>{request.viewCount}</Text>
            <Text style={styles.detailStatLabel}>צפיות</Text>
          </View>
          {request.thankYouCount > 0 && (
            <View style={styles.detailStatBox}>
              <Text style={styles.detailStatNum}>{request.thankYouCount}</Text>
              <Text style={styles.detailStatLabel}>תודות 🌟</Text>
            </View>
          )}
        </View>
      </View>

      {/* Contribute button (not mine, haven't contributed) */}
      {!request.isMine && !request.hasContributed && request.status === 'OPEN' && (
        <TouchableOpacity
          style={styles.contributeBtn}
          onPress={() => setShowContribute(true)}
        >
          <MaterialCommunityIcons name="hand-pointing-right" size={24} color="#fff" />
          <Text style={styles.contributeBtnText}>אני יודע! אעזור 🤝</Text>
        </TouchableOpacity>
      )}

      {request.hasContributed && (
        <View style={styles.alreadyContributed}>
          <MaterialCommunityIcons name="check-circle" size={20} color={theme.colors.success} />
          <Text style={styles.alreadyContributedText}>כבר עזרת בבקשה זו — תודה!</Text>
        </View>
      )}

      {/* Contributions list */}
      <View style={styles.contributionsSection}>
        <Text style={styles.sectionTitle}>
          תשובות הקהילה ({request.contributions?.length || 0})
        </Text>

        {request.contributions?.length === 0 ? (
          <View style={styles.emptyContrib}>
            <MaterialCommunityIcons name="clock-outline" size={32} color={theme.colors.textLight} />
            <Text style={styles.emptyContribText}>ממתין לעזרה מהקהילה...</Text>
          </View>
        ) : (
          request.contributions.map((contrib) => (
            <View key={contrib.id} style={styles.contribCard}>
              <View style={styles.contribHeader}>
                <View>
                  <Text style={styles.contribChainName}>{contrib.chainName}</Text>
                  {contrib.businessName && (
                    <Text style={styles.contribBusiness}>{contrib.businessName}</Text>
                  )}
                </View>
                <View style={styles.contribPrices}>
                  {contrib.salePrice && (
                    <Text style={styles.contribSalePrice}>₪{contrib.salePrice}</Text>
                  )}
                  {contrib.regularPrice && (
                    <Text style={styles.contribRegPrice}>₪{contrib.regularPrice}</Text>
                  )}
                </View>
              </View>

              {contrib.productName && (
                <Text style={styles.contribProduct}>{contrib.productName}</Text>
              )}

              {contrib.notes && (
                <Text style={styles.contribNotes}>{contrib.notes}</Text>
              )}

              {contrib.imageUrl && (
                <Image
                  source={{ uri: contrib.imageUrl }}
                  style={styles.contribImage}
                  resizeMode="cover"
                />
              )}

              {/* Contributor info */}
              <View style={styles.contribFooter}>
                <View style={styles.contribContributor}>
                  <MaterialCommunityIcons name="account-circle" size={18} color={theme.colors.primary} />
                  <Text style={styles.contribContributorName}>
                    {contrib.contributor.displayName}
                  </Text>
                  {contrib.contributor.reputation > 100 && (
                    <MaterialCommunityIcons name="medal" size={14} color="#FFD700" />
                  )}
                </View>
                <Text style={styles.contribTime}>{timeAgo(contrib.createdAt)}</Text>
              </View>

              {/* Confirmations */}
              {contrib.confirmCount > 0 && (
                <View style={styles.confirmRow}>
                  <MaterialCommunityIcons name="check-circle" size={14} color={theme.colors.success} />
                  <Text style={styles.confirmText}>{contrib.confirmCount} משתמשים אישרו</Text>
                </View>
              )}

              {/* Thank you section (for request owner) */}
              {request.isMine && !contrib.isThanked && (
                <View style={styles.thankSection}>
                  <Text style={styles.thankPrompt}>אמר תודה ותן כוכבים:</Text>
                  <View style={styles.thankActions}>
                    {[1, 2, 3, 4, 5].map((s) => (
                      <TouchableOpacity
                        key={s}
                        onPress={() => handleThank(contrib.id, s)}
                        disabled={thanking === contrib.id}
                      >
                        <MaterialCommunityIcons
                          name={thanking === contrib.id ? 'loading' : 'star-outline'}
                          size={28}
                          color="#FFD700"
                        />
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              )}

              {contrib.isThanked && (
                <View style={styles.thankedBadge}>
                  <MaterialCommunityIcons name="star" size={16} color="#FFD700" />
                  <Text style={styles.thankedText}>
                    קיבל תודה! {contrib.stars} כוכבים 🌟
                  </Text>
                </View>
              )}

              {/* Confirm button (for other users) */}
              {!request.isMine && !contrib.isMyContribution && (
                <TouchableOpacity
                  style={styles.confirmBtn}
                  onPress={() => handleConfirm(contrib.id)}
                >
                  <MaterialCommunityIcons name="check" size={16} color={theme.colors.success} />
                  <Text style={styles.confirmBtnText}>אני מאשר שהמחיר נכון</Text>
                </TouchableOpacity>
              )}
            </View>
          ))
        )}
      </View>

      {/* Contribute modal */}
      <ContributeModal
        visible={showContribute}
        onClose={() => setShowContribute(false)}
        requestId={id}
        requestTitle={request.title}
        location={location}
        onContributed={() => {
          setShowContribute(false);
          loadRequest();
        }}
      />
    </ScrollView>
  );
}

// ============ Contribute Modal ============

function ContributeModal({ visible, onClose, requestId, requestTitle, location, onContributed }) {
  const [chainName, setChainName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [regularPrice, setRegularPrice] = useState('');
  const [salePrice, setSalePrice] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (!chainName) {
      Alert.alert('שגיאה', 'נדרש שם רשת/עסק');
      return;
    }
    setSubmitting(true);
    try {
      await requestsApi.contribute(requestId, {
        chainName,
        businessName: businessName || undefined,
        regularPrice: regularPrice || undefined,
        salePrice: salePrice || undefined,
        notes: notes || undefined,
      });
      Alert.alert('תודה רבה! 🌟', 'העזרה שלך תסייע למשתמשים רבים!');
      // Reset
      setChainName('');
      setBusinessName('');
      setRegularPrice('');
      setSalePrice('');
      setNotes('');
      onContributed();
    } catch (err) {
      Alert.alert('שגיאה', err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent>
      <View style={styles.modalOverlay}>
        <View style={styles.modalContent}>
          <ScrollView showsVerticalScrollIndicator={false}>
            <Text style={styles.modalTitle}>עזור לקהילה 🤝</Text>
            <Text style={styles.modalSubtitle} numberOfLines={2}>{requestTitle}</Text>

            <Text style={styles.label}>שם רשת / עסק *</Text>
            <TextInput
              style={styles.input}
              value={chainName}
              onChangeText={setChainName}
              textAlign="right"
              placeholder="לדוגמה: רמי לוי, שופרסל..."
              placeholderTextColor={theme.colors.textLight}
            />

            <Text style={styles.label}>שם סניף (אופציונלי)</Text>
            <TextInput
              style={styles.input}
              value={businessName}
              onChangeText={setBusinessName}
              textAlign="right"
              placeholder="לדוגמה: רמי לוי תל אביב"
              placeholderTextColor={theme.colors.textLight}
            />

            <View style={styles.formRow}>
              <View style={styles.formField}>
                <Text style={styles.label}>מחיר רגיל</Text>
                <TextInput
                  style={styles.input}
                  value={regularPrice}
                  onChangeText={setRegularPrice}
                  textAlign="center"
                  placeholder="₪"
                  keyboardType="decimal-pad"
                  placeholderTextColor={theme.colors.textLight}
                />
              </View>
              <View style={styles.formField}>
                <Text style={styles.label}>מחיר מבצע</Text>
                <TextInput
                  style={styles.input}
                  value={salePrice}
                  onChangeText={setSalePrice}
                  textAlign="center"
                  placeholder="₪"
                  keyboardType="decimal-pad"
                  placeholderTextColor={theme.colors.textLight}
                />
              </View>
            </View>

            <Text style={styles.label}>הערות (אופציונלי)</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              value={notes}
              onChangeText={setNotes}
              textAlign="right"
              multiline
              placeholder="פרטים נוספים על המבצע..."
              placeholderTextColor={theme.colors.textLight}
            />

            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.cancelBtn} onPress={onClose}>
                <Text style={styles.cancelText}>ביטול</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.confirmBtn}
                onPress={handleSubmit}
                disabled={submitting}
              >
                {submitting ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <Text style={styles.confirmText}>שלח עזרה 🤝</Text>
                )}
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

// ============ Helpers ============

function timeAgo(dateStr) {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  const now = new Date();
  const diff = Math.floor((now - date) / 1000);
  if (diff < 60) return 'עכשיו';
  if (diff < 3600) return `לפני ${Math.floor(diff / 60)} דק'`;
  if (diff < 86400) return `לפני ${Math.floor(diff / 3600)} שעות`;
  if (diff < 604800) return `לפני ${Math.floor(diff / 86400)} ימים`;
  return date.toLocaleDateString('he-IL');
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.background },
  header: { padding: theme.spacing.lg, backgroundColor: theme.colors.surface, borderBottomWidth: 1, borderBottomColor: theme.colors.border },
  headerTitle: { fontSize: theme.fontSize.xxl, fontWeight: 'bold', color: theme.colors.text },
  headerSubtitle: { fontSize: theme.fontSize.sm, color: theme.colors.textSecondary, marginTop: theme.spacing.xs },
  // Stats banner
  statsBanner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.surface, paddingVertical: theme.spacing.md, borderBottomWidth: 1, borderBottomColor: theme.colors.border },
  statItem: { alignItems: 'center', paddingHorizontal: theme.spacing.lg },
  statNumber: { fontSize: theme.fontSize.xl, fontWeight: 'bold', color: theme.colors.primary },
  statLabel: { fontSize: theme.fontSize.xs, color: theme.colors.textSecondary, marginTop: 2 },
  statDivider: { width: 1, height: 30, backgroundColor: theme.colors.border },
  // Tabs
  tabsRow: { flexDirection: 'row', backgroundColor: theme.colors.surface, paddingHorizontal: theme.spacing.sm, paddingVertical: theme.spacing.xs, borderBottomWidth: 1, borderBottomColor: theme.colors.border },
  tab: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingVertical: theme.spacing.sm, borderRadius: theme.borderRadius.sm, marginHorizontal: 2 },
  tabActive: { backgroundColor: theme.colors.primary },
  tabText: { fontSize: 10, color: theme.colors.textSecondary, fontWeight: '500' },
  tabTextActive: { color: '#fff', fontWeight: 'bold' },
  // Sort
  sortRow: { flexDirection: 'row', paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.sm, gap: theme.spacing.xs },
  sortChip: { paddingHorizontal: theme.spacing.md, paddingVertical: theme.spacing.xs, borderRadius: 16, backgroundColor: theme.colors.surface, borderWidth: 1, borderColor: theme.colors.border },
  sortChipActive: { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary },
  sortChipText: { fontSize: theme.fontSize.xs, color: theme.colors.textSecondary },
  sortChipTextActive: { color: '#fff', fontWeight: 'bold' },
  // Create button
  createBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: theme.spacing.sm, margin: theme.spacing.md, backgroundColor: theme.colors.primary, borderRadius: theme.borderRadius.md, padding: theme.spacing.md },
  createBtnText: { color: '#fff', fontSize: theme.fontSize.md, fontWeight: 'bold' },
  // Request card
  requestCard: { backgroundColor: theme.colors.surface, marginHorizontal: theme.spacing.md, marginBottom: theme.spacing.sm, borderRadius: theme.borderRadius.lg, padding: theme.spacing.md },
  requestHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: theme.spacing.xs },
  statusBadge: { paddingHorizontal: theme.spacing.sm, paddingVertical: 2, borderRadius: 6 },
  statusText: { fontSize: 10, fontWeight: 'bold' },
  requestTime: { fontSize: theme.fontSize.xs, color: theme.colors.textLight },
  requestTitle: { fontSize: theme.fontSize.md, fontWeight: 'bold', color: theme.colors.text },
  requestDesc: { fontSize: theme.fontSize.sm, color: theme.colors.textSecondary, marginTop: theme.spacing.xs, lineHeight: 20 },
  requestMeta: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm, marginTop: theme.spacing.sm },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaText: { fontSize: theme.fontSize.xs, color: theme.colors.textSecondary },
  requestFooter: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md, marginTop: theme.spacing.sm, paddingTop: theme.spacing.sm, borderTopWidth: 1, borderTopColor: theme.colors.border },
  footerStat: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  footerStatText: { fontSize: theme.fontSize.xs, color: theme.colors.textSecondary },
  mineBadge: { backgroundColor: theme.colors.primary, borderRadius: 6, paddingHorizontal: theme.spacing.sm, paddingVertical: 2, marginRight: 'auto' },
  mineText: { color: '#fff', fontSize: 10, fontWeight: 'bold' },
  pendingThank: { fontSize: theme.fontSize.xs, color: theme.colors.warning, fontStyle: 'italic' },
  contribChain: { fontSize: theme.fontSize.sm, color: theme.colors.textSecondary, marginTop: 2 },
  contribPrices: { flexDirection: 'row', gap: theme.spacing.sm, alignItems: 'center' },
  contribSale: { fontSize: theme.fontSize.lg, fontWeight: 'bold', color: theme.colors.success },
  contribRegular: { fontSize: theme.fontSize.sm, color: theme.colors.textLight, textDecorationLine: 'line-through' },
  thankedBy: { fontSize: theme.fontSize.sm, color: theme.colors.textSecondary, marginTop: 2 },
  starsRow: { flexDirection: 'row', gap: 2, marginTop: theme.spacing.xs },
  thankTime: { fontSize: theme.fontSize.xs, color: theme.colors.textLight, marginTop: theme.spacing.xs },
  // Empty
  empty: { alignItems: 'center', padding: theme.spacing.xl, marginTop: theme.spacing.xl },
  emptyText: { fontSize: theme.fontSize.lg, color: theme.colors.text, marginTop: theme.spacing.md, textAlign: 'center' },
  emptySubtext: { fontSize: theme.fontSize.sm, color: theme.colors.textSecondary, marginTop: theme.spacing.xs, textAlign: 'center' },
  // Modal
  modalOverlay: { flex: 1, justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.5)', padding: theme.spacing.lg },
  modalContent: { backgroundColor: '#fff', borderRadius: theme.borderRadius.lg, padding: theme.spacing.lg, maxHeight: '90%' },
  modalTitle: { fontSize: theme.fontSize.xxl, fontWeight: 'bold', color: theme.colors.text, marginBottom: theme.spacing.xs },
  modalSubtitle: { fontSize: theme.fontSize.sm, color: theme.colors.textSecondary, marginBottom: theme.spacing.md },
  label: { fontSize: theme.fontSize.sm, fontWeight: 'bold', color: theme.colors.text, marginBottom: theme.spacing.xs, marginTop: theme.spacing.md },
  input: { borderWidth: 1, borderColor: theme.colors.border, borderRadius: theme.borderRadius.md, padding: theme.spacing.md, fontSize: theme.fontSize.md, color: theme.colors.text, backgroundColor: theme.colors.surface },
  textArea: { minHeight: 80 },
  formRow: { flexDirection: 'row', gap: theme.spacing.md },
  formField: { flex: 1 },
  modalActions: { flexDirection: 'row', gap: theme.spacing.md, marginTop: theme.spacing.lg },
  cancelBtn: { flex: 1, alignItems: 'center', padding: theme.spacing.md, borderWidth: 1, borderColor: theme.colors.border, borderRadius: theme.borderRadius.md },
  cancelText: { color: theme.colors.textSecondary, fontSize: theme.fontSize.md },
  confirmBtn: { flex: 1, alignItems: 'center', padding: theme.spacing.md, backgroundColor: theme.colors.primary, borderRadius: theme.borderRadius.md },
  confirmText: { color: '#fff', fontSize: theme.fontSize.md, fontWeight: 'bold' },
  // Detail screen
  detailHeader: { backgroundColor: theme.colors.surface, padding: theme.spacing.lg, borderBottomWidth: 1, borderBottomColor: theme.colors.border },
  detailTitle: { fontSize: theme.fontSize.xxl, fontWeight: 'bold', color: theme.colors.text },
  detailDesc: { fontSize: theme.fontSize.md, color: theme.colors.textSecondary, marginTop: theme.spacing.sm, lineHeight: 22 },
  detailMeta: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.md, marginTop: theme.spacing.md },
  detailStats: { flexDirection: 'row', gap: theme.spacing.lg, marginTop: theme.spacing.md, paddingTop: theme.spacing.md, borderTopWidth: 1, borderTopColor: theme.colors.border },
  detailStatBox: { alignItems: 'center' },
  detailStatNum: { fontSize: theme.fontSize.xl, fontWeight: 'bold', color: theme.colors.primary },
  detailStatLabel: { fontSize: theme.fontSize.xs, color: theme.colors.textSecondary, marginTop: 2 },
  contributeBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: theme.spacing.sm, margin: theme.spacing.md, backgroundColor: theme.colors.success, borderRadius: theme.borderRadius.md, padding: theme.spacing.lg },
  contributeBtnText: { color: '#fff', fontSize: theme.fontSize.lg, fontWeight: 'bold' },
  alreadyContributed: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: theme.spacing.sm, margin: theme.spacing.md, padding: theme.spacing.md, backgroundColor: theme.colors.successLight, borderRadius: theme.borderRadius.md },
  alreadyContributedText: { color: theme.colors.success, fontSize: theme.fontSize.md, fontWeight: '500' },
  // Contributions
  contributionsSection: { padding: theme.spacing.md },
  sectionTitle: { fontSize: theme.fontSize.lg, fontWeight: 'bold', color: theme.colors.text, marginBottom: theme.spacing.md },
  emptyContrib: { alignItems: 'center', padding: theme.spacing.xl },
  emptyContribText: { fontSize: theme.fontSize.md, color: theme.colors.textSecondary, marginTop: theme.spacing.sm },
  contribCard: { backgroundColor: theme.colors.surface, borderRadius: theme.borderRadius.lg, padding: theme.spacing.md, marginBottom: theme.spacing.sm },
  contribHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  contribChainName: { fontSize: theme.fontSize.md, fontWeight: 'bold', color: theme.colors.text },
  contribBusiness: { fontSize: theme.fontSize.xs, color: theme.colors.textSecondary, marginTop: 2 },
  contribSalePrice: { fontSize: theme.fontSize.xl, fontWeight: 'bold', color: theme.colors.success },
  contribRegPrice: { fontSize: theme.fontSize.sm, color: theme.colors.textLight, textDecorationLine: 'line-through' },
  contribProduct: { fontSize: theme.fontSize.sm, color: theme.colors.text, marginTop: theme.spacing.xs },
  contribNotes: { fontSize: theme.fontSize.sm, color: theme.colors.textSecondary, marginTop: theme.spacing.xs, lineHeight: 20 },
  contribImage: { width: '100%', height: 150, borderRadius: theme.borderRadius.md, marginTop: theme.spacing.sm },
  contribFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: theme.spacing.sm, paddingTop: theme.spacing.sm, borderTopWidth: 1, borderTopColor: theme.colors.border },
  contribContributor: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  contribContributorName: { fontSize: theme.fontSize.sm, color: theme.colors.primary, fontWeight: '500' },
  contribTime: { fontSize: theme.fontSize.xs, color: theme.colors.textLight },
  confirmRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: theme.spacing.xs },
  confirmText: { fontSize: theme.fontSize.xs, color: theme.colors.success },
  // Thank section
  thankSection: { marginTop: theme.spacing.sm, backgroundColor: '#FFFBF0', borderRadius: theme.borderRadius.md, padding: theme.spacing.md },
  thankPrompt: { fontSize: theme.fontSize.sm, color: theme.colors.text, fontWeight: 'bold', marginBottom: theme.spacing.xs },
  thankActions: { flexDirection: 'row', gap: theme.spacing.sm },
  thankedBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: theme.spacing.sm, backgroundColor: theme.colors.successLight, borderRadius: 6, paddingHorizontal: theme.spacing.sm, paddingVertical: 4, alignSelf: 'flex-start' },
  thankedText: { fontSize: theme.fontSize.xs, color: theme.colors.success, fontWeight: 'bold' },
  confirmBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, marginTop: theme.spacing.sm, paddingVertical: theme.spacing.sm, borderWidth: 1, borderColor: theme.colors.success, borderRadius: theme.borderRadius.sm },
  confirmBtnText: { fontSize: theme.fontSize.xs, color: theme.colors.success, fontWeight: '500' },
});
