import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  RefreshControl,
  Alert,
  TextInput,
  Clipboard,
} from 'react-native';

const UserList = ({ 
  users, 
  onCallUser, 
  onRefresh, 
  isRefreshing, 
  currentUserId 
}) => {
  const [searchText, setSearchText] = useState('');
  const [filteredUsers, setFilteredUsers] = useState(users);

  useEffect(() => {
    if (searchText.trim() === '') {
      setFilteredUsers(users);
    } else {
      const filtered = users.filter(user =>
        user.userId.toLowerCase().includes(searchText.toLowerCase()) ||
        (user.displayName && user.displayName.toLowerCase().includes(searchText.toLowerCase()))
      );
      setFilteredUsers(filtered);
    }
  }, [users, searchText]);

  const handleCallUser = (user) => {
    Alert.alert(
      'Make Call',
      `Do you want to call ${user.displayName || user.userId}?`,
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Call',
          onPress: () => {
            if (onCallUser) {
              onCallUser(user);
            }
          },
        },
      ]
    );
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'online':
        return '#4CAF50';
      case 'busy':
        return '#ff9800';
      case 'away':
        return '#ffeb3b';
      default:
        return '#9e9e9e';
    }
  };

  const getStatusText = (status) => {
    switch (status) {
      case 'online':
        return 'Online';
      case 'busy':
        return 'Busy';
      case 'away':
        return 'Away';
      default:
        return 'Offline';
    }
  };

  const formatLastSeen = (lastSeen) => {
    if (!lastSeen) return 'Never';
    
    const date = lastSeen.toDate ? lastSeen.toDate() : new Date(lastSeen);
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);
    
    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays === 1) return 'Yesterday';
    if (diffDays < 7) return `${diffDays}d ago`;
    
    return date.toLocaleDateString();
  };

  const renderUserItem = ({ item }) => {
    const isCurrentUser = item.userId === currentUserId;
    
    if (isCurrentUser) {
      return null; // Don't show current user in the list
    }

    return (
      <TouchableOpacity
        style={styles.userItem}
        onPress={() => handleCallUser(item)}
        disabled={item.status !== 'online'}
      >
        <View style={styles.userInfo}>
          <View style={styles.avatarContainer}>
            <View style={[styles.avatar, { opacity: item.status === 'online' ? 1 : 0.5 }]}>
              <Text>User</Text>
            </View>
            <View style={[styles.statusIndicator, { backgroundColor: getStatusColor(item.status) }]} />
          </View>
          
          <View style={styles.userDetails}>
            <Text style={[styles.userName, { opacity: item.status === 'online' ? 1 : 0.5 }]}>
              {item.displayName || item.userId}
            </Text>
            <Text style={[styles.userStatus, { opacity: item.status === 'online' ? 1 : 0.5 }]}>
              {getStatusText(item.status)}
              {item.status !== 'online' && ` • ${formatLastSeen(item.lastSeen)}`}
            </Text>
          </View>
        </View>
        
        {item.status === 'online' && (
          <TouchableOpacity
            style={styles.callButton}
            onPress={() => handleCallUser(item)}
          >
            <Text>Call</Text>
          </TouchableOpacity>
        )}
      </TouchableOpacity>
    );
  };

  const handleCopyUserId = () => {
    Clipboard.setString(currentUserId);
    Alert.alert('Copied', 'Your User ID has been copied to clipboard');
  };

  const renderEmptyState = () => (
    <View style={styles.emptyState}>
      <Text style={styles.emptyStateText}>
        {searchText.trim() ? 'No users found' : 'No users available'}
      </Text>
      <Text style={styles.emptyStateSubtext}>
        {searchText.trim() ? 'Try adjusting your search' : 'Pull down to refresh'}
      </Text>
    </View>
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Available Users</Text>
        <TouchableOpacity
          style={styles.refreshButton}
          onPress={onRefresh}
          disabled={isRefreshing}
        >
          <Text>Refresh</Text>
        </TouchableOpacity>
      </View>
      
      <View style={styles.userIdContainer}>
        <View style={styles.userIdContent}>
          <Text style={styles.userIdLabel}>Your ID:</Text>
          <Text style={styles.userIdText}>{currentUserId}</Text>
        </View>
        <TouchableOpacity
          style={styles.copyButton}
          onPress={handleCopyUserId}
        >
          <Text style={styles.copyButtonText}>Copy</Text>
        </TouchableOpacity>
      </View>
      
      <View style={styles.searchContainer}>
        <TextInput
          style={styles.searchInput}
          placeholder="Search users..."
          placeholderTextColor="#999"
          value={searchText}
          onChangeText={setSearchText}
        />
        {searchText.length > 0 && (
          <TouchableOpacity
            style={styles.clearButton}
            onPress={() => setSearchText('')}
          >
            <Text>Clear</Text>
          </TouchableOpacity>
        )}
      </View>
      
      <FlatList
        data={filteredUsers}
        renderItem={renderUserItem}
        keyExtractor={(item) => item.userId}
        style={styles.userList}
        contentContainerStyle={filteredUsers.length === 0 ? styles.emptyContainer : null}
        refreshControl={
          <RefreshControl refreshing={isRefreshing} onRefresh={onRefresh} />
        }
        ListEmptyComponent={renderEmptyState}
        showsVerticalScrollIndicator={false}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 15,
    backgroundColor: '#f8f9fa',
    borderBottomWidth: 1,
    borderBottomColor: '#e9ecef',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
  },
  refreshButton: {
    padding: 5,
  },
  userIdContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 12,
    backgroundColor: '#e3f2fd',
    borderBottomWidth: 1,
    borderBottomColor: '#e9ecef',
    marginBottom: 5,
  },
  userIdContent: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  userIdLabel: {
    fontSize: 14,
    fontWeight: '500',
    color: '#1976d2',
    marginRight: 8,
  },
  userIdText: {
    fontSize: 14,
    color: '#333',
    fontFamily: 'monospace',
    flex: 1,
  },
  copyButton: {
    backgroundColor: '#1976d2',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
  },
  copyButtonText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '500',
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8f9fa',
    margin: 15,
    borderRadius: 10,
    paddingHorizontal: 15,
    paddingVertical: 10,
  },
  searchIcon: {
    marginRight: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    color: '#333',
  },
  clearButton: {
    padding: 5,
  },
  userList: {
    flex: 1,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 40,
  },
  emptyStateText: {
    fontSize: 18,
    color: '#666',
    marginTop: 15,
    marginBottom: 5,
  },
  emptyStateSubtext: {
    fontSize: 14,
    color: '#999',
    textAlign: 'center',
  },
  userItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  userInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  avatarContainer: {
    position: 'relative',
    marginRight: 15,
  },
  avatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#007bff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusIndicator: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#ffffff',
  },
  userDetails: {
    flex: 1,
  },
  userName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#333',
    marginBottom: 2,
  },
  userStatus: {
    fontSize: 14,
    color: '#666',
  },
  callButton: {
    padding: 10,
  },
});

export default UserList; 