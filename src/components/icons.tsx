import type { ComponentProps, ComponentType } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowLeft,
  faArrowRight,
  faArrowRightFromBracket,
  faArrowTrendUp,
  faArrowTurnDown,
  faArrowsRotate,
  faAt,
  faBell,
  faBookOpen,
  faBox,
  faCalendarDays,
  faCamera,
  faChartLine,
  faCheck,
  faChevronDown,
  faChevronLeft,
  faChevronRight,
  faChevronUp,
  faCircleCheck,
  faCircleExclamation,
  faCircleNotch,
  faCircleQuestion,
  faClipboardCheck,
  faClock,
  faClockRotateLeft,
  faDesktop,
  faDownload,
  faEnvelope,
  faEye,
  faEyeSlash,
  faFileExcel,
  faFloppyDisk,
  faGaugeHigh,
  faGear,
  faGlobe,
  faGraduationCap,
  faImage,
  faKey,
  faLanguage,
  faLaptop,
  faLock,
  faMagnifyingGlass,
  faMobileScreenButton,
  faMoon,
  faNoteSticky,
  faPercent,
  faPen,
  faPenToSquare,
  faPhone,
  faPlus,
  faReceipt,
  faRotateLeft,
  faSchool,
  faShieldHalved,
  faSliders,
  faScrewdriverWrench,
  faSun,
  faTrash,
  faTriangleExclamation,
  faUpload,
  faUser,
  faUserCheck,
  faUserGear,
  faUsers,
  faWallet,
  faXmark,
} from "@fortawesome/free-solid-svg-icons";
import type { IconDefinition } from "@fortawesome/fontawesome-svg-core";

type FontAwesomeProps = ComponentProps<typeof FontAwesomeIcon>;
export type IconComponentProps = Omit<FontAwesomeProps, "icon" | "size"> & {
  size?: number | string;
  strokeWidth?: number;
};
export type IconComponent = ComponentType<IconComponentProps>;

function createIcon(icon: IconDefinition, variant = ""): IconComponent {
  const Icon: IconComponent = ({
    className,
    size,
    strokeWidth: _strokeWidth,
    style,
    ...props
  }) => (
    <FontAwesomeIcon
      {...props}
      icon={icon}
      className={["fa-icon", variant, className].filter(Boolean).join(" ")}
      style={{
        ...style,
        ...(size ? { width: size, height: size } : {}),
      }}
    />
  );
  return Icon;
}

export const Activity = createIcon(faChartLine);
export const AlertCircle = createIcon(faCircleExclamation, "fa-icon--error");
export const AlertTriangle = createIcon(faTriangleExclamation, "fa-icon--warning");
export const ArrowLeft = createIcon(faArrowLeft);
export const ArrowRight = createIcon(faArrowRight);
export const AtSign = createIcon(faAt);
export const Bell = createIcon(faBell, "fa-icon--notification");
export const BookOpen = createIcon(faBookOpen);
export const CalendarDays = createIcon(faCalendarDays);
export const Camera = createIcon(faCamera);
export const Check = createIcon(faCheck, "fa-icon--success");
export const CheckCircle2 = createIcon(faCircleCheck, "fa-icon--success");
export const ChevronDown = createIcon(faChevronDown, "fa-icon--chevron");
export const ChevronLeft = createIcon(faChevronLeft, "fa-icon--chevron");
export const ChevronRight = createIcon(faChevronRight, "fa-icon--chevron");
export const ChevronUp = createIcon(faChevronUp, "fa-icon--chevron");
export const CircleAlert = createIcon(faCircleExclamation, "fa-icon--error");
export const CircleHelp = createIcon(faCircleQuestion);
export const ClipboardCheck = createIcon(faClipboardCheck);
export const Clock3 = createIcon(faClock);
export const Construction = createIcon(faScrewdriverWrench);
export const CornerDownLeft = createIcon(faArrowTurnDown);
export const Download = createIcon(faDownload);
export const Edit3 = createIcon(faPenToSquare);
export const Eye = createIcon(faEye);
export const EyeOff = createIcon(faEyeSlash);
export const FileSpreadsheet = createIcon(faFileExcel);
export const Globe2 = createIcon(faGlobe);
export const GraduationCap = createIcon(faGraduationCap);
export const History = createIcon(faClockRotateLeft);
export const ImageOff = createIcon(faImage);
export const ImagePlus = createIcon(faImage);
export const KeyRound = createIcon(faKey);
export const Languages = createIcon(faLanguage);
export const Laptop = createIcon(faLaptop);
export const LayoutDashboard = createIcon(faGaugeHigh);
export const LoaderCircle = createIcon(faCircleNotch, "fa-icon--loading");
export const Lock = createIcon(faLock);
export const LockKeyhole = createIcon(faLock);
export const LogOut = createIcon(faArrowRightFromBracket);
export const Mail = createIcon(faEnvelope);
export const Monitor = createIcon(faDesktop);
export const MonitorCog = createIcon(faGear);
export const MonitorSmartphone = createIcon(faMobileScreenButton);
export const Moon = createIcon(faMoon);
export const Package = createIcon(faBox);
export const PackageCheck = createIcon(faBox);
export const PackageMinus = createIcon(faBox);
export const PackagePlus = createIcon(faBox);
export const Pencil = createIcon(faPen);
export const Percent = createIcon(faPercent);
export const Phone = createIcon(faPhone);
export const Plus = createIcon(faPlus);
export const Receipt = createIcon(faReceipt);
export const ReceiptText = createIcon(faReceipt);
export const RefreshCw = createIcon(faArrowsRotate);
export const RotateCcw = createIcon(faRotateLeft);
export const Save = createIcon(faFloppyDisk);
export const School = createIcon(faSchool);
export const Search = createIcon(faMagnifyingGlass, "fa-icon--search");
export const Settings = createIcon(faGear);
export const ShieldAlert = createIcon(faShieldHalved, "fa-icon--warning");
export const ShieldCheck = createIcon(faShieldHalved, "fa-icon--success");
export const SlidersHorizontal = createIcon(faSliders);
export const Smartphone = createIcon(faMobileScreenButton);
export const StickyNote = createIcon(faNoteSticky);
export const Sun = createIcon(faSun);
export const Trash2 = createIcon(faTrash);
export const TrendingUp = createIcon(faArrowTrendUp);
export const Upload = createIcon(faUpload);
export const User = createIcon(faUser);
export const UserCheck = createIcon(faUserCheck);
export const UserCog = createIcon(faUserGear);
export const UserRound = createIcon(faUser);
export const Users = createIcon(faUsers);
export const Wallet = createIcon(faWallet);
export const X = createIcon(faXmark);
