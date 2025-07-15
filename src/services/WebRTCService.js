import {
  RTCPeerConnection,
  RTCIceCandidate,
  RTCSessionDescription,
  mediaDevices,
  RTCView,
} from 'react-native-webrtc';
import FirebaseSignalingService from './FirebaseSignalingService';
import PermissionService from './PermissionService';

class WebRTCService {
  constructor() {
    this.localStream = null;
    this.remoteStream = null;
    this.peerConnection = null;
    this.signalingService = null;
    this.isCallActive = false;
    this.isInitiator = false;
    this.userId = null;
    this.callId = null;
    this.isConnected = false;
    this.iceCandidateQueue = [];
    this.remoteDescriptionSet = false;
    
    // Event callbacks
    this.onLocalStream = null;
    this.onRemoteStream = null;
    this.onCallStarted = null;
    this.onCallEnded = null;
    this.onCallReceived = null;
    this.onError = null;
    
    // WebRTC configuration
    this.configuration = {
      iceServers: [
        {
          urls: 'stun:stun.l.google.com:19302',
        },
        {
          urls: 'stun:stun1.l.google.com:19302',
        },
      ],
    };
  }

  // Initialize WebRTC service
  async initialize(userId) {
    console.log('🎯 [WebRTC] initialize: Starting with userId:', userId);
    try {
      this.userId = userId;
      
      // Initialize Firebase Signaling Service
      console.log('🎯 [WebRTC] initialize: Initializing Firebase Signaling Service...');
      this.signalingService = new FirebaseSignalingService();
      try {
        await this.signalingService.initialize(userId);
        console.log('✅ [WebRTC] initialize: Firebase Signaling Service initialized');
      } catch (signalingError) {
        console.warn('⚠️ [WebRTC] initialize: Firebase Signaling Service initialization failed, continuing in offline mode...');
        console.warn('⚠️ [WebRTC] initialize: Signaling error:', signalingError.message);
      }
      
      // Set up WebRTC event handlers
      console.log('🎯 [WebRTC] initialize: Setting up WebRTC event handlers...');
      this.setupEventHandlers();
      console.log('✅ [WebRTC] initialize: WebRTC event handlers set up');
      
      console.log('🎉 [WebRTC] WebRTC Service initialized for user:', userId);
    } catch (error) {
      console.error('❌ [WebRTC] Failed to initialize WebRTC service:', error);
      console.error('❌ [WebRTC] Error stack:', error.stack);
      
      // Don't throw error to allow app to continue
      console.warn('⚠️ [WebRTC] Continuing in offline mode - calling features may not work');
    }
  }

  // Set up WebRTC event handlers
  setupEventHandlers() {
    console.log('🎯 [WebRTC] setupEventHandlers: Setting up event handlers...');
    
    // Set up signaling listeners if available
    if (this.signalingService) {
      console.log('🎯 [WebRTC] setupEventHandlers: Setting up signaling listeners...');
      this.setupSignalingListeners();
      console.log('✅ [WebRTC] setupEventHandlers: Signaling listeners set up');
    } else {
      console.warn('⚠️ [WebRTC] setupEventHandlers: No signaling service available, skipping signaling listeners');
    }
  }

  // Set up signaling listeners
  setupSignalingListeners() {
    console.log('🎯 [WebRTC] setupSignalingListeners: Setting up signaling listeners...');
    
    // Register callback for incoming calls
    this.signalingService.onIncomingCall((callData) => {
      console.log('📞 [WebRTC] setupSignalingListeners: Incoming call received:', callData);
      this.handleIncomingCall(callData);
    });
    
    // Register callback for WebRTC signaling messages
    this.signalingService.onSignalingMessage((message) => {
      console.log('📡 [WebRTC] setupSignalingListeners: Signaling message received:', message);
      this.handleSignalingMessage(message);
    });
    
    console.log('✅ [WebRTC] setupSignalingListeners: Signaling listeners set up');
  }

