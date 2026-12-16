import React, { useState, useMemo } from 'react';
import {
  Users,
  UserCheck,
  ShieldAlert,
  Building,
  UserPlus,
  Download,
  Lock,
  Unlock,
  KeyRound,
  Edit,
  ArrowRight,
  ShieldCheck,
} from 'lucide-react';
import { UnifiedFilterSortBar } from '../../../../components/ui/UnifiedFilterSortBar';
import { theme } from '../../theme';
import { StatCard } from '../common/StatCard';
import { StatusBadge } from '../common/StatusBadge';
import { RefreshButton } from '../common/RefreshButton';
import { formatRoleNameAr } from '../../utils/roleUtils';
import { ConfirmationDialog } from '../common/ConfirmationDialog';
import { CreateUserModal } from './CreateUserModal';
import { EditUserModal } from './EditUserModal';
import { ResetPasswordModal } from './ResetPasswordModal';
import { useAdminUsers } from '../../hooks/useAdminUsers';
import { exportToExcel, formatExportFilename } from '../../utils/exportUtils';
import { FileSpreadsheet } from 'lucide-react';
import { formatRelativeArabic } from '../../utils/dateUtils';
import type { User, AdminScreen } from '../../types/admin.types';

interface UsersManagementProps {
  onNavigate: (screen: AdminScreen) => void;
  addToast: (type: 'success' | 'error' | 'info' | 'warning', msg: string) => void;
}

