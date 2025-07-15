import { getFirestore, collection, doc, setDoc, addDoc, updateDoc, deleteDoc, query, where, onSnapshot, getDocs, getDoc, orderBy, limit, serverTimestamp } from '@react-native-firebase/firestore';
import { getApp } from '@react-native-firebase/app';

class FirebaseSignalingService {
  constructor() {
    this.userId = null;
    this.listeners = [];
    this.db = null;
    
    // Event callbacks for legacy compatibility
    this.onOfferReceived = null;
    this.onAnswerReceived = null;
    this.onIceCandidateReceived = null;
    this.onCallEnded = null;
    
    // Callback storage for the new methods
    this.incomingCallCallback = null;
    this.signalingMessageCallback = null;
    this.callRejectedCallback = null;
    
    // Listener unsubscribe functions
    this.callsListener = null;
    this.signalingListener = null;
  }

  // Initialize the signaling service
  async initialize(userId) {
    console.log('🔥 [Firebase] initialize: Starting with userId:', userId);
    try {
      this.userId = userId;
      console.log('🔥 [Firebase] initialize: UserId set:', this.userId);
      
      // Initialize Firestore with the new modular API
      console.log('🔥 [Firebase] initialize: Getting Firebase app...');
      const app = getApp();
      console.log('✅ [Firebase] initialize: Firebase app obtained:', app.name);
      
      console.log('🔥 [Firebase] initialize: Getting Firestore instance...');
      this.db = getFirestore(app);
      console.log('✅ [Firebase] initialize: Firestore instance obtained');
      
      // Create or update user status in Firestore
      console.log('🔥 [Firebase] initialize: Updating user status to online...');
      try {
        await this.updateUserStatus('online');
        console.log('✅ [Firebase] initialize: User status updated');
      } catch (statusError) {
        console.warn('⚠️ [Firebase] initialize: Could not update user status, continuing in offline mode...');
        console.warn('⚠️ [Firebase] initialize: Status error:', statusError.message);
      }
      
      // Setup listeners for incoming calls and signaling
      console.log('🔥 [Firebase] initialize: Setting up incoming call listener...');
      this.setupIncomingCallListener();
      console.log('✅ [Firebase] initialize: Incoming call listener set up');
      
      console.log('🔥 [Firebase] initialize: Setting up signaling listeners...');
      this.setupSignalingListeners();
      console.log('✅ [Firebase] initialize: Signaling listeners set up');
      
      console.log('🎉 [Firebase] Firebase Signaling Service initialized for user:', userId);
    } catch (error) {
      console.error('❌ [Firebase] Failed to initialize Firebase Signaling Service:', error);
      console.error('❌ [Firebase] Error stack:', error.stack);
      
      // Don't throw error to allow app to continue in offline mode
      console.warn('⚠️ [Firebase] Continuing in offline mode - some features may not work');
    }
  }

  // Update user status
  async updateUserStatus(status) {
    console.log('🔥 [Firebase] updateUserStatus: Starting with status:', status);
    try {
      console.log('🔥 [Firebase] updateUserStatus: Creating user document reference...');
      const userRef = doc(this.db, 'users', this.userId);
      console.log('🔥 [Firebase] updateUserStatus: User ref created for userId:', this.userId);
      
      console.log('🔥 [Firebase] updateUserStatus: Setting document in Firestore...');
      
      // Add timeout to prevent hanging
      const timeoutPromise = new Promise((_, reject) => {
        setTimeout(() => reject(new Error('Firestore operation timed out after 10 seconds')), 10000);
      });
      
      const setDocPromise = setDoc(userRef, {
        status: status,
        lastSeen: serverTimestamp(),
        userId: this.userId,
      }, { merge: true });
      
      await Promise.race([setDocPromise, timeoutPromise]);
      console.log('✅ [Firebase] updateUserStatus: User status updated successfully');
    } catch (error) {
      console.error('❌ [Firebase] updateUserStatus: Failed to update user status:', error);
      console.error('❌ [Firebase] updateUserStatus: Error details:', error);
      
      // Check if it's a permissions error
      if (error.code === 'permission-denied') {
        console.error('❌ [Firebase] PERMISSION DENIED: Check your Firestore security rules!');
        console.error('❌ [Firebase] You need to update Firestore rules to allow writes.');
      } else if (error.code === 'unavailable') {
        console.error('❌ [Firebase] FIRESTORE UNAVAILABLE: Check if Firestore is enabled in your Firebase project.');
      } else if (error.message?.includes('timeout')) {
        console.error('❌ [Firebase] TIMEOUT: Firestore operation took too long. Check network connection and Firebase config.');
      }
      
      throw error; // Re-throw to handle in calling code
    }
  }

