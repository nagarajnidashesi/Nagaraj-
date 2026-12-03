import React, { useMemo, useState } from 'react';
import { Bell, Send, Check, Mail, MessageSquare, Smartphone, Radio, Database } from 'lucide-react';
import { NotificationItem, UserRole } from '../types';
import { dispatchNotification, getActiveTenantSchoolId, markNotificationRead } from '../lib/firestoreService';
import { seedActiveTenantDemoData } from '../lib/multiSchoolSeed';
import { useToast } from '../context/ToastContext';

interface NotificationsViewProps {
  schoolName?: string;
  notifications: NotificationItem[];
  canBroadcast: boolean;
  actorUid: string;
}

export function NotificationsView({
  schoolName = 'RMSA Government School Hunsikatte',
  notifications,
  canBroadcast,
  actorUid,
}: NotificationsViewProps) {
  const { showToast } = useToast();
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [type, setType] = useState<NotificationItem['type']>('announcement');
  const [channel, setChannel] = useState<NotificationItem['channel']>('in_app');
  const [targetRole, setTargetRole] = useState<'all' | UserRole>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | NotificationItem['type']>('all');
  const [sending, setSending] = useState(false);
  const [seedingDemo, setSeedingDemo] = useState(false);

  const pushSupported = typeof window !== 'undefined' && 'Notification' in window;
  const [pushPerm, setPushPerm] = useState<string>(
    pushSupported ? Notification.permission : 'unsupported'
  );

  const requestPushPermission = async () => {
    if (!pushSupported) return;
    const perm = await Notification.requestPermission();
    setPushPerm(perm);
    if (perm === 'granted') {
      new Notification('Attendify AI Alerts Enabled', {
        body: 'You will now receive instant school attendance, circular, and fee push notifications.',
      });
      showToast('Push Enabled', 'Browser push notifications are active.', 'success');
    }
  };

  const handleLoadDemo = async () => {
    setSeedingDemo(true);
    try {
      const ops = await seedActiveTenantDemoData(getActiveTenantSchoolId(), actorUid, 'Administrator');
      showToast(
        'Alerts Demo Loaded',
        ops > 0 ? `Synced ${ops} demo notifications & campus records.` : 'Demo notifications already present.',
        'success'
      );
    } catch (err) {
      showToast('Demo Load Failed', err instanceof Error ? err.message : 'Unable to seed notifications.', 'error');
    } finally {
      setSeedingDemo(false);
    }
  };

  const filteredNotifications = useMemo(() => {
    return notifications.filter((n) => (typeFilter === 'all' ? true : n.type === typeFilter));
  }, [notifications, typeFilter]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !message.trim()) return;
    setSending(true);
    try {
      await dispatchNotification({
        title,
        message,
        type,
        channel,
        targetRole,
        schoolName,
        createdByUid: actorUid,
      });
      setTitle('');
      setMessage('');
      showToast('Notification Sent', `Broadcast delivered via ${channel.toUpperCase()}.`, 'success');
    } catch (err) {
      showToast('Dispatch Failed', err instanceof Error ? err.message : 'Error sending alert.', 'error');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-4">
      {pushSupported && (
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs sm:text-sm">
            <Radio className="w-4 h-4 text-indigo-500" />
            <span>
              Browser Push Notifications:{' '}
              <strong className="capitalize">{pushPerm}</strong>
            </span>
          </div>
          {pushPerm !== 'granted' && (
            <button
              type="button"
              onClick={requestPushPermission}
              className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold"
            >
              Enable Push Notifications
            </button>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {canBroadcast && (
          <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 p-5 h-fit">
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white mb-1">
              Automated Notification Composer
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              Send real-time school circulars, fee reminders, leave updates, or attendance alerts
            </p>

            <form onSubmit={handleSend} className="space-y-4">
              <div>
                <label className="block text-xs font-medium mb-1">Notification Title</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Parent-Teacher Meeting Schedule"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">Category</label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value as NotificationItem['type'])}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  >
                    <option value="announcement">Announcement</option>
                    <option value="attendance">Attendance Alert</option>
                    <option value="circular">Circular Notice</option>
                    <option value="leave">Leave Update</option>
                    <option value="exam">Examination Alert</option>
                    <option value="fee">Fee Reminder</option>
                    <option value="alert">Urgent Alert</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Audience</label>
                  <select
                    value={targetRole}
                    onChange={(e) => setTargetRole(e.target.value as 'all' | UserRole)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  >
                    <option value="all">All Roles</option>
                    <option value="parent">Parents</option>
                    <option value="teacher">Teachers</option>
                    <option value="student">Students</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1.5">Delivery Channel</label>
                <div className="grid grid-cols-5 gap-1.5">
                  {[
                    { id: 'in_app' as const, label: 'In-App', icon: Bell },
                    { id: 'push' as const, label: 'Push', icon: Radio },
                    { id: 'sms' as const, label: 'SMS', icon: Smartphone },
                    { id: 'email' as const, label: 'Email', icon: Mail },
                    { id: 'whatsapp' as const, label: 'WhatsApp', icon: MessageSquare },
                  ].map((c) => {
                    const Icon = c.icon;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setChannel(c.id)}
                        className={`flex flex-col items-center gap-1 py-2 rounded-xl border text-[11px] font-semibold ${
                          channel === c.id
                            ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-600/20 text-indigo-700 dark:text-indigo-300'
                            : 'border-slate-200 dark:border-white/10 text-slate-500'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        {c.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">Message</label>
                <textarea
                  rows={4}
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Write clear update for recipients..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={sending}
                className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
              >
                <Send className="w-4 h-4" />
                {sending ? 'Dispatching...' : 'Send Notification'}
              </button>
            </form>
          </div>
        )}

        <div className={canBroadcast ? 'lg:col-span-7' : 'lg:col-span-12'}>
          <div className="rounded-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#131829]/90 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Notification Feed ({filteredNotifications.length})
              </h3>
              <div className="flex items-center gap-2">
                {canBroadcast && (
                  <button
                    type="button"
                    disabled={seedingDemo}
                    onClick={handleLoadDemo}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-indigo-500/30 bg-indigo-500/10 text-indigo-600 dark:text-indigo-300 text-xs font-semibold hover:bg-indigo-500/20 disabled:opacity-50"
                  >
                    <Database className="w-3.5 h-3.5" />
                    {seedingDemo ? 'Loading...' : 'Load Demo Alerts'}
                  </button>
                )}
                <select
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value as 'all' | NotificationItem['type'])}
                  className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-900 text-xs"
                >
                  <option value="all">All Types</option>
                  <option value="attendance">Attendance</option>
                  <option value="circular">Circulars</option>
                  <option value="leave">Leaves</option>
                  <option value="exam">Exams</option>
                  <option value="fee">Fees</option>
                  <option value="announcement">Announcements</option>
                </select>
              </div>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-white/10">
              {filteredNotifications.map((n) => (
                <div key={n.id} className="py-4 flex items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-semibold text-indigo-600 dark:text-indigo-400 capitalize">
                        {n.type}
                      </span>
                      <span>·</span>
                      <span className="uppercase">{n.channel}</span>
                      <span>·</span>
                      <span className="capitalize">Target: {n.targetRole}</span>
                      {n.isDemo && (
                        <span className="px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-400 font-mono text-[10px] font-semibold">
                          DEMO
                        </span>
                      )}
                    </div>
                    <h4 className="font-semibold text-slate-900 dark:text-white">{n.title}</h4>
                    <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      {n.message}
                    </p>
                  </div>

                  {!n.isRead ? (
                    <button
                      type="button"
                      onClick={() => markNotificationRead(n.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/10 text-xs font-medium hover:bg-slate-50 dark:hover:bg-white/5 shrink-0"
                    >
                      <Check className="w-3.5 h-3.5 text-teal-500" />
                      Mark Read
                    </button>
                  ) : (
                    <span className="text-xs text-slate-400 shrink-0">Read</span>
                  )}
                </div>
              ))}
              {filteredNotifications.length === 0 && (
                <p className="py-10 text-center text-sm text-slate-500">
                  No notifications matching this filter.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
