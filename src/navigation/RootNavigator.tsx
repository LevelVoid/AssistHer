/**
 * Root navigation — mirrors the iOS app's Main.storyboard structure:
 *
 * iOS: UITabBarController → 3 UINavigationControllers (Home, Diet, Workout)
 * RN:  BottomTabNavigator → 3 NativeStackNavigators (HomeStack, DietStack, WorkoutStack)
 *
 * Onboarding is a separate stack shown when the user hasn't completed setup.
 * This mirrors SceneDelegate.swift's logic that checks UserDefaults for onboarding state.
 */

import React from 'react';
import {NavigationContainer} from '@react-navigation/native';
import {createNativeStackNavigator} from '@react-navigation/native-stack';
import {createBottomTabNavigator} from '@react-navigation/bottom-tabs';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';

import {Colors} from '../theme';
import {useAppStore} from '../stores/appStore';

// ── Screens ───────────────────────────────────────────────────────────────
import HomeScreen from '../screens/home/HomeScreen';
import DietScreen from '../screens/diet/DietScreen';
import WorkoutScreen from '../screens/workout/WorkoutScreen';
import OnboardingScreen from '../screens/onboarding/OnboardingScreen';
import ChatbotScreen from '../screens/chat/ChatbotScreen';
import ProfileScreen from '../screens/profile/ProfileScreen';

// ── Type definitions for navigation ──────────────────────────────────────
export type RootStackParamList = {
  Onboarding: undefined;
  MainTabs: undefined;
};

export type HomeStackParamList = {
  HomeMain: undefined;
  Chatbot: undefined;
  Profile: undefined;
  FullCalendar: undefined;
  SymptomLogger: undefined;
  SleepLogger: undefined;
  SleepReport: undefined;
  CycleReport: undefined;
  SignalDetail: {signalId: string};
};

export type ProfileStackParamList = {
  ProfileMain: undefined;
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

export type ChatStackParamList = {
  ChatMain: undefined;
};

const RootStack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator();
const HomeStack = createNativeStackNavigator<HomeStackParamList>();
const DietStackNav = createNativeStackNavigator<DietStackParamList>();
const WorkoutStackNav = createNativeStackNavigator<WorkoutStackParamList>();
const ChatStackNav = createNativeStackNavigator<ChatStackParamList>();
const ProfileStackNav = createNativeStackNavigator<ProfileStackParamList>();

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
        options={{headerTitle: ''}}
      />
      <HomeStack.Screen
        name="Profile"
        component={ProfileScreen}
        options={{headerTitle: 'Health Details'}}
      />
    </HomeStack.Navigator>
  );
}

function ProfileStackScreen() {
  return (
    <ProfileStackNav.Navigator
      screenOptions={{
        headerStyle: {backgroundColor: Colors.primaryLight},
        headerTintColor: Colors.textPrimary,
        headerShadowVisible: false,
      }}>
      <ProfileStackNav.Screen
        name="ProfileMain"
        component={ProfileScreen}
        options={{headerTitle: 'Profile'}}
      />
    </ProfileStackNav.Navigator>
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
        options={{headerTitle: 'Diet'}}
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
        options={{headerTitle: 'Workout'}}
      />
    </WorkoutStackNav.Navigator>
  );
}

function ChatStackScreen() {
  return (
    <ChatStackNav.Navigator
      screenOptions={{
        headerShown: false, // ChatbotScreen has its own nav bar
      }}>
      <ChatStackNav.Screen
        name="ChatMain"
        component={ChatbotScreen}
      />
    </ChatStackNav.Navigator>
  );
}

// ── Tab navigator (replaces UITabBarController) ──────────────────────────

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
            <Icon name="home-outline" size={size} color={color} />
          ),
        }}
      />
      <Tab.Screen
        name="Diet"
        component={DietStackScreen}
        options={{
          tabBarIcon: ({color, size}) => (
            <Icon name="silverware-fork-knife" size={size} color={color} />
          ),
        }}
      />
      <Tab.Screen
        name="Workout"
        component={WorkoutStackScreen}
        options={{
          tabBarIcon: ({color, size}) => (
            <Icon name="dumbbell" size={size} color={color} />
          ),
        }}
      />
      <Tab.Screen
        name="Chat"
        component={ChatStackScreen}
        options={{
          tabBarIcon: ({color, size}) => (
            <Icon name="chat-outline" size={size} color={color} />
          ),
        }}
      />
      <Tab.Screen
        name="Profile"
        component={ProfileStackScreen}
        options={{
          tabBarIcon: ({color, size}) => (
            <Icon name="account-circle-outline" size={size} color={color} />
          ),
        }}
      />
    </Tab.Navigator>
  );
}

// ── Root navigator ───────────────────────────────────────────────────────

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
