"use client";
import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { useMemo } from "react";
import { useTenant } from "@/lib/tenant/context";
import { visible } from "@/lib/tenant/access";
import { gateForHref } from "@/lib/tenant/registry";
import { useSession } from "@/lib/useSession";
import { useBrand } from "@/lib/useBrand";
import { signOut } from "@/lib/auth";
import BrandMark from "@/components/brand/BrandMark";

interface AppSidebarProps {
  onClose?: () => void;
}

type MenuItem = { name: string; href: string; icon: string };
type MenuSection = { category: string; items: MenuItem[]; platformOwnedOnly?: boolean };

/**
 * The LEGACY experience's App Management — the entries it has always had. It
 * has no "Institute" section: that manages an organization through the
 * organization system's API, which the legacy system does not have.
 */
const LEGACY_MENU: MenuSection[] = [
  {
    category: "Overview",
    items: [{ name: "Dashboard", href: "/dashboard/admin/app-management", icon: "HomeIcon" }],
  },
  {
    category: "People",
    items: [
      { name: "Users", href: "/dashboard/admin/app-management/users", icon: "UsersIcon" },
      {
        name: "Registrations",
        href: "/dashboard/admin/app-management/registrations",
        icon: "ShieldCheckIcon",
      },
    ],
  },
  {
    category: "Academics",
    items: [
      { name: "Courses", href: "/dashboard/admin/app-management/courses", icon: "BookOpenIcon" },
      { name: "Batches", href: "/dashboard/admin/app-management/batches", icon: "UsersIcon" },
      { name: "Resources", href: "/dashboard/admin/app-management/resources", icon: "DatabaseIcon" },
    ],
  },
  {
    /**
     * Content served to people who are NOT enrolled at the institute.
     * Kept as its own category rather than folded into Academics, because the
     * audience is the distinction that matters: everything under Academics is
     * batch- and class-scoped to enrolled students, everything here is public.
     */
    category: "Public Learning",
    items: [
      {
        name: "Tests & Series",
        href: "/dashboard/admin/app-management/public-tests",
        icon: "ClipboardIcon",
      },
    ],
  },
  {
    category: "Operations",
    items: [
      { name: "Attendance", href: "/dashboard/admin/app-management/attendance", icon: "ClockIcon" },
      { name: "Schedule", href: "/dashboard/admin/app-management/schedule", icon: "CalendarIcon" },
      { name: "Leaves", href: "/dashboard/admin/app-management/leaves", icon: "CalendarIcon" },
      { name: "Holidays", href: "/dashboard/admin/app-management/holidays", icon: "CalendarIcon" },
      { name: "EOD Reports", href: "/dashboard/admin/app-management/eod", icon: "DocumentTextIcon" },
    ],
  },
  {
    category: "System",
    items: [
      { name: "Firebase Sync", href: "/dashboard/admin/app-management/sync", icon: "DatabaseIcon" },
    ],
  },
];

/**
 * An ORGANIZATION's App Management: its administrator's whole application.
 *
 * Every academic tool the old admin panel held is here (Assessments), and no
 * platform tool is: no Firebase sync, no EPUB automation, no QuestMl ingest.
 * Attendance is absent because today it is the legacy owner's biometric
 * integration, which the server refuses to every other organization — offering
 * it would offer an error. Public Learning is the platform's own catalogue, so
 * it appears only for the platform's own organization.
 */
