/**
 * Root navigation — 3-tab layout: Today, Diet, Workout.
 *
 * Chat is a FAB on the Today (Home) screen → navigates to Chatbot in HomeStack.
 * Profile is a header icon on the Today screen → navigates to Profile in HomeStack.
 */

import React, {useEffect, useState} from 'react';
import {TouchableOpacity, View, Text, StyleSheet, ActivityIndicator} from 'react-native';
import {NavigationContainer, getFocusedRouteNameFromRoute} from '@react-navigation/native';
import {createNativeStackNavigator} from '@react-navigation/native-stack';
import {createBottomTabNavigator, type BottomTabBarProps} from '@react-navigation/bottom-tabs';
import {SunDim, Utensils, Dumbbell, CircleUserRound, CalendarDays} from 'lucide-react-native';

import {Colors} from '../theme';
import {useAppStore} from '../stores/appStore';

// ── Screens ───────────────────────────────────────────────────────────────
import HomeScreen from '../screens/home/HomeScreen';
import DietScreen from '../screens/diet/DietScreen';
import WorkoutScreen from '../screens/workout/WorkoutScreen';
import OnboardingScreen from '../screens/onboarding/OnboardingScreen';
import AuthWelcomeScreen from '../screens/onboarding/AuthWelcomeScreen';
import {firebasePlatform} from '../services/firebase/FirebasePlatformService';
import ChatbotScreen from '../screens/chat/ChatbotScreen';
import ProfileScreen from '../screens/profile/ProfileScreen';
import RemindersScreen from '../screens/profile/RemindersScreen';
import FullCalendarScreen from '../screens/home/FullCalendarScreen';
import SleepLoggerScreen from '../screens/home/SleepLoggerScreen';
import SleepReportScreen from '../screens/home/SleepReportScreen';
import DescribeFoodScreen from '../screens/diet/DescribeFoodScreen';
import DietCalendarScreen from '../screens/diet/DietCalendarScreen';
import NutritionChartScreen from '../screens/diet/NutritionChartScreen';
import FoodScannerScreen from '../screens/diet/FoodScannerScreen';
import BarcodeScannerScreen from '../screens/diet/BarcodeScannerScreen';
import WorkoutCalendarScreen from '../screens/workout/WorkoutCalendarScreen';

// ── Type definitions ──────────────────────────────────────────────────────
export type RootStackParamList = {
  AuthWelcome: undefined;
  Onboarding: undefined;
  MainTabs: undefined;
};

export type HomeStackParamList = {
  HomeMain: undefined;
  Chatbot: undefined;
  Profile: undefined;
  Reminders: undefined;
  FullCalendar: undefined;
  SymptomLogger: undefined;
  SleepLogger: undefined;
  SleepReport: undefined;
  CycleReport: undefined;
  SignalDetail: {signalId: string};
};

export type DietStackParamList = {
  DietMain: undefined;
  AddMeal: undefined;
  FoodScanner: undefined;
  BarcodeScanner: undefined;
  DescribeFood: undefined;
  FoodDetail: {foodId: string};
  DietCalendar: undefined;
  NutritionChart: undefined;
};

export type WorkoutStackParamList = {
  WorkoutMain: undefined;
  RoutinePreview: {routineId: string};
  WorkoutPlayer: {routineId: string};
  CreateRoutine: undefined;
  WorkoutCalendar: undefined;
  WorkoutSummary: {workoutId: string};
};

const RootStack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator();
const HomeStack = createNativeStackNavigator<HomeStackParamList>();
const DietStackNav = createNativeStackNavigator<DietStackParamList>();
const WorkoutStackNav = createNativeStackNavigator<WorkoutStackParamList>();

// ── Stack navigators per tab ─────────────────────────────────────────────