  // Event handlers that can be set by WebRTC service
  onIncomingCall(callback) {
    console.log('📞 [Firebase] onIncomingCall: Setting callback');
    this.incomingCallCallback = callback;
  }

  onSignalingMessage(callback) {
    console.log('📡 [Firebase] onSignalingMessage: Setting callback');
    this.signalingMessageCallback = callback;
  }

  onCallRejected(callback) {
    console.log('📞 [Firebase] onCallRejected: Setting callback');
    this.callRejectedCallback = callback;
  }

  // Setup incoming call listener
  setupIncomingCallListener() {
    console.log('📞 [Firebase] setupIncomingCallListener: Starting...');
    if (!this.db) {
      console.warn('⚠️ [Firebase] setupIncomingCallListener: Database not available');
      return;
    }
    
    try {
      const callsRef = collection(this.db, 'calls');
      const q = query(
        callsRef,
        where('calleeId', '==', this.userId),
        where('status', '==', 'pending')
      );
      
      this.callsListener = onSnapshot(q, (snapshot) => {
        console.log('📞 [Firebase] setupIncomingCallListener: Snapshot received');
        snapshot.docChanges().forEach((change) => {
          if (change.type === 'added') {
            const callData = { id: change.doc.id, ...change.doc.data() };
            console.log('📞 [Firebase] setupIncomingCallListener: New incoming call:', callData);
            
            if (this.incomingCallCallback) {
              this.incomingCallCallback(callData);
            }
          }
        });
      });
      
      console.log('✅ [Firebase] setupIncomingCallListener: Listener set up');
    } catch (error) {
      console.error('❌ [Firebase] setupIncomingCallListener: Failed to set up listener:', error);
    }
  }

  // Setup signaling listeners
  setupSignalingListeners() {
    console.log('📡 [Firebase] setupSignalingListeners: Starting...');
    if (!this.db) {
      console.warn('⚠️ [Firebase] setupSignalingListeners: Database not available');
      return;
    }
    
    try {
      const signalingRef = collection(this.db, 'signaling');
      const q = query(
        signalingRef,
        where('targetUserId', '==', this.userId)
      );
      
      this.signalingListener = onSnapshot(q, (snapshot) => {
        console.log('📡 [Firebase] setupSignalingListeners: Snapshot received');
        snapshot.docChanges().forEach((change) => {
          if (change.type === 'added') {
            const message = { id: change.doc.id, ...change.doc.data() };
            console.log('📡 [Firebase] setupSignalingListeners: New signaling message:', message);
            
            if (this.signalingMessageCallback) {
              this.signalingMessageCallback(message);
            }
            
            // Delete the message after processing
            deleteDoc(change.doc.ref).catch(console.error);
          }
        });
      });
      
      console.log('✅ [Firebase] setupSignalingListeners: Listener set up');
    } catch (error) {
      console.error('❌ [Firebase] setupSignalingListeners: Failed to set up listener:', error);
    }
  }

  // Handle signaling messages
  handleSignalingMessage(data) {
    try {
      const { type, callId, payload } = data;
      
      switch (type) {
        case 'answer':
          if (this.onAnswerReceived) {
            this.onAnswerReceived(callId, payload);
          }
          break;
        case 'iceCandidate':
          if (this.onIceCandidateReceived) {
            this.onIceCandidateReceived(callId, payload);
          }
          break;
        case 'callEnd':
          if (this.onCallEnded) {
            this.onCallEnded(callId);
          }
          break;
        case 'callRejected':
          if (this.callRejectedCallback) {
            this.callRejectedCallback(callId);
          }
          break;
        default:
          console.log('Unknown signaling message type:', type);
      }
    } catch (error) {
      console.error('Failed to handle signaling message:', error);
    }
  }

