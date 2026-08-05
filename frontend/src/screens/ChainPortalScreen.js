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
  Switch,
} from 'react-native';
import { MaterialCommunityIcons } from 'react-native-vector-icons';
import { useAuth } from '../context/AuthContext';
import { chainPortalApi } from '../api/client';
import { theme } from '../theme';

export function ChainPortalScreen({ navigation }) {
  const { user } = useAuth();
  const [tab, setTab] = useState('dashboard'); // dashboard | deals | prices | accounts
  const [stats, setStats] = useState(null);
  const [deals, setDeals] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showPublish, setShowPublish] = useState(false);
  const [showPriceUpload, setShowPriceUpload] = useState(false);
  const [showCreateAccount, setShowCreateAccount] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  const loadData = useCallback(async () => {
    try {
      if (tab === 'dashboard') {
        const s = await chainPortalApi.stats();
        setStats(s);
      } else if (tab === 'deals') {
        const res = await chainPortalApi.listDeals({ limit: 50 });
        setDeals(res.deals || []);
      } else if (tab === 'accounts') {
        const res = await chainPortalApi.listAccounts();
        setAccounts(res.accounts || []);
      }
    } catch (err) {
      console.error('Chain portal load error:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [tab]);

  useEffect(() => {
    setLoading(true);
    loadData();
  }, [tab]);

  useEffect(() => {
    if (user?.role === 'ADMIN') setIsAdmin(true);
  }, [user]);

  const onRefresh = () => {
    setRefreshing(true);
    loadData();
  };

  // ===== Dashboard tab =====
  const renderDashboard = () => {
    if (loading || !stats) {
      return <ActivityIndicator size="large" color={theme.colors.primary} style={{ marginTop: 40 }} />;
    }
    return (
      <ScrollView style={styles.tabContent}>
        <View style={styles.welcomeCard}>
          <MaterialCommunityIcons name="store" size={32} color={theme.colors.primary} />
          <Text style={styles.welcomeTitle}>{stats.chainName}</Text>
          <Text style={styles.welcomeSubtitle}>פורטל רשתות — ניהול מבצעים ומחירים</Text>
        </View>

        <View style={styles.statsGrid}>
          <StatCard icon="tag" label="סה״כ מבצעים" value={stats.totalDeals} color={theme.colors.primary} />
          <StatCard icon="fire" label="מבצעים פעילים" value={stats.activeDeals} color={theme.colors.success} />
          <StatCard icon="eye" label="צפיות" value={stats.totalViews} color={theme.colors.info} />
          <StatCard icon="heart" label="לייקים" value={stats.totalLikes} color={theme.colors.danger} />
          <StatCard icon="alert" label="דיווחים" value={stats.totalReports} color={theme.colors.warning} />
          <StatCard icon="currency-usd" label="מחירים אונליין" value={stats.onlinePriceCount} color={theme.colors.primary} />
        </View>

        <TouchableOpacity
          style={styles.actionBtn}
          onPress={() => setShowPublish(true)}
        >
          <MaterialCommunityIcons name="plus-circle" size={24} color="#fff" />
          <Text style={styles.actionBtnText}>פרסם מבצע רשמי</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.actionBtn, { backgroundColor: theme.colors.info }]}
          onPress={() => setShowPriceUpload(true)}
        >
          <MaterialCommunityIcons name="upload" size={24} color="#fff" />
          <Text style={styles.actionBtnText}>העלאת מחירים אונליין</Text>
        </TouchableOpacity>
      </ScrollView>
    );
  };

  // ===== Deals tab =====
  const renderDeals = () => (
    <View style={styles.tabContent}>
      <TouchableOpacity
        style={styles.actionBtn}
        onPress={() => setShowPublish(true)}
      >
        <MaterialCommunityIcons name="plus" size={24} color="#fff" />
        <Text style={styles.actionBtnText}>פרסם מבצע חדש</Text>
      </TouchableOpacity>

      <FlatList
        data={deals}
        keyExtractor={(item) => item.id}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator size="large" color={theme.colors.primary} style={{ marginTop: 40 }} />
          ) : (
            <View style={styles.empty}>
              <MaterialCommunityIcons name="tag-off" size={48} color={theme.colors.textLight} />
              <Text style={styles.emptyText}>אין מבצעים עדיין</Text>
            </View>
          )
        }
        renderItem={({ item }) => <DealCard deal={item} />}
      />
    </View>
  );

  // ===== Price upload tab =====
  const renderPrices = () => (
    <View style={styles.tabContent}>
      <View style={styles.infoCard}>
        <MaterialCommunityIcons name="information" size={24} color={theme.colors.info} />
        <Text style={styles.infoText}>
          העלאת מחירים אונליין מאפשרת למשתמשים להשוות מחירים מול הרשת שלך.{'\n'}
          ניתן להעלות מחירים בכמות גדולה (bulk) או להזין ידנית.
        </Text>
      </View>

      <TouchableOpacity
        style={[styles.actionBtn, { backgroundColor: theme.colors.info }]}
        onPress={() => setShowPriceUpload(true)}
      >
        <MaterialCommunityIcons name="upload" size={24} color="#fff" />
        <Text style={styles.actionBtnText}>העלאת מחירים</Text>
      </TouchableOpacity>
    </View>
  );

  // ===== Admin accounts tab =====
  const renderAccounts = () => (
    <View style={styles.tabContent}>
      {isAdmin && (
        <TouchableOpacity
          style={styles.actionBtn}
          onPress={() => setShowCreateAccount(true)}
        >
          <MaterialCommunityIcons name="account-plus" size={24} color="#fff" />
          <Text style={styles.actionBtnText}>צור חשבון רשת</Text>
        </TouchableOpacity>
      )}

      <FlatList
        data={accounts}
        keyExtractor={(item) => item.id}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator size="large" color={theme.colors.primary} style={{ marginTop: 40 }} />
          ) : (
            <View style={styles.empty}>
              <MaterialCommunityIcons name="store-off" size={48} color={theme.colors.textLight} />
              <Text style={styles.emptyText}>אין חשבונות רשת</Text>
            </View>
          )
        }
        renderItem={({ item }) => <AccountCard account={item} onVerify={handleVerify} onSuspend={handleSuspend} isAdmin={isAdmin} />}
      />
    </View>
  );

  const handleVerify = async (id) => {
    try {
      await chainPortalApi.verifyAccount(id);
      Alert.alert('✅', 'החשבון אומת');
      loadData();
    } catch (err) {
      Alert.alert('שגיאה', err.message);
    }
  };

  const handleSuspend = async (id) => {
    Alert.alert('השעיית חשבון', 'האם אתה בטוח?', [
      { text: 'ביטול' },
      {
        text: 'השעה',
        onPress: async () => {
          try {
            await chainPortalApi.suspendAccount(id, 'Admin suspension');
            Alert.alert('⏸️', 'החשבון הושעה');
            loadData();
          } catch (err) {
            Alert.alert('שגיאה', err.message);
          }
        },
      },
    ]);
  };

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <MaterialCommunityIcons name="store" size={28} color={theme.colors.primary} />
        <Text style={styles.headerTitle}>פורטל רשתות</Text>
      </View>

      {/* Tabs */}
      <View style={styles.tabsRow}>
        {[
          { key: 'dashboard', label: 'דשבורד', icon: 'view-dashboard' },
          { key: 'deals', label: 'מבצעים', icon: 'tag' },
          { key: 'prices', label: 'מחירים', icon: 'currency-usd' },
          ...(isAdmin ? [{ key: 'accounts', label: 'חשבונות', icon: 'account-group' }] : []),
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

      {/* Content */}
      {tab === 'dashboard' && renderDashboard()}
      {tab === 'deals' && renderDeals()}
      {tab === 'prices' && renderPrices()}
      {tab === 'accounts' && renderAccounts()}

      {/* Modals */}
      <PublishDealModal
        visible={showPublish}
        onClose={() => setShowPublish(false)}
        onPublished={() => {
          setShowPublish(false);
          setTab('deals');
          loadData();
        }}
      />

      <PriceUploadModal
        visible={showPriceUpload}
        onClose={() => setShowPriceUpload(false)}
        onUploaded={() => setShowPriceUpload(false)}
      />

      <CreateAccountModal
        visible={showCreateAccount}
        onClose={() => setShowCreateAccount(false)}
        onCreated={() => {
          setShowCreateAccount(false);
          loadData();
        }}
      />
    </View>
  );
}