const ORGANIZATION_MENU: MenuSection[] = [
  {
    category: "Overview",
    items: [{ name: "Dashboard", href: "/dashboard/admin/app-management", icon: "HomeIcon" }],
  },
  {
    category: "Institute",
    items: [
      { name: "Organization settings", href: "/dashboard/admin/app-management/organization", icon: "CogIcon" },
      { name: "Subscription & billing", href: "/dashboard/admin/app-management/subscription", icon: "CreditCardIcon" },
      { name: "Design Studio", href: "/dashboard/admin/app-management/design-studio", icon: "SwatchIcon" },
      { name: "Parent requests", href: "/dashboard/admin/app-management/parent-requests", icon: "ShieldCheckIcon" },
    ],
  },
  {
    category: "People",
    items: [
      { name: "Users", href: "/dashboard/admin/app-management/users", icon: "UsersIcon" },
      { name: "Registrations", href: "/dashboard/admin/app-management/registrations", icon: "ShieldCheckIcon" },
    ],
  },
  {
    category: "Assessments",
    items: [
      { name: "Exams", href: "/dashboard/admin/app-management/exams", icon: "ClipboardIcon" },
      { name: "Question bank", href: "/dashboard/admin/app-management/question-bank", icon: "DatabaseIcon" },
      { name: "Create paper", href: "/dashboard/admin/app-management/create-paper", icon: "DocumentTextIcon" },
      { name: "Question papers", href: "/dashboard/admin/app-management/papers", icon: "DocumentReportIcon" },
      { name: "Smart import", href: "/dashboard/admin/app-management/smart-import", icon: "UploadIcon" },
      { name: "AI guidance", href: "/dashboard/admin/app-management/ai-guidance", icon: "SparklesIcon" },
    ],
  },
  {
    category: "Academics",
    items: [
      { name: "Courses", href: "/dashboard/admin/app-management/courses", icon: "BookOpenIcon" },
      { name: "Batches", href: "/dashboard/admin/app-management/batches", icon: "UsersIcon" },
      { name: "Resources", href: "/dashboard/admin/app-management/resources", icon: "DatabaseIcon" },
    ],
  },
  {
    category: "Operations",
    items: [
      { name: "Schedule", href: "/dashboard/admin/app-management/schedule", icon: "CalendarIcon" },
      { name: "Leaves", href: "/dashboard/admin/app-management/leaves", icon: "CalendarIcon" },
      { name: "Holidays", href: "/dashboard/admin/app-management/holidays", icon: "CalendarIcon" },
      { name: "EOD Reports", href: "/dashboard/admin/app-management/eod", icon: "DocumentTextIcon" },
    ],
  },
  {
    category: "Insights",
    items: [{ name: "Analytics", href: "/dashboard/admin/app-management/analytics", icon: "ChartBarIcon" }],
  },
  {
    category: "Public Learning",
    platformOwnedOnly: true,
    items: [{ name: "Tests & Series", href: "/dashboard/admin/app-management/public-tests", icon: "ClipboardIcon" }],
  },
];

