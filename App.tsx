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
      console.log('📞 [App] Incoming call received:', incomingCallData);
      setCallData({
        ...incomingCallData,
        type: 'incoming',
      });
      setCallState('incoming');
      setIsCallActive(true);
    };
    
    console.log('🔧 [App] setupWebRTCListeners: Setting up onCallStarted...');
    webRTCService.current.onCallStarted = (callId: string) => {
      console.log('📞 [App] Call started:', callId);
      setCallState('connected');
      startCallTimer();
    };
    
    console.log('🔧 [App] setupWebRTCListeners: Setting up onCallEnded...');
    webRTCService.current.onCallEnded = () => {
      console.log('📞 [App] Call ended');
      handleCallEnd();
    };
    
    console.log('🔧 [App] setupWebRTCListeners: Setting up onError...');
    webRTCService.current.onError = (error: any) => {
      console.error('💥 [App] WebRTC ERROR HANDLER: ===== CRITICAL WebRTC ERROR =====');
      console.error('💥 [App] WebRTC ERROR HANDLER: Error received:', error);
      console.error('💥 [App] WebRTC ERROR HANDLER: Error message:', error?.message);
      console.error('💥 [App] WebRTC ERROR HANDLER: Error stack:', error?.stack);
      console.error('💥 [App] WebRTC ERROR HANDLER: Error type:', error?.constructor?.name);
      console.error('💥 [App] WebRTC ERROR HANDLER: Current call state:', callState);
      console.error('💥 [App] WebRTC ERROR HANDLER: Current call data:', callData);
      console.error('💥 [App] WebRTC ERROR HANDLER: Is call active:', isCallActive);
      
      // Show user-friendly error
      let userMessage = 'An error occurred during the call.';
      if (error?.message) {
        if (error.message.includes('Permission')) {
          userMessage = 'Permission error: ' + error.message;
        } else if (error.message.includes('media')) {
          userMessage = 'Media error: ' + error.message;
        } else if (error.message.includes('connection')) {
          userMessage = 'Connection error: ' + error.message;
        } else if (error.message.includes('timeout')) {
          userMessage = 'Call timed out: ' + error.message;
        }
      }
      
      Alert.alert('Call Error', userMessage);
      console.log('🧹 [App] WebRTC ERROR HANDLER: Calling handleCallEnd...');
      handleCallEnd();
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
    console.log('🎯 [App] handleAnswerCall: ===== STARTING HANDLE ANSWER CALL =====');
    console.log('🎯 [App] handleAnswerCall: Current call state:', callState);
    console.log('🎯 [App] handleAnswerCall: Call data:', callData);
    console.log('🎯 [App] handleAnswerCall: WebRTC service available:', !!webRTCService.current);
    
    try {
      // Check permissions
      console.log('🎯 [App] handleAnswerCall: Checking call permissions...');
      let hasPermission;
      try {
        hasPermission = await PermissionService.handleCallPermission();
        console.log('✅ [App] handleAnswerCall: Permission check result:', hasPermission);
      } catch (permissionError) {
        console.error('❌ [App] handleAnswerCall: Permission check failed:', permissionError);
        Alert.alert('Permission Error', 'Failed to check permissions. Please try again.');
        handleRejectCall();
        return;
      }
      
      if (!hasPermission) {
        console.error('❌ [App] handleAnswerCall: Permissions denied');
        Alert.alert('Permission Required', 'Microphone permission is required to answer calls.');
        handleRejectCall();
        return;
      }
      
      console.log('🎯 [App] handleAnswerCall: Setting call state to connecting...');
      setCallState('connecting');
      console.log('✅ [App] handleAnswerCall: Call state set to connecting');
      
      if (webRTCService.current && callData?.callId && callData?.offer) {
        console.log('🎯 [App] handleAnswerCall: All required data available, calling answerCall...');
        console.log('🎯 [App] handleAnswerCall: CallId:', callData.callId);
        console.log('🎯 [App] handleAnswerCall: Offer type:', callData.offer?.type);
        
        try {
          await webRTCService.current.answerCall(callData.callId, callData.offer);
          console.log('🎉 [App] handleAnswerCall: Answer call completed successfully');
        } catch (answerError) {
          console.error('💥 [App] handleAnswerCall: CRITICAL - Answer call failed:', answerError);
          console.error('💥 [App] handleAnswerCall: Answer error stack:', (answerError as Error).stack);
          throw answerError;
        }
      } else {
        console.error('❌ [App] handleAnswerCall: Missing required data:');
        console.error('❌ [App] handleAnswerCall: webRTCService.current:', !!webRTCService.current);
        console.error('❌ [App] handleAnswerCall: callData?.callId:', callData?.callId);
        console.error('❌ [App] handleAnswerCall: callData?.offer:', !!callData?.offer);
        throw new Error('Missing required call data to answer call');
      }
      
      console.log('🎉 [App] handleAnswerCall: ===== HANDLE ANSWER CALL COMPLETED SUCCESSFULLY =====');
      
    } catch (error) {
      console.error('💥 [App] handleAnswerCall: ===== CRITICAL ERROR IN HANDLE ANSWER CALL =====');
      console.error('💥 [App] handleAnswerCall: Error message:', (error as Error).message);
      console.error('💥 [App] handleAnswerCall: Error stack:', (error as Error).stack);
      console.error('💥 [App] handleAnswerCall: Error type:', (error as Error).constructor.name);
      
      // Show user-friendly error message
      let errorMessage = 'Failed to answer the call.';
      if ((error as Error).message.includes('Permission')) {
        errorMessage = 'Permission error: ' + (error as Error).message;
      } else if ((error as Error).message.includes('media')) {
        errorMessage = 'Media access error: ' + (error as Error).message;
      } else if ((error as Error).message.includes('connection')) {
        errorMessage = 'Connection error: ' + (error as Error).message;
      }
      
      Alert.alert('Call Failed', errorMessage);
      console.log('🧹 [App] handleAnswerCall: Calling handleCallEnd due to error...');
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
    console.log('🧹 [App] handleCallEnd: ===== STARTING HANDLE CALL END =====');
    console.log('🧹 [App] handleCallEnd: Current state before cleanup:');
    console.log('🧹 [App] handleCallEnd: - isCallActive:', isCallActive);
    console.log('🧹 [App] handleCallEnd: - callState:', callState);
    console.log('🧹 [App] handleCallEnd: - callData:', callData);
    console.log('🧹 [App] handleCallEnd: - callDuration:', callDuration);
    
    try {
      console.log('🧹 [App] handleCallEnd: Setting state to idle...');
      setIsCallActive(false);
      setCallData(null);
      setCallState('idle');
      setCallDuration(0);
      setIsMuted(false);
      setIsSpeakerOn(false);
      console.log('✅ [App] handleCallEnd: State variables reset');
      
      console.log('🧹 [App] handleCallEnd: Stopping call timer...');
      stopCallTimer();
      console.log('✅ [App] handleCallEnd: Call timer stopped');
      
      console.log('🎉 [App] handleCallEnd: ===== HANDLE CALL END COMPLETED SUCCESSFULLY =====');
    } catch (error) {
      console.error('💥 [App] handleCallEnd: Error during cleanup:', error);
      // Force reset even if there's an error
      try {
        setIsCallActive(false);
        setCallData(null);
        setCallState('idle');
        setCallDuration(0);
        setIsMuted(false);
        setIsSpeakerOn(false);
        stopCallTimer();
        console.log('🔧 [App] handleCallEnd: Force reset completed');
      } catch (forceError) {
        console.error('💥 [App] handleCallEnd: Force reset also failed:', forceError);
      }
    }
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
