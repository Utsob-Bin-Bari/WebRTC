import { Platform, Alert, Linking, PermissionsAndroid } from 'react-native';

class PermissionService {
  constructor() {
    this.permissions = {
      microphone: Platform.select({
        ios: null, // iOS handles permissions through Info.plist and getUserMedia
        android: PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
      }),
      camera: Platform.select({
        ios: null, // iOS handles permissions through Info.plist and getUserMedia
        android: PermissionsAndroid.PERMISSIONS.CAMERA,
      }),
    };
  }

  // Check if microphone permission is granted
  async checkMicrophonePermission() {
    try {
      if (Platform.OS === 'ios') {
        // iOS permissions are handled through Info.plist and getUserMedia
        return true;
      }
      
      const result = await PermissionsAndroid.check(this.permissions.microphone);
      return result === PermissionsAndroid.RESULTS.GRANTED;
    } catch (error) {
      console.error('Failed to check microphone permission:', error);
      return false;
    }
  }

  // Check if camera permission is granted
  async checkCameraPermission() {
    try {
      if (Platform.OS === 'ios') {
        // iOS permissions are handled through Info.plist and getUserMedia
        return true;
      }
      
      const result = await PermissionsAndroid.check(this.permissions.camera);
      return result === PermissionsAndroid.RESULTS.GRANTED;
    } catch (error) {
      console.error('Failed to check camera permission:', error);
      return false;
    }
  }

  // Request microphone permission
  async requestMicrophonePermission() {
    try {
      if (Platform.OS === 'ios') {
        // iOS permissions are handled through Info.plist and getUserMedia
        return true;
      }
      
      const result = await PermissionsAndroid.request(this.permissions.microphone, {
        title: 'Microphone Permission',
        message: 'This app needs microphone access to make calls.',
        buttonNeutral: 'Ask Me Later',
        buttonNegative: 'Cancel',
        buttonPositive: 'OK',
      });
      
      return result === PermissionsAndroid.RESULTS.GRANTED;
    } catch (error) {
      console.error('Failed to request microphone permission:', error);
      return false;
    }
  }

  // Request camera permission
  async requestCameraPermission() {
    try {
      if (Platform.OS === 'ios') {
        // iOS permissions are handled through Info.plist and getUserMedia
        return true;
      }
      
      const result = await PermissionsAndroid.request(this.permissions.camera, {
        title: 'Camera Permission',
        message: 'This app needs camera access for video calls. Camera permission is required by WebRTC even for audio-only calls.',
        buttonNeutral: 'Ask Me Later',
        buttonNegative: 'Cancel',
        buttonPositive: 'OK',
      });
      
      return result === PermissionsAndroid.RESULTS.GRANTED;
    } catch (error) {
      console.error('Failed to request camera permission:', error);
      return false;
    }
  }

  // Check if all required permissions are granted
  async checkAllPermissions() {
    console.log('🎯 [Permission] checkAllPermissions: ===== STARTING CHECK ALL PERMISSIONS =====');
    try {
      if (Platform.OS === 'ios') {
        console.log('✅ [Permission] checkAllPermissions: iOS detected, returning true (handled by Info.plist)');
        return true;
      }
      
      console.log('🎯 [Permission] checkAllPermissions: Android detected, checking individual permissions...');
      
      let microphonePermission, cameraPermission;
      
      try {
        console.log('🎯 [Permission] checkAllPermissions: Checking microphone permission...');
        microphonePermission = await this.checkMicrophonePermission();
        console.log('✅ [Permission] checkAllPermissions: Microphone permission result:', microphonePermission);
      } catch (micError) {
        console.error('❌ [Permission] checkAllPermissions: Microphone permission check failed:', micError);
        return false;
      }
      
      try {
        console.log('🎯 [Permission] checkAllPermissions: Checking camera permission...');
        cameraPermission = await this.checkCameraPermission();
        console.log('✅ [Permission] checkAllPermissions: Camera permission result:', cameraPermission);
      } catch (camError) {
        console.error('❌ [Permission] checkAllPermissions: Camera permission check failed:', camError);
        return false;
      }
      
      const allGranted = microphonePermission && cameraPermission;
      console.log('🎯 [Permission] checkAllPermissions: Final result - All permissions granted:', allGranted);
      console.log('🎉 [Permission] checkAllPermissions: ===== CHECK ALL PERMISSIONS COMPLETED =====');
      
      return allGranted;
    } catch (error) {
      console.error('💥 [Permission] checkAllPermissions: ===== CRITICAL ERROR IN CHECK ALL PERMISSIONS =====');
      console.error('💥 [Permission] checkAllPermissions: Error message:', error.message);
      console.error('💥 [Permission] checkAllPermissions: Error stack:', error.stack);
      return false;
    }
  }