// ============ Stat Card ============
function StatCard({ icon, label, value, color }) {
  return (
    <View style={[styles.statCard, { borderLeftColor: color }]}>
      <MaterialCommunityIcons name={icon} size={20} color={color} />
      <View>
        <Text style={styles.statValue}>{value}</Text>
        <Text style={styles.statLabel}>{label}</Text>
      </View>
    </View>
  );
}

// ============ Deal Card ============
function DealCard({ deal }) {
  const [expanded, setExpanded] = useState(false);
  const statusColors = {
    ACTIVE: theme.colors.success,
    EXPIRED: theme.colors.textLight,
    MERGED: theme.colors.info,
    DUPLICATE: theme.colors.warning,
  };

  return (
    <View style={styles.dealCard}>
      <TouchableOpacity onPress={() => setExpanded(!expanded)}>
        <View style={styles.dealHeader}>
          <View style={[styles.dealStatusBadge, { backgroundColor: (statusColors[deal.status] || theme.colors.textLight) + '20' }]}>
            <Text style={[styles.dealStatusText, { color: statusColors[deal.status] || theme.colors.textLight }]}>
              {deal.status === 'ACTIVE' ? 'פעיל' : deal.status === 'EXPIRED' ? 'פג תוקף' : deal.status}
            </Text>
          </View>
          <Text style={styles.dealTime}>{timeAgo(deal.createdAt)}</Text>
        </View>

        <Text style={styles.dealTitle}>{deal.title}</Text>

        <View style={styles.dealPrices}>
          {deal.salePrice && <Text style={styles.dealSalePrice}>₪{deal.salePrice}</Text>}
          {deal.regularPrice && <Text style={styles.dealRegPrice}>₪{deal.regularPrice}</Text>}
        </View>

        <View style={styles.dealMeta}>
          {deal.barcode && (
            <View style={styles.metaItem}>
              <MaterialCommunityIcons name="barcode" size={14} color={theme.colors.textSecondary} />
              <Text style={styles.metaText}>{deal.barcode}</Text>
            </View>
          )}
          <View style={styles.metaItem}>
            <MaterialCommunityIcons name="eye" size={14} color={theme.colors.textSecondary} />
            <Text style={styles.metaText}>{deal.viewCount} צפיות</Text>
          </View>
          <View style={styles.metaItem}>
            <MaterialCommunityIcons name="heart" size={14} color={theme.colors.textSecondary} />
            <Text style={styles.metaText}>{deal.likeCount}</Text>
          </View>
          {deal.reportCount > 0 && (
            <View style={styles.metaItem}>
              <MaterialCommunityIcons name="alert" size={14} color={theme.colors.warning} />
              <Text style={styles.metaText}>{deal.reportCount} דיווחים</Text>
            </View>
          )}
        </View>
      </TouchableOpacity>

      {expanded && (
        <View style={styles.dealExpanded}>
          {deal.description && <Text style={styles.dealDesc}>{deal.description}</Text>}
          {deal.productName && <Text style={styles.dealProduct}>מוצר: {deal.productName}</Text>}
          {deal.endDate && <Text style={styles.dealEndDate}>תוקף: {new Date(deal.endDate).toLocaleDateString('he-IL')}</Text>}
        </View>
      )}
    </View>
  );
}