  // Create peer connection
  createPeerConnection() {
    console.log('🎯 [WebRTC] createPeerConnection: ===== STARTING CREATE PEER CONNECTION =====');
    try {
      console.log('🎯 [WebRTC] createPeerConnection: Creating RTCPeerConnection with config:', this.configuration);
      
      try {
        this.peerConnection = new RTCPeerConnection(this.configuration);
        console.log('✅ [WebRTC] createPeerConnection: RTCPeerConnection created successfully');
      } catch (peerCreationError) {
        console.error('❌ [WebRTC] createPeerConnection: Failed to create RTCPeerConnection:', peerCreationError);
        throw peerCreationError;
      }
      
      // Reset connection tracking flags for new call
      console.log('🎯 [WebRTC] createPeerConnection: Resetting connection tracking flags...');
      this.isConnected = false;
      this.remoteDescriptionSet = false;
      this.iceCandidateQueue = [];
      console.log('✅ [WebRTC] createPeerConnection: Connection tracking flags reset');
      
      // Setup peer connection event handlers
      console.log('🎯 [WebRTC] createPeerConnection: Setting up onicecandidate handler...');
      this.peerConnection.onicecandidate = (event) => {
        console.log('🔗 [WebRTC] onicecandidate: Event received:', !!event.candidate);
        if (event.candidate && this.callId) {
          console.log('🔗 [WebRTC] onicecandidate: Sending ICE candidate for call:', this.callId);
          try {
            this.signalingService.sendIceCandidate(this.callId, event.candidate);
            console.log('✅ [WebRTC] onicecandidate: ICE candidate sent successfully');
          } catch (candidateError) {
            console.error('❌ [WebRTC] onicecandidate: Failed to send ICE candidate:', candidateError);
          }
        } else {
          console.log('🔗 [WebRTC] onicecandidate: No candidate or callId missing');
        }
      };
      console.log('✅ [WebRTC] createPeerConnection: onicecandidate handler set');
      
      // Use modern ontrack instead of deprecated onaddstream
      console.log('🎯 [WebRTC] createPeerConnection: Setting up ontrack handler...');
      this.peerConnection.ontrack = (event) => {
        console.log('🎵 [WebRTC] ontrack: Remote track added');
        console.log('🎵 [WebRTC] ontrack: Event streams count:', event.streams.length);
        if (event.streams && event.streams.length > 0) {
          console.log('🎵 [WebRTC] ontrack: Setting remote stream');
          this.remoteStream = event.streams[0];
          if (this.onRemoteStream) {
            console.log('🎵 [WebRTC] ontrack: Calling onRemoteStream callback');
            try {
              this.onRemoteStream(event.streams[0]);
              console.log('✅ [WebRTC] ontrack: onRemoteStream callback completed');
            } catch (remoteStreamError) {
              console.error('❌ [WebRTC] ontrack: onRemoteStream callback failed:', remoteStreamError);
            }
          }
        }
      };
      console.log('✅ [WebRTC] createPeerConnection: ontrack handler set');
      
      console.log('🎯 [WebRTC] createPeerConnection: Setting up oniceconnectionstatechange handler...');
      this.peerConnection.oniceconnectionstatechange = (event) => {
        if (this.peerConnection) {
          const iceState = this.peerConnection.iceConnectionState;
          const connectionState = this.peerConnection.connectionState;
          
          console.log('🔗 [WebRTC] oniceconnectionstatechange: ICE connection state changed:', iceState, 'Connection state:', connectionState);
          
          // Call is connected when ICE connection is established
          if ((iceState === 'connected' || iceState === 'completed') && !this.isConnected) {
            console.log('🎉 [WebRTC] oniceconnectionstatechange: Call connected successfully');
            this.isConnected = true;
            if (this.onCallStarted && this.callId) {
              console.log('🎉 [WebRTC] oniceconnectionstatechange: Starting timer for call:', this.callId);
              try {
                this.onCallStarted(this.callId);
                console.log('✅ [WebRTC] oniceconnectionstatechange: onCallStarted callback completed');
              } catch (callStartedError) {
                console.error('❌ [WebRTC] oniceconnectionstatechange: onCallStarted callback failed:', callStartedError);
              }
            }
          }
          
          // Handle disconnection
          if (iceState === 'disconnected' || iceState === 'failed') {
            console.log('❌ [WebRTC] oniceconnectionstatechange: Call disconnected, ending call');
            try {
              this.endCall();
              console.log('✅ [WebRTC] oniceconnectionstatechange: Call ended successfully');
            } catch (endCallError) {
              console.error('❌ [WebRTC] oniceconnectionstatechange: Failed to end call:', endCallError);
            }
          }
        } else {
          console.warn('⚠️ [WebRTC] oniceconnectionstatechange: Peer connection is null');
        }
      };
      console.log('✅ [WebRTC] createPeerConnection: oniceconnectionstatechange handler set');
      
      console.log('🎉 [WebRTC] createPeerConnection: ===== CREATE PEER CONNECTION COMPLETED SUCCESSFULLY =====');
      console.log('✅ [WebRTC] createPeerConnection: Peer connection created');
    } catch (error) {
      console.error('💥 [WebRTC] createPeerConnection: ===== CRITICAL ERROR IN CREATE PEER CONNECTION =====');
      console.error('💥 [WebRTC] createPeerConnection: Error message:', error.message);
      console.error('💥 [WebRTC] createPeerConnection: Error stack:', error.stack);
      throw error;
    }
  }