  // Request all required permissions
  async requestAllPermissions() {
    try {
      if (Platform.OS === 'ios') {
        // iOS permissions are handled through Info.plist and getUserMedia
        return true;
      }
      
      const permissions = [
        this.permissions.microphone,
        this.permissions.camera,
      ];
      
      const results = await PermissionsAndroid.requestMultiple(permissions);
      
      return (
        results[this.permissions.microphone] === PermissionsAndroid.RESULTS.GRANTED &&
        results[this.permissions.camera] === PermissionsAndroid.RESULTS.GRANTED
      );
    } catch (error) {
      console.error('Failed to request all permissions:', error);
      return false;
    }
  }

  // Request permissions with user-friendly dialog
  async requestPermissionsWithDialog() {
    try {
      const hasAllPermissions = await this.checkAllPermissions();
      
      if (hasAllPermissions) {
        return true;
      }

      if (Platform.OS === 'ios') {
        // iOS permissions are handled through Info.plist and getUserMedia
        // Show a dialog to inform users about permissions
        return new Promise((resolve) => {
          Alert.alert(
            'Permissions Required',
            'This app needs microphone and camera access to make calls. You will be prompted to grant these permissions when making a call.',
            [
              {
                text: 'OK',
                onPress: () => resolve(true),
              },
            ],
            { cancelable: false }
          );
        });
      }

      return new Promise((resolve) => {
        Alert.alert(
          'Permissions Required',
          'This app needs microphone and camera access to make calls. Camera permission is required by WebRTC even for audio-only calls.',
          [
            {
              text: 'Cancel',
              style: 'cancel',
              onPress: () => resolve(false),
            },
            {
              text: 'Grant Permissions',
              onPress: async () => {
                const granted = await this.requestAllPermissions();
                if (!granted) {
                  this.showPermissionDeniedDialog();
                }
                resolve(granted);
              },
            },
          ],
          { cancelable: false }
        );
      });
    } catch (error) {
      console.error('Failed to request permissions with dialog:', error);
      return false;
    }
  }

