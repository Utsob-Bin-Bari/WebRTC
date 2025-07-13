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
    try {
      const [microphoneGranted, cameraGranted] = await Promise.all([
        this.checkMicrophonePermission(),
        this.checkCameraPermission(),
      ]);
      return microphoneGranted && cameraGranted;
    } catch (error) {
      console.error('Failed to check all permissions:', error);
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
    try {
      if (Platform.OS === 'ios') {
        // iOS permissions are handled through Info.plist and getUserMedia
        // Just return true and let getUserMedia handle the permission prompt
        return true;
      }
      
      const hasAllPermissions = await this.checkAllPermissions();
      
      if (hasAllPermissions) {
        return true;
      }

      const isPermanentlyDenied = await this.arePermissionsPermanentlyDenied();
      
      if (isPermanentlyDenied) {
        this.showPermissionDeniedDialog();
        return false;
      }

      return await this.requestPermissionsWithDialog();
    } catch (error) {
      console.error('Failed to handle call permission:', error);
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