  // Get user media with permission check
  async getUserMedia() {
    console.log('🎯 [WebRTC] getUserMedia: ===== STARTING GET USER MEDIA =====');
    try {
      
      // Check and request permissions first
      console.log('🎯 [WebRTC] getUserMedia: Checking permissions...');
      let hasPermissions;
      try {
        hasPermissions = await PermissionService.checkAllPermissions();
        console.log('✅ [WebRTC] getUserMedia: Permission check result:', hasPermissions);
      } catch (permCheckError) {
        console.error('❌ [WebRTC] getUserMedia: Permission check failed:', permCheckError);
        throw new Error(`Permission check failed: ${permCheckError.message}`);
      }
      
      if (!hasPermissions) {
        console.log('🎯 [WebRTC] getUserMedia: Permissions not granted, requesting...');
        let granted;
        try {
          granted = await PermissionService.requestPermissionsWithDialog();
          console.log('✅ [WebRTC] getUserMedia: Permission request result:', granted);
        } catch (permRequestError) {
          console.error('❌ [WebRTC] getUserMedia: Permission request failed:', permRequestError);
          throw new Error(`Permission request failed: ${permRequestError.message}`);
        }
        
        if (!granted) {
          console.error('❌ [WebRTC] getUserMedia: Permissions denied by user');
          throw new Error('Permissions not granted for media access');
        }
      }
      
      console.log('✅ [WebRTC] getUserMedia: Permissions granted, accessing media devices...');
      
      const constraints = {
        audio: true,
        video: false,
      };
      
      console.log('🎯 [WebRTC] getUserMedia: Media constraints:', constraints);
      console.log('🎯 [WebRTC] getUserMedia: Calling mediaDevices.getUserMedia...');
      
      let stream;
      try {
        // Add timeout for getUserMedia
        const getUserMediaPromise = mediaDevices.getUserMedia(constraints);
        const timeoutPromise = new Promise((_, reject) => {
          setTimeout(() => reject(new Error('getUserMedia timed out after 10 seconds')), 10000);
        });
        
        stream = await Promise.race([getUserMediaPromise, timeoutPromise]);
        console.log('✅ [WebRTC] getUserMedia: Media stream obtained successfully');
        console.log('✅ [WebRTC] getUserMedia: Stream ID:', stream.id);
        console.log('✅ [WebRTC] getUserMedia: Stream tracks:', stream.getTracks().map(t => ({kind: t.kind, id: t.id, enabled: t.enabled})));
      } catch (mediaAccessError) {
        console.error('❌ [WebRTC] getUserMedia: Media access failed:', mediaAccessError);
        console.error('❌ [WebRTC] getUserMedia: Media access error stack:', mediaAccessError.stack);
        throw mediaAccessError;
      }
      
      console.log('🎯 [WebRTC] getUserMedia: Setting local stream...');
      this.localStream = stream;
      
      if (this.onLocalStream) {
        console.log('🎯 [WebRTC] getUserMedia: Calling onLocalStream callback...');
        try {
          this.onLocalStream(stream);
          console.log('✅ [WebRTC] getUserMedia: onLocalStream callback completed');
        } catch (callbackError) {
          console.error('❌ [WebRTC] getUserMedia: onLocalStream callback failed:', callbackError);
          // Don't throw here, just log the error
        }
      }
      
      console.log('🎉 [WebRTC] getUserMedia: ===== GET USER MEDIA COMPLETED SUCCESSFULLY =====');
      return stream;
    } catch (error) {
      console.error('💥 [WebRTC] getUserMedia: ===== CRITICAL ERROR IN GET USER MEDIA =====');
      console.error('💥 [WebRTC] getUserMedia: Error message:', error.message);
      console.error('💥 [WebRTC] getUserMedia: Error stack:', error.stack);
      console.error('💥 [WebRTC] getUserMedia: Error name:', error.name);
      console.error('💥 [WebRTC] getUserMedia: Error code:', error.code);
      
      // Provide more specific error messages
      if (error.message.includes('Permission')) {
        console.error('💥 [WebRTC] getUserMedia: Permission-related error detected');
        throw new Error('Microphone and camera permissions are required for calls');
      } else if (error.message.includes('NotFoundError') || error.name === 'NotFoundError') {
        console.error('💥 [WebRTC] getUserMedia: Device not found error');
        throw new Error('No microphone or camera found on this device');
      } else if (error.message.includes('NotAllowedError') || error.name === 'NotAllowedError') {
        console.error('💥 [WebRTC] getUserMedia: Permission denied error');
        throw new Error('Permission denied for microphone or camera access');
      } else if (error.message.includes('NotReadableError') || error.name === 'NotReadableError') {
        console.error('💥 [WebRTC] getUserMedia: Device in use error');
        throw new Error('Microphone or camera is already in use by another application');
      } else if (error.message.includes('timeout')) {
        console.error('💥 [WebRTC] getUserMedia: Timeout error');
        throw new Error('Media access timed out - please try again');
      } else {
        console.error('💥 [WebRTC] getUserMedia: Unknown error');
        throw new Error(`Failed to access media devices: ${error.message}`);
      }
    }
  }

