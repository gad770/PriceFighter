import React from 'react';
import { View, Platform } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { MaterialCommunityIcons } from 'react-native-vector-icons';
import { theme as staticTheme } from '../theme';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';

import { HomeScreen } from '../screens/HomeScreen';
import { ChainsScreen } from '../screens/ChainsScreen';
import { ChainDetailScreen } from '../screens/ChainDetailScreen';
import { ScanScreen } from '../screens/ScanScreen';
import { RankingsScreen } from '../screens/RankingsScreen';
import { ListsScreen } from '../screens/ListsScreen';
import { ListDetailScreen } from '../screens/ListDetailScreen';
import { ProfileScreen } from '../screens/ProfileScreen';
import { OneTapFindScreen } from '../screens/OneTapFindScreen';
import { ProductSearchScreen } from '../screens/ProductSearchScreen';
import { AddChainScreen } from '../screens/AddChainScreen';
import { DealsFeedScreen } from '../screens/DealsFeedScreen';
import { DealDetailScreen } from '../screens/DealDetailScreen';
import { UploadDealScreen } from '../screens/UploadDealScreen';
import { CompareScreen } from '../screens/CompareScreen';
import { RequestsScreen, RequestDetailScreen } from '../screens/RequestsScreen';
import { ChainPortalScreen } from '../screens/ChainPortalScreen';
import { ScraperScreen } from '../screens/ScraperScreen';
import { AdminPanelScreen } from '../screens/AdminPanelScreen';

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

function ChainsStack() {
  return (
    <Stack.Navigator screenOptions={{ headerBackTitle: 'חזור', headerBackTitleVisible: true, headerTintColor: staticTheme.colors.primary }}>
      <Stack.Screen name="ChainsList" component={ChainsScreen} options={{ title: 'רשתות' }} />
      <Stack.Screen name="ChainDetail" component={ChainDetailScreen} options={({ route }) => ({ title: route.params?.name || 'רשת' })} />
      <Stack.Screen name="AddChain" component={AddChainScreen} options={{ title: 'הוסף רשת' }} />
    </Stack.Navigator>
  );
}

function RankingsStack() {
  return (
    <Stack.Navigator screenOptions={{ headerBackTitle: 'חזור', headerBackTitleVisible: true, headerTintColor: staticTheme.colors.primary }}>
      <Stack.Screen name="RankingsList" component={RankingsScreen} options={{ title: 'דירוגים' }} />
    </Stack.Navigator>
  );
}

function ListsStack() {
  return (
    <Stack.Navigator screenOptions={{ headerBackTitle: 'חזור', headerBackTitleVisible: true, headerTintColor: staticTheme.colors.primary }}>
      <Stack.Screen name="ListsList" component={ListsScreen} options={{ title: 'רשימות' }} />
      <Stack.Screen name="ListDetail" component={ListDetailScreen} options={({ route }) => ({ title: route.params?.name || 'רשימה' })} />
    </Stack.Navigator>
  );
}

function ProfileStack() {
  return (
    <Stack.Navigator screenOptions={{ headerBackTitle: 'חזור', headerBackTitleVisible: true, headerTintColor: staticTheme.colors.primary }}>
      <Stack.Screen name="ProfileMain" component={ProfileScreen} options={{ title: 'פרופיל' }} />
      <Stack.Screen name="ChainPortal" component={ChainPortalScreen} options={{ title: 'פורטל רשתות' }} />
      <Stack.Screen name="Scraper" component={ScraperScreen} options={{ title: 'שאיבת נתונים' }} />
      <Stack.Screen name="AdminPanel" component={AdminPanelScreen} options={{ title: 'ניהול משתמשים' }} />
    </Stack.Navigator>
  );
}

function HomeStack() {
  return (
    <Stack.Navigator screenOptions={{ headerBackTitle: 'חזור', headerBackTitleVisible: true, headerTintColor: staticTheme.colors.primary }}>
      <Stack.Screen name="HomeMain" component={HomeScreen} options={{ headerShown: false }} />
      <Stack.Screen name="OneTapFind" component={OneTapFindScreen} options={{ title: 'איפה הכי כדאי לי?' }} />
      <Stack.Screen name="ProductSearch" component={ProductSearchScreen} options={{ title: 'חיפוש מוצר' }} />
      <Stack.Screen name="DealDetail" component={DealDetailScreen} options={{ title: 'פרטי מבצע' }} />
    </Stack.Navigator>
  );
}

