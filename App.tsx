import React, { useState, useEffect, useRef } from 'react';
import { StatusBar, StyleSheet, View, Text, Alert, Modal, AppState, AppStateStatus, Platform, SafeAreaView } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

import WebRTCService from './src/services/WebRTCService';
import FirebaseSignalingService from './src/services/FirebaseSignalingService';
import PermissionService from './src/services/PermissionService';
// Optional: Import ATT service for future use with advertising/analytics
// import AppTrackingService from './src/services/AppTrackingService';

import UserList from './src/components/UserList';
import CallScreen from './src/components/CallScreen';

// Types
interface User {
  userId: string;
  displayName?: string;
  status: string;
  lastSeen?: any;
}

interface CallData {
  callId?: string;
  callerId: string;
  calleeId?: string;
  callerName?: string;
  type: 'incoming' | 'outgoing';
  offer?: any;
  timestamp?: any;
}

function App() {
  // User and service states
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [isInitialized, setIsInitialized] = useState(false);
  const [users, setUsers] = useState<User[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  
  // Call states
  const [isCallActive, setIsCallActive] = useState(false);
  const [callData, setCallData] = useState<CallData | null>(null);
  const [callState, setCallState] = useState<string>('idle'); // idle, calling, incoming, connecting, connected, ended
  const [isMuted, setIsMuted] = useState(false);
  const [isSpeakerOn, setIsSpeakerOn] = useState(false);
  const [callDuration, setCallDuration] = useState(0);
  
  // Refs
  const webRTCService = useRef<WebRTCService | null>(null);
  const callTimer = useRef<NodeJS.Timeout | null>(null);
  const appState = useRef(AppState.currentState);
  
  // Initialize app
  useEffect(() => {
    console.log('🚀 [App] useEffect: App component mounted, starting initialization...');
    initializeApp();
    
    console.log('🔧 [App] useEffect: Setting up AppState listener...');
    const subscription = AppState.addEventListener('change', handleAppStateChange);
    
    return () => {
      console.log('🧹 [App] useEffect cleanup: Removing listeners and cleaning up...');
      subscription?.remove();
      cleanup();
    };
  }, []);
  
  // Handle app state changes
  const handleAppStateChange = (nextAppState: AppStateStatus) => {
    if (appState.current.match(/inactive|background/) && nextAppState === 'active') {
      // App came to foreground
      if (isInitialized) {
        loadUsers();
      }
    }
    appState.current = nextAppState;
  };
  
  // Initialize the app
  const initializeApp = async () => {
    console.log('🚀 [App] Starting app initialization...');
    try {
      // Initialize services
      console.log('🚀 [App] initializeServices: Starting...');
      await initializeServices();
      
      // Setup WebRTC event listeners
      console.log('🔧 [App] Setting up WebRTC listeners...');
      setupWebRTCListeners();
      console.log('✅ [App] WebRTC listeners setup complete');
      
      // Load users
      console.log('👥 [App] Loading users...');
      await loadUsers();
      console.log('✅ [App] Users loaded');
      
      setIsInitialized(true);
      console.log('🎉 [App] App initialized successfully!');
    } catch (error) {
      console.error('❌ [App] Failed to initialize app:', error);
      if (error instanceof Error) {
        console.error('❌ [App] Error stack:', error.stack);
      }
      Alert.alert('Error', 'Failed to initialize the app. Please try again.');
    }
  };
  
  // Initialize services
  const initializeServices = async () => {
    console.log('🚀 [App] initializeServices: Starting...');
    try {
      // Generate unique device ID
      console.log('🚀 [App] initializeServices: Generating device ID...');
      const deviceId = await getUserId();
      console.log('✅ [App] initializeServices: Device ID generated:', deviceId);
      
      // Initialize WebRTC service
      console.log('🚀 [App] initializeServices: Initializing WebRTC service...');
      const newWebRTCService = new WebRTCService();
      try {
        await newWebRTCService.initialize(deviceId);
        console.log('✅ [App] initializeServices: WebRTC service initialized');
      } catch (webrtcError) {
        console.warn('⚠️ [App] initializeServices: WebRTC service initialization failed, continuing in offline mode...');
        console.warn('⚠️ [App] initializeServices: WebRTC error:', (webrtcError as Error).message);
      }
      
      // Update state
      console.log('🚀 [App] initializeServices: Updating state...');
      webRTCService.current = newWebRTCService;
      setCurrentUserId(deviceId);
      setIsInitialized(true);
      
      console.log('🎉 [App] initializeServices: Services initialized successfully');
      
      // Load available users
      console.log('🚀 [App] initializeServices: Loading available users...');
      try {
        await loadUsers();
      } catch (usersError) {
        console.warn('⚠️ [App] initializeServices: Failed to load users, continuing with empty list...');
        console.warn('⚠️ [App] initializeServices: Users error:', (usersError as Error).message);
      }
      
      // Optional: Initialize App Tracking Transparency
      // Only enable this if you add advertising or analytics in the future
      // await initializeAppTracking();
      
    } catch (error) {
      console.error('❌ [App] Failed to initialize app:', error);
      console.error('❌ [App] Error stack:', (error as Error).stack);
      
      // Set fallback state to show UI even if services fail
      console.warn('⚠️ [App] Setting fallback state to show UI...');
      setIsInitialized(true);
      Alert.alert('Warning', 'Service initialization failed. Some features may not work.');
    }
  };
  
  // Get or create user ID
  const getUserId = async (): Promise<string> => {
    console.log('📱 [App] getUserId: Starting...');
    try {
      console.log('📱 [App] getUserId: Checking AsyncStorage...');
      let userId = await AsyncStorage.getItem('userId');
      if (!userId) {
        console.log('📱 [App] getUserId: No existing userId found, generating new one...');
        userId = `user_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
        console.log('📱 [App] getUserId: Generated userId:', userId);
        await AsyncStorage.setItem('userId', userId);
        console.log('📱 [App] getUserId: Saved userId to AsyncStorage');
      } else {
        console.log('📱 [App] getUserId: Found existing userId:', userId);
      }
      return userId;
    } catch (error) {
      console.error('❌ [App] getUserId: Failed to get user ID:', error);
      const fallbackId = `user_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
      console.log('📱 [App] getUserId: Using fallback ID:', fallbackId);
      return fallbackId;
    }
  };
  
  // Setup WebRTC event listeners
  const setupWebRTCListeners = () => {
    console.log('🔧 [App] setupWebRTCListeners: Starting...');
    if (!webRTCService.current) {
      console.error('❌ [App] setupWebRTCListeners: webRTCService.current is null!');
      return;
    }
    
    console.log('🔧 [App] setupWebRTCListeners: Setting up onCallReceived...');
    webRTCService.current.onCallReceived = (incomingCallData: any) => {
      console.log('📞 [App] onCallReceived: Incoming call received:', JSON.stringify(incomingCallData, null, 2));
      console.log('📞 [App] onCallReceived: Current call state before:', callState);
      
      setCallData({
        ...incomingCallData,
        type: 'incoming',
      });
      setCallState('incoming');
      setIsCallActive(true);
      
      console.log('📞 [App] onCallReceived: Set call state to incoming, call active to true');
    };
    
    console.log('🔧 [App] setupWebRTCListeners: Setting up onCallStarted...');
    webRTCService.current.onCallStarted = (callId: string) => {
      console.log('📞 [App] onCallStarted: Call started:', callId);
      console.log('📞 [App] onCallStarted: Current call state before:', callState);
      
      setCallState('connected');
      startCallTimer();
      
      console.log('📞 [App] onCallStarted: Set call state to connected, started timer');
    };
    
    console.log('🔧 [App] setupWebRTCListeners: Setting up onCallEnded...');
    webRTCService.current.onCallEnded = () => {
      console.log('📞 [App] onCallEnded: Call ended');
      console.log('📞 [App] onCallEnded: Current call state before:', callState);
      
      handleCallEnd();
      
      console.log('📞 [App] onCallEnded: Called handleCallEnd');
    };
    
    console.log('🔧 [App] setupWebRTCListeners: Setting up onError...');
    webRTCService.current.onError = (error: any) => {
      console.error('❌ [App] onError: WebRTC error:', error);
      console.error('❌ [App] onError: Current call state:', callState);
      
      Alert.alert('Call Error', error.message || 'An error occurred during the call.');
      handleCallEnd();
      
      console.log('📞 [App] onError: Called handleCallEnd after error');
    };
    
    console.log('✅ [App] setupWebRTCListeners: All WebRTC listeners set up successfully');
  };
  
  // Load users from Firebase
  const loadUsers = async () => {
    console.log('👥 [App] loadUsers: Starting...');
    try {
      if (!webRTCService.current) {
        console.error('❌ [App] loadUsers: webRTCService.current is null!');
        return;
      }
      
      if (!webRTCService.current.signalingService) {
        console.error('❌ [App] loadUsers: signalingService is null!');
        return;
      }
      
      console.log('👥 [App] loadUsers: Getting available users from Firebase...');
      const availableUsers = await webRTCService.current.signalingService.getAvailableUsers();
      console.log('👥 [App] loadUsers: Received users:', availableUsers);
      setUsers(availableUsers);
      console.log('✅ [App] loadUsers: Users set in state');
    } catch (error) {
      console.error('❌ [App] loadUsers: Failed to load users:', error);
    }
  };
  
  // Handle refresh
  const handleRefresh = async () => {
    setIsRefreshing(true);
    await loadUsers();
    setIsRefreshing(false);
  };
  
  // Handle call user
  const handleCallUser = async (user: User) => {
    try {
      // Check permissions
      const hasPermission = await PermissionService.handleCallPermission();
      if (!hasPermission) {
        Alert.alert('Permission Required', 'Microphone permission is required to make calls.');
        return;
      }
      
      // Start call
      setCallData({
        callerId: currentUserId || 'unknown',
        calleeId: user.userId,
        callerName: user.displayName || user.userId,
        type: 'outgoing',
      });
      setCallState('calling');
      setIsCallActive(true);
      
      if (webRTCService.current) {
        const callId = await webRTCService.current.makeCall(user.userId);
        console.log('Call initiated with ID:', callId);
      }
      
    } catch (error) {
      console.error('Failed to make call:', error);
      Alert.alert('Call Failed', 'Failed to initiate the call. Please try again.');
      handleCallEnd();
    }
  };
  
  // Handle answer call
  const handleAnswerCall = async () => {
    try {
      console.log('📞 [App] handleAnswerCall: Starting to answer call...');
      console.log('📞 [App] handleAnswerCall: Call data:', JSON.stringify(callData, null, 2));
      console.log('📞 [App] handleAnswerCall: Current call state:', callState);
      
      // Check permissions
      console.log('📞 [App] handleAnswerCall: Checking permissions...');
      const hasPermission = await PermissionService.handleCallPermission();
      if (!hasPermission) {
        console.error('❌ [App] handleAnswerCall: Permission denied');
        Alert.alert('Permission Required', 'Microphone permission is required to answer calls.');
        handleRejectCall();
        return;
      }
      console.log('✅ [App] handleAnswerCall: Permissions granted');

      console.log('📞 [App] handleAnswerCall: Setting call state to connecting...');
      setCallState('connecting');
      
      if (webRTCService.current && callData?.callId && callData?.offer) {
        console.log('📞 [App] handleAnswerCall: Calling webRTCService.answerCall...');
        console.log('📞 [App] handleAnswerCall: CallId:', callData.callId);
        console.log('📞 [App] handleAnswerCall: Offer present:', !!callData.offer);
        
        await webRTCService.current.answerCall(callData.callId, callData.offer);
        console.log('✅ [App] handleAnswerCall: Call answered successfully');
      } else {
        console.error('❌ [App] handleAnswerCall: Missing required data');
        console.error('❌ [App] handleAnswerCall: webRTCService.current:', !!webRTCService.current);
        console.error('❌ [App] handleAnswerCall: callData?.callId:', callData?.callId);
        console.error('❌ [App] handleAnswerCall: callData?.offer:', !!callData?.offer);
        throw new Error('Missing WebRTC service, call ID, or offer data');
      }
      
    } catch (error) {
      console.error('❌ [App] handleAnswerCall: Failed to answer call:', error);
      Alert.alert('Call Failed', 'Failed to answer the call.');
      handleCallEnd();
    }
  };
  
  // Handle reject call
  const handleRejectCall = async () => {
    try {
      if (callData && callData.callId && webRTCService.current) {
        await webRTCService.current.rejectCall(callData.callId);
      }
      handleCallEnd();
    } catch (error) {
      console.error('Failed to reject call:', error);
      handleCallEnd();
    }
  };
  
  // Handle end call
  const handleEndCall = async () => {
    try {
      if (webRTCService.current && webRTCService.current.isCallActive) {
        await webRTCService.current.endCall();
      }
      handleCallEnd();
    } catch (error) {
      console.error('Failed to end call:', error);
      handleCallEnd();
    }
  };
  
  // Handle call end cleanup
  const handleCallEnd = () => {
    setIsCallActive(false);
    setCallData(null);
    setCallState('idle');
    setCallDuration(0);
    setIsMuted(false);
    setIsSpeakerOn(false);
    stopCallTimer();
  };
  
  // Handle mute toggle
  const handleMuteToggle = () => {
    if (webRTCService.current) {
      const muted = webRTCService.current.toggleMute();
      setIsMuted(muted);
    }
  };
  
  // Handle speaker toggle
  const handleSpeakerToggle = () => {
    if (webRTCService.current) {
      const speakerOn = webRTCService.current.toggleSpeaker();
      setIsSpeakerOn(speakerOn);
    }
  };
  
  // Start call timer
  const startCallTimer = () => {
    callTimer.current = setInterval(() => {
      setCallDuration(prev => prev + 1);
    }, 1000);
  };
  
  // Stop call timer
  const stopCallTimer = () => {
    if (callTimer.current) {
      clearInterval(callTimer.current);
      callTimer.current = null;
    }
  };
  
  // Cleanup
  const cleanup = () => {
    stopCallTimer();
    if (webRTCService.current) {
      webRTCService.current.destroy();
      webRTCService.current = null;
    }
  };
  
  if (!isInitialized) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor="#ffffff" />
        <View style={styles.loadingContainer}>
          <Text style={styles.loadingText}>Initializing...</Text>
        </View>
      </SafeAreaView>
    );
  }
  
  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#ffffff" />
      
      {/* Main Screen */}
      <View style={styles.mainContent}>
        <UserList
          users={users}
          currentUserId={currentUserId}
          onCallUser={handleCallUser}
          onRefresh={handleRefresh}
          isRefreshing={isRefreshing}
        />
    </View>
      
      {/* Call Screen Modal */}
      <Modal
        visible={isCallActive}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={handleEndCall}
      >
        <CallScreen
          isVisible={isCallActive}
          callData={callData}
          callState={callState}
          callDuration={callDuration}
          isMuted={isMuted}
          isSpeakerOn={isSpeakerOn}
          onAnswer={handleAnswerCall}
          onReject={handleRejectCall}
          onEndCall={handleEndCall}
          onMuteToggle={handleMuteToggle}
          onSpeakerToggle={handleSpeakerToggle}
        />
      </Modal>
    </SafeAreaView>
  );
}

// Optional: ATT initialization function for future use
// Uncomment and use this if you add advertising or analytics
/*
const initializeAppTracking = async () => {
  try {
    console.log('📱 [App] Initializing App Tracking Transparency...');
    
    // Import the service when needed
    const AppTrackingService = require('./src/services/AppTrackingService').default;
    
    // Check current permission status
    const status = await AppTrackingService.getPermissionStatus();
    console.log('📱 [App] Current ATT status:', status);
    
    // Initialize tracking based on permission
    await AppTrackingService.initializeTracking();
    
    console.log('✅ [App] ATT initialized successfully');
  } catch (error) {
    console.error('❌ [App] Failed to initialize ATT:', error);
  }
};
*/

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  mainContent: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    fontSize: 18,
    color: '#666666',
  },
});

export default App;