  // Make a call
  async makeCall(targetUserId) {
    try {
      if (this.isCallActive) {
        throw new Error('Call already active');
      }

      this.isInitiator = true;
      this.isCallActive = true;
      this.callId = `call_${this.userId}_${targetUserId}_${Date.now()}`;
      
      // Create peer connection and get user media
      this.createPeerConnection();
      const stream = await this.getUserMedia();
      
      // Add local stream tracks to peer connection (modern API)
      stream.getTracks().forEach(track => {
        this.peerConnection.addTrack(track, stream);
      });
      
      // Create and send offer
      const offer = await this.peerConnection.createOffer();
      await this.peerConnection.setLocalDescription(offer);
      
      console.log('📤 Sending call invitation with offer to:', targetUserId);
      
      // Send call invitation and offer through signaling
      await this.signalingService.sendCallInvitation(this.callId, targetUserId, offer);
      
      console.log('✅ Call initiated to:', targetUserId, 'Call ID:', this.callId);
      return this.callId;
    } catch (error) {
      console.error('Failed to make call:', error);
      this.cleanup();
      if (this.onError) {
        this.onError(error);
      }
      throw error;
    }
  }

  // Answer incoming call
  async answerCall(callId, offer) {
    console.log('🎯 [WebRTC] answerCall: ===== STARTING ANSWER CALL =====');
    console.log('🎯 [WebRTC] answerCall: callId:', callId);
    console.log('🎯 [WebRTC] answerCall: offer:', offer);
    console.log('🎯 [WebRTC] answerCall: this.isCallActive:', this.isCallActive);
    
    try {
      if (this.isCallActive) {
        console.error('❌ [WebRTC] answerCall: Call already active, throwing error');
        throw new Error('Call already active');
      }

      console.log('🎯 [WebRTC] answerCall: Setting call state variables...');
      this.isInitiator = false;
      this.isCallActive = true;
      this.callId = callId;
      console.log('✅ [WebRTC] answerCall: Call state variables set');
      
      // Create peer connection and get user media
      console.log('🎯 [WebRTC] answerCall: Creating peer connection...');
      try {
        this.createPeerConnection();
        console.log('✅ [WebRTC] answerCall: Peer connection created successfully');
      } catch (peerError) {
        console.error('❌ [WebRTC] answerCall: Failed to create peer connection:', peerError);
        throw peerError;
      }
      
      console.log('🎯 [WebRTC] answerCall: Getting user media...');
      let stream;
      try {
        stream = await this.getUserMedia();
        console.log('✅ [WebRTC] answerCall: User media obtained successfully');
        console.log('✅ [WebRTC] answerCall: Stream tracks count:', stream.getTracks().length);
      } catch (mediaError) {
        console.error('❌ [WebRTC] answerCall: CRITICAL - Failed to get user media:', mediaError);
        console.error('❌ [WebRTC] answerCall: Media error stack:', mediaError.stack);
        throw mediaError;
      }
      
      // Add local stream tracks to peer connection (modern API)
      console.log('🎯 [WebRTC] answerCall: Adding local tracks to peer connection...');
      try {
        stream.getTracks().forEach((track, index) => {
          console.log(`🎯 [WebRTC] answerCall: Adding track ${index}:`, track.kind);
          this.peerConnection.addTrack(track, stream);
        });
        console.log('✅ [WebRTC] answerCall: All local tracks added successfully');
      } catch (trackError) {
        console.error('❌ [WebRTC] answerCall: Failed to add tracks:', trackError);
        throw trackError;
      }
      
      // Set remote description and create answer
      console.log('🎯 [WebRTC] answerCall: Setting remote description (offer)...');
      try {
        await this.peerConnection.setRemoteDescription(new RTCSessionDescription(offer));
        console.log('✅ [WebRTC] answerCall: Remote description set successfully');
        
        this.remoteDescriptionSet = true;
        console.log('🎯 [WebRTC] answerCall: Remote description flag set to true');
        
        console.log('🎯 [WebRTC] answerCall: Processing queued ICE candidates...');
        await this.processQueuedIceCandidates();
        console.log('✅ [WebRTC] answerCall: Queued ICE candidates processed');
      } catch (remoteDescError) {
        console.error('❌ [WebRTC] answerCall: Failed to set remote description:', remoteDescError);
        throw remoteDescError;
      }
      
      console.log('🎯 [WebRTC] answerCall: Creating answer...');
      let answer;
      try {
        answer = await this.peerConnection.createAnswer();
        console.log('✅ [WebRTC] answerCall: Answer created successfully');
      } catch (answerError) {
        console.error('❌ [WebRTC] answerCall: Failed to create answer:', answerError);
        throw answerError;
      }
      
      console.log('🎯 [WebRTC] answerCall: Setting local description (answer)...');
      try {
        await this.peerConnection.setLocalDescription(answer);
        console.log('✅ [WebRTC] answerCall: Local description set successfully');
      } catch (localDescError) {
        console.error('❌ [WebRTC] answerCall: Failed to set local description:', localDescError);
        throw localDescError;
      }
      
      console.log('📤 [WebRTC] answerCall: Sending answer through signaling for call:', callId);
      
      // Send answer through signaling
      try {
        await this.signalingService.sendAnswer(callId, answer);
        console.log('✅ [WebRTC] answerCall: Answer sent through signaling successfully');
      } catch (signalingError) {
        console.error('❌ [WebRTC] answerCall: Failed to send answer:', signalingError);
        throw signalingError;
      }
      
      console.log('🎉 [WebRTC] answerCall: ===== ANSWER CALL COMPLETED SUCCESSFULLY =====');
      console.log('✅ [WebRTC] answerCall: Call answered for:', callId);
    } catch (error) {
      console.error('💥 [WebRTC] answerCall: ===== CRITICAL ERROR IN ANSWER CALL =====');
      console.error('💥 [WebRTC] answerCall: Error message:', error.message);
      console.error('💥 [WebRTC] answerCall: Error stack:', error.stack);
      console.error('💥 [WebRTC] answerCall: Error type:', error.constructor.name);
      
      console.log('🧹 [WebRTC] answerCall: Starting cleanup due to error...');
      this.cleanup();
      console.log('✅ [WebRTC] answerCall: Cleanup completed');
      
      if (this.onError) {
        console.log('🔔 [WebRTC] answerCall: Calling onError callback...');
        this.onError(error);
      }
      throw error;
    }
  }

