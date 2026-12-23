import type { AnnouncementAudience, AnnouncementFileType } from "@/config/announcements";
import type { AppRole } from "@/config/roles";

export interface AnnouncementFile {
  id: string;
  name: string;
  mime: AnnouncementFileType;
  size: number;
  path: string;
}

export interface FeedAnnouncement {
  id: string;
  title: string;
  body: string;
  mustRead: boolean;
  publishAt: string;
  authorName: string;
  readAt: string | null;
  files: AnnouncementFile[];
}

export interface ManagedAnnouncement {
  id: string;
  title: string;
  body: string;
  audience: AnnouncementAudience;
  departmentIds: string[];
  roles: AppRole[];
  locationIds: string[];
  mustRead: boolean;
  publishAt: string;
  notifiedAt: string | null;
  withdrawnAt: string | null;
  authorName: string;
  files: AnnouncementFile[];
  recipients: number;
  reads: number;
}

export interface AnnouncementOption {
  id: string;
  name: string;
}

export interface AnnouncementReader {
  userId: string;
  fullName: string;
  nip: string | null;
  readAt: string | null;
}

export interface AnnouncementBoard {
  viewerId: string;
  canManage: boolean;
  feed: FeedAnnouncement[];
  managed: ManagedAnnouncement[];
  departments: AnnouncementOption[];
  locations: AnnouncementOption[];
}
