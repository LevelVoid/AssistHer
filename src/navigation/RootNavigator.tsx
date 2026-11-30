/**
 * Root navigation — 3-tab layout: Today, Diet, Workout.
 *
 * Chat is a FAB on the Today (Home) screen → navigates to Chatbot in HomeStack.
 * Profile is a header icon on the Today screen → navigates to Profile in HomeStack.
 */

import React from 'react';
import {TouchableOpacity, View} from 'react-native';
import {NavigationContainer} from '@react-navigation/native';
import {createNativeStackNavigator} from '@react-navigation/native-stack';
import {createBottomTabNavigator} from '@react-navigation/bottom-tabs';
import {SunDim, Utensils, Dumbbell, CircleUserRound, CalendarDays} from 'lucide-react-native';

import {Colors} from '../theme';
import {useAppStore} from '../stores/appStore';

// ── Screens ───────────────────────────────────────────────────────────────
import HomeScreen from '../screens/home/HomeScreen';
import DietScreen from '../screens/diet/DietScreen';
import WorkoutScreen from '../screens/workout/WorkoutScreen';
import OnboardingScreen from '../screens/onboarding/OnboardingScreen';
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
        options={({navigation}) => ({
          headerTitle: '',
          headerRight: () => (
            <View style={{flexDirection: 'row', alignItems: 'center', gap: 10}}>
              <TouchableOpacity
                onPress={() => navigation.navigate('FullCalendar')}
                style={{padding: 4}}>
                <CalendarDays size={24} color={Colors.textPrimary} />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => navigation.navigate('Profile')}
                style={{marginRight: 4, padding: 4}}>
                <CircleUserRound size={26} color={Colors.textPrimary} />
              </TouchableOpacity>
            </View>
          ),
        })}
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
        options={({navigation}) => ({
          headerTitle: 'Diet',
          headerRight: () => (
            <TouchableOpacity
              onPress={() => navigation.navigate('DietCalendar')}
              style={{
                width: 38,
                height: 38,
                borderRadius: 19,
                backgroundColor: Colors.white,
                alignItems: 'center',
                justifyContent: 'center',
                marginRight: 4,
                elevation: 2,
              }}>
              <CalendarDays size={20} color={Colors.textPrimary} />
            </TouchableOpacity>
          ),
        })}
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
        options={({navigation}) => ({
          headerTitle: 'Workout',
          headerRight: () => (
            <TouchableOpacity
              onPress={() => navigation.navigate('WorkoutCalendar')}
              style={{
                width: 38,
                height: 38,
                borderRadius: 19,
                backgroundColor: Colors.white,
                alignItems: 'center',
                justifyContent: 'center',
                marginRight: 4,
                elevation: 2,
              }}>
              <CalendarDays size={20} color={Colors.textPrimary} />
            </TouchableOpacity>
          ),
        })}
      />
      <WorkoutStackNav.Screen
        name="WorkoutCalendar"
        component={WorkoutCalendarScreen}
        options={{headerTitle: 'Workout History'}}
      />
    </WorkoutStackNav.Navigator>
  );
}

// ── Tab navigator — 3 tabs only ───────────────────────────────────────────

function MainTabs() {
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: Colors.primary,
        tabBarInactiveTintColor: Colors.textSecondary,
        tabBarStyle: {
          backgroundColor: Colors.white,
          borderTopColor: Colors.separator,
          paddingBottom: 4,
          height: 56,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '500',
        },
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

  return (
    <NavigationContainer>
      <RootStack.Navigator screenOptions={{headerShown: false}}>
        {!hasCompletedOnboarding ? (
          <RootStack.Screen name="Onboarding" component={OnboardingScreen} />
        ) : (
          <RootStack.Screen name="MainTabs" component={MainTabs} />
        )}
      </RootStack.Navigator>
    </NavigationContainer>
  );
}