  // Reject incoming call
  async rejectCall(callId) {
    try {
      await this.signalingService.sendCallRejection(callId);
      console.log('Call rejected:', callId);
    } catch (error) {
      console.error('Failed to reject call:', error);
    }
  }

  // End call
  async endCall() {
    try {
      if (this.isCallActive && this.callId) {
        await this.signalingService.sendCallEnd(this.callId);
      }
      
      this.cleanup();
      
      if (this.onCallEnded) {
        this.onCallEnded();
      }
      
      console.log('Call ended');
    } catch (error) {
      console.error('Failed to end call:', error);
      this.cleanup();
    }
  }

  // Handle incoming call
  handleIncomingCall(callData) {
    console.log('Incoming call received:', callData);
    // Make sure the offer is included in the call data
    if (callData && callData.offer) {
      callData.callId = callData.id || callData.callId;
      if (this.onCallReceived) {
        this.onCallReceived(callData);
      }
    } else {
      console.error('Incoming call missing offer data:', callData);
    }
  }

  // Handle offer received
  async handleOfferReceived(callId, offer) {
    try {
      console.log('Offer received for call:', callId);
      // This is handled in answerCall method
    } catch (error) {
      console.error('Failed to handle offer:', error);
    }
  }

  // Handle answer received
  async handleAnswerReceived(callId, answer) {
    try {
      console.log('Answer received for call:', callId);
      if (this.peerConnection && this.callId === callId) {
        await this.peerConnection.setRemoteDescription(new RTCSessionDescription(answer));
        this.remoteDescriptionSet = true;
        console.log('Remote description set (answer), processing queued ICE candidates');
        await this.processQueuedIceCandidates();
      }
    } catch (error) {
      console.error('Failed to handle answer:', error);
    }
  }