function DealsStack() {
  return (
    <Stack.Navigator screenOptions={{ headerBackTitle: 'חזור', headerBackTitleVisible: true, headerTintColor: staticTheme.colors.primary }}>
      <Stack.Screen name="DealsFeed" component={DealsFeedScreen} options={{ title: 'מבצעים' }} />
      <Stack.Screen name="UploadDeal" component={UploadDealScreen} options={{ title: 'העלאת מבצע' }} />
      <Stack.Screen name="DealDetail" component={DealDetailScreen} options={{ title: 'פרטי מבצע' }} />
    </Stack.Navigator>
  );
}

function CompareStack() {
  return (
    <Stack.Navigator screenOptions={{ headerBackTitle: 'חזור', headerBackTitleVisible: true, headerTintColor: staticTheme.colors.primary }}>
      <Stack.Screen name="CompareMain" component={CompareScreen} options={{ title: 'השוואת מחירים' }} />
    </Stack.Navigator>
  );
}

function RequestsStack() {
  return (
    <Stack.Navigator screenOptions={{ headerBackTitle: 'חזור', headerBackTitleVisible: true, headerTintColor: staticTheme.colors.primary }}>
      <Stack.Screen name="RequestsFeed" component={RequestsScreen} options={{ title: 'בקשת עזרה' }} />
      <Stack.Screen name="RequestDetail" component={RequestDetailScreen} options={{ title: 'פרטי בקשה' }} />
    </Stack.Navigator>
  );
}

export function AppNavigator() {
  const dynamicTheme = useTheme();
  const { canUpload, canAdmin } = useAuth();
  return (
    <View style={{ flex: 1, backgroundColor: dynamicTheme.colors?.background || staticTheme.colors.background }}>
      <Tab.Navigator
        screenOptions={{
          tabBarActiveTintColor: staticTheme.colors.primary,
          tabBarInactiveTintColor: staticTheme.colors.textLight,
          tabBarStyle: { paddingBottom: 5, paddingTop: 5, backgroundColor: dynamicTheme.colors?.surface || staticTheme.colors.surface },
          headerShown: false,
        }}
      >
        <Tab.Screen
          name="Home"
          component={HomeStack}
          options={{
            tabBarLabel: 'בית',
            tabBarIcon: ({ color, size }) => (
              <MaterialCommunityIcons name="home" color={color} size={size} />
            ),
          }}
        />
        <Tab.Screen
          name="Deals"
          component={DealsStack}
          options={{
            tabBarLabel: 'מבצעים',
            tabBarIcon: ({ color, size }) => (
              <MaterialCommunityIcons name="tag-multiple" color={color} size={size} />
            ),
          }}
        />
        <Tab.Screen
          name="Chains"
          component={ChainsStack}
          options={{
            tabBarLabel: 'רשתות',
            tabBarIcon: ({ color, size }) => (
              <MaterialCommunityIcons name="store" color={color} size={size} />
            ),
          }}
        />
        {canUpload && (
          <Tab.Screen
            name="Scan"
            component={ScanScreen}
            options={{
              tabBarLabel: 'סריקה',
              tabBarIcon: ({ color, size }) => (
                <MaterialCommunityIcons name="barcode-scan" color={color} size={size} />
              ),
            }}
          />
        )}
        <Tab.Screen
          name="Compare"
          component={CompareStack}
          options={{
            tabBarLabel: 'השוואה',
            tabBarIcon: ({ color, size }) => (
              <MaterialCommunityIcons name="scale-balance" color={color} size={size} />
            ),
          }}
        />
        <Tab.Screen
          name="Requests"
          component={RequestsStack}
          options={{
            tabBarLabel: 'בקשת עזרה',
            tabBarIcon: ({ color, size }) => (
              <MaterialCommunityIcons name="hand-heart" color={color} size={size} />
            ),
          }}
        />
        <Tab.Screen
          name="Rankings"
          component={RankingsStack}
          options={{
            tabBarLabel: 'דירוגים',
            tabBarIcon: ({ color, size }) => (
              <MaterialCommunityIcons name="trophy" color={color} size={size} />
            ),
          }}
        />
        <Tab.Screen
          name="Lists"
          component={ListsStack}
          options={{
            tabBarLabel: 'רשימות',
            tabBarIcon: ({ color, size }) => (
              <MaterialCommunityIcons name="format-list-bulleted" color={color} size={size} />
            ),
          }}
        />
        <Tab.Screen
          name="Profile"
          component={ProfileStack}
          options={{
            tabBarLabel: 'פרופיל',
            tabBarIcon: ({ color, size }) => (
              <MaterialCommunityIcons name="account" color={color} size={size} />
            ),
          }}
        />
      </Tab.Navigator>
    </View>
  );
}