// Icon component with modern stroke styling
const Icon = ({ name, className }: { name: string; className?: string }) => {
  switch (name) {
    case "HomeIcon": return <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor" className={className}><path strokeLinecap="round" strokeLinejoin="round" d="M2.25 12l8.954-8.955c.44-.439 1.152-.439 1.591 0L21.75 12M4.5 9.75v10.125c0 .621.504 1.125 1.125 1.125H9.75v-4.875c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21h4.125c.621 0 1.125-.504 1.125-1.125V9.75M8.25 21h8.25" /></svg>;
    case "ChartBarIcon": return <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor" className={className}><path strokeLinecap="round" strokeLinejoin="round" d="M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75zM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V8.625zM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V4.125z" /></svg>;
    case "UsersIcon": return <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor" className={className}><path strokeLinecap="round" strokeLinejoin="round" d="M15 19.128a9.38 9.38 0 002.625.372 9.337 9.337 0 004.121-.952 4.125 4.125 0 00-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 018.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0111.964-3.07M12 6.375a3.375 3.375 0 11-6.75 0 3.375 3.375 0 016.75 0zm8.25 2.25a2.625 2.625 0 11-5.25 0 2.625 2.625 0 015.25 0z" /></svg>;
    case "BookOpenIcon": return <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor" className={className}><path strokeLinecap="round" strokeLinejoin="round" d="M12 6.042A8.967 8.967 0 006 3.75c-1.052 0-2.062.18-3 .512v14.25A8.987 8.987 0 016 18c2.305 0 4.408.867 6 2.292m0-14.25a8.966 8.966 0 016-2.292c1.052 0 2.062.18 3 .512v14.25A8.987 8.987 0 0018 18a8.967 8.967 0 00-6 2.292m0-14.25v14.25" /></svg>;
    case "ShieldCheckIcon": return <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor" className={className}><path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z" /></svg>;
    case "CalendarIcon": return <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor" className={className}><path strokeLinecap="round" strokeLinejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5m-9-6h.008v.008H12v-.008zM12 15h.008v.008H12V15zm0 2.25h.008v.008H12v-.008zM9.75 15h.008v.008H9.75V15zm0 2.25h.008v.008H9.75v-.008zM7.5 15h.008v.008H7.5V15zm0 2.25h.008v.008H7.5v-.008zm6.75-4.5h.008v.008h-.008v-.008zm0 2.25h.008v.008h-.008V15zm0 2.25h.008v.008h-.008v-.008zm2.25-4.5h.008v.008H16.5v-.008zm0 2.25h.008v.008H16.5V15z" /></svg>;
    case "DatabaseIcon": return <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor" className={className}><path strokeLinecap="round" strokeLinejoin="round" d="M20.25 6.375c0 2.278-3.694 4.125-8.25 4.125S3.75 8.653 3.75 6.375m16.5 0c0-2.278-3.694-4.125-8.25-4.125S3.75 4.097 3.75 6.375m16.5 0v11.25c0 2.278-3.694-4.125-8.25 4.125s-8.25-1.847-8.25-4.125V6.375m16.5 0v3.75m-16.5-3.75v3.75m16.5 0v3.75C20.25 16.153 16.556 18 12 18s-8.25-1.847-8.25-4.125v-3.75m16.5 0c0 2.278-3.694 4.125-8.25 4.125s-8.25-1.847-8.25-4.125" /></svg>;
    case "CreditCardIcon": return <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor" className={className}><path strokeLinecap="round" strokeLinejoin="round" d="M2.25 8.25h19.5M2.25 9h19.5m-16.5 5.25h6m-6 2.25h3m-3.75 3h15a2.25 2.25 0 002.25-2.25V6.75A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25v10.5A2.25 2.25 0 004.5 19.5z" /></svg>;
    case "BellIcon": return <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor" className={className}><path strokeLinecap="round" strokeLinejoin="round" d="M14.857 17.082a23.848 23.848 0 005.454-1.31A8.967 8.967 0 0118 9.75v-.7V9A6 6 0 006 9v.75a8.967 8.967 0 01-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 01-5.714 0m5.714 0a3 3 0 11-5.714 0" /></svg>;
    case "DocumentReportIcon": return <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor" className={className}><path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" /></svg>;
    case "DocumentTextIcon": return <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor" className={className}><path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" /></svg>;
    case "CogIcon": return <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor" className={className}><path strokeLinecap="round" strokeLinejoin="round" d="M9.594 3.94c.09-.542.56-.94 1.11-.94h2.593c.55 0 1.02.398 1.11.94l.213 1.281c.063.374.313.686.645.87.074.04.147.083.22.127.324.196.72.257 1.075.124l1.217-.456a1.125 1.125 0 011.37.49l1.296 2.247a1.125 1.125 0 01-.26 1.431l-1.003.827c-.293.24-.438.613-.431.992a6.759 6.759 0 010 .255c-.007.378.138.75.43.99l1.005.828c.424.35.534.954.26 1.43l-1.298 2.247a1.125 1.125 0 01-1.369.491l-1.217-.456c-.355-.133-.75-.072-1.076.124a6.57 6.57 0 01-.22.128c-.331.183-.581.495-.644.869l-.213 1.28c-.09.543-.56.941-1.11.941h-2.594c-.55 0-1.02-.398-1.11-.94l-.213-1.281c-.062-.374-.312-.686-.644-.87a6.52 6.52 0 01-.22-.127c-.325-.196-.72-.257-1.076-.124l-1.217.456a1.125 1.125 0 01-1.369-.49l-1.297-2.247a1.125 1.125 0 01.26-1.431l1.004-.827c.292-.24.437-.613.43-.992a6.932 6.932 0 010-.255c.007-.378-.138-.75-.43-.99l-1.004-.828a1.125 1.125 0 01-.26-1.43l1.297-2.247a1.125 1.125 0 011.37-.491l1.216.456c.356.133.751.072 1.076-.124.072-.044.146-.087.22-.128.332-.183.582-.495.644-.869l.214-1.281z" /><path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>;
    case "LockClosedIcon": return <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor" className={className}><path strokeLinecap="round" strokeLinejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z" /></svg>;
    case "ClockIcon": return <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor" className={className}><path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>;
    case "SupportIcon": return <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor" className={className}><path strokeLinecap="round" strokeLinejoin="round" d="M16.712 4.33a9.027 9.027 0 011.652 1.306c.51.51.944 1.064 1.306 1.652M16.712 4.33l-3.448 4.138m3.448-4.138a9.014 9.014 0 00-9.424 0M19.67 7.288l-4.138 3.448m4.138-3.448a9.014 9.014 0 010 9.424m-4.138-5.976a3.736 3.736 0 00-.88-1.388 3.737 3.737 0 00-1.388-.88m2.268 2.268a3.765 3.765 0 010 2.528m-2.268-4.796a3.765 3.765 0 00-2.528 0m4.796 4.796c-.181.506-.475.982-.88 1.388a3.736 3.736 0 01-1.388.88m2.268-2.268l4.138 3.448m0 0a9.027 9.027 0 01-1.306 1.652 9.027 9.027 0 01-1.652 1.306m0 0l-3.448-4.138m3.448 4.138a9.014 9.014 0 01-9.424 0m5.976-4.138a3.765 3.765 0 01-2.528 0m0 0a3.736 3.736 0 01-1.388-.88 3.737 3.737 0 01-.88-1.388m2.268 2.268L7.288 19.67m0 0a9.024 9.024 0 01-1.652-1.306 9.027 9.027 0 01-1.306-1.652m0 0l4.138-3.448M4.33 16.712a9.014 9.014 0 010-9.424m4.138 5.976a3.765 3.765 0 010-2.528m0 0c.181-.506.475-.982.88-1.388a3.736 3.736 0 011.388-.88m-2.268 2.268L4.33 7.288m6.406 1.18L7.288 4.33m0 0a9.024 9.024 0 00-1.652 1.306A9.025 9.025 0 004.33 7.288" /></svg>;
    case "ClipboardIcon": return <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor" className={className}><path strokeLinecap="round" strokeLinejoin="round" d="M9 12h3.75M9 15h3.75M9 18h3.75m3 .75H18a2.25 2.25 0 002.25-2.25V6.108c0-1.135-.845-2.098-1.976-2.192a48.424 48.424 0 00-1.123-.08m-5.801 0c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 00.75-.75 2.25 2.25 0 00-.1-.664m-5.8 0A2.251 2.251 0 0113.5 2.25H15c1.012 0 1.867.668 2.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m0 0H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V9.375c0-.621-.504-1.125-1.125-1.125H8.25zM6.75 12h.008v.008H6.75V12zm0 3h.008v.008H6.75V15zm0 3h.008v.008H6.75V18z" /></svg>;
    case "UploadIcon": return <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor" className={className}><path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" /></svg>;
    case "SwatchIcon": return <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor" className={className}><path strokeLinecap="round" strokeLinejoin="round" d="M4.098 19.902a3.75 3.75 0 005.304 0l6.401-6.402M6.75 21A3.75 3.75 0 013 17.25V4.125C3 3.504 3.504 3 4.125 3h5.25c.621 0 1.125.504 1.125 1.125v4.072M6.75 21a3.75 3.75 0 003.75-3.75V8.197M6.75 21h13.125c.621 0 1.125-.504 1.125-1.125v-5.25c0-.621-.504-1.125-1.125-1.125h-4.072M10.5 8.197l2.88-2.88c.438-.439 1.15-.439 1.59 0l3.712 3.713c.44.44.44 1.152 0 1.59l-2.879 2.88M6.75 17.25h.008v.008H6.75v-.008z" /></svg>;
    case "SparklesIcon": return <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor" className={className}><path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z" /></svg>;
    default: return null;
  }
};

