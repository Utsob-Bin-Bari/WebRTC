import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Dimensions,
  Vibration,
  AppState,
} from 'react-native';


const { width, height } = Dimensions.get('window');

const CallScreen = ({
  isVisible,
  callData,
  onAnswer,
  onReject,
  onEndCall,
  onMuteToggle,
  onSpeakerToggle,
  callState,
  isMuted,
  isSpeakerOn,
  callDuration,
}) => {
  const [isIncoming, setIsIncoming] = useState(false);
  const [localCallState, setLocalCallState] = useState('idle'); // idle, calling, connecting, connected, ended
  const vibrationRef = useRef(null);
  const appStateRef = useRef(AppState.currentState);

  useEffect(() => {
    if (callData) {
      setIsIncoming(callData.type === 'incoming');
      setLocalCallState(callData.type === 'incoming' ? 'incoming' : 'calling');
      
      // Start vibration for incoming calls
      if (callData.type === 'incoming') {
        startIncomingCallVibration();
      }
    }
  }, [callData]);

  useEffect(() => {
    setLocalCallState(callState);
    
    // Stop vibration when call is answered or ended
    if (callState === 'connected' || callState === 'ended') {
      stopVibration();
    }
  }, [callState]);

  useEffect(() => {
    const handleAppStateChange = (nextAppState) => {
      if (
        appStateRef.current.match(/inactive|background/) &&
        nextAppState === 'active' &&
        isIncoming &&
        localCallState === 'incoming'
      ) {
        // App came to foreground with incoming call
        startIncomingCallVibration();
      }
      appStateRef.current = nextAppState;
    };

    const subscription = AppState.addEventListener('change', handleAppStateChange);
    return () => {
      subscription?.remove();
      stopVibration();
    };
  }, [isIncoming, localCallState]);

  const startIncomingCallVibration = () => {
    // Vibrate in a pattern: 1000ms on, 500ms off, repeat
    const pattern = [0, 1000, 500];
    Vibration.vibrate(pattern, true);
  };

  const stopVibration = () => {
    Vibration.cancel();
  };

  const handleAnswer = () => {
    stopVibration();
    setLocalCallState('connecting');
    if (onAnswer) {
      onAnswer();
    }
  };

  const handleReject = () => {
    stopVibration();
    setLocalCallState('ended');
    if (onReject) {
      onReject();
    }
  };

  const handleEndCall = () => {
    stopVibration();
    setLocalCallState('ended');
    if (onEndCall) {
      onEndCall();
    }
  };

  const handleMuteToggle = () => {
    if (onMuteToggle) {
      onMuteToggle();
    }
  };

  const handleSpeakerToggle = () => {
    if (onSpeakerToggle) {
      onSpeakerToggle();
    }
  };

  const formatCallDuration = (seconds) => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const remainingSeconds = seconds % 60;
    
    if (hours > 0) {
      return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${remainingSeconds.toString().padStart(2, '0')}`;
    }
    return `${minutes.toString().padStart(2, '0')}:${remainingSeconds.toString().padStart(2, '0')}`;
  };

  const getCallStateText = () => {
    switch (localCallState) {
      case 'incoming':
        return 'Incoming call...';
      case 'calling':
        return 'Calling...';
      case 'connecting':
        return 'Connecting...';
      case 'connected':
        return formatCallDuration(callDuration || 0);
      case 'ended':
        return 'Call ended';
      default:
        return '';
    }
  };

  const getCallerName = () => {
    if (callData) {
      return callData.callerName || callData.callerId || 'Unknown';
    }
    return 'Unknown';
  };

  if (!isVisible) {
    return null;
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.callerName}>{getCallerName()}</Text>
        <Text style={styles.callState}>{getCallStateText()}</Text>
      </View>

      <View style={styles.avatarContainer}>
        <View style={styles.avatar}>
          <Text>Call</Text>
        </View>
      </View>

      <View style={styles.controlsContainer}>
        {/* Incoming call controls */}
        {localCallState === 'incoming' && (
          <View style={styles.incomingCallControls}>
            <TouchableOpacity
              style={[styles.actionButton, styles.rejectButton]}
              onPress={handleReject}
            >
              <Text>Reject</Text>
            </TouchableOpacity>
            
            <TouchableOpacity
              style={[styles.actionButton, styles.answerButton]}
              onPress={handleAnswer}
            >
              <Text>Answer</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Active call controls */}
        {(localCallState === 'calling' || localCallState === 'connecting' || localCallState === 'connected') && (
          <View style={styles.activeCallControls}>
            <View style={styles.callOptionsRow}>
              <TouchableOpacity
                style={[styles.controlButton, isMuted && styles.controlButtonActive]}
                onPress={handleMuteToggle}
              >
                <Text>Mute</Text>
              </TouchableOpacity>
              
              <TouchableOpacity
                style={[styles.controlButton, isSpeakerOn && styles.controlButtonActive]}
                onPress={handleSpeakerToggle}
              >
                <Text>Speaker</Text>
              </TouchableOpacity>
            </View>
            
            <TouchableOpacity
              style={[styles.actionButton, styles.endCallButton]}
              onPress={handleEndCall}
            >
              <Text>End</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Call ended state */}
        {localCallState === 'ended' && (
          <View style={styles.callEndedContainer}>
            <Text style={styles.callEndedText}>Call ended</Text>
          </View>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#1a1a1a',
    justifyContent: 'space-between',
    paddingVertical: 50,
  },
  header: {
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  callerName: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#ffffff',
    marginBottom: 8,
    textAlign: 'center',
  },
  callState: {
    fontSize: 18,
    color: '#cccccc',
    textAlign: 'center',
  },
  avatarContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
  },
  avatar: {
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: '#333333',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  controlsContainer: {
    paddingHorizontal: 20,
    paddingBottom: 20,
  },
  incomingCallControls: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingVertical: 20,
  },
  activeCallControls: {
    alignItems: 'center',
  },
  callOptionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 40,
    width: '60%',
  },
  actionButton: {
    width: 70,
    height: 70,
    borderRadius: 35,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
  },
  answerButton: {
    backgroundColor: '#4CAF50',
  },
  rejectButton: {
    backgroundColor: '#f44336',
  },
  endCallButton: {
    backgroundColor: '#f44336',
  },
  controlButton: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#333333',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.22,
    shadowRadius: 2.22,
  },
  controlButtonActive: {
    backgroundColor: '#007bff',
  },
  callEndedContainer: {
    alignItems: 'center',
    paddingVertical: 20,
  },
  callEndedText: {
    fontSize: 18,
    color: '#cccccc',
    textAlign: 'center',
  },
});

export default CallScreen; 