  // Send call invitation
  async sendCallInvitation(callId, targetUserId, offer) {
    try {
      const callData = {
        callerId: this.userId,
        calleeId: targetUserId,
        callerName: this.userId, // You can replace this with actual user name
        offer: offer,
        status: 'pending',
        timestamp: serverTimestamp(),
      };
      
      const callRef = doc(this.db, 'calls', callId);
      await setDoc(callRef, callData);
      
      console.log('Call invitation sent:', callId);
    } catch (error) {
      console.error('Failed to send call invitation:', error);
      throw error;
    }
  }

  // Send answer
  async sendAnswer(callId, answer) {
    console.log('🎯 [Firebase] sendAnswer: ===== STARTING SEND ANSWER =====');
    console.log('🎯 [Firebase] sendAnswer: callId:', callId);
    console.log('🎯 [Firebase] sendAnswer: answer type:', answer?.type);
    console.log('🎯 [Firebase] sendAnswer: this.userId:', this.userId);
    console.log('🎯 [Firebase] sendAnswer: this.db available:', !!this.db);
    
    try {
      // Update call status
      console.log('🎯 [Firebase] sendAnswer: Updating call status to answered...');
      try {
        const callRef = doc(this.db, 'calls', callId);
        console.log('🎯 [Firebase] sendAnswer: Call ref created');
        
        const updateData = {
          status: 'answered',
          answeredAt: serverTimestamp(),
        };
        console.log('🎯 [Firebase] sendAnswer: Update data prepared:', updateData);
        
        await updateDoc(callRef, updateData);
        console.log('✅ [Firebase] sendAnswer: Call status updated successfully');
      } catch (updateError) {
        console.error('❌ [Firebase] sendAnswer: Failed to update call status:', updateError);
        throw updateError;
      }
      
      // Send answer via signaling
      console.log('🎯 [Firebase] sendAnswer: Sending answer via signaling...');
      try {
        await this.sendSignalingMessage(callId, 'answer', answer);
        console.log('✅ [Firebase] sendAnswer: Answer sent via signaling successfully');
      } catch (signalingError) {
        console.error('❌ [Firebase] sendAnswer: Failed to send answer via signaling:', signalingError);
        throw signalingError;
      }
      
      console.log('🎉 [Firebase] sendAnswer: ===== SEND ANSWER COMPLETED SUCCESSFULLY =====');
      console.log('✅ [Firebase] sendAnswer: Answer sent for call:', callId);
    } catch (error) {
      console.error('💥 [Firebase] sendAnswer: ===== CRITICAL ERROR IN SEND ANSWER =====');
      console.error('💥 [Firebase] sendAnswer: Error message:', error.message);
      console.error('💥 [Firebase] sendAnswer: Error stack:', error.stack);
      console.error('💥 [Firebase] sendAnswer: Error code:', error.code);
      throw error;
    }
  }

  // Send ICE candidate
  async sendIceCandidate(callId, candidate) {
    try {
      await this.sendSignalingMessage(callId, 'iceCandidate', candidate);
      console.log('ICE candidate sent for call:', callId);
    } catch (error) {
      console.error('Failed to send ICE candidate:', error);
    }
  }

  // Send call rejection
  async sendCallRejection(callId) {
    try {
      // Update call status
      const callRef = doc(this.db, 'calls', callId);
      await updateDoc(callRef, {
        status: 'rejected',
        rejectedAt: serverTimestamp(),
      });
      
      // Send rejection via signaling
      await this.sendSignalingMessage(callId, 'callRejected', {});
      
      console.log('Call rejection sent for:', callId);
    } catch (error) {
      console.error('Failed to send call rejection:', error);
      throw error;
    }
  }

  // Send call end
  async sendCallEnd(callId) {
    try {
      // Update call status
      const callRef = doc(this.db, 'calls', callId);
      await updateDoc(callRef, {
        status: 'ended',
        endedAt: serverTimestamp(),
      });
      
      // Send end call via signaling
      await this.sendSignalingMessage(callId, 'callEnd', {});
      
      console.log('Call end sent for:', callId);
    } catch (error) {
      console.error('Failed to send call end:', error);
      throw error;
    }
  }

