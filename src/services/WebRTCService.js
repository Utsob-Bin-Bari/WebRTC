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
    this.connectionTimeout = null;
    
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
    try {
      console.log('🔗 [WebRTC] createPeerConnection: Creating peer connection...');
      this.peerConnection = new RTCPeerConnection(this.configuration);
      
      // Reset connection tracking flags for new call
      this.isConnected = false;
      this.remoteDescriptionSet = false;
      this.iceCandidateQueue = [];
      this.clearConnectionTimeout();
      
      // Setup peer connection event handlers
      this.peerConnection.onicecandidate = (event) => {
        if (event.candidate && this.callId) {
          console.log('🧊 [WebRTC] createPeerConnection: ICE candidate generated, sending...');
          this.signalingService.sendIceCandidate(this.callId, event.candidate);
        } else if (!event.candidate) {
          console.log('🧊 [WebRTC] createPeerConnection: ICE candidate gathering complete');
        }
      };
      
      // Use modern ontrack instead of deprecated onaddstream
      this.peerConnection.ontrack = (event) => {
        console.log('📺 [WebRTC] createPeerConnection: Remote track added');
        try {
          if (event.streams && event.streams.length > 0) {
            this.remoteStream = event.streams[0];
            console.log('📺 [WebRTC] createPeerConnection: Remote stream set');
            
            // Clear timeout when remote media starts flowing - this indicates connection is working
            if (!this.isConnected) {
              console.log('📺 [WebRTC] createPeerConnection: Remote media flowing, connection established - clearing timeout');
              this.isConnected = true;
              this.clearConnectionTimeout();
              
              if (this.onCallStarted && this.callId) {
                console.log('📺 [WebRTC] createPeerConnection: Calling onCallStarted from remote media');
                this.onCallStarted(this.callId);
              }
            }
            
            if (this.onRemoteStream) {
              this.onRemoteStream(event.streams[0]);
            }
          }
        } catch (error) {
          console.error('❌ [WebRTC] createPeerConnection: Error handling remote track:', error);
        }
      };
      
      this.peerConnection.oniceconnectionstatechange = (event) => {
        try {
          if (!this.peerConnection) {
            console.warn('⚠️ [WebRTC] createPeerConnection: ICE state change but no peer connection');
            return;
          }
          
          const iceState = this.peerConnection.iceConnectionState;
          const connectionState = this.peerConnection.connectionState;
          
          console.log('🔗 [WebRTC] createPeerConnection: ICE connection state changed:', iceState, 'Connection state:', connectionState);
          console.log('🔗 [WebRTC] createPeerConnection: Current isConnected flag:', this.isConnected);
          
          // Call is connected when ICE connection is established
          if ((iceState === 'connected' || iceState === 'completed') && !this.isConnected) {
            console.log('🎉 [WebRTC] createPeerConnection: Call connected successfully - clearing timeout');
            this.isConnected = true;
            this.clearConnectionTimeout();
            
            if (this.onCallStarted && this.callId) {
              console.log('🎉 [WebRTC] createPeerConnection: Calling onCallStarted callback');
              this.onCallStarted(this.callId);
            }
          }
          
          // Also clear timeout on checking state as some connections might use this
          if (iceState === 'checking' && !this.isConnected) {
            console.log('🔍 [WebRTC] createPeerConnection: ICE checking state - connection in progress');
          }
          
          // Handle connection issues
          if (iceState === 'failed') {
            console.error('❌ [WebRTC] createPeerConnection: ICE connection failed');
            this.clearConnectionTimeout();
            if (this.onError) {
              this.onError(new Error('ICE connection failed'));
            }
            this.endCall();
          } else if (iceState === 'disconnected') {
            console.warn('⚠️ [WebRTC] createPeerConnection: ICE connection disconnected');
            // Don't end call immediately - it might reconnect
            setTimeout(() => {
              if (this.peerConnection && this.peerConnection.iceConnectionState === 'disconnected') {
                console.log('❌ [WebRTC] createPeerConnection: ICE connection still disconnected after timeout, ending call');
                this.endCall();
              }
            }, 10000); // 10 seconds to reconnect
          }
        } catch (error) {
          console.error('❌ [WebRTC] createPeerConnection: Error in ICE state change handler:', error);
        }
      };
      
      // Add connection state change handler
      this.peerConnection.onconnectionstatechange = (event) => {
        try {
          if (!this.peerConnection) return;
          
          const connectionState = this.peerConnection.connectionState;
          const iceState = this.peerConnection.iceConnectionState;
          console.log('🔗 [WebRTC] createPeerConnection: Connection state changed:', connectionState, 'ICE state:', iceState);
          
          // Clear timeout when connection is established
          if (connectionState === 'connected' && !this.isConnected) {
            console.log('🎉 [WebRTC] createPeerConnection: Connection established via connectionState - clearing timeout');
            this.isConnected = true;
            this.clearConnectionTimeout();
            
            if (this.onCallStarted && this.callId) {
              console.log('🎉 [WebRTC] createPeerConnection: Calling onCallStarted callback from connectionState');
              this.onCallStarted(this.callId);
            }
          }
          
          if (connectionState === 'failed') {
            console.error('❌ [WebRTC] createPeerConnection: Connection failed');
            this.clearConnectionTimeout();
            if (this.onError) {
              this.onError(new Error('WebRTC connection failed'));
            }
            this.endCall();
          }
        } catch (error) {
          console.error('❌ [WebRTC] createPeerConnection: Error in connection state change handler:', error);
        }
      };
      
      console.log('✅ [WebRTC] createPeerConnection: Peer connection created successfully');
    } catch (error) {
      console.error('❌ [WebRTC] createPeerConnection: Failed to create peer connection:', error);
      this.clearConnectionTimeout();
      throw error;
    }
  }

  // Get user media with permission check
  async getUserMedia() {
    try {
      console.log('🎯 [WebRTC] getUserMedia: Starting...');
      
      // Check and request permissions first
      console.log('🎯 [WebRTC] getUserMedia: Checking permissions...');
      const hasPermissions = await PermissionService.checkAllPermissions();
      
      if (!hasPermissions) {
        console.log('🎯 [WebRTC] getUserMedia: Permissions not granted, requesting...');
        const granted = await PermissionService.requestPermissionsWithDialog();
        if (!granted) {
          throw new Error('Permissions not granted for media access');
        }
      }
      
      console.log('✅ [WebRTC] getUserMedia: Permissions granted, accessing media devices...');
      
      const constraints = {
        audio: true,
        video: false,
      };
      
      const stream = await mediaDevices.getUserMedia(constraints);
      this.localStream = stream;
      
      if (this.onLocalStream) {
        this.onLocalStream(stream);
      }
      
      console.log('✅ [WebRTC] getUserMedia: Local stream obtained');
      return stream;
    } catch (error) {
      console.error('❌ [WebRTC] getUserMedia: Failed to get user media:', error);
      
      // Provide more specific error messages
      if (error.message.includes('Permission')) {
        throw new Error('Microphone and camera permissions are required for calls');
      } else if (error.message.includes('NotFoundError')) {
        throw new Error('No microphone or camera found on this device');
      } else if (error.message.includes('NotAllowedError')) {
        throw new Error('Permission denied for microphone or camera access');
      } else if (error.message.includes('NotReadableError')) {
        throw new Error('Microphone or camera is already in use by another application');
      } else {
        throw new Error(`Failed to access media devices: ${error.message}`);
      }
    }
  }

  // Make a call
  async makeCall(targetUserId) {
    try {
      console.log('📞 [WebRTC] makeCall: Starting call to:', targetUserId);
      
      if (this.isCallActive) {
        const error = new Error('Call already active');
        console.error('❌ [WebRTC] makeCall:', error.message);
        throw error;
      }

      // Validate target user ID
      if (!targetUserId || typeof targetUserId !== 'string') {
        const error = new Error('Invalid target user ID');
        console.error('❌ [WebRTC] makeCall:', error.message);
        throw error;
      }

      console.log('📞 [WebRTC] makeCall: Setting up call state...');
      this.isInitiator = true;
      this.isCallActive = true;
      this.callId = `call_${this.userId}_${targetUserId}_${Date.now()}`;
      
      // Create peer connection and get user media
      console.log('📞 [WebRTC] makeCall: Creating peer connection...');
      this.createPeerConnection();
      
      console.log('📞 [WebRTC] makeCall: Getting user media...');
      const stream = await this.getUserMedia();
      
      // Add local stream tracks to peer connection (modern API)
      console.log('📞 [WebRTC] makeCall: Adding local stream tracks...');
      stream.getTracks().forEach(track => {
        this.peerConnection.addTrack(track, stream);
      });
      
      // Create and send offer
      console.log('📞 [WebRTC] makeCall: Creating offer...');
      let offer;
      try {
        offer = await this.peerConnection.createOffer();
        console.log('✅ [WebRTC] makeCall: Offer created successfully');
      } catch (createOfferError) {
        console.error('❌ [WebRTC] makeCall: Failed to create offer:', createOfferError);
        this.cleanup();
        throw new Error(`Failed to create offer: ${createOfferError.message}`);
      }
      
      // Set local description
      console.log('📞 [WebRTC] makeCall: Setting local description...');
      try {
        await this.peerConnection.setLocalDescription(offer);
        console.log('✅ [WebRTC] makeCall: Local description set successfully');
      } catch (setLocalError) {
        console.error('❌ [WebRTC] makeCall: Failed to set local description:', setLocalError);
        this.cleanup();
        throw new Error(`Failed to set local description: ${setLocalError.message}`);
      }
      
      // Send call invitation and offer through signaling
      console.log('📞 [WebRTC] makeCall: Sending call invitation with offer to:', targetUserId);
      try {
        await this.signalingService.sendCallInvitation(this.callId, targetUserId, offer);
        console.log('✅ [WebRTC] makeCall: Call invitation sent successfully');
      } catch (sendInvitationError) {
        console.error('❌ [WebRTC] makeCall: Failed to send call invitation:', sendInvitationError);
        this.cleanup();
        throw new Error(`Failed to send call invitation: ${sendInvitationError.message}`);
      }
      
      // Start connection timeout
      this.startConnectionTimeout();
      
      console.log('🎉 [WebRTC] makeCall: Call initiated successfully to:', targetUserId, 'Call ID:', this.callId);
      return this.callId;
    } catch (error) {
      console.error('❌ [WebRTC] makeCall: Critical error making call:', error);
      this.cleanup();
      if (this.onError) {
        this.onError(error);
      }
      throw error;
    }
  }

  // Answer incoming call
  async answerCall(callId, offer) {
    try {
      console.log('📞 [WebRTC] answerCall: Starting to answer call:', callId);
      
      if (this.isCallActive) {
        const error = new Error('Call already active');
        console.error('❌ [WebRTC] answerCall:', error.message);
        throw error;
      }

      // Validate offer data
      if (!offer || !offer.sdp) {
        const error = new Error('Invalid offer data - missing SDP');
        console.error('❌ [WebRTC] answerCall:', error.message);
        throw error;
      }

      console.log('📞 [WebRTC] answerCall: Setting up call state...');
      this.isInitiator = false;
      this.isCallActive = true;
      this.callId = callId;
      
      // Create peer connection and get user media
      console.log('📞 [WebRTC] answerCall: Creating peer connection...');
      this.createPeerConnection();
      
      console.log('📞 [WebRTC] answerCall: Getting user media...');
      const stream = await this.getUserMedia();
      
      // Add local stream tracks to peer connection (modern API)
      console.log('📞 [WebRTC] answerCall: Adding local stream tracks...');
      stream.getTracks().forEach(track => {
        this.peerConnection.addTrack(track, stream);
      });
      
      // Set remote description and create answer
      console.log('📞 [WebRTC] answerCall: Setting remote description...');
      try {
        await this.peerConnection.setRemoteDescription(new RTCSessionDescription(offer));
        console.log('✅ [WebRTC] answerCall: Remote description set successfully');
      } catch (setRemoteError) {
        console.error('❌ [WebRTC] answerCall: Failed to set remote description:', setRemoteError);
        this.cleanup();
        throw new Error(`Failed to set remote description: ${setRemoteError.message}`);
      }
      
      // Update remote description flag and process queued ICE candidates
      this.remoteDescriptionSet = true;
      console.log('📞 [WebRTC] answerCall: Processing queued ICE candidates...');
      try {
        await this.processQueuedIceCandidates();
        console.log('✅ [WebRTC] answerCall: Queued ICE candidates processed');
      } catch (candidateError) {
        console.error('❌ [WebRTC] answerCall: Failed to process queued ICE candidates:', candidateError);
        // Don't fail the call - continue
      }

      // Create answer
      console.log('📞 [WebRTC] answerCall: Creating answer...');
      let answer;
      try {
        answer = await this.peerConnection.createAnswer();
        console.log('✅ [WebRTC] answerCall: Answer created successfully');
      } catch (createAnswerError) {
        console.error('❌ [WebRTC] answerCall: Failed to create answer:', createAnswerError);
        this.cleanup();
        throw new Error(`Failed to create answer: ${createAnswerError.message}`);
      }
      
      // Set local description
      console.log('📞 [WebRTC] answerCall: Setting local description...');
      try {
        await this.peerConnection.setLocalDescription(answer);
        console.log('✅ [WebRTC] answerCall: Local description set successfully');
      } catch (setLocalError) {
        console.error('❌ [WebRTC] answerCall: Failed to set local description:', setLocalError);
        this.cleanup();
        throw new Error(`Failed to set local description: ${setLocalError.message}`);
      }
      
      // Send answer through signaling
      console.log('📞 [WebRTC] answerCall: Sending answer through signaling...');
      try {
        await this.signalingService.sendAnswer(callId, answer);
        console.log('✅ [WebRTC] answerCall: Answer sent successfully');
      } catch (sendAnswerError) {
        console.error('❌ [WebRTC] answerCall: Failed to send answer:', sendAnswerError);
        this.cleanup();
        throw new Error(`Failed to send answer: ${sendAnswerError.message}`);
      }
      
      // Start connection timeout
      this.startConnectionTimeout();
      
      console.log('🎉 [WebRTC] answerCall: Call answered successfully for:', callId);
    } catch (error) {
      console.error('❌ [WebRTC] answerCall: Critical error answering call:', error);
      this.cleanup();
      if (this.onError) {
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
      console.log('📞 [WebRTC] endCall: Ending call...');
      
      // Debug current state before ending
      this.debugCallState();
      this.debugPeerConnectionState();
      
      if (this.isCallActive && this.callId) {
        console.log('📞 [WebRTC] endCall: Sending call end signal for:', this.callId);
        await this.signalingService.sendCallEnd(this.callId);
      } else {
        console.log('📞 [WebRTC] endCall: No active call to end');
      }
      
      console.log('📞 [WebRTC] endCall: Cleaning up resources...');
      this.cleanup();
      
      if (this.onCallEnded) {
        console.log('📞 [WebRTC] endCall: Calling onCallEnded callback');
        this.onCallEnded();
      }
      
      console.log('✅ [WebRTC] endCall: Call ended successfully');
    } catch (error) {
      console.error('❌ [WebRTC] endCall: Failed to end call:', error);
      this.cleanup();
    }
  }

  // Handle incoming call
  handleIncomingCall(callData) {
    console.log('📞 [WebRTC] handleIncomingCall: Incoming call received:', JSON.stringify(callData, null, 2));
    
    // Debug current state before processing
    this.debugCallState();
    
    // Make sure the offer is included in the call data
    if (callData && callData.offer) {
      callData.callId = callData.id || callData.callId;
      console.log('📞 [WebRTC] handleIncomingCall: Valid call data with offer, calling onCallReceived');
      if (this.onCallReceived) {
        this.onCallReceived(callData);
      }
    } else {
      console.error('❌ [WebRTC] handleIncomingCall: Incoming call missing offer data:', callData);
      if (this.onError) {
        this.onError(new Error('Invalid incoming call - missing offer data'));
      }
    }
  }

  // Handle offer received
  async handleOfferReceived(callId, offer) {
    try {
      console.log('📞 [WebRTC] handleOfferReceived: Offer received for call:', callId);
      console.log('📞 [WebRTC] handleOfferReceived: Offer data:', JSON.stringify(offer, null, 2));
      
      // Debug current state
      this.debugCallState();
      this.debugPeerConnectionState();
      
      // This is typically handled in answerCall method
      console.log('📞 [WebRTC] handleOfferReceived: Offer will be processed when call is answered');
    } catch (error) {
      console.error('❌ [WebRTC] handleOfferReceived: Failed to handle offer:', error);
    }
  }

  // Handle answer received
  async handleAnswerReceived(callId, answer) {
    try {
      console.log('📞 [WebRTC] handleAnswerReceived: Answer received for call:', callId);
      
      // Validate call state
      if (!this.peerConnection || this.callId !== callId) {
        console.warn('⚠️ [WebRTC] handleAnswerReceived: Invalid call state - callId:', callId, 'current callId:', this.callId);
        return;
      }
      
      // Validate peer connection state
      if (this.peerConnection.signalingState === 'closed') {
        console.warn('⚠️ [WebRTC] handleAnswerReceived: Peer connection is closed');
        return;
      }
      
      // Validate answer data
      if (!answer || (!answer.sdp && !answer.type)) {
        console.error('❌ [WebRTC] handleAnswerReceived: Invalid answer data:', answer);
        if (this.onError) {
          this.onError(new Error('Invalid answer data received'));
        }
        return;
      }
      
      console.log('📞 [WebRTC] handleAnswerReceived: Setting remote description...');
      console.log('📞 [WebRTC] handleAnswerReceived: Current signaling state:', this.peerConnection.signalingState);
      
      // Set remote description with proper error handling
      try {
        await this.peerConnection.setRemoteDescription(new RTCSessionDescription(answer));
        console.log('✅ [WebRTC] handleAnswerReceived: Remote description set successfully');
      } catch (setRemoteError) {
        console.error('❌ [WebRTC] handleAnswerReceived: Failed to set remote description:', setRemoteError);
        if (this.onError) {
          this.onError(new Error(`Failed to set remote description: ${setRemoteError.message}`));
        }
        return;
      }
      
      // Update remote description flag
      this.remoteDescriptionSet = true;
      console.log('📞 [WebRTC] handleAnswerReceived: Remote description set, processing queued ICE candidates...');
      
      // Process queued ICE candidates
      try {
        await this.processQueuedIceCandidates();
        console.log('✅ [WebRTC] handleAnswerReceived: Queued ICE candidates processed');
      } catch (candidateError) {
        console.error('❌ [WebRTC] handleAnswerReceived: Failed to process queued ICE candidates:', candidateError);
        // Don't throw error - continue with connection attempt
      }
      
      // Don't start timeout here - it's already set in makeCall()
      console.log('📞 [WebRTC] handleAnswerReceived: Answer processed successfully, timeout already set from makeCall');
      
    } catch (error) {
      console.error('❌ [WebRTC] handleAnswerReceived: Critical error handling answer:', error);
      if (this.onError) {
        this.onError(new Error(`Failed to handle answer: ${error.message}`));
      }
    }
  }

  // Handle ICE candidate received
  async handleIceCandidateReceived(callId, candidate) {
    try {
      console.log('🧊 [WebRTC] handleIceCandidateReceived: ICE candidate received for call:', callId);
      console.log('🧊 [WebRTC] handleIceCandidateReceived: Candidate data:', JSON.stringify(candidate, null, 2));
      console.log('🧊 [WebRTC] handleIceCandidateReceived: Remote description set:', this.remoteDescriptionSet);
      
      // Debug current state
      this.debugCallState();
      this.debugPeerConnectionState();
      
      if (!this.peerConnection || this.callId !== callId) {
        console.warn('⚠️ [WebRTC] handleIceCandidateReceived: ICE candidate received but no active peer connection for call:', callId);
        console.warn('⚠️ [WebRTC] handleIceCandidateReceived: Current callId:', this.callId, 'Has peerConnection:', !!this.peerConnection);
        return;
      }

      // If remote description is not set yet, queue the candidate
      if (!this.remoteDescriptionSet) {
        console.log('🧊 [WebRTC] handleIceCandidateReceived: Queueing ICE candidate (remote description not set yet)');
        this.iceCandidateQueue.push(candidate);
        console.log('🧊 [WebRTC] handleIceCandidateReceived: Queue length now:', this.iceCandidateQueue.length);
        return;
      }

      // Add the candidate immediately if remote description is set
      console.log('🧊 [WebRTC] handleIceCandidateReceived: Adding ICE candidate immediately');
      await this.addIceCandidate(candidate);
      
      // Debug state after adding candidate
      this.debugPeerConnectionState();
      
    } catch (error) {
      console.error('❌ [WebRTC] handleIceCandidateReceived: Failed to handle ICE candidate:', error);
      console.error('❌ [WebRTC] handleIceCandidateReceived: Candidate data:', candidate);
    }
  }

  // Add ICE candidate to peer connection
  async addIceCandidate(candidate) {
    try {
      if (!this.peerConnection) {
        console.warn('⚠️ [WebRTC] addIceCandidate: Cannot add ICE candidate - no peer connection');
        return;
      }

      // Check if peer connection is closed
      if (this.peerConnection.signalingState === 'closed') {
        console.warn('⚠️ [WebRTC] addIceCandidate: Cannot add ICE candidate - peer connection is closed');
        return;
      }

      if (!this.peerConnection.remoteDescription) {
        console.warn('⚠️ [WebRTC] addIceCandidate: Cannot add ICE candidate - no remote description');
        return;
      }

      // Check peer connection state
      const connectionState = this.peerConnection.connectionState;
      const iceConnectionState = this.peerConnection.iceConnectionState;
      
      console.log('🧊 [WebRTC] addIceCandidate: Adding ICE candidate. Connection state:', connectionState, 'ICE state:', iceConnectionState);
      
      // Validate candidate data
      if (!candidate || !candidate.candidate) {
        console.warn('⚠️ [WebRTC] addIceCandidate: Invalid candidate data:', candidate);
        return;
      }
      
      await this.peerConnection.addIceCandidate(new RTCIceCandidate(candidate));
      console.log('✅ [WebRTC] addIceCandidate: ICE candidate added successfully');
    } catch (error) {
      console.error('❌ [WebRTC] addIceCandidate: Failed to add ICE candidate:', error);
      console.error('❌ [WebRTC] addIceCandidate: Candidate data:', candidate);
      // Don't throw - this is common during connection setup
    }
  }

  // Process queued ICE candidates
  async processQueuedIceCandidates() {
    console.log('🧊 [WebRTC] processQueuedIceCandidates: Processing', this.iceCandidateQueue.length, 'queued ICE candidates');
    
    // Process candidates one by one to avoid overwhelming the connection
    const candidatesToProcess = [...this.iceCandidateQueue];
    this.iceCandidateQueue = [];
    
    for (const candidate of candidatesToProcess) {
      try {
        await this.addIceCandidate(candidate);
        // Small delay to prevent overwhelming the connection
        await new Promise(resolve => setTimeout(resolve, 10));
      } catch (error) {
        console.error('❌ [WebRTC] processQueuedIceCandidates: Failed to process candidate:', error);
        // Continue processing other candidates
      }
    }
    
    console.log('✅ [WebRTC] processQueuedIceCandidates: Finished processing queued candidates');
  }

  // Start connection timeout
  startConnectionTimeout() {
    // Clear any existing timeout first
    if (this.connectionTimeout) {
      console.log('⏰ [WebRTC] startConnectionTimeout: Clearing existing timeout');
      clearTimeout(this.connectionTimeout);
    }
    
    // Don't set timeout if already connected
    if (this.isConnected) {
      console.log('⏰ [WebRTC] startConnectionTimeout: Already connected, not setting timeout');
      return;
    }
    
    console.log('⏰ [WebRTC] startConnectionTimeout: Starting 60 second connection timeout');
    this.connectionTimeout = setTimeout(() => {
      console.error('❌ [WebRTC] startConnectionTimeout: Connection timeout - call failed to establish');
      
      // Double-check if we're actually connected before timing out
      if (this.isConnected) {
        console.log('⏰ [WebRTC] startConnectionTimeout: Actually connected, ignoring timeout');
        return;
      }
      
      // Check peer connection state before timing out
      if (this.peerConnection) {
        const iceState = this.peerConnection.iceConnectionState;
        const connectionState = this.peerConnection.connectionState;
        
        console.log('⏰ [WebRTC] startConnectionTimeout: Final state check - ICE:', iceState, 'Connection:', connectionState);
        
        // If connection is actually working, don't timeout
        if (iceState === 'connected' || iceState === 'completed' || connectionState === 'connected') {
          console.log('⏰ [WebRTC] startConnectionTimeout: Connection is actually established, clearing timeout');
          this.isConnected = true;
          this.clearConnectionTimeout();
          
          if (this.onCallStarted && this.callId) {
            console.log('⏰ [WebRTC] startConnectionTimeout: Calling onCallStarted from timeout check');
            this.onCallStarted(this.callId);
          }
          return;
        }
      }
      
      // Actually timeout
      if (this.onError) {
        this.onError(new Error('Connection timeout - call failed to establish within 60 seconds'));
      }
      this.endCall();
    }, 60000); // Increased to 60 seconds
  }

  // Clear connection timeout
  clearConnectionTimeout() {
    if (this.connectionTimeout) {
      clearTimeout(this.connectionTimeout);
      this.connectionTimeout = null;
      console.log('⏰ [WebRTC] clearConnectionTimeout: Connection timeout cleared');
    }
  }

  // Handle call ended
  handleCallEnded(callId) {
    console.log('📞 [WebRTC] handleCallEnded: Call end received for:', callId);
    console.log('📞 [WebRTC] handleCallEnded: Current callId:', this.callId);
    
    // Debug current state before cleanup
    this.debugCallState();
    this.debugPeerConnectionState();
    
    if (this.callId === callId) {
      console.log('📞 [WebRTC] handleCallEnded: Call IDs match, cleaning up...');
      this.cleanup();
      
      if (this.onCallEnded) {
        console.log('📞 [WebRTC] handleCallEnded: Calling onCallEnded callback');
        this.onCallEnded();
      }
    } else {
      console.warn('⚠️ [WebRTC] handleCallEnded: Call ID mismatch, ignoring call end');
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
      console.log('🧹 [WebRTC] cleanup: Starting cleanup...');
      
      // Prevent multiple cleanup calls
      if (!this.isCallActive && !this.peerConnection && !this.connectionTimeout) {
        console.log('🧹 [WebRTC] cleanup: Already cleaned up, skipping...');
        return;
      }
      
      // Clear connection timeout
      this.clearConnectionTimeout();
      
      // Stop local stream
      if (this.localStream) {
        console.log('🧹 [WebRTC] cleanup: Stopping local stream tracks...');
        this.localStream.getTracks().forEach(track => {
          track.stop();
          console.log('🧹 [WebRTC] cleanup: Track stopped:', track.kind);
        });
        this.localStream = null;
      }
      
      // Clean up peer connection
      if (this.peerConnection) {
        console.log('🧹 [WebRTC] cleanup: Cleaning up peer connection...');
        
        // Remove event listeners to prevent further callbacks
        this.peerConnection.onicecandidate = null;
        this.peerConnection.ontrack = null;
        this.peerConnection.oniceconnectionstatechange = null;
        this.peerConnection.onconnectionstatechange = null;
        
        // Close the connection
        this.peerConnection.close();
        this.peerConnection = null;
        console.log('🧹 [WebRTC] cleanup: Peer connection closed');
      }
      
      // Reset all state
      this.remoteStream = null;
      this.isCallActive = false;
      this.isInitiator = false;
      this.callId = null;
      this.isConnected = false;
      this.remoteDescriptionSet = false;
      this.iceCandidateQueue = [];
      
      console.log('✅ [WebRTC] cleanup: WebRTC resources cleaned up successfully');
    } catch (error) {
      console.error('❌ [WebRTC] cleanup: Error during cleanup:', error);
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
    console.log('📡 [WebRTC] handleSignalingMessage: Received message:', JSON.stringify(message, null, 2));
    
    // Validate message structure
    if (!message || !message.type || !message.callId) {
      console.error('❌ [WebRTC] handleSignalingMessage: Invalid message structure:', message);
      return;
    }
    
    // Log current call state
    console.log('📡 [WebRTC] handleSignalingMessage: Current call state:', {
      callId: this.callId,
      isCallActive: this.isCallActive,
      isInitiator: this.isInitiator,
      isConnected: this.isConnected,
      remoteDescriptionSet: this.remoteDescriptionSet,
      peerConnectionState: this.peerConnection ? this.peerConnection.connectionState : 'null',
      iceConnectionState: this.peerConnection ? this.peerConnection.iceConnectionState : 'null',
      signalingState: this.peerConnection ? this.peerConnection.signalingState : 'null'
    });
    
    // Check if message is for current call
    if (this.callId && message.callId !== this.callId) {
      console.warn('⚠️ [WebRTC] handleSignalingMessage: Message for different call - ignoring. Message callId:', message.callId, 'Current callId:', this.callId);
      return;
    }
    
    switch (message.type) {
      case 'offer':
        console.log('📡 [WebRTC] handleSignalingMessage: Processing offer...');
        this.handleOfferReceived(message.callId, message.payload);
        break;
      case 'answer':
        console.log('📡 [WebRTC] handleSignalingMessage: Processing answer...');
        this.handleAnswerReceived(message.callId, message.payload);
        break;
      case 'iceCandidate':
        console.log('📡 [WebRTC] handleSignalingMessage: Processing ICE candidate...');
        this.handleIceCandidateReceived(message.callId, message.payload);
        break;
      case 'callEnd':
        console.log('📡 [WebRTC] handleSignalingMessage: Processing call end...');
        this.handleCallEnded(message.callId);
        break;
      case 'callRejected':
        console.log('📡 [WebRTC] handleSignalingMessage: Processing call rejection...');
        this.handleCallRejected(message.callId);
        break;
      default:
        console.warn('⚠️ [WebRTC] handleSignalingMessage: Unknown message type:', message.type);
    }
  }

  // Handle call rejected
  handleCallRejected(callId) {
    console.log('📞 [WebRTC] handleCallRejected: Call rejected for:', callId);
    if (this.callId === callId) {
      this.cleanup();
      if (this.onCallEnded) {
        this.onCallEnded();
      }
      if (this.onError) {
        this.onError(new Error('Call was rejected'));
      }
    }
  }

  // Debug peer connection state
  debugPeerConnectionState() {
    if (!this.peerConnection) {
      console.log('🔍 [WebRTC] debugPeerConnectionState: No peer connection');
      return;
    }
    
    console.log('🔍 [WebRTC] debugPeerConnectionState: Peer connection state:', {
      connectionState: this.peerConnection.connectionState,
      iceConnectionState: this.peerConnection.iceConnectionState,
      iceGatheringState: this.peerConnection.iceGatheringState,
      signalingState: this.peerConnection.signalingState,
      localDescription: this.peerConnection.localDescription ? 'present' : 'null',
      remoteDescription: this.peerConnection.remoteDescription ? 'present' : 'null'
    });
  }

  // Debug call state
  debugCallState() {
    console.log('🔍 [WebRTC] debugCallState: Call state:', {
      callId: this.callId,
      isCallActive: this.isCallActive,
      isInitiator: this.isInitiator,
      isConnected: this.isConnected,
      remoteDescriptionSet: this.remoteDescriptionSet,
      iceCandidateQueueLength: this.iceCandidateQueue.length,
      hasLocalStream: !!this.localStream,
      hasRemoteStream: !!this.remoteStream,
      hasConnectionTimeout: !!this.connectionTimeout
    });
  }
}

export default WebRTCService; 