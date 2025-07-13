import { Platform, Alert } from 'react-native';
import {
  requestTrackingPermission,
  getTrackingStatus,
  TrackingStatus,
} from 'react-native-tracking-transparency';

class AppTrackingService {
  constructor() {
    this.permissionStatus = null;
  }

  // Check if tracking is available on this platform
  isTrackingAvailable() {
    // ATT is only required on iOS 14.5+
    return Platform.OS === 'ios' && Platform.Version >= 14.5;
  }

  // Get current tracking permission status
  async getPermissionStatus() {
    try {
      if (!this.isTrackingAvailable()) {
        return 'not-required';
      }

      const status = await getTrackingStatus();
      this.permissionStatus = status;
      
      console.log('📱 [ATT] Current tracking status:', status);
      return status;
    } catch (error) {
      console.error('❌ [ATT] Failed to get tracking status:', error);
      return 'unknown';
    }
  }

  // Request tracking permission with user-friendly explanation
  async requestTrackingPermission(options = {}) {
    try {
      if (!this.isTrackingAvailable()) {
        console.log('📱 [ATT] Tracking permission not required on this platform');
        return 'granted'; // Always granted on Android or iOS < 14.5
      }

      const { 
        showExplanation = true, 
        explanationTitle = 'Improve Your Experience',
        explanationMessage = 'We use device identifiers to personalize content and improve app performance. Your privacy is important to us.'
      } = options;

      // Show explanation dialog first (optional)
      if (showExplanation) {
        await this.showTrackingExplanation(explanationTitle, explanationMessage);
      }

      console.log('📱 [ATT] Requesting tracking permission...');
      const status = await requestTrackingPermission();
      
      this.permissionStatus = status;
      
      switch (status) {
        case TrackingStatus.AUTHORIZED:
          console.log('✅ [ATT] Tracking permission granted');
          break;
        case TrackingStatus.DENIED:
          console.log('❌ [ATT] Tracking permission denied');
          break;
        case TrackingStatus.RESTRICTED:
          console.log('⚠️ [ATT] Tracking permission restricted');
          break;
        case TrackingStatus.NOT_DETERMINED:
          console.log('❓ [ATT] Tracking permission not determined');
          break;
        default:
          console.log('📱 [ATT] Unknown tracking status:', status);
      }

      return status;
    } catch (error) {
      console.error('❌ [ATT] Failed to request tracking permission:', error);
      return 'error';
    }
  }

  // Show explanation dialog before requesting permission
  showTrackingExplanation(title, message) {
    return new Promise((resolve) => {
      Alert.alert(
        title,
        message,
        [
          {
            text: 'Not Now',
            style: 'cancel',
            onPress: () => resolve(),
          },
          {
            text: 'Continue',
            onPress: () => resolve(),
          },
        ]
      );
    });
  }

  // Check if we can track (permission granted)
  canTrack() {
    if (!this.isTrackingAvailable()) {
      return true; // No restrictions on platforms that don't require ATT
    }
    
    return this.permissionStatus === TrackingStatus.AUTHORIZED;
  }

  // Initialize tracking if permitted
  async initializeTracking() {
    const status = await this.getPermissionStatus();
    
    if (this.canTrack()) {
      console.log('✅ [ATT] Tracking enabled - initializing analytics...');
      // TODO: Initialize your analytics/advertising SDKs here
      this.setupAnalytics();
    } else {
      console.log('❌ [ATT] Tracking disabled - using privacy-focused alternatives');
      this.setupPrivacyFriendlyAnalytics();
    }
  }

  // Setup analytics when tracking is allowed
  setupAnalytics() {
    // TODO: Initialize Firebase Analytics with advertising features
    // TODO: Initialize Facebook Analytics
    // TODO: Initialize other advertising SDKs
    console.log('📊 [ATT] Setting up full analytics with advertising');
  }

  // Setup privacy-friendly analytics when tracking is denied
  setupPrivacyFriendlyAnalytics() {
    // TODO: Initialize Firebase Analytics without advertising features
    // TODO: Use first-party analytics only
    console.log('🔒 [ATT] Setting up privacy-friendly analytics only');
  }

  // Request permission for specific use cases
  async requestPermissionForFeature(featureName) {
    const status = await this.requestTrackingPermission({
      showExplanation: true,
      explanationTitle: `${featureName} Feature`,
      explanationMessage: `To enable ${featureName}, we need permission to access device identifiers. This helps us provide personalized experiences while respecting your privacy.`
    });

    return this.canTrack();
  }
}

// Export singleton instance
export default new AppTrackingService(); 