  // Send signaling message
  async sendSignalingMessage(callId, type, payload) {
    console.log('🎯 [Firebase] sendSignalingMessage: ===== STARTING SEND SIGNALING MESSAGE =====');
    console.log('🎯 [Firebase] sendSignalingMessage: callId:', callId);
    console.log('🎯 [Firebase] sendSignalingMessage: type:', type);
    console.log('🎯 [Firebase] sendSignalingMessage: payload type:', typeof payload);
    console.log('🎯 [Firebase] sendSignalingMessage: this.userId:', this.userId);
    console.log('🎯 [Firebase] sendSignalingMessage: this.db available:', !!this.db);
    
    try {
      // First, find the original call to get the caller ID
      console.log('🎯 [Firebase] sendSignalingMessage: Finding original call to get target user...');
      let targetUserId;
      try {
        const callRef = doc(this.db, 'calls', callId);
        const callSnap = await getDoc(callRef);
        
        if (callSnap.exists()) {
          const callData = callSnap.data();
          console.log('✅ [Firebase] sendSignalingMessage: Call data found:', {
            callerId: callData.callerId,
            calleeId: callData.calleeId,
            status: callData.status
          });
          
          // Target is the caller if we're the callee sending answer
          targetUserId = callData.callerId;
          console.log('✅ [Firebase] sendSignalingMessage: Target user ID:', targetUserId);
        } else {
          console.error('❌ [Firebase] sendSignalingMessage: Call document not found');
          throw new Error('Call not found');
        }
      } catch (callFindError) {
        console.error('❌ [Firebase] sendSignalingMessage: Failed to find call:', callFindError);
        throw callFindError;
      }
      
      console.log('🎯 [Firebase] sendSignalingMessage: Creating signaling message...');
      const message = {
        callId,
        type,
        payload,
        fromUserId: this.userId,
        targetUserId,
        timestamp: serverTimestamp(),
      };
      console.log('✅ [Firebase] sendSignalingMessage: Message prepared');
      
      console.log('🎯 [Firebase] sendSignalingMessage: Adding to signaling collection...');
      try {
        const signalingRef = collection(this.db, 'signaling');
        await addDoc(signalingRef, message);
        console.log('✅ [Firebase] sendSignalingMessage: Message added to collection successfully');
      } catch (addDocError) {
        console.error('❌ [Firebase] sendSignalingMessage: Failed to add message to collection:', addDocError);
        throw addDocError;
      }
      
      console.log('🎉 [Firebase] sendSignalingMessage: ===== SEND SIGNALING MESSAGE COMPLETED SUCCESSFULLY =====');
      console.log('✅ [Firebase] sendSignalingMessage: Signaling message sent:', type);
    } catch (error) {
      console.error('💥 [Firebase] sendSignalingMessage: ===== CRITICAL ERROR IN SEND SIGNALING MESSAGE =====');
      console.error('💥 [Firebase] sendSignalingMessage: Error message:', error.message);
      console.error('💥 [Firebase] sendSignalingMessage: Error stack:', error.stack);
      console.error('💥 [Firebase] sendSignalingMessage: Error code:', error.code);
      throw error;
    }
  }

  // Get available users
  async getAvailableUsers() {
    console.log('👥 [Firebase] getAvailableUsers: Starting...');
    try {
      if (!this.db) {
        console.warn('⚠️ [Firebase] getAvailableUsers: Firestore not available, returning mock data');
        return this.getMockUsers();
      }
      
      console.log('👥 [Firebase] getAvailableUsers: Creating users collection reference...');
      const usersRef = collection(this.db, 'users');
      console.log('👥 [Firebase] getAvailableUsers: Getting all users (no complex query)...');
      
      // Use simple collection read without any where clauses to avoid index issues
      console.log('👥 [Firebase] getAvailableUsers: Executing simple query...');
      
      // Add timeout to prevent hanging
      const timeoutPromise = new Promise((_, reject) => {
        setTimeout(() => reject(new Error('Query timed out after 5 seconds')), 5000);
      });
      
      const queryPromise = getDocs(usersRef);
      const snapshot = await Promise.race([queryPromise, timeoutPromise]);
      
      console.log('👥 [Firebase] getAvailableUsers: Query executed, processing results...');
      console.log('👥 [Firebase] getAvailableUsers: Found', snapshot.size, 'documents');
      
      const users = [];
      snapshot.forEach(doc => {
        const userData = {
          id: doc.id,
          ...doc.data(),
        };
        
        // Filter on client side for online users excluding current user
        if (userData.userId !== this.userId && userData.status === 'online') {
          console.log('👥 [Firebase] getAvailableUsers: Processing user:', userData);
          users.push(userData);
        }
      });
      
      console.log('✅ [Firebase] getAvailableUsers: Returning', users.length, 'users:', users);
      return users;
    } catch (error) {
      console.error('❌ [Firebase] getAvailableUsers: Failed to get available users:', error);
      console.error('❌ [Firebase] getAvailableUsers: Error details:', error);
      console.warn('⚠️ [Firebase] getAvailableUsers: Returning mock data due to error');
      return this.getMockUsers();
    }
  }