export default function AppSidebar({ onClose }: AppSidebarProps) {
  const tenant = useTenant();
  const session = useSession();
  const brand = useBrand();
  const pathname = usePathname();
  const isOrganization = session.source === "console";
  const platformOwned = Boolean(
    (tenant.context?.organization as { isPlatformOwned?: boolean } | null | undefined)?.isPlatformOwned,
  );

  // ── Module- and permission-driven sections ────────────────────────────────
  // Each entry keeps its own gate in `lib/tenant/registry.ts`, and a whole
  // CATEGORY disappears when nothing inside it survives — an "Operations"
  // heading over an empty list reads as a rendering bug, not as a plan
  // boundary. Nothing is listed until the session is known, so an
  // organization's administrator never glimpses the legacy entries.
  const sections = useMemo(() => {
    if (!session.ready) return [];
    const menu = isOrganization
      ? ORGANIZATION_MENU.filter((section) => !section.platformOwnedOnly || platformOwned)
      : LEGACY_MENU;
    return menu
      .map((section) => ({
        ...section,
        items: visible(
          tenant.context,
          section.items.map((item) => ({ ...item, ...(gateForHref(item.href) ?? {}) })),
        ),
      }))
      .filter((section) => section.items.length > 0);
  }, [tenant.context, session.ready, isOrganization, platformOwned]);

  // Up to two initials from the organization's name; "AM" when there is no
  // organization, which is exactly what this badge showed before.
  const monogram = useMemo(() => {
    const name = tenant.organizationName;
    if (!name) return "AM";
    const initials = name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((word) => word[0]?.toUpperCase() ?? "")
      .join("");
    return initials || "AM";
  }, [tenant.organizationName]);

  // The institute's own colours for the selected entry: its soft tint behind,
  // its contrast-safe ink for the text, so a light brand colour stays legible.
  const activeStyle = (active: boolean): React.CSSProperties | undefined =>
    isOrganization && active ? { background: "var(--brand-soft)", color: "var(--brand-ink)" } : undefined;
  // A section's own pages count as "here" too (e.g. /organization?tab=…).
  const isActiveHref = (href: string) =>
    pathname === href || (isOrganization && href !== "/dashboard/admin/app-management" && Boolean(pathname?.startsWith(`${href}/`)));

  return (
    <motion.div
      initial={{ x: -10, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      className="w-72 bg-white/80 backdrop-blur-xl border-r border-slate-200/50 flex-shrink-0 flex flex-col h-screen shadow-xl shadow-slate-200/50"
      data-testid="app-sidebar"
      data-experience={isOrganization ? "organization" : "legacy"}
    >
      {/* Header */}
      <div className="relative p-5 border-b border-slate-100">
        {isOrganization ? <span aria-hidden="true" className="bg-brand-gradient absolute inset-x-0 top-0 h-1" /> : null}
        <div className="flex items-center justify-between">
          {isOrganization ? (
            <div className="flex min-w-0 items-center gap-3">
              <BrandMark name={brand.name} logoUrl={brand.logoUrl} isOrganization={brand.isOrganization} size={40} />
              <div className="min-w-0">
                <h2 className="truncate text-[15px] font-semibold text-slate-900" data-testid="brand-name">
                  {brand.name}
                </h2>
                <p className="text-xs text-slate-500">App Management</p>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              {/* The navbar is deliberately hidden in this section (it has its own
                  layout), which left it as the one place an administrator could
                  work all day without seeing whose institute they were in. The
                  monogram and the second line now come from the organization. */}
              <div
                className="w-10 h-10 rounded-xl flex items-center justify-center shadow-lg overflow-hidden"
                style={{
                  background: "linear-gradient(to bottom right, var(--brand-primary), var(--brand-secondary))",
                }}
              >
                {tenant.branding.logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={tenant.branding.logoUrl}
                    alt={tenant.organizationName ?? "Logo"}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-sm font-bold" style={{ color: "var(--brand-on-primary)" }}>
                    {monogram}
                  </span>
                )}
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-800">App Mgmt</h2>
                <p className="text-xs text-slate-400" data-testid="brand-name">
                  {tenant.organizationName ?? "Control Center"}
                </p>
              </div>
            </div>
          )}

          {/* Close button for mobile */}
          <button
            onClick={onClose}
            className="lg:hidden p-2 rounded-lg hover:bg-slate-100 transition-colors"
            aria-label="Close menu"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      </div>

      {/* Navigation - Scrollable */}
      <nav className="flex-1 px-3 py-4 space-y-6 overflow-y-auto">
        {sections.map((section, sectionIndex) => (
          <motion.div
            key={section.category}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: sectionIndex * 0.05 }}
          >
            <p className="px-3 text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2">
              {section.category}
            </p>
            <ul className="space-y-1">
              {section.items.map((item) => {
                const isActive = isActiveHref(item.href);
                const tone = isActive
                  ? isOrganization
                    ? ""
                    : "bg-gradient-to-r from-emerald-500/10 to-teal-500/10 text-emerald-700"
                  : "text-slate-600 hover:bg-slate-50 hover:text-slate-900";
                return (
                  <li key={item.name}>
                    <Link href={item.href} onClick={onClose} aria-current={isActive ? "page" : undefined} className="block rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-primary)]">
                      <motion.span
                        whileHover={{ x: 4 }}
                        whileTap={{ scale: 0.98 }}
                        style={activeStyle(isActive)}
                        className={"relative flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 " + tone + (isOrganization && isActive ? " font-semibold" : "")}
                      >
                        {isActive && !isOrganization && (
                          <motion.div
                            layoutId="activeIndicator"
                            className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-6 bg-gradient-to-b from-emerald-500 to-teal-500 rounded-full"
                          />
                        )}
                        {isActive && isOrganization && (
                          <span
                            aria-hidden="true"
                            className="absolute left-0 top-1/2 -translate-y-1/2 h-6 w-1 rounded-r-full"
                            style={{ background: "linear-gradient(to bottom, var(--brand-primary), var(--brand-secondary))" }}
                          />
                        )}
                        <Icon
                          name={item.icon}
                          className={"w-5 h-5 " + (isActive ? (isOrganization ? "" : "text-emerald-600") : "text-slate-400")}
                        />
                        <span>{item.name}</span>
                        {isActive && !isOrganization && <div className="ml-auto w-1.5 h-1.5 rounded-full bg-emerald-500" />}
                      </motion.span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </motion.div>
        ))}
      </nav>

      {/* Footer */}
      <div className="p-4 border-t border-slate-100 bg-slate-50/50">
        {isOrganization ? (
          <div className="flex items-center justify-between gap-3 px-1">
            <div className="min-w-0 leading-tight">
              <p className="truncate text-sm font-medium text-slate-800">{session.name ?? "Administrator"}</p>
              <p className="truncate text-xs text-slate-500">{session.email ?? "Administrator"}</p>
            </div>
            <button
              type="button"
              onClick={() => signOut()}
              className="flex-none rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 ring-1 ring-slate-200 hover:bg-white hover:text-slate-900"
              data-testid="sign-out"
            >
              Sign out
            </button>
          </div>
        ) : (
          <Link href="/dashboard/admin">
            <motion.span
              whileHover={{ x: -4 }}
              className="flex items-center gap-2 text-sm text-slate-500 hover:text-slate-800 transition-colors px-3 py-2 rounded-lg hover:bg-white"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
              </svg>
              Back to Main Admin
            </motion.span>
          </Link>
        )}
      </div>
    </motion.div>
  );
}
