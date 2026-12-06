
export type Role = 'user' | 'model';

export interface GroundingChunk {
  web?: {
    uri?: string;
    title?: string;
  };
}

export interface InlineImage {
  url: string;
  title?: string;
  sourceUrl?: string;
}

export interface Message {
  id: string;
  role: Role;
  text: string;
  timestamp: Date;
  sources?: GroundingChunk[];
  imageUrl?: string;
  images?: InlineImage[];
  videoUrl?: string;
  isDeep?: boolean;
  grounded?: boolean;
  feedback?: 'useful' | 'wrong' | 'improve';
}

export interface BackgroundJob {
  sessionId: string;
  messageId: string;
  text: string;
  sources: GroundingChunk[];
  imageUrl?: string;
  images?: InlineImage[];
  grounded?: boolean;
  status: 'thinking' | 'streaming';
  startedAt: number;
}

export interface FounderPatch {
  path: string;
  action: 'update' | 'create';
  summary: string;
  content: string;
}

export interface ChatSession {
  id: string;
  title: string;
  messages: Message[];
  updatedAt: Date;
}

export interface UserProfile {
  photoUrl?: string;
  uid: string;
  name: string;
  email: string;
  role: 'admin' | 'user';
  isPro?: boolean;
  proExpiresAt?: any;
  interests?: string[];
  bio?: string;
  phone?: string;
  lastLogin?: Date;
  updatedAt?: Date;
  isOnline?: boolean;
  lastActive?: Date;
  dailyVisits?: Record<string, number>;
  todayVisits?: number;
  lastVisitDate?: string;
  totalVisits?: number;
  notificationsEnabled?: boolean;
  lastMonthlyNotification?: any;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  type: 'monthly' | 'announcement' | 'system';
  targetUid?: string;
  senderEmail?: string;
  createdAt: any;
  read?: boolean;
}

export type ThemeColor = 'blue' | 'indigo' | 'rose' | 'emerald' | 'amber' | 'violet';
export type AppearanceMode = 'light' | 'dark';
export type Language = 'tr' | 'en' | 'es' | 'de' | 'fr' | 'it' | 'ru';

export interface ChatState {
  sessions: ChatSession[];
  activeSessionId: string | null;
  isLoading: boolean;
  error: string | null;
  user: UserProfile | null;
  theme: ThemeColor;
  appearance: AppearanceMode;
}
