/**
 * The Organization settings sections: what each is called, what it is for in
 * one sentence, and how it works — the words every section header and the
 * settings home use. One table, so the navigation, the home cards and the
 * headers can never describe a section differently.
 */

import type { LucideIcon } from "lucide-react";
import {
  Building2,
  CreditCard,
  FileBarChart,
  GraduationCap,
  History,
  LayoutGrid,
  Palette,
  ShieldCheck,
  SlidersHorizontal,
  UserPlus,
  Users,
} from "lucide-react";
import type { OrgCapabilities } from "@/lib/orgAdmin";

export type SectionKey = "home" | "profile" | "branding" | "academic" | "registration" | "people" | "history" | "reports" | "settings";

export interface SectionDef {
  key?: SectionKey;
  /** A section that lives on its own page. */
  href?: string;
  label: string;
  icon: LucideIcon;
  blurb: string;
  description: string;
  help?: string[];
  /** Shown only when the administrator holds this capability. */
  cap?: keyof OrgCapabilities;
}

export const HOME: SectionDef = {
  key: "home",
  label: "Settings home",
  icon: LayoutGrid,
  blurb: "Everything at a glance",
  description: "An overview of your institute's settings. Pick a section to change something.",
};

export const GROUPS: { label: string; items: SectionDef[] }[] = [
  {
    label: "Your institute",
    items: [
      {
        key: "profile",
        label: "Institute profile",
        icon: Building2,
        blurb: "Name, contact, address and region",
        description: "Your institute's name, how the platform team can reach you, your address, and the region used for dates and currency.",
        help: [
          "The institute name appears in your app, on this panel and on printed question papers.",
          "Contact details are for the platform team. Students see the support email and phone you set under Sign-up & registration.",
          "The web address name was fixed when your institute was created and can't be changed here.",
          "Time zone and currency decide how dates, times and amounts are shown.",
        ],
      },
      {
        key: "branding",
        label: "Branding & app",
        icon: Palette,
        blurb: "Logo, colours, app name and sign-in text",
        description: "Your logo, colours and app name — used on this admin panel, the student web portal and your mobile app.",
        help: [
          "Primary colour: buttons, highlights and the selected menu item. Secondary colour: gradients and accents.",
          "This panel and the web portal change as soon as you save. An installed app's icon, launch screen and sign-in screen change with its next build, which the platform team runs.",
          "Text in your colour is darkened automatically when the colour is too light to read.",
          "For the layout of the app's screens, use Design Studio.",
        ],
      },
      {
        key: "academic",
        label: "Academic setup",
        icon: GraduationCap,
        blurb: "Classes, subjects, rooms and exam marking",
        description: "The classes, subjects and rooms your institute uses, and the default marking for new exams.",
        help: [
          "Classes and subjects appear in every list — exams, the question bank, homework and registration.",
          "Rooms are used for exam seating; capacity is the number of seats.",
          "Saving a list replaces it. Existing students and exams keep the values they already have.",
          "Exam marking is the default for new exams; each exam can still set its own.",
        ],
      },
    ],
  },
  {
    label: "People & access",
    items: [
      {
        key: "registration",
        label: "Sign-up & registration",
        icon: UserPlus,
        blurb: "Who can join your app, and who approves them",
        description: "Whether people can create their own accounts in your app, which roles can, and what they see.",
        help: [
          "By invitation only: there is no sign-up form; you add or invite every account under Invitations & sign-in help or Users.",
          "Open, with approval: anyone can apply in the app; you approve each one under Registrations in the sidebar.",
          "Open: students get in as soon as they register. Teachers always wait for an administrator.",
          "Changes apply in the app at once — no new app build is needed.",
        ],
      },
      {
        key: "people",
        label: "Invitations & sign-in help",
        icon: Users,
        blurb: "Invite staff and students, reset access",
        description: "Invite administrators, teachers and students, and help someone who can't sign in.",
        help: [
          "An invitation is a one-time link. The person chooses their own password — nobody else ever knows it.",
          "A reset link helps someone who forgot their password; signing out everywhere helps when a phone is lost.",
          "To edit, approve or remove accounts, use Users and Registrations in the sidebar.",
        ],
      },
      {
        href: "/dashboard/admin/app-management/parent-requests",
        label: "Parent requests",
        icon: ShieldCheck,
        blurb: "Confirm parents linking to their children",
        description: "Parents who registered and asked to be linked to a student.",
        cap: "guardians",
      },
    ],
  },
  {
    label: "Billing",
    items: [
      {
        href: "/dashboard/admin/app-management/subscription",
        label: "Subscription & billing",
        icon: CreditCard,
        blurb: "Plan, features, invoices and payments",
        description: "Your plan, what it includes, and your invoices.",
      },
    ],
  },
  {
    label: "Records & advanced",
    items: [
      {
        key: "history",
        label: "Activity history",
        icon: History,
        blurb: "Who changed what, and when",
        description: "A record of the changes made to your institute — by your administrators and by the platform team.",
        cap: "audit",
      },
      {
        key: "reports",
        label: "Exam reports",
        icon: FileBarChart,
        blurb: "Download result reports",
        description: "Result reports for your institute's exams, ready to download.",
      },
      {
        key: "settings",
        label: "Advanced settings",
        icon: SlidersHorizontal,
        blurb: "Stored key–value settings",
        description: "Low-level settings stored for some features. Most institutes never need this page.",
        help: [
          "Each entry is a key and a value used by a specific feature.",
          "Change a value only when you know what the feature expects — a wrong value can switch a feature off.",
        ],
        cap: "settings",
      },
    ],
  },
];

export const ALL_SECTIONS: SectionDef[] = [HOME, ...GROUPS.flatMap((g) => g.items)];

export function sectionFor(key: SectionKey): SectionDef {
  return ALL_SECTIONS.find((s) => s.key === key) ?? HOME;
}
