import React from 'react';
import {
  Search,
  Camera,
  MapPin,
  Map,
  Route,
  Settings,
  Plus,
  PlusCircle,
  X,
  AlertTriangle,
  CalendarClock,
  CalendarDays,
  Upload,
  CloudOff,
  Trash2,
  Pencil,
  Check,
  CheckCircle2,
  Info,
  HelpCircle,
  Heart,
  Share2,
  Download,
  RefreshCw,
  RotateCw,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  Menu,
  Layers,
  Activity,
  Maximize2,
  ZoomIn,
  ZoomOut,
  Copy,
  Terminal,
  Code2,
  Mountain,
  type LucideIcon,
  type LucideProps
} from 'lucide-react';

export interface AppIconProps extends React.HTMLAttributes<HTMLElement> {
  name?: string;
  icon?: string;
  size?: number | string;
  className?: string;
  style?: React.CSSProperties;
  children?: React.ReactNode;
  strokeWidth?: number;
}

// Normalized map connecting icon names (including Material Symbols names) to Lucide SVG components
const ICON_MAP: Record<string, LucideIcon> = {
  // Required priority icons
  search: Search,
  photo_camera: Camera,
  camera: Camera,
  camera_alt: Camera,
  photo: Camera,
  image: Camera,
  location_on: MapPin,
  place: MapPin,
  pin_drop: MapPin,
  map: Map,
  route: Route,
  alt_route: Route,
  settings: Settings,
  manage_accounts: Settings,
  tune: Settings,
  add: Plus,
  create: Plus,
  add_circle: PlusCircle,
  add_circle_outline: PlusCircle,
  close: X,
  cancel: X,
  clear: X,
  warning: AlertTriangle,
  error: AlertTriangle,
  report_problem: AlertTriangle,
  priority_high: AlertTriangle,
  event_upcoming: CalendarClock,
  calendar_month: CalendarDays,
  event: CalendarDays,
  today: CalendarDays,
  date_range: CalendarDays,
  schedule: CalendarClock,
  upload: Upload,
  file_upload: Upload,
  cloud_upload: Upload,
  upload_file: Upload,
  cloud_off: CloudOff,
  wifi_off: CloudOff,
  signal_wifi_off: CloudOff,

  // Common UI icons
  delete: Trash2,
  delete_sweep: Trash2,
  delete_outline: Trash2,
  edit: Pencil,
  mode_edit: Pencil,
  edit_note: Pencil,
  check: Check,
  done: Check,
  check_circle: CheckCircle2,
  info: Info,
  help: HelpCircle,
  favorite: Heart,
  share: Share2,
  download: Download,
  file_download: Download,
  refresh: RefreshCw,
  sync: RefreshCw,
  autorenew: RefreshCw,
  rotate_right: RotateCw,
  rotate_cw: RotateCw,
  expand_more: ChevronDown,
  arrow_drop_down: ChevronDown,
  expand_less: ChevronUp,
  arrow_drop_up: ChevronUp,
  chevron_left: ChevronLeft,
  arrow_back: ChevronLeft,
  navigate_before: ChevronLeft,
  chevron_right: ChevronRight,
  arrow_forward: ChevronRight,
  navigate_next: ChevronRight,
  menu: Menu,
  layers: Layers,
  show_chart: Activity,
  timeline: Activity,
  insights: Activity,
  fit_screen: Maximize2,
  zoom_in: ZoomIn,
  zoom_out: ZoomOut,
  content_copy: Copy,
  terminal: Terminal,
  code_off: Code2,
  landscape: Mountain,
  terrain: Mountain,
};

function parseNumericSize(size?: number | string): number | undefined {
  if (typeof size === 'number') return size;
  if (typeof size === 'string') {
    const parsed = parseInt(size, 10);
    if (!isNaN(parsed)) return parsed;
  }
  return undefined;
}

/**
 * AppIcon renders icons safely in all network conditions:
 * - When offline or if Material Symbols font is blocked/unavailable, it uses local SVG icons (via Lucide).
 * - It guarantees that the icon name is NEVER displayed as raw text.
 * - For photo_camera, it always renders a real camera (never a person or avatar).
 */
export const AppIcon: React.FC<AppIconProps> = ({
  name,
  icon,
  size,
  className = '',
  style,
  children,
  strokeWidth = 2,
  ...rest
}) => {
  // Extract icon identifier from prop name, prop icon, or string child
  const rawTarget = name || icon || (typeof children === 'string' ? children : '');
  const iconKey = (rawTarget || '').trim().toLowerCase();

  const LucideComponent = ICON_MAP[iconKey];

  if (LucideComponent) {
    const numericSize = parseNumericSize(size);
    const lucideProps: LucideProps = {
      className: `shrink-0 select-none inline-block ${className}`.trim(),
      style,
      strokeWidth,
      'aria-hidden': true,
      ...(numericSize ? { size: numericSize } : {}),
      ...(rest as any),
    };

    return <LucideComponent {...lucideProps} />;
  }

  // Fallback for unmapped custom symbols:
  // Render with .material-symbols-outlined AND data-icon attribute pre-attached
  // to ensure CSS offline fallback renders the appropriate SVG mask immediately.
  const fallbackSizeStyle = size
    ? {
        fontSize: typeof size === 'number' ? `${size}px` : size,
        width: size,
        height: size,
      }
    : undefined;

  return (
    <span
      className={`material-symbols-outlined select-none inline-flex items-center justify-center shrink-0 ${className}`.trim()}
      data-icon={iconKey || undefined}
      aria-hidden="true"
      style={{ ...fallbackSizeStyle, ...style }}
      {...rest}
    >
      {rawTarget}
    </span>
  );
};

export default AppIcon;