export const UsersManagement: React.FC<UsersManagementProps> = ({ onNavigate, addToast }) => {
  const {
    users,
    roles,
    loading,
    error,
    searchQuery,
    setSearchQuery,
    fetchUsers,
    toggleUserStatus,
  } = useAdminUsers();

  const [selectedRoles, setSelectedRoles] = useState<string[]>([]);
  const [selectedStatuses, setSelectedStatuses] = useState<string[]>([]);
  const [selectedUserTypes, setSelectedUserTypes] = useState<string[]>([]);
  const [selectedOnline, setSelectedOnline] = useState<string[]>([]);
  const [sortKey, setSortKey] = useState<'fullName' | 'lastActivity' | 'roleName' | 'status'>('fullName');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');

  const availableRoles = useMemo(() => {
    if (roles && roles.length > 0) {
      return roles.map((r) => ({
        value: r.roleName,
        label: r.roleNameAr || formatRoleNameAr(r.roleName),
      }));
    }
    return Array.from(new Set(users.map((u) => u.roleName).filter(Boolean))).map((rName) => ({
      value: rName,
      label: formatRoleNameAr(rName),
    }));
  }, [roles, users]);

  const displayedUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = users.filter((u) => {
      if (q) {
        const match =
          (u.fullName || '').toLowerCase().includes(q) ||
          (u.email || '').toLowerCase().includes(q) ||
          (u.username || '').toLowerCase().includes(q) ||
          (u.schoolName || '').toLowerCase().includes(q) ||
          (u.directorate || '').toLowerCase().includes(q);
        if (!match) return false;
      }
      if (selectedRoles.length > 0 && !selectedRoles.includes(u.roleName)) return false;
      if (selectedStatuses.length > 0 && !selectedStatuses.includes(u.status)) return false;
      if (selectedUserTypes.length > 0 && !selectedUserTypes.includes(u.userType)) return false;
      if (selectedOnline.length > 0) {
        const onlineKey = u.isOnline ? 'online' : 'offline';
        if (!selectedOnline.includes(onlineKey)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      let diff = 0;
      if (sortKey === 'lastActivity') {
        diff = new Date(a.lastActivity || 0).getTime() - new Date(b.lastActivity || 0).getTime();
      } else if (sortKey === 'roleName') {
        diff = formatRoleNameAr(a.roleName).localeCompare(formatRoleNameAr(b.roleName), 'ar');
      } else if (sortKey === 'status') {
        diff = (a.status || '').localeCompare(b.status || '');
      } else {
        diff = (a.fullName || '').localeCompare(b.fullName || '', 'ar');
      }
      return sortDirection === 'asc' ? diff : -diff;
    });
  }, [users, searchQuery, selectedRoles, selectedStatuses, selectedUserTypes, selectedOnline, sortKey, sortDirection]);

  // Modal States
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [resetUser, setResetUser] = useState<User | null>(null);
  const [toggleConfirmUser, setToggleConfirmUser] = useState<User | null>(null);
  const [toggleLoading, setToggleLoading] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<string>(() => {
    return new Date().toLocaleTimeString('ar-YE', { hour: '2-digit', minute: '2-digit' });
  });

  const handleRefresh = async () => { await fetchUsers(); setLastUpdated(new Date().toLocaleTimeString('ar-YE', { hour: '2-digit', minute: '2-digit' })); };

  // Stat Counts dynamically computed
  const totalUsers = users.length;
  const activeUsers = users.filter((u) => u.status === 'Active').length;
  const schoolEvaluatorsCount = users.filter((u) => u.userType === 'school').length;
  const ministrySupervisorsCount = users.filter((u) => u.userType === 'ministry').length;
  const systemAdminsCount = users.filter((u) => u.userType === 'system').length;

  // Toggle User Status via API Hook
  const handleToggleStatus = async () => {
    if (!toggleConfirmUser) return;
    setToggleLoading(true);
    try {
      const updated = await toggleUserStatus(toggleConfirmUser.userId);
      const action = updated.status === 'Active' ? 'تنشيط' : 'تعطيل';
      addToast('success', `تم ${action} حساب ${updated.fullName} بنجاح`);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : undefined;
      addToast('error', message || 'حدث خطأ أثناء تغيير حالة الحساب');
    } finally {
      setToggleLoading(false);
      setToggleConfirmUser(null);
    }
  };

  // Export to Excel (.xlsx) with RTL layout
  const getUserExportData = () => {
    const headers = [
      'معرف المستخدم',
      'الاسم الكامل',
      'اسم المستخدم',
      'البريد الرسمي',
      'نوع المستخدم',
      'الدور المسند',
      'الجهة التابعة',
      'الحالة',
      'آخر نشاط',
    ];
    const rows = displayedUsers.map((u) => [
      u.userId,
      u.fullName,
      u.username,
      u.email,
      u.userType === 'school' ? 'مدرسة' : u.userType === 'ministry' ? 'مشرف وزاري' : 'إدارة النظام',
      u.roleNameAr || formatRoleNameAr(u.roleName),
      u.schoolName
        ? `${u.schoolName} (${u.schoolCode})`
        : u.governorate && u.directorate
        ? `${u.governorate} - ${u.directorate}`
        : u.governorate
        ? `${u.governorate} (شامل للمحافظة)`
        : u.directorate
        ? u.directorate
        : u.userType === 'ministry'
        ? 'إشراف مركزي عام (شامل للنظام)'
        : 'المركز الرئيسي',
      u.status === 'Active' ? 'نشط' : 'معطل',
      formatRelativeArabic(u.lastActivity),
    ]);
    return { headers, rows };
  };

  const handleExportExcel = () => {
    const { headers, rows } = getUserExportData();
    const filename = formatExportFilename('دليل_المستخدمين', 'xlsx');
    exportToExcel(filename, 'المستخدمين', headers, rows);
    addToast('success', 'تم تصدير دليل المستخدمين بصيغة Excel بنجاح');
  };

  // Get user initials for avatar
  const getInitials = (name: string) => {
    const parts = name.trim().split(' ');
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`;
    return parts[0]?.slice(0, 2) || 'MS';
  };

  return (
    <div style={{ padding: '24px 20px', direction: 'rtl', fontFamily: theme.typography.fontFamily.sans, boxSizing: 'border-box' }}>
      {/* Header & Primary Action */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: '28px',
          flexWrap: 'wrap',
          gap: '16px',
        }}
      >
        <div>
          <h1
            style={{
              fontSize: '1.5rem',
              fontWeight: 700,
              color: theme.colors.neutral[900],
              margin: 0,
            }}
          >
            لوحة إدارة المستخدمين وتوزيع الأدوار والصلاحيات
          </h1>
          <p
            style={{
              fontSize: theme.typography.fontSizes.sm,
              color: theme.colors.neutral[500],
              marginTop: '4px',
            }}
          >
            إدارة وصول مسؤولي التقييم والمشرفين الوزاريين • عزل الصلاحيات ومنع تضارب الأدوار
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <RefreshButton onRefresh={handleRefresh} loading={loading} lastUpdated={lastUpdated} />
          <button
            onClick={handleExportExcel}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '9px 16px',
              borderRadius: theme.radii.lg,
              border: '1px solid var(--brand-primary)',
              backgroundColor: 'var(--brand-soft)',
              color: 'var(--brand-text)',
              fontSize: theme.typography.fontSizes.sm,
              fontWeight: 700,
              cursor: 'pointer',
              fontFamily: theme.typography.fontFamily.sans,
              boxShadow: theme.shadows.sm,
            }}
          >
            <FileSpreadsheet size={16} color="var(--brand-primary)" />
            تصدير Excel (.xlsx)
          </button>
          
          <button
            onClick={() => setIsCreateOpen(true)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '10px 20px',
              borderRadius: theme.radii.lg,
              border: 'none',
              background: 'var(--brand-gradient)',
              color: '#fff',
              fontSize: theme.typography.fontSizes.sm,
              fontWeight: 600,
              cursor: 'pointer',
              boxShadow: 'var(--brand-glow)',
              fontFamily: theme.typography.fontFamily.sans,
            }}
          >
            <UserPlus size={18} />
            + إنشاء مستخدم جديد
          </button>
        </div>
      </div>

      {/* 4 Stat Cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '16px',
          marginBottom: '28px',
        }}
      >
        <StatCard
          title="إجمالي الحسابات المسجلة"
          value={loading ? '...' : `${totalUsers} مستخدماً`}
          subtitle={loading ? '...' : `${activeUsers} حساباً نشطاً`}
          icon={<Users size={24} />}
          iconBgColor="var(--brand-soft)"
          iconColor="var(--brand-primary)"
        />
        <StatCard
          title="مقيّمو ومسؤولو الجودة بالمدرسة"
          value={loading ? '...' : `${schoolEvaluatorsCount} مستخدماً`}
          subtitle="المقيّمون المسجلون بالمدارس"
          icon={<UserCheck size={24} />}
          iconBgColor="var(--brand-soft)"
          iconColor="var(--brand-primary)"
        />
        <StatCard
          title="فريق الإشراف الوزاري"
          value={loading ? '...' : `${ministrySupervisorsCount} مشرفاً`}
          subtitle="موزعون على المديريات"
          icon={<Building size={24} />}
          iconBgColor="var(--brand-soft)"
          iconColor="var(--brand-primary)"
        />
        <StatCard
          title="إدارة المرجعية والنظام"
          value={loading ? '...' : `${systemAdminsCount} حسابات`}
          subtitle="صلاحيات حوكمة عليا"
          icon={<ShieldCheck size={24} />}
          iconBgColor="#FEF3C7"
          iconColor="#D97706"
        />
      </div>

      {/* Error Fallback Prompt */}
      {error && (
        <div
          style={{
            backgroundColor: '#FEF2F2',
            border: '1px solid #FCA5A5',
            borderRadius: theme.radii.lg,
            padding: '12px 16px',
            marginBottom: '16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#991B1B', fontSize: theme.typography.fontSizes.sm }}>
            <ShieldAlert size={18} />
            <span>{error}</span>
          </div>
          <button
            onClick={() => void fetchUsers()}
            style={{
              backgroundColor: '#DC2626',
              color: '#FFFFFF',
              border: 'none',
              borderRadius: theme.radii.md,
              padding: '6px 14px',
              fontSize: theme.typography.fontSizes.xs,
              cursor: 'pointer',
              fontWeight: 600,
            }}
          >
            إعادة المحاولة
          </button>
        </div>
      )}

      {/* Unified Filter & Sort Bar */}
      <div style={{ marginBottom: '20px' }}>
        <UnifiedFilterSortBar
          searchValue={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder="بحث بالاسم أو البريد أو اسم المستخدم أو المدرسة..."
          totalResultsCount={displayedUsers.length}
          onResetAll={() => {
            setSearchQuery('');
            setSelectedRoles([]);
            setSelectedStatuses([]);
            setSelectedUserTypes([]);
            setSelectedOnline([]);
            setSortKey('fullName');
            setSortDirection('asc');
          }}
          filterSections={[
            {
              id: 'role',
              label: 'الدور الوظيفي',
              mode: 'multi',
              searchable: true,
              selectedValues: selectedRoles,
              onChange: setSelectedRoles,
              options: availableRoles,
            },
            {
              id: 'status',
              label: 'حالة الحساب',
              mode: 'multi',
              selectedValues: selectedStatuses,
              onChange: setSelectedStatuses,
              options: [
                { value: 'Active', label: 'نشط (Active)' },
                { value: 'Disabled', label: 'معطل (Disabled)' },
              ],
            },
            {
              id: 'userType',
              label: 'نوع الحساب',
              mode: 'multi',
              selectedValues: selectedUserTypes,
              onChange: setSelectedUserTypes,
              options: [
                { value: 'school', label: 'كادر مدرسي' },
                { value: 'ministry', label: 'إشراف ومعايير وزارة' },
                { value: 'system', label: 'إدارة النظام' },
              ],
            },
            {
              id: 'online',
              label: 'حالة الاتصال',
              mode: 'multi',
              selectedValues: selectedOnline,
              onChange: setSelectedOnline,
              options: [
                { value: 'online', label: 'متصل الآن' },
                { value: 'offline', label: 'غير متصل' },
              ],
            },
          ]}
          sortKey={sortKey}
          sortDirection={sortDirection}
          onSortChange={(key, dir) => {
            setSortKey(key as 'fullName' | 'lastActivity' | 'roleName' | 'status');
            setSortDirection(dir);
          }}
          sortOptions={[
            { key: 'fullName', label: 'الاسم الكامل', defaultDirection: 'asc' },
            { key: 'lastActivity', label: 'آخر نشاط', defaultDirection: 'desc' },
            { key: 'roleName', label: 'الدور الوظيفي', defaultDirection: 'asc' },
            { key: 'status', label: 'الحالة', defaultDirection: 'asc' },
          ]}
        />
      </div>

      {/* Users Data Table */}
      <div
        style={{
          backgroundColor: theme.colors.neutral.white,
          borderRadius: theme.radii.xl,
          border: `1px solid ${theme.colors.neutral[200]}`,
          overflowX: 'auto',
        overflowY: 'hidden',
        WebkitOverflowScrolling: 'touch',
        boxShadow: theme.shadows.sm,
        marginBottom: '24px',
        }}
      >
        <table style={{ width: '100%', minWidth: '840px', borderCollapse: 'collapse', textAlign: 'right' }}>
          <thead>
            <tr
              style={{
                backgroundColor: theme.colors.neutral[50],
                borderBottom: `1px solid ${theme.colors.neutral[200]}`,
              }}
            >
              <th style={{ padding: '14px 20px', fontSize: theme.typography.fontSizes.xs, fontWeight: 700, color: theme.colors.neutral[600] }}>
                المستخدم / البريد الرسمي
              </th>
              <th style={{ padding: '14px 16px', fontSize: theme.typography.fontSizes.xs, fontWeight: 700, color: theme.colors.neutral[600] }}>
                الدور المسند (Role)
              </th>
              <th style={{ padding: '14px 16px', fontSize: theme.typography.fontSizes.xs, fontWeight: 700, color: theme.colors.neutral[600] }}>
                الجهة التابعة / النطاق
              </th>
              <th style={{ padding: '14px 16px', fontSize: theme.typography.fontSizes.xs, fontWeight: 700, color: theme.colors.neutral[600] }}>
                آخر نشاط بالنظام
              </th>
              <th style={{ padding: '14px 16px', fontSize: theme.typography.fontSizes.xs, fontWeight: 700, color: theme.colors.neutral[600] }}>
                حالة الحساب
              </th>
              <th style={{ padding: '14px 20px', fontSize: theme.typography.fontSizes.xs, fontWeight: 700, color: theme.colors.neutral[600], textAlign: 'center' }}>
                إجراءات الأمان
              </th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <tr key={`skeleton-${i}`} className="animate-pulse" style={{ borderBottom: `1px solid ${theme.colors.neutral[100]}` }}>
                  <td style={{ padding: '16px 20px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <div style={{ width: '38px', height: '38px', borderRadius: '50%', backgroundColor: '#E5E7EB' }} />
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        <div style={{ width: '120px', height: '14px', backgroundColor: '#E5E7EB', borderRadius: '4px' }} />
                        <div style={{ width: '160px', height: '10px', backgroundColor: '#F3F4F6', borderRadius: '4px' }} />
                      </div>
                    </div>
                  </td>
                  <td style={{ padding: '16px' }}>
                    <div style={{ width: '100px', height: '22px', backgroundColor: '#E5E7EB', borderRadius: '12px' }} />
                  </td>
                  <td style={{ padding: '16px' }}>
                    <div style={{ width: '110px', height: '14px', backgroundColor: '#E5E7EB', borderRadius: '4px' }} />
                  </td>
                  <td style={{ padding: '16px' }}>
                    <div style={{ width: '90px', height: '14px', backgroundColor: '#E5E7EB', borderRadius: '4px' }} />
                  </td>
                  <td style={{ padding: '16px' }}>
                    <div style={{ width: '60px', height: '22px', backgroundColor: '#E5E7EB', borderRadius: '12px' }} />
                  </td>
                  <td style={{ padding: '16px', textAlign: 'center' }}>
                    <div style={{ width: '80px', height: '28px', backgroundColor: '#E5E7EB', borderRadius: '8px', margin: '0 auto' }} />
                  </td>
                </tr>
              ))
            ) : displayedUsers.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ padding: '48px', textAlign: 'center', color: theme.colors.neutral[400] }}>
                  لا توجد نتائج مطابقة لخيارات البحث أو التصفية
                </td>
              </tr>
            ) : (
              displayedUsers.map((user, idx) => {
                const roleBadgeVariant =
                  user.userType === 'school' ? 'school' : user.userType === 'ministry' ? 'ministry' : 'system';

                return (
                  <tr
                    key={user.userId}
                    style={{
                      borderBottom: idx < displayedUsers.length - 1 ? `1px solid ${theme.colors.neutral[100]}` : 'none',
                      backgroundColor: idx % 2 === 0 ? theme.colors.neutral.white : '#FAFAFA',
                      transition: 'background-color 0.15s ease',
                    }}
                  >
                    {/* User & Email */}
                    <td style={{ padding: '14px 20px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <div
                          style={{
                            width: '38px',
                            height: '38px',
                            borderRadius: '50%',
                            backgroundColor:
                              user.userType === 'school'
                                ? 'var(--brand-soft)'
                                : user.userType === 'ministry'
                                ? 'var(--brand-soft)'
                                : '#FEF3C7',
                            color:
                              user.userType === 'school'
                                ? 'var(--brand-text)'
                                : user.userType === 'ministry'
                                ? 'var(--brand-text)'
                                : '#B45309',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: '0.8rem',
                            fontWeight: 700,
                            flexShrink: 0,
                          }}
                        >
                          {getInitials(user.fullName)}
                        </div>
                        <div>
                          <div style={{ fontSize: theme.typography.fontSizes.sm, fontWeight: 700, color: theme.colors.neutral[900] }}>
                            {user.fullName}
                          </div>
                          <div style={{ fontSize: theme.typography.fontSizes.xs, color: theme.colors.neutral[400], direction: 'ltr', textAlign: 'right' }}>
                            {user.email}
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Role */}
                    <td style={{ padding: '14px 16px' }}>
                      <StatusBadge variant={roleBadgeVariant} label={user.roleNameAr || formatRoleNameAr(user.roleName)} size="md" />
                    </td>

                    {/* Affiliation */}
                    <td style={{ padding: '14px 16px' }}>
                      {user.schoolName ? (
                        <div>
                          <div style={{ fontSize: theme.typography.fontSizes.sm, color: theme.colors.neutral[800], fontWeight: 500 }}>
                            {user.schoolName}
                          </div>
                          <div style={{ fontSize: theme.typography.fontSizes.xs, color: theme.colors.neutral[400] }}>
                            {[user.directorate, user.governorate].filter(Boolean).join(' • ') || 'المدرسة المسجلة'} {user.schoolCode ? `• كود: ${user.schoolCode}` : ''}
                          </div>
                        </div>
                      ) : user.governorate || user.directorate ? (
                        <div>
                          <div style={{ fontSize: theme.typography.fontSizes.sm, color: theme.colors.neutral[800], fontWeight: 600 }}>
                            {user.directorate ? `إشراف: ${user.directorate}` : `إشراف: ${user.governorate} (شامل)`}
                          </div>
                          <div style={{ fontSize: theme.typography.fontSizes.xs, color: theme.colors.neutral[500] }}>
                            {user.directorate && user.governorate
                              ? `${user.governorate} • ${user.directorate}`
                              : user.governorate
                              ? `${user.governorate} • كافة المديريات`
                              : user.directorate}
                          </div>
                        </div>
                      ) : user.userType === 'ministry' ? (
                        <div>
                          <div style={{ fontSize: theme.typography.fontSizes.sm, color: 'var(--brand-primary-hover)', fontWeight: 600 }}>
                            إشراف مركزي عام
                          </div>
                          <div style={{ fontSize: theme.typography.fontSizes.xs, color: theme.colors.neutral[400] }}>
                            ديوان الوزارة • شامل للنظام ككل
                          </div>
                        </div>
                      ) : (
                        <div style={{ fontSize: theme.typography.fontSizes.sm, color: theme.colors.neutral[600] }}>
                          المركز الرئيسي • قيادة المنصة
                        </div>
                      )}
                    </td>

                    {/* Last Activity */}
                    <td style={{ padding: '14px 16px', fontSize: theme.typography.fontSizes.xs, color: theme.colors.neutral[500] }}>
                      <div>{formatRelativeArabic(user.lastActivity)}</div>
                      {user.isOnline && (
                        <span style={{ color: '#16A34A', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '3px', marginTop: '2px' }}>
                          <span style={{ width: '5px', height: '5px', borderRadius: '50%', backgroundColor: '#16A34A' }} />
                          متصل حالياً
                        </span>
                      )}
                    </td>

                    {/* Status */}
                    <td style={{ padding: '14px 16px' }}>
                      <StatusBadge
                        variant={user.status === 'Active' ? 'active' : 'disabled'}
                        label={user.status === 'Active' ? 'نشط' : 'معطل'}
                        size="md"
                      />
                    </td>

                    {/* Actions */}
                    <td style={{ padding: '14px 20px', textAlign: 'center' }}>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                        {/* Edit */}
                        <button
                          onClick={() => setEditingUser(user)}
                          title="تعديل الحساب"
                          style={{
                            padding: '6px 10px',
                            borderRadius: theme.radii.md,
                            border: `1px solid ${theme.colors.neutral[200]}`,
                            backgroundColor: theme.colors.neutral.white,
                            color: theme.colors.neutral[700],
                            fontSize: theme.typography.fontSizes.xs,
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '4px',
                            fontFamily: theme.typography.fontFamily.sans,
                          }}
                        >
                          <Edit size={13} />
                          تعديل
                        </button>

                        {/* Lock / Unlock */}
                        <button
                          onClick={() => setToggleConfirmUser(user)}
                          title={user.status === 'Active' ? 'تعطيل الحساب' : 'تنشيط الحساب'}
                          style={{
                            padding: '6px 10px',
                            borderRadius: theme.radii.md,
                            border: `1px solid ${user.status === 'Active' ? '#FECACA' : '#BBF7D0'}`,
                            backgroundColor: user.status === 'Active' ? '#FEF2F2' : '#F0FDF4',
                            color: user.status === 'Active' ? '#B91C1C' : '#15803D',
                            fontSize: theme.typography.fontSizes.xs,
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '4px',
                            fontFamily: theme.typography.fontFamily.sans,
                          }}
                        >
                          {user.status === 'Active' ? <Lock size={13} /> : <Unlock size={13} />}
                          {user.status === 'Active' ? 'تعطيل' : 'تنشيط'}
                        </button>

                        {/* Reset Password */}
                        <button
                          onClick={() => setResetUser(user)}
                          title="إعادة ضبط كلمة المرور"
                          style={{
                            padding: '6px 10px',
                            borderRadius: theme.radii.md,
                            border: '1px solid #FDE68A',
                            backgroundColor: '#FFFBEB',
                            color: '#B45309',
                            fontSize: theme.typography.fontSizes.xs,
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '4px',
                            fontFamily: theme.typography.fontFamily.sans,
                          }}
                        >
                          <KeyRound size={13} />
                          إعادة ضبط
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Governance Callout Box */}
      <div
        style={{
          padding: '16px 20px',
          backgroundColor: '#F8FAFC',
          borderRadius: theme.radii.xl,
          border: '1px solid #E2E8F0',
          borderRight: '4px solid var(--brand-primary)',
          marginBottom: '28px',
          display: 'flex',
          gap: '12px',
          alignItems: 'flex-start',
        }}
      >
        <ShieldAlert size={20} color="var(--brand-primary)" style={{ flexShrink: 0, marginTop: '2px' }} />
        <div>
          <div style={{ fontSize: theme.typography.fontSizes.sm, fontWeight: 700, color: '#1E293B', marginBottom: '4px' }}>
            مبدأ الفصل الصارم بين الصلاحيات (Separation of Duties)
          </div>
          <div style={{ fontSize: theme.typography.fontSizes.xs, color: '#64748B', lineHeight: 1.6 }}>
            يمنع النظام برمجياً منح مستخدم المدرسة صلاحيات إشرافية، كما يُمنع المشرف الوزاري من إدخال أو تعديل درجات التقييم الذاتي. أي تعديل على صلاحيات الحسابات أو إنشاء أدوار جديدة يتم توثيقه فوراً في سجل التدقيق الأمني غير القابل للحذف.
          </div>
        </div>
      </div>

      {/* Bottom Action Bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px',
          paddingTop: '8px',
        }}
      >
        <button
          onClick={handleExportExcel}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '9px 18px',
            borderRadius: theme.radii.lg,
            border: `1px solid ${theme.colors.neutral[300]}`,
            backgroundColor: theme.colors.neutral.white,
            color: theme.colors.neutral[700],
            fontSize: theme.typography.fontSizes.sm,
            fontWeight: 600,
            cursor: 'pointer',
            fontFamily: theme.typography.fontFamily.sans,
          }}
        >
          <Download size={16} />
          تصدير دليل المستخدمين Excel (.xlsx) ↓
        </button>

        <div style={{ display: 'flex', gap: '10px' }}>
          <button
            onClick={() => onNavigate('audit')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '9px 16px',
              borderRadius: theme.radii.lg,
              border: `1px solid ${theme.colors.neutral[200]}`,
              backgroundColor: theme.colors.neutral.white,
              color: theme.colors.neutral[700],
              fontSize: theme.typography.fontSizes.sm,
              cursor: 'pointer',
              fontFamily: theme.typography.fontFamily.sans,
            }}
          >
            سجل الأمان والتدقيق
          </button>
          <button
            onClick={() => onNavigate('schools')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '9px 18px',
              borderRadius: theme.radii.lg,
              border: 'none',
              backgroundColor: '#0F172A',
              color: '#fff',
              fontSize: theme.typography.fontSizes.sm,
              fontWeight: 600,
              cursor: 'pointer',
              fontFamily: theme.typography.fontFamily.sans,
            }}
          >
            إدارة المدارس والتهيئة الجغرافية
            <ArrowRight size={16} style={{ transform: 'rotate(180deg)' }} />
          </button>
        </div>
      </div>

      {/* Modals */}
      <CreateUserModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onSuccess={fetchUsers}
        addToast={addToast}
      />

      <EditUserModal
        isOpen={!!editingUser}
        user={editingUser}
        onClose={() => setEditingUser(null)}
        onSuccess={fetchUsers}
        addToast={addToast}
      />

      <ResetPasswordModal
        isOpen={!!resetUser}
        user={resetUser}
        onClose={() => setResetUser(null)}
        addToast={addToast}
      />

      <ConfirmationDialog
        isOpen={!!toggleConfirmUser}
        title={toggleConfirmUser?.status === 'Active' ? 'تعطيل حساب مستخدم' : 'تنشيط حساب مستخدم'}
        message={
          toggleConfirmUser?.status === 'Active'
            ? `هل أنت متأكد من رغبتك في تعطيل حساب "${toggleConfirmUser?.fullName}"؟ لن يتمكن من تسجيل الدخول للنظام لحين إعادة تنشيطه.`
            : `هل أنت متأكد من تنشيط حساب "${toggleConfirmUser?.fullName}"؟ سيتمكن من الوصول للنظام فوراً.`
        }
        confirmLabel={toggleConfirmUser?.status === 'Active' ? 'نعم، قم بالتعطيل' : 'نعم، قم بالتنشيط'}
        cancelLabel="إلغاء"
        variant={toggleConfirmUser?.status === 'Active' ? 'danger' : 'info'}
        isLoading={toggleLoading}
        onConfirm={handleToggleStatus}
        onCancel={() => setToggleConfirmUser(null)}
      />
    </div>
  );
};
