import { LayoutDashboard, LogIn, Mail, MessageCircle, Ticket } from "lucide-react";
import { type NavItem } from "@wormos/ui";

export const navItems: NavItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "Tickets", href: "/tickets", icon: Ticket, badge: "12" },
  { label: "Email", href: "/tickets?channel=email", icon: Mail },
  { label: "WhatsApp", href: "/whatsapp", icon: MessageCircle },
  { label: "WA Settings", href: "/settings/whatsapp", icon: MessageCircle },
  { label: "Shifts", href: "/settings/shifts", icon: LayoutDashboard },
  { label: "Knowledge", href: "/knowledge", icon: Mail },
  { label: "Notifications", href: "/admin/notifications", icon: MessageCircle },
  { label: "Health", href: "/admin/health", icon: LayoutDashboard },
  { label: "Login", href: "/login", icon: LogIn },
];