  // Handle ICE candidate received
  async handleIceCandidateReceived(callId, candidate) {
    try {
      console.log('ICE candidate received for call:', callId, 'Remote description set:', this.remoteDescriptionSet);
      
      if (!this.peerConnection || this.callId !== callId) {
        console.warn('ICE candidate received but no active peer connection for call:', callId);
        return;
      }

      // If remote description is not set yet, queue the candidate
      if (!this.remoteDescriptionSet) {
        console.log('Queueing ICE candidate (remote description not set yet)');
        this.iceCandidateQueue.push(candidate);
        return;
      }

      // Add the candidate immediately if remote description is set
      await this.addIceCandidate(candidate);
    } catch (error) {
      console.error('Failed to handle ICE candidate:', error);
    }
  }

  // Add ICE candidate to peer connection
  async addIceCandidate(candidate) {
    try {
      if (!this.peerConnection) {
        console.warn('Cannot add ICE candidate: no peer connection');
        return;
      }

      if (!this.peerConnection.remoteDescription) {
        console.warn('Cannot add ICE candidate: no remote description');
        return;
      }

      // Check peer connection state
      const connectionState = this.peerConnection.connectionState;
      const iceConnectionState = this.peerConnection.iceConnectionState;
      
      console.log('Adding ICE candidate. Connection state:', connectionState, 'ICE state:', iceConnectionState);
      
      await this.peerConnection.addIceCandidate(new RTCIceCandidate(candidate));
      console.log('✅ ICE candidate added successfully');
    } catch (error) {
      console.error('❌ Failed to add ICE candidate:', error);
      // Don't throw - this is common during connection setup
    }
  }