// ============ Account Card ============
function AccountCard({ account, onVerify, onSuspend, isAdmin }) {
  const statusColors = {
    ACTIVE: theme.colors.success,
    PENDING: theme.colors.warning,
    SUSPENDED: theme.colors.danger,
  };
  const statusLabels = {
    ACTIVE: 'פעיל',
    PENDING: 'ממתין לאישור',
    SUSPENDED: 'מושעה',
  };

  return (
    <View style={styles.accountCard}>
      <View style={styles.accountHeader}>
        <Text style={styles.accountName}>{account.chainName}</Text>
        <View style={[styles.accountStatus, { backgroundColor: (statusColors[account.status] || theme.colors.textLight) + '20' }]}>
          <Text style={[styles.accountStatusText, { color: statusColors[account.status] || theme.colors.textLight }]}>
            {statusLabels[account.status] || account.status}
          </Text>
        </View>
      </View>

      <View style={styles.accountMeta}>
        <View style={styles.metaItem}>
          <MaterialCommunityIcons name="account" size={14} color={theme.colors.textSecondary} />
          <Text style={styles.metaText}>{account.contactName}</Text>
        </View>
        <View style={styles.metaItem}>
          <MaterialCommunityIcons name="phone" size={14} color={theme.colors.textSecondary} />
          <Text style={styles.metaText}>{account.contactPhone}</Text>
        </View>
        {account.contactEmail && (
          <View style={styles.metaItem}>
            <MaterialCommunityIcons name="email" size={14} color={theme.colors.textSecondary} />
            <Text style={styles.metaText}>{account.contactEmail}</Text>
          </View>
        )}
      </View>

      <View style={styles.accountStats}>
        <Text style={styles.accountStat}>{account.dealCount || 0} מבצעים</Text>
        <Text style={styles.accountStat}>{account.onlinePriceCount || 0} מחירים</Text>
        {account.isVerified && (
          <View style={styles.verifiedBadge}>
            <MaterialCommunityIcons name="check-decagram" size={14} color={theme.colors.success} />
            <Text style={styles.verifiedText}>מאומת</Text>
          </View>
        )}
      </View>

      {isAdmin && account.status === 'PENDING' && (
        <TouchableOpacity style={styles.verifyBtn} onPress={() => onVerify(account.id)}>
          <MaterialCommunityIcons name="check" size={16} color="#fff" />
          <Text style={styles.verifyBtnText}>אמת חשבון</Text>
        </TouchableOpacity>
      )}

      {isAdmin && account.status === 'ACTIVE' && (
        <TouchableOpacity style={styles.suspendBtn} onPress={() => onSuspend(account.id)}>
          <MaterialCommunityIcons name="pause" size={16} color={theme.colors.danger} />
          <Text style={styles.suspendBtnText}>השעה</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

// ============ Publish Deal Modal ============
function PublishDealModal({ visible, onClose, onPublished }) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [regularPrice, setRegularPrice] = useState('');
  const [salePrice, setSalePrice] = useState('');
  const [barcode, setBarcode] = useState('');
  const [productName, setProductName] = useState('');
  const [productBrand, setProductBrand] = useState('');
  const [endDate, setEndDate] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (!title || !businessName) {
      Alert.alert('שגיאה', 'נדרשים: כותרת ושם עסק');
      return;
    }
    setSubmitting(true);
    try {
      await chainPortalApi.publishDeal({
        title,
        description: description || undefined,
        businessName,
        regularPrice: regularPrice || undefined,
        salePrice: salePrice || undefined,
        barcode: barcode || undefined,
        productName: productName || undefined,
        productBrand: productBrand || undefined,
        endDate: endDate || undefined,
        dealType: 'SALE',
      });
      Alert.alert('✅', 'המבצע פורסם רשמית!');
      setTitle(''); setDescription(''); setBusinessName(''); setRegularPrice('');
      setSalePrice(''); setBarcode(''); setProductName(''); setProductBrand(''); setEndDate('');
      onPublished();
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
            <Text style={styles.modalTitle}>פרסום מבצע רשמי</Text>
            <Text style={styles.modalSubtitle}>מבצע רשמי מסומן כמאומת ומופיע בפיד המבצעים</Text>

            <Text style={styles.label}>כותרת מבצע *</Text>
            <TextInput style={styles.input} value={title} onChangeText={setTitle} textAlign="right" placeholder="לדוגמה: מבצע סוף שבוע - חלב 1+1" placeholderTextColor={theme.colors.textLight} />

            <Text style={styles.label}>שם עסק/סניף *</Text>
            <TextInput style={styles.input} value={businessName} onChangeText={setBusinessName} textAlign="right" placeholder="לדוגמה: רמי לוי תל אביב" placeholderTextColor={theme.colors.textLight} />

            <Text style={styles.label}>תיאור (אופציונלי)</Text>
            <TextInput style={[styles.input, styles.textArea]} value={description} onChangeText={setDescription} textAlign="right" multiline placeholder="פרטי המבצע..." placeholderTextColor={theme.colors.textLight} />

            <View style={styles.formRow}>
              <View style={styles.formField}>
                <Text style={styles.label}>מחיר רגיל</Text>
                <TextInput style={styles.input} value={regularPrice} onChangeText={setRegularPrice} textAlign="center" placeholder="₪" keyboardType="decimal-pad" placeholderTextColor={theme.colors.textLight} />
              </View>
              <View style={styles.formField}>
                <Text style={styles.label}>מחיר מבצע</Text>
                <TextInput style={styles.input} value={salePrice} onChangeText={setSalePrice} textAlign="center" placeholder="₪" keyboardType="decimal-pad" placeholderTextColor={theme.colors.textLight} />
              </View>
            </View>

            <Text style={styles.label}>ברקוד (אופציונלי)</Text>
            <TextInput style={styles.input} value={barcode} onChangeText={setBarcode} textAlign="center" placeholder="729..." keyboardType="number-pad" placeholderTextColor={theme.colors.textLight} />

            <View style={styles.formRow}>
              <View style={styles.formField}>
                <Text style={styles.label}>שם מוצר</Text>
                <TextInput style={styles.input} value={productName} onChangeText={setProductName} textAlign="right" placeholder="שם המוצר" placeholderTextColor={theme.colors.textLight} />
              </View>
              <View style={styles.formField}>
                <Text style={styles.label}>מותג</Text>
                <TextInput style={styles.input} value={productBrand} onChangeText={setProductBrand} textAlign="right" placeholder="מותג" placeholderTextColor={theme.colors.textLight} />
              </View>
            </View>

            <Text style={styles.label}>תאריך סיום (אופציונלי)</Text>
            <TextInput style={styles.input} value={endDate} onChangeText={setEndDate} textAlign="center" placeholder="YYYY-MM-DD" placeholderTextColor={theme.colors.textLight} />

            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.cancelBtn} onPress={onClose}>
                <Text style={styles.cancelText}>ביטול</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.confirmBtn} onPress={handleSubmit} disabled={submitting}>
                {submitting ? <ActivityIndicator color="#fff" size="small" /> : <Text style={styles.confirmText}>פרסם מבצע</Text>}
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

// ============ Price Upload Modal ============
function PriceUploadModal({ visible, onClose, onUploaded }) {
  const [prices, setPrices] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [singleMode, setSingleMode] = useState(true);
  const [barcode, setBarcode] = useState('');
  const [productName, setProductName] = useState('');
  const [regularPrice, setRegularPrice] = useState('');
  const [salePrice, setSalePrice] = useState('');

  const handleSingleSubmit = async () => {
    if (!barcode || !productName || !regularPrice) {
      Alert.alert('שגיאה', 'נדרשים: ברקוד, שם מוצר, מחיר רגיל');
      return;
    }
    setSubmitting(true);
    try {
      await chainPortalApi.uploadPrices([{
        barcode,
        productName,
        regularPrice: parseFloat(regularPrice),
        salePrice: salePrice ? parseFloat(salePrice) : undefined,
      }]);
      Alert.alert('✅', 'המחיר עודכן!');
      setBarcode(''); setProductName(''); setRegularPrice(''); setSalePrice('');
      onUploaded();
    } catch (err) {
      Alert.alert('שגיאה', err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleBulkSubmit = async () => {
    try {
      const parsed = JSON.parse(prices);
      if (!Array.isArray(parsed)) throw new Error('JSON must be an array');
      setSubmitting(true);
      const res = await chainPortalApi.uploadPrices(parsed);
      Alert.alert('✅', `${parsed.length} מחירים עודכנו`);
      setPrices('');
      onUploaded();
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
            <Text style={styles.modalTitle}>העלאת מחירים אונליין</Text>

            <View style={styles.modeRow}>
              <TouchableOpacity
                style={[styles.modeBtn, singleMode && styles.modeBtnActive]}
                onPress={() => setSingleMode(true)}
              >
                <Text style={[styles.modeBtnText, singleMode && styles.modeBtnTextActive]}>הזנה ידנית</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modeBtn, !singleMode && styles.modeBtnActive]}
                onPress={() => setSingleMode(false)}
              >
                <Text style={[styles.modeBtnText, !singleMode && styles.modeBtnTextActive]}>העלאה בכמות (JSON)</Text>
              </TouchableOpacity>
            </View>

            {singleMode ? (
              <>
                <Text style={styles.label}>ברקוד *</Text>
                <TextInput style={styles.input} value={barcode} onChangeText={setBarcode} textAlign="center" placeholder="729..." keyboardType="number-pad" placeholderTextColor={theme.colors.textLight} />

                <Text style={styles.label}>שם מוצר *</Text>
                <TextInput style={styles.input} value={productName} onChangeText={setProductName} textAlign="right" placeholder="שם המוצר" placeholderTextColor={theme.colors.textLight} />

                <View style={styles.formRow}>
                  <View style={styles.formField}>
                    <Text style={styles.label}>מחיר רגיל *</Text>
                    <TextInput style={styles.input} value={regularPrice} onChangeText={setRegularPrice} textAlign="center" placeholder="₪" keyboardType="decimal-pad" placeholderTextColor={theme.colors.textLight} />
                  </View>
                  <View style={styles.formField}>
                    <Text style={styles.label}>מחיר מבצע</Text>
                    <TextInput style={styles.input} value={salePrice} onChangeText={setSalePrice} textAlign="center" placeholder="₪" keyboardType="decimal-pad" placeholderTextColor={theme.colors.textLight} />
                  </View>
                </View>

                <View style={styles.modalActions}>
                  <TouchableOpacity style={styles.cancelBtn} onPress={onClose}>
                    <Text style={styles.cancelText}>ביטול</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.confirmBtn} onPress={handleSingleSubmit} disabled={submitting}>
                    {submitting ? <ActivityIndicator color="#fff" size="small" /> : <Text style={styles.confirmText}>שמור מחיר</Text>}
                  </TouchableOpacity>
                </View>
              </>
            ) : (
              <>
                <Text style={styles.label}>JSON מערך מחירים</Text>
                <Text style={styles.jsonHint}>פורמט: [{"{ barcode, productName, regularPrice, salePrice }"}]</Text>
                <TextInput
                  style={[styles.input, styles.jsonArea]}
                  value={prices}
                  onChangeText={setPrices}
                  textAlign="left"
                  multiline
                  placeholder='[{"barcode":"729001","productName":"חלב","regularPrice":5.5}]'
                  placeholderTextColor={theme.colors.textLight}
                />

                <View style={styles.modalActions}>
                  <TouchableOpacity style={styles.cancelBtn} onPress={onClose}>
                    <Text style={styles.cancelText}>ביטול</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.confirmBtn} onPress={handleBulkSubmit} disabled={submitting}>
                    {submitting ? <ActivityIndicator color="#fff" size="small" /> : <Text style={styles.confirmText}>העלה מחירים</Text>}
                  </TouchableOpacity>
                </View>
              </>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

// ============ Create Account Modal (admin) ============
function CreateAccountModal({ visible, onClose, onCreated }) {
  const [chainName, setChainName] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [chainWebsite, setChainWebsite] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (!chainName || !contactName || !contactPhone) {
      Alert.alert('שגיאה', 'נדרשים: שם רשת, איש קשר, טלפון');
      return;
    }
    setSubmitting(true);
    try {
      await chainPortalApi.createAccount({
        chainName,
        contactName,
        contactPhone,
        contactEmail: contactEmail || undefined,
        chainWebsite: chainWebsite || undefined,
      });
      Alert.alert('✅', 'חשבון הרשת נוצר! ממתין לאישור.');
      setChainName(''); setContactName(''); setContactPhone(''); setContactEmail(''); setChainWebsite('');
      onCreated();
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
            <Text style={styles.modalTitle}>צור חשבון רשת</Text>

            <Text style={styles.label}>שם רשת *</Text>
            <TextInput style={styles.input} value={chainName} onChangeText={setChainName} textAlign="right" placeholder="לדוגמה: רמי לוי" placeholderTextColor={theme.colors.textLight} />

            <Text style={styles.label}>איש קשר *</Text>
            <TextInput style={styles.input} value={contactName} onChangeText={setContactName} textAlign="right" placeholder="שם מלא" placeholderTextColor={theme.colors.textLight} />

            <Text style={styles.label}>טלפון *</Text>
            <TextInput style={styles.input} value={contactPhone} onChangeText={setContactPhone} textAlign="center" placeholder="050-0000000" keyboardType="phone-pad" placeholderTextColor={theme.colors.textLight} />

            <Text style={styles.label}>אימייל (אופציונלי)</Text>
            <TextInput style={styles.input} value={contactEmail} onChangeText={setContactEmail} textAlign="center" placeholder="email@example.com" keyboardType="email-address" placeholderTextColor={theme.colors.textLight} />

            <Text style={styles.label}>אתר אינטרנט (אופציונלי)</Text>
            <TextInput style={styles.input} value={chainWebsite} onChangeText={setChainWebsite} textAlign="center" placeholder="https://..." placeholderTextColor={theme.colors.textLight} />

            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.cancelBtn} onPress={onClose}>
                <Text style={styles.cancelText}>ביטול</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.confirmBtn} onPress={handleSubmit} disabled={submitting}>
                {submitting ? <ActivityIndicator color="#fff" size="small" /> : <Text style={styles.confirmText}>צור חשבון</Text>}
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
  header: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, padding: theme.spacing.lg, backgroundColor: theme.colors.surface, borderBottomWidth: 1, borderBottomColor: theme.colors.border },
  headerTitle: { fontSize: theme.fontSize.xxl, fontWeight: 'bold', color: theme.colors.text },
  // Tabs
  tabsRow: { flexDirection: 'row', backgroundColor: theme.colors.surface, paddingHorizontal: theme.spacing.sm, paddingVertical: theme.spacing.xs, borderBottomWidth: 1, borderBottomColor: theme.colors.border },
  tab: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingVertical: theme.spacing.sm, borderRadius: theme.borderRadius.sm, marginHorizontal: 2 },
  tabActive: { backgroundColor: theme.colors.primary },
  tabText: { fontSize: 11, color: theme.colors.textSecondary, fontWeight: '500' },
  tabTextActive: { color: '#fff', fontWeight: 'bold' },
  tabContent: { flex: 1, padding: theme.spacing.md },
  // Welcome card
  welcomeCard: { alignItems: 'center', backgroundColor: theme.colors.surface, borderRadius: theme.borderRadius.lg, padding: theme.spacing.xl, marginBottom: theme.spacing.md },
  welcomeTitle: { fontSize: theme.fontSize.xxl, fontWeight: 'bold', color: theme.colors.text, marginTop: theme.spacing.sm },
  welcomeSubtitle: { fontSize: theme.fontSize.sm, color: theme.colors.textSecondary, marginTop: theme.spacing.xs },
  // Stats grid
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm, marginBottom: theme.spacing.md },
  statCard: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, backgroundColor: theme.colors.surface, borderRadius: theme.borderRadius.md, padding: theme.spacing.md, width: '48%', borderLeftWidth: 3 },
  statValue: { fontSize: theme.fontSize.xl, fontWeight: 'bold', color: theme.colors.text },
  statLabel: { fontSize: theme.fontSize.xs, color: theme.colors.textSecondary, marginTop: 2 },
  // Action button
  actionBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: theme.spacing.sm, backgroundColor: theme.colors.primary, borderRadius: theme.borderRadius.md, padding: theme.spacing.md, marginBottom: theme.spacing.sm },
  actionBtnText: { color: '#fff', fontSize: theme.fontSize.md, fontWeight: 'bold' },
  // Info card
  infoCard: { flexDirection: 'row', gap: theme.spacing.sm, backgroundColor: theme.colors.infoLight || '#E3F2FD', borderRadius: theme.borderRadius.md, padding: theme.spacing.md, marginBottom: theme.spacing.md },
  infoText: { flex: 1, fontSize: theme.fontSize.sm, color: theme.colors.textSecondary, lineHeight: 22 },
  // Deal card
  dealCard: { backgroundColor: theme.colors.surface, borderRadius: theme.borderRadius.lg, padding: theme.spacing.md, marginBottom: theme.spacing.sm },
  dealHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: theme.spacing.xs },
  dealStatusBadge: { paddingHorizontal: theme.spacing.sm, paddingVertical: 2, borderRadius: 6 },
  dealStatusText: { fontSize: 10, fontWeight: 'bold' },
  dealTime: { fontSize: theme.fontSize.xs, color: theme.colors.textLight },
  dealTitle: { fontSize: theme.fontSize.md, fontWeight: 'bold', color: theme.colors.text },
  dealPrices: { flexDirection: 'row', gap: theme.spacing.sm, alignItems: 'center', marginTop: theme.spacing.xs },
  dealSalePrice: { fontSize: theme.fontSize.xl, fontWeight: 'bold', color: theme.colors.success },
  dealRegPrice: { fontSize: theme.fontSize.sm, color: theme.colors.textLight, textDecorationLine: 'line-through' },
  dealMeta: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm, marginTop: theme.spacing.sm },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaText: { fontSize: theme.fontSize.xs, color: theme.colors.textSecondary },
  dealExpanded: { marginTop: theme.spacing.sm, paddingTop: theme.spacing.sm, borderTopWidth: 1, borderTopColor: theme.colors.border },
  dealDesc: { fontSize: theme.fontSize.sm, color: theme.colors.textSecondary, lineHeight: 20 },
  dealProduct: { fontSize: theme.fontSize.sm, color: theme.colors.text, marginTop: theme.spacing.xs },
  dealEndDate: { fontSize: theme.fontSize.xs, color: theme.colors.textLight, marginTop: theme.spacing.xs },
  // Account card
  accountCard: { backgroundColor: theme.colors.surface, borderRadius: theme.borderRadius.lg, padding: theme.spacing.md, marginBottom: theme.spacing.sm },
  accountHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: theme.spacing.xs },
  accountName: { fontSize: theme.fontSize.md, fontWeight: 'bold', color: theme.colors.text },
  accountStatus: { paddingHorizontal: theme.spacing.sm, paddingVertical: 2, borderRadius: 6 },
  accountStatusText: { fontSize: 10, fontWeight: 'bold' },
  accountMeta: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm, marginTop: theme.spacing.xs },
  accountStats: { flexDirection: 'row', gap: theme.spacing.md, marginTop: theme.spacing.sm, paddingTop: theme.spacing.sm, borderTopWidth: 1, borderTopColor: theme.colors.border },
  accountStat: { fontSize: theme.fontSize.xs, color: theme.colors.textSecondary },
  verifiedBadge: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  verifiedText: { fontSize: theme.fontSize.xs, color: theme.colors.success, fontWeight: 'bold' },
  verifyBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, marginTop: theme.spacing.sm, backgroundColor: theme.colors.success, borderRadius: theme.borderRadius.sm, paddingVertical: theme.spacing.sm },
  verifyBtnText: { color: '#fff', fontSize: theme.fontSize.sm, fontWeight: 'bold' },
  suspendBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, marginTop: theme.spacing.sm, borderWidth: 1, borderColor: theme.colors.danger, borderRadius: theme.borderRadius.sm, paddingVertical: theme.spacing.sm },
  suspendBtnText: { color: theme.colors.danger, fontSize: theme.fontSize.sm, fontWeight: '500' },
  // Empty
  empty: { alignItems: 'center', padding: theme.spacing.xl, marginTop: theme.spacing.xl },
  emptyText: { fontSize: theme.fontSize.lg, color: theme.colors.text, marginTop: theme.spacing.md },
  // Modal
  modalOverlay: { flex: 1, justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.5)', padding: theme.spacing.lg },
  modalContent: { backgroundColor: '#fff', borderRadius: theme.borderRadius.lg, padding: theme.spacing.lg, maxHeight: '90%' },
  modalTitle: { fontSize: theme.fontSize.xxl, fontWeight: 'bold', color: theme.colors.text, marginBottom: theme.spacing.xs },
  modalSubtitle: { fontSize: theme.fontSize.sm, color: theme.colors.textSecondary, marginBottom: theme.spacing.md },
  label: { fontSize: theme.fontSize.sm, fontWeight: 'bold', color: theme.colors.text, marginBottom: theme.spacing.xs, marginTop: theme.spacing.md },
  input: { borderWidth: 1, borderColor: theme.colors.border, borderRadius: theme.borderRadius.md, padding: theme.spacing.md, fontSize: theme.fontSize.md, color: theme.colors.text, backgroundColor: theme.colors.surface },
  textArea: { minHeight: 80 },
  jsonArea: { minHeight: 120, fontFamily: 'monospace' },
  jsonHint: { fontSize: theme.fontSize.xs, color: theme.colors.textLight, marginBottom: theme.spacing.xs },
  formRow: { flexDirection: 'row', gap: theme.spacing.md },
  formField: { flex: 1 },
  modalActions: { flexDirection: 'row', gap: theme.spacing.md, marginTop: theme.spacing.lg },
  cancelBtn: { flex: 1, alignItems: 'center', padding: theme.spacing.md, borderWidth: 1, borderColor: theme.colors.border, borderRadius: theme.borderRadius.md },
  cancelText: { color: theme.colors.textSecondary, fontSize: theme.fontSize.md },
  confirmBtn: { flex: 1, alignItems: 'center', padding: theme.spacing.md, backgroundColor: theme.colors.primary, borderRadius: theme.borderRadius.md },
  confirmText: { color: '#fff', fontSize: theme.fontSize.md, fontWeight: 'bold' },
  // Mode toggle
  modeRow: { flexDirection: 'row', gap: theme.spacing.sm, marginBottom: theme.spacing.md },
  modeBtn: { flex: 1, alignItems: 'center', paddingVertical: theme.spacing.sm, borderWidth: 1, borderColor: theme.colors.border, borderRadius: theme.borderRadius.sm },
  modeBtnActive: { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary },
  modeBtnText: { fontSize: theme.fontSize.sm, color: theme.colors.textSecondary },
  modeBtnTextActive: { color: '#fff', fontWeight: 'bold' },
});