  // Show permission denied dialog
  showPermissionDeniedDialog() {
    Alert.alert(
      'Permissions Denied',
      'Microphone and camera permissions are required for calls. Please enable them in your device settings.',
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Open Settings',
          onPress: () => {
            Linking.openSettings();
          },
        },
      ]
    );
  }

  // Get permission status for both permissions
  async getPermissionStatus() {
    try {
      if (Platform.OS === 'ios') {
        // iOS permissions are handled through Info.plist and getUserMedia
        return {
          microphone: 'granted',
          camera: 'granted',
        };
      }
      
      const [microphoneStatus, cameraStatus] = await Promise.all([
        PermissionsAndroid.check(this.permissions.microphone),
        PermissionsAndroid.check(this.permissions.camera),
      ]);
      
      return {
        microphone: microphoneStatus ? 'granted' : 'denied',
        camera: cameraStatus ? 'granted' : 'denied',
      };
    } catch (error) {
      console.error('Failed to get permission status:', error);
      return {
        microphone: 'unavailable',
        camera: 'unavailable',
      };
    }
  }

  // Check if permissions are permanently denied
  async arePermissionsPermanentlyDenied() {
    try {
      if (Platform.OS === 'ios') {
        // iOS doesn't have permanently denied state - user can always change in settings
        return false;
      }
      
      const status = await this.getPermissionStatus();
      return status.microphone === 'denied' || status.camera === 'denied';
    } catch (error) {
      console.error('Failed to check if permissions are permanently denied:', error);
      return false;
    }
  }

  // Handle permission for making calls
  async handleCallPermission() {
    console.log('🎯 [Permission] handleCallPermission: ===== STARTING HANDLE CALL PERMISSION =====');
    try {
      if (Platform.OS === 'ios') {
        console.log('✅ [Permission] handleCallPermission: iOS detected, returning true (handled by getUserMedia)');
        return true;
      }
      
      console.log('🎯 [Permission] handleCallPermission: Android detected, checking permissions...');
      
      let hasAllPermissions;
      try {
        hasAllPermissions = await this.checkAllPermissions();
        console.log('✅ [Permission] handleCallPermission: Check all permissions result:', hasAllPermissions);
      } catch (checkError) {
        console.error('❌ [Permission] handleCallPermission: Failed to check permissions:', checkError);
        return false;
      }
      
      if (hasAllPermissions) {
        console.log('🎉 [Permission] handleCallPermission: All permissions already granted');
        return true;
      }

      console.log('🎯 [Permission] handleCallPermission: Not all permissions granted, checking if permanently denied...');
      let isPermanentlyDenied;
      try {
        isPermanentlyDenied = await this.arePermissionsPermanentlyDenied();
        console.log('✅ [Permission] handleCallPermission: Permanently denied check result:', isPermanentlyDenied);
      } catch (deniedError) {
        console.error('❌ [Permission] handleCallPermission: Failed to check permanently denied:', deniedError);
        isPermanentlyDenied = false;
      }
      
      if (isPermanentlyDenied) {
        console.log('❌ [Permission] handleCallPermission: Permissions permanently denied, showing dialog');
        this.showPermissionDeniedDialog();
        return false;
      }

      console.log('🎯 [Permission] handleCallPermission: Requesting permissions with dialog...');
      let requestResult;
      try {
        requestResult = await this.requestPermissionsWithDialog();
        console.log('✅ [Permission] handleCallPermission: Request permissions result:', requestResult);
      } catch (requestError) {
        console.error('❌ [Permission] handleCallPermission: Failed to request permissions:', requestError);
        return false;
      }
      
      console.log('🎉 [Permission] handleCallPermission: ===== HANDLE CALL PERMISSION COMPLETED =====');
      return requestResult;
    } catch (error) {
      console.error('💥 [Permission] handleCallPermission: ===== CRITICAL ERROR IN HANDLE CALL PERMISSION =====');
      console.error('💥 [Permission] handleCallPermission: Error message:', error.message);
      console.error('💥 [Permission] handleCallPermission: Error stack:', error.stack);
      return false;
    }
  }

  // Request microphone permission with dialog
  async requestMicrophonePermissionWithDialog() {
    try {
      if (Platform.OS === 'ios') {
        // iOS permissions are handled through Info.plist and getUserMedia
        return true;
      }
      
      const hasPermission = await this.checkMicrophonePermission();
      
      if (hasPermission) {
        return true;
      }

      return new Promise((resolve) => {
        Alert.alert(
          'Microphone Permission Required',
          'This app needs microphone access to make calls.',
          [
            {
              text: 'Cancel',
              style: 'cancel',
              onPress: () => resolve(false),
            },
            {
              text: 'Grant Permission',
              onPress: async () => {
                const granted = await this.requestMicrophonePermission();
                resolve(granted);
              },
            },
          ],
          { cancelable: false }
        );
      });
    } catch (error) {
      console.error('Failed to request microphone permission with dialog:', error);
      return false;
    }
  }

  // Check if permission is permanently denied
  async isPermissionPermanentlyDenied() {
    return await this.arePermissionsPermanentlyDenied();
  }
}

export default new PermissionService(); 