import React, { createContext, useContext, useState, useEffect } from 'react';
import { NotificationItem } from '../models/insurance';
import { NotificationsRepo } from '../repositories/firestoreRepo';
import { useAuth } from './AuthContext';

interface NotificationContextType {
  notifications: NotificationItem[];
  unreadCount: number;
  markAsRead: (id: string) => Promise<void>;
  refresh: () => Promise<void>;
}

const NotificationContext = createContext<NotificationContextType | undefined>(undefined);

export const NotificationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  const refresh = async () => {
    if (!user) {
      setNotifications([]);
      return;
    }

    const isApproved = user.accountStatus !== 'PENDING' && user.accountStatus !== 'REJECTED';
    const targets: string[] = [user.id, 'all'];
    if (isApproved && user.role) {
      targets.push(user.role);
    }
    if (isApproved && user.role === 'claims_officer') {
      targets.push('usr_officer_1');
    }
    if (isApproved && user.email === 'guardian@edushield.demo') {
      targets.push('usr_guardian_1');
    }

    const fetched =
      isApproved && user.role === 'admin'
        ? await NotificationsRepo.getAll()
        : typeof (NotificationsRepo as any).queryByIn === 'function'
          ? await NotificationsRepo.queryByIn('userId', targets)
          : await NotificationsRepo.getAll();

    const userNotifs = fetched.filter(n => targets.includes(n.userId));
    setNotifications(userNotifs.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()));
  };

  useEffect(() => {
    refresh();
  }, [user]);

  const markAsRead = async (id: string) => {
    await NotificationsRepo.update(id, { read: true });
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, read: true } : n));
  };

  const unreadCount = notifications.filter(n => !n.read).length;

  return (
    <NotificationContext.Provider value={{ notifications, unreadCount, markAsRead, refresh }}>
      {children}
    </NotificationContext.Provider>
  );
};

export const useNotifications = () => {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error('useNotifications must be used within a NotificationProvider');
  }
  return context;
};