  // Process queued ICE candidates
  async processQueuedIceCandidates() {
    console.log('Processing', this.iceCandidateQueue.length, 'queued ICE candidates');
    
    while (this.iceCandidateQueue.length > 0) {
      const candidate = this.iceCandidateQueue.shift();
      await this.addIceCandidate(candidate);
    }
  }

  // Handle call ended
  handleCallEnded(callId) {
    console.log('Call ended received for:', callId);
    if (this.callId === callId) {
      this.cleanup();
      if (this.onCallEnded) {
        this.onCallEnded();
      }
    }
  }

  // Toggle mute
  toggleMute() {
    if (this.localStream) {
      const audioTrack = this.localStream.getAudioTracks()[0];
      if (audioTrack) {
        audioTrack.enabled = !audioTrack.enabled;
        return !audioTrack.enabled;
      }
    }
    return false;
  }

  // Toggle speaker
  toggleSpeaker() {
    // This would need platform-specific implementation
    // For now, we'll return a placeholder
    console.log('Speaker toggle requested');
    return true;
  }

  // Cleanup resources
  cleanup() {
    try {
      // Prevent multiple cleanup calls
      if (!this.isCallActive && !this.peerConnection) {
        return;
      }
      
      if (this.localStream) {
        this.localStream.getTracks().forEach(track => track.stop());
        this.localStream = null;
      }
      
      if (this.peerConnection) {
        // Remove event listeners to prevent further callbacks
        this.peerConnection.onicecandidate = null;
        this.peerConnection.ontrack = null;
        this.peerConnection.oniceconnectionstatechange = null;
        
        this.peerConnection.close();
        this.peerConnection = null;
      }
      
      this.remoteStream = null;
      this.isCallActive = false;
      this.isInitiator = false;
      this.callId = null;
      this.isConnected = false;
      this.remoteDescriptionSet = false;
      this.iceCandidateQueue = [];
      
      console.log('WebRTC resources cleaned up');
    } catch (error) {
      console.error('Error during cleanup:', error);
    }
  }

  // Destroy service
  destroy() {
    this.cleanup();
    if (this.signalingService) {
      this.signalingService.destroy();
    }
  }

  // Handle signaling messages
  handleSignalingMessage(message) {
    console.log('📡 [WebRTC] handleSignalingMessage: Received message:', message);
    
    switch (message.type) {
      case 'offer':
        console.log('📡 [WebRTC] handleSignalingMessage: Handling offer...');
        this.handleOfferReceived(message.callId, message.payload);
        break;
      case 'answer':
        console.log('📡 [WebRTC] handleSignalingMessage: Handling answer...');
        this.handleAnswerReceived(message.callId, message.payload);
        break;
      case 'iceCandidate':
        console.log('📡 [WebRTC] handleSignalingMessage: Handling ICE candidate...');
        this.handleIceCandidateReceived(message.callId, message.payload);
        break;
      case 'callEnd':
        console.log('📡 [WebRTC] handleSignalingMessage: Handling call end...');
        this.handleCallEnded(message.callId);
        break;
      default:
        console.warn('⚠️ [WebRTC] handleSignalingMessage: Unknown message type:', message.type);
    }
  }
}

export default WebRTCService; 