  // Get mock users for testing when Firebase is not available
  getMockUsers() {
    console.log('🎭 [Firebase] getMockUsers: Returning mock users for testing...');
    const mockUsers = [
      {
        id: 'mock_user_1',
        userId: 'test_user_1',
        displayName: 'Test User 1',
        status: 'online',
        lastSeen: new Date(),
      },
      {
        id: 'mock_user_2', 
        userId: 'test_user_2',
        displayName: 'Test User 2',
        status: 'online',
        lastSeen: new Date(),
      }
    ];
    console.log('🎭 [Firebase] getMockUsers: Mock users:', mockUsers);
    return mockUsers;
  }

  // Get call history
  async getCallHistory() {
    try {
      const callsRef = collection(this.db, 'calls');
      
      // Get outgoing calls
      const outgoingQuery = query(
        callsRef,
        where('callerId', '==', this.userId),
        orderBy('timestamp', 'desc'),
        limit(50)
      );
      const outgoingSnapshot = await getDocs(outgoingQuery);
      
      // Get incoming calls
      const incomingQuery = query(
        callsRef,
        where('calleeId', '==', this.userId),
        orderBy('timestamp', 'desc'),
        limit(50)
      );
      const incomingSnapshot = await getDocs(incomingQuery);
      
      const calls = [];
      
      outgoingSnapshot.forEach(doc => {
        calls.push({
          id: doc.id,
          type: 'outgoing',
          ...doc.data(),
        });
      });
      
      incomingSnapshot.forEach(doc => {
        calls.push({
          id: doc.id,
          type: 'incoming',
          ...doc.data(),
        });
      });
      
      // Sort by timestamp
      calls.sort((a, b) => {
        const timeA = a.timestamp?.toDate() || new Date(0);
        const timeB = b.timestamp?.toDate() || new Date(0);
        return timeB.getTime() - timeA.getTime();
      });
      
      return calls.slice(0, 50);
    } catch (error) {
      console.error('Failed to get call history:', error);
      return [];
    }
  }

  // Cleanup old calls (call this periodically)
  async cleanupOldCalls() {
    try {
      const cutoffTime = new Date();
      cutoffTime.setHours(cutoffTime.getHours() - 24); // 24 hours ago
      
      const callsRef = collection(this.db, 'calls');
      const q = query(callsRef, where('timestamp', '<', cutoffTime));
      const snapshot = await getDocs(q);
      
      const deletePromises = [];
      snapshot.forEach(docSnap => {
        const docRef = doc(this.db, 'calls', docSnap.id);
        deletePromises.push(deleteDoc(docRef));
      });
      
      await Promise.all(deletePromises);
      console.log('Old calls cleaned up');
    } catch (error) {
      console.error('Failed to cleanup old calls:', error);
    }
  }

  // Cleanup when service is destroyed
  destroy() {
    console.log('🧹 [Firebase] destroy: Cleaning up Firebase Signaling Service...');
    
    // Clean up listeners
    if (this.callsListener) {
      this.callsListener();
      this.callsListener = null;
    }
    
    if (this.signalingListener) {
      this.signalingListener();
      this.signalingListener = null;
    }
    
    // Clean up legacy listeners array
    this.listeners.forEach(unsubscribe => {
      if (typeof unsubscribe === 'function') {
        unsubscribe();
      }
    });
    this.listeners = [];
    
    // Update user status to offline
    if (this.userId) {
      this.updateUserStatus('offline').catch(error => {
        console.error('❌ [Firebase] destroy: Failed to update user status to offline:', error);
      });
    }
    
    // Clear callbacks
    this.incomingCallCallback = null;
    this.signalingMessageCallback = null;
    this.callRejectedCallback = null;
    this.onOfferReceived = null;
    this.onAnswerReceived = null;
    this.onIceCandidateReceived = null;
    this.onCallEnded = null;
    
    console.log('✅ [Firebase] destroy: Firebase Signaling Service cleaned up');
  }
}

export default FirebaseSignalingService; 