function HomeStackScreen() {
  return (
    <HomeStack.Navigator
      screenOptions={{
        headerStyle: {backgroundColor: Colors.primaryLight},
        headerTintColor: Colors.textPrimary,
        headerShadowVisible: false,
      }}>
      <HomeStack.Screen
        name="HomeMain"
        component={HomeScreen}
        options={{headerShown: false}}
      />
      <HomeStack.Screen
        name="FullCalendar"
        component={FullCalendarScreen}
        options={{headerTitle: 'Calendar'}}
      />
      <HomeStack.Screen
        name="SleepLogger"
        component={SleepLoggerScreen}
        options={{headerShown: false, presentation: 'modal'}}
      />
      <HomeStack.Screen
        name="SleepReport"
        component={SleepReportScreen}
        options={{headerShown: false}}
      />
      <HomeStack.Screen
        name="Chatbot"
        component={ChatbotScreen}
        options={{headerShown: false}}
      />
      <HomeStack.Screen
        name="Profile"
        component={ProfileScreen}
        options={{headerTitle: 'Profile'}}
      />
      <HomeStack.Screen
        name="Reminders"
        component={RemindersScreen}
        options={{headerTitle: 'Reminders'}}
      />
    </HomeStack.Navigator>
  );
}

function DietStackScreen() {
  return (
    <DietStackNav.Navigator
      screenOptions={{
        headerStyle: {backgroundColor: Colors.primaryLight},
        headerTintColor: Colors.textPrimary,
        headerShadowVisible: false,
      }}>
      <DietStackNav.Screen
        name="DietMain"
        component={DietScreen}
        options={{headerShown: false}}
      />
      <DietStackNav.Screen
        name="DescribeFood"
        component={DescribeFoodScreen}
        options={{headerTitle: 'Describe Meal'}}
      />
      <DietStackNav.Screen
        name="DietCalendar"
        component={DietCalendarScreen}
        options={{headerTitle: 'Diet Log'}}
      />
      <DietStackNav.Screen
        name="NutritionChart"
        component={NutritionChartScreen}
        options={{headerTitle: 'Nutrition Trends'}}
      />
      <DietStackNav.Screen
        name="FoodScanner"
        component={FoodScannerScreen}
        options={{headerShown: false, presentation: 'fullScreenModal'}}
      />
      <DietStackNav.Screen
        name="BarcodeScanner"
        component={BarcodeScannerScreen}
        options={{headerShown: false, presentation: 'fullScreenModal'}}
      />
    </DietStackNav.Navigator>
  );
}

function WorkoutStackScreen() {
  return (
    <WorkoutStackNav.Navigator
      screenOptions={{
        headerStyle: {backgroundColor: Colors.primaryLight},
        headerTintColor: Colors.textPrimary,
        headerShadowVisible: false,
      }}>
      <WorkoutStackNav.Screen
        name="WorkoutMain"
        component={WorkoutScreen}
        options={{headerShown: false}}
      />
      <WorkoutStackNav.Screen
        name="WorkoutCalendar"
        component={WorkoutCalendarScreen}
        options={{headerTitle: 'Workout History'}}
      />
    </WorkoutStackNav.Navigator>
  );
}

// ── Custom iOS-style Frosted Floating Tab Bar (75% width, centered) ───────

const ROOT_TAB_SCREENS = new Set(['HomeMain', 'DietMain', 'WorkoutMain']);

function FloatingGlassTabBar({state, descriptors, navigation}: BottomTabBarProps) {
  const activeTabRoute = state.routes[state.index];
  const focusedChild = getFocusedRouteNameFromRoute(activeTabRoute);
  // Hide floating tab bar on pushed screens (Chatbot, SleepLogger, Scanners, Profile, etc.)
  if (focusedChild && !ROOT_TAB_SCREENS.has(focusedChild)) {
    return null;
  }

  return (
    <View style={tabStyles.wrapper} pointerEvents="box-none">
      <View style={tabStyles.pill}>
        {state.routes.map((route, index) => {
          const {options} = descriptors[route.key];
          const label =
            typeof options.tabBarLabel === 'string'
              ? options.tabBarLabel
              : options.title ?? route.name;
          const isFocused = state.index === index;

          const onPress = () => {
            const event = navigation.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });
            if (!isFocused && !event.defaultPrevented) {
              navigation.navigate(route.name);
            }
          };

          const color = isFocused ? Colors.primary : '#1C1C1E';
          const icon = options.tabBarIcon
            ? options.tabBarIcon({focused: isFocused, color, size: 22})
            : null;

          return (
            <TouchableOpacity
              key={route.key}
              accessibilityRole="button"
              accessibilityState={isFocused ? {selected: true} : {}}
              activeOpacity={0.8}
              onPress={onPress}
              style={[tabStyles.item, isFocused && tabStyles.itemActive]}>
              {icon}
              <Text style={[tabStyles.label, {color}]}>{label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const tabStyles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    bottom: 18,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  pill: {
    width: '75%',
    height: 62,
    borderRadius: 31,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 5,
    backgroundColor: 'rgba(255, 250, 251, 0.84)',
    borderWidth: 1.2,
    borderColor: 'rgba(210, 188, 195, 0.85)',
    shadowColor: '#2B151D',
    shadowOffset: {width: 0, height: 8},
    shadowOpacity: 0.16,
    shadowRadius: 18,
    elevation: 14,
  },
  item: {
    flex: 1,
    height: '100%',
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  itemActive: {
    backgroundColor: 'rgba(232, 220, 224, 0.78)',
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
  },
});

// ── Tab navigator — 3 tabs only ───────────────────────────────────────────

function MainTabs() {
  return (
    <Tab.Navigator
      tabBar={props => <FloatingGlassTabBar {...props} />}
      screenOptions={{
        headerShown: false,
      }}>
      <Tab.Screen
        name="Today"
        component={HomeStackScreen}
        options={{
          tabBarIcon: ({color, size}) => (
            <SunDim size={size} color={color} />
          ),
        }}
      />
      <Tab.Screen
        name="Diet"
        component={DietStackScreen}
        options={{
          tabBarIcon: ({color, size}) => (
            <Utensils size={size} color={color} />
          ),
        }}
      />
      <Tab.Screen
        name="Workout"
        component={WorkoutStackScreen}
        options={{
          tabBarIcon: ({color, size}) => (
            <Dumbbell size={size} color={color} />
          ),
        }}
      />
    </Tab.Navigator>
  );
}

// ── Root navigator ────────────────────────────────────────────────────────

export default function RootNavigator() {
  const hasCompletedOnboarding = useAppStore(s => s.hasCompletedOnboarding);
  const firebaseUser = useAppStore(s => s.firebaseUser);
  const setFirebaseUser = useAppStore(s => s.setFirebaseUser);
  const [authChecked, setAuthChecked] = useState(false);

  useEffect(() => {
    firebasePlatform
      .getCurrentUser()
      .then(u => {
        setFirebaseUser(u);
      })
      .catch(() => {})
      .finally(() => setAuthChecked(true));
  }, [setFirebaseUser]);

  if (!authChecked) {
    return (
      <View style={{flex: 1, backgroundColor: Colors.white, alignItems: 'center', justifyContent: 'center'}}>
        <ActivityIndicator color={Colors.primary} size="large" />
      </View>
    );
  }

  return (
    <NavigationContainer>
      <RootStack.Navigator screenOptions={{headerShown: false}}>
        {!firebaseUser ? (
          <RootStack.Screen name="AuthWelcome">
            {() => <AuthWelcomeScreen onAuthenticated={user => setFirebaseUser(user)} />}
          </RootStack.Screen>
        ) : !hasCompletedOnboarding ? (
          <RootStack.Screen name="Onboarding" component={OnboardingScreen} />
        ) : (
          <RootStack.Screen name="MainTabs" component={MainTabs} />
        )}
      </RootStack.Navigator>
    </NavigationContainer>
  );
}
