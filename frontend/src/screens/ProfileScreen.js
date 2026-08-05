import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert, ScrollView } from 'react-native';
import { MaterialCommunityIcons } from 'react-native-vector-icons';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { communityApi, pricesApi } from '../api/client';
import { theme as staticTheme, formatTimeAgo } from '../theme';

export function ProfileScreen({ navigation }) {
  const { user, logout, canVerify, canModerate, canAdmin } = useAuth();
  const theme = useTheme();
  const [pendingPrices, setPendingPrices] = useState([]);
  const [leaders, setLeaders] = useState([]);
  const [activeTab, setActiveTab] = useState('info');

  useEffect(() => {
    if (user && canVerify) {
      loadPendingPrices();
    }
    loadLeaderboard();
  }, [user]);

  const loadPendingPrices = async () => {
    try {
      const res = await pricesApi.pending({ limit: 10 });
      setPendingPrices(res.prices || []);
    } catch (err) {
      console.error('Pending prices error:', err);
    }
  };

  const loadLeaderboard = async () => {
    try {
      const res = await communityApi.leaderboard('weekly');
      setLeaders(res.leaders || []);
    } catch (err) {
      console.error('Leaderboard error:', err);
    }
  };

  const handleVerify = async (priceId, decision) => {
    try {
      await pricesApi.verify(priceId, decision);
      Alert.alert('תודה!', decision === 'APPROVED' ? 'אישרת את המחיר' : 'דחית את המחיר');
      loadPendingPrices();
    } catch (err) {
      Alert.alert('שגיאה', err.message);
    }
  };

  const handleLogout = () => {
    Alert.alert('התנתקות', 'האם אתה בטוח?', [
      { text: 'ביטול' },
      { text: 'התנתק', onPress: () => logout() },
    ]);
  };

  if (!user) return null;

  return (
    <ScrollView style={[styles.container, { backgroundColor: theme.colors?.background || '#F8FAFC' }]}>
      {/* Profile header */}
      <View style={styles.header}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{user.displayName?.charAt(0) || '?'}</Text>
        </View>
        <Text style={styles.displayName}>{user.displayName}</Text>
        <Text style={styles.phone}>{user.phone}</Text>
        <View style={styles.statsRow}>
          <View style={styles.statItem}>
            <Text style={styles.statValue}>{user.reputation}</Text>
            <Text style={styles.statLabel}>מוניטין</Text>
          </View>
          <View style={styles.statItem}>
            <Text style={styles.statValue}>{user.role}</Text>
            <Text style={styles.statLabel}>תפקיד</Text>
          </View>
        </View>
      </View>

      {/* Tabs */}
      <View style={styles.tabsRow}>
        <TouchableOpacity style={[styles.tab, activeTab === 'info' && styles.tabActive]} onPress={() => setActiveTab('info')}>
          <Text style={[styles.tabText, activeTab === 'info' && styles.tabTextActive]}>פרטים</Text>
        </TouchableOpacity>
        {canVerify && (
          <TouchableOpacity style={[styles.tab, activeTab === 'verify' && styles.tabActive]} onPress={() => setActiveTab('verify')}>
            <Text style={[styles.tabText, activeTab === 'verify' && styles.tabTextActive]}>אימות ({pendingPrices.length})</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity style={[styles.tab, activeTab === 'leaders' && styles.tabActive]} onPress={() => setActiveTab('leaders')}>
          <Text style={[styles.tabText, activeTab === 'leaders' && styles.tabTextActive]}>מובילים</Text>
        </TouchableOpacity>
        {canAdmin && (
          <TouchableOpacity style={[styles.tab, activeTab === 'display' && styles.tabActive]} onPress={() => setActiveTab('display')}>
            <Text style={[styles.tabText, activeTab === 'display' && styles.tabTextActive]}>תצוגה</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Info tab */}
      {activeTab === 'info' && (
        <View style={styles.section}>
          <View style={styles.infoRow}>
            <MaterialCommunityIcons name="phone" size={20} color={theme.colors.primary} />
            <Text style={styles.infoText}>{user.phone}</Text>
          </View>
          <View style={styles.infoRow}>
            <MaterialCommunityIcons name="star" size={20} color={theme.colors.gold} />
            <Text style={styles.infoText}>מוניטין: {user.reputation} נקודות</Text>
          </View>
          <View style={styles.infoRow}>
            <MaterialCommunityIcons name="shield-account" size={20} color={theme.colors.primary} />
            <Text style={styles.infoText}>תפקיד: {user.role}</Text>
          </View>

          {canModerate && (
            <TouchableOpacity
              style={styles.chainPortalBtn}
              onPress={() => navigation.navigate('ChainPortal')}
            >
              <MaterialCommunityIcons name="store" size={20} color="#fff" />
              <Text style={styles.chainPortalBtnText}>פורטל רשתות</Text>
              <MaterialCommunityIcons name="chevron-left" size={20} color="#fff" />
            </TouchableOpacity>
          )}

          {canAdmin && (
            <TouchableOpacity
              style={styles.scraperBtn}
              onPress={() => navigation.navigate('Scraper')}
            >
              <MaterialCommunityIcons name="database" size={20} color="#fff" />
              <Text style={styles.chainPortalBtnText}>שאיבת נתונים</Text>
              <MaterialCommunityIcons name="chevron-left" size={20} color="#fff" />
            </TouchableOpacity>
          )}

          {(canModerate || canAdmin) && (
            <TouchableOpacity
              style={styles.scraperBtn}
              onPress={() => navigation.navigate('AdminPanel')}
            >
              <MaterialCommunityIcons name="account-cog" size={20} color="#fff" />
              <Text style={styles.chainPortalBtnText}>ניהול משתמשים</Text>
              <MaterialCommunityIcons name="chevron-left" size={20} color="#fff" />
            </TouchableOpacity>
          )}

          <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
            <MaterialCommunityIcons name="logout" size={20} color={theme.colors.danger} />
            <Text style={styles.logoutText}>התנתק</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Verify tab */}
      {activeTab === 'verify' && canVerify && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>מחירים הממתינים לאימות</Text>
          {pendingPrices.length === 0 ? (
            <Text style={styles.emptyText}>אין מחירים הממתינים לאימות כרגע 🎉</Text>
          ) : (
            pendingPrices.map((price) => (
              <View key={price.id} style={styles.verifyCard}>
                <Text style={styles.verifyProduct}>{price.product.name}</Text>
                <Text style={styles.verifyChain}>{price.chain.name}</Text>
                <View style={styles.verifyPriceRow}>
                  <Text style={styles.verifyPrice}>רגיל: ₪{price.regularPrice}</Text>
                  {price.salePrice && <Text style={styles.verifySale}>מבצע: ₪{price.salePrice}</Text>}
                </View>
                <Text style={styles.verifyTime}>{formatTimeAgo(price.createdAt)}</Text>
                <View style={styles.verifyActions}>
                  <TouchableOpacity style={styles.approveBtn} onPress={() => handleVerify(price.id, 'APPROVED')}>
                    <MaterialCommunityIcons name="check" size={18} color="#fff" />
                    <Text style={styles.verifyBtnText}>אישור</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.rejectBtn} onPress={() => handleVerify(price.id, 'REJECTED')}>
                    <MaterialCommunityIcons name="close" size={18} color="#fff" />
                    <Text style={styles.verifyBtnText}>דחייה</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))
          )}
        </View>
      )}

      {/* Display settings tab */}
      {activeTab === 'display' && canAdmin && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>גודל גופן</Text>
          <View style={styles.optionRow}>
            {['small', 'medium', 'large'].map((key) => (
              <TouchableOpacity
                key={key}
                style={[styles.optionBtn, theme.settings?.fontSizeKey === key && styles.optionBtnActive]}
                onPress={() => theme.changeFontSize?.(key)}
              >
                <Text style={[styles.optionBtnText, theme.settings?.fontSizeKey === key && styles.optionBtnTextActive]}>
                  {{ small: 'קטן', medium: 'בינוני', large: 'גדול' }[key]}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={[styles.sectionTitle, { marginTop: theme.spacing.lg }]}>עובי גופן</Text>
          <View style={styles.optionRow}>
            {['normal', 'bold'].map((key) => (
              <TouchableOpacity
                key={key}
                style={[styles.optionBtn, theme.settings?.fontWeightKey === key && styles.optionBtnActive]}
                onPress={() => theme.changeFontWeight?.(key)}
              >
                <Text style={[styles.optionBtnText, theme.settings?.fontWeightKey === key && styles.optionBtnTextActive, key === 'bold' && { fontWeight: 'bold' }]}>
                  {{ normal: 'רגיל', bold: 'מודגש' }[key]}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={[styles.sectionTitle, { marginTop: theme.spacing.lg }]}>צבע רקע</Text>
          <View style={styles.optionRow}>
            {['light', 'warm', 'cool', 'dark', 'red', 'yellow', 'green'].map((key) => (
              <TouchableOpacity
                key={key}
                style={[
                  styles.optionBtn,
                  theme.settings?.backgroundKey === key && styles.optionBtnActive,
                  { backgroundColor: key === 'light' ? '#F8FAFC' : key === 'warm' ? '#FFE8D6' : key === 'cool' ? '#D6E8FF' : key === 'dark' ? '#1E293B' : key === 'red' ? '#FECACA' : key === 'yellow' ? '#FEF08A' : '#BBF7D0' },
                ]}
                onPress={() => theme.changeBackground?.(key)}
              >
                <Text style={[
                  styles.optionBtnText,
                  theme.settings?.backgroundKey === key && styles.optionBtnTextActive,
                  key === 'dark' && { color: '#F1F5F9' },
                ]}>
                  {{ light: 'בהיר', warm: 'חם', cool: 'קריר', dark: 'כהה', red: 'אדום', yellow: 'צהוב', green: 'ירוק' }[key]}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={[styles.sectionTitle, { marginTop: theme.spacing.lg }]}>צבע גופן</Text>
          <View style={styles.optionRow}>
            {['dark', 'white', 'blue', 'red', 'green', 'purple'].map((key) => (
              <TouchableOpacity
                key={key}
                style={[
                  styles.optionBtn,
                  theme.settings?.fontColorKey === key && styles.optionBtnActive,
                ]}
                onPress={() => theme.changeFontColor?.(key)}
              >
                <Text style={[
                  styles.optionBtnText,
                  theme.settings?.fontColorKey === key && styles.optionBtnTextActive,
                  { color: key === 'dark' ? '#1E293B' : key === 'white' ? '#FFFFFF' : key === 'blue' ? '#2563EB' : key === 'red' ? '#DC2626' : key === 'green' ? '#16A34A' : '#7C3AED' },
                ]}>
                  {{ dark: 'כהה', white: 'לבן', blue: 'כחול', red: 'אדום', green: 'ירוק', purple: 'סגול' }[key]}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={[styles.previewBox, { backgroundColor: theme.colors?.surface || '#FFFFFF', marginTop: theme.spacing.lg }]}>
            <Text style={[styles.previewText, { fontSize: theme.fontSize?.md || 16, fontWeight: theme.fontWeight || 'normal', color: theme.colors?.text || '#1E293B' }]}>
              דוגמה לטקסט — כך ייראה הטקסט באפליקציה
            </Text>
            <Text style={[styles.previewText, { fontSize: theme.fontSize?.sm || 14, fontWeight: theme.fontWeight || 'normal', color: theme.colors?.textSecondary || '#64748B', marginTop: 8 }]}>
              טקסט משני — כך ייראה טקסט קטן יותר
            </Text>
          </View>
        </View>
      )}

      {/* Leaders tab */}
      {activeTab === 'leaders' && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>🏆 מובילים שבועיים</Text>
          {leaders.map((leader, i) => (
            <View key={leader.userId} style={[styles.leaderRow, leader.userId === user.id && styles.myLeaderRow]}>
              <Text style={styles.leaderRank}>{leader.rank}</Text>
              <Text style={styles.leaderName}>{leader.displayName}</Text>
              <Text style={styles.leaderPrices}>{leader.verifiedPrices} מחירים</Text>
              <Text style={styles.leaderRep}>{leader.reputation}⭐</Text>
            </View>
          ))}
          {leaders.length === 0 && <Text style={styles.emptyText}>אין נתונים עדיין</Text>}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: staticTheme.colors.background },
  header: { backgroundColor: staticTheme.colors.primary, padding: staticTheme.spacing.xl, alignItems: 'center' },
  avatar: { width: 80, height: 80, borderRadius: 40, backgroundColor: 'rgba(255,255,255,0.2)', justifyContent: 'center', alignItems: 'center' },
  avatarText: { fontSize: 36, fontWeight: 'bold', color: '#fff' },
  displayName: { fontSize: staticTheme.fontSize.xxl, fontWeight: 'bold', color: '#fff', marginTop: staticTheme.spacing.md },
  phone: { fontSize: staticTheme.fontSize.sm, color: staticTheme.colors.primaryLight, marginTop: staticTheme.spacing.xs },
  statsRow: { flexDirection: 'row', gap: staticTheme.spacing.xl, marginTop: staticTheme.spacing.md },
  statItem: { alignItems: 'center' },
  statValue: { fontSize: staticTheme.fontSize.lg, fontWeight: 'bold', color: '#fff' },
  statLabel: { fontSize: staticTheme.fontSize.xs, color: staticTheme.colors.primaryLight },
  tabsRow: { flexDirection: 'row', backgroundColor: staticTheme.colors.surface, borderBottomWidth: 1, borderBottomColor: staticTheme.colors.border },
  tab: { flex: 1, paddingVertical: staticTheme.spacing.md, alignItems: 'center' },
  tabActive: { borderBottomWidth: 3, borderBottomColor: staticTheme.colors.primary },
  tabText: { fontSize: staticTheme.fontSize.sm, color: staticTheme.colors.textSecondary },
  tabTextActive: { color: staticTheme.colors.primary, fontWeight: 'bold' },
  section: { padding: staticTheme.spacing.md },
  sectionTitle: { fontSize: staticTheme.fontSize.lg, fontWeight: 'bold', color: staticTheme.colors.text, marginBottom: staticTheme.spacing.md },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: staticTheme.spacing.md, backgroundColor: staticTheme.colors.surface, borderRadius: staticTheme.borderRadius.md, padding: staticTheme.spacing.md, marginBottom: staticTheme.spacing.sm },
  infoText: { fontSize: staticTheme.fontSize.md, color: staticTheme.colors.text },
  logoutButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: staticTheme.spacing.sm, marginTop: staticTheme.spacing.lg, padding: staticTheme.spacing.md, borderWidth: 1, borderColor: staticTheme.colors.danger, borderRadius: staticTheme.borderRadius.md },
  chainPortalBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: staticTheme.spacing.lg, padding: staticTheme.spacing.md, backgroundColor: staticTheme.colors.primary, borderRadius: staticTheme.borderRadius.md },
  scraperBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: staticTheme.spacing.sm, padding: staticTheme.spacing.md, backgroundColor: staticTheme.colors.primary, borderRadius: staticTheme.borderRadius.md },
  chainPortalBtnText: { color: '#fff', fontSize: staticTheme.fontSize.md, fontWeight: 'bold', flex: 1, marginRight: staticTheme.spacing.sm },
  logoutText: { color: staticTheme.colors.danger, fontSize: staticTheme.fontSize.md, fontWeight: 'bold' },
  verifyCard: { backgroundColor: staticTheme.colors.surface, borderRadius: staticTheme.borderRadius.md, padding: staticTheme.spacing.md, marginBottom: staticTheme.spacing.sm },
  verifyProduct: { fontSize: staticTheme.fontSize.md, fontWeight: 'bold', color: staticTheme.colors.text },
  verifyChain: { fontSize: staticTheme.fontSize.sm, color: staticTheme.colors.primary, marginTop: 2 },
  verifyPriceRow: { flexDirection: 'row', gap: staticTheme.spacing.md, marginTop: staticTheme.spacing.sm },
  verifyPrice: { fontSize: staticTheme.fontSize.sm, color: staticTheme.colors.text },
  verifySale: { fontSize: staticTheme.fontSize.sm, color: staticTheme.colors.success, fontWeight: 'bold' },
  verifyTime: { fontSize: staticTheme.fontSize.xs, color: staticTheme.colors.textLight, marginTop: staticTheme.spacing.xs },
  verifyActions: { flexDirection: 'row', gap: staticTheme.spacing.sm, marginTop: staticTheme.spacing.md },
  approveBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: staticTheme.spacing.xs, backgroundColor: staticTheme.colors.success, borderRadius: staticTheme.borderRadius.sm, paddingVertical: staticTheme.spacing.sm },
  rejectBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: staticTheme.spacing.xs, backgroundColor: staticTheme.colors.danger, borderRadius: staticTheme.borderRadius.sm, paddingVertical: staticTheme.spacing.sm },
  verifyBtnText: { color: '#fff', fontSize: staticTheme.fontSize.sm, fontWeight: 'bold' },
  leaderRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: staticTheme.colors.surface, borderRadius: staticTheme.borderRadius.md, padding: staticTheme.spacing.md, marginBottom: staticTheme.spacing.xs },
  myLeaderRow: { backgroundColor: staticTheme.colors.primaryLight },
  leaderRank: { width: 30, fontSize: staticTheme.fontSize.lg, fontWeight: 'bold', color: staticTheme.colors.primary },
  leaderName: { flex: 1, fontSize: staticTheme.fontSize.md, color: staticTheme.colors.text },
  leaderPrices: { fontSize: staticTheme.fontSize.sm, color: staticTheme.colors.textSecondary },
  leaderRep: { fontSize: staticTheme.fontSize.sm, color: staticTheme.colors.gold, marginLeft: staticTheme.spacing.sm },
  emptyText: { padding: staticTheme.spacing.lg, textAlign: 'center', color: staticTheme.colors.textSecondary },
  optionRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  optionBtn: { flex: 1, minWidth: 80, paddingVertical: 12, paddingHorizontal: 16, borderRadius: staticTheme.borderRadius.md, backgroundColor: staticTheme.colors.surface, borderWidth: 1, borderColor: staticTheme.colors.border, alignItems: 'center' },
  optionBtnActive: { borderColor: staticTheme.colors.primary, borderWidth: 2 },
  optionBtnText: { fontSize: staticTheme.fontSize.md, color: staticTheme.colors.textSecondary },
  optionBtnTextActive: { color: staticTheme.colors.primary, fontWeight: 'bold' },
  previewBox: { borderRadius: staticTheme.borderRadius.md, padding: staticTheme.spacing.md, borderWidth: 1, borderColor: staticTheme.colors.border },
  previewText: {},
});
