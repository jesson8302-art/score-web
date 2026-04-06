export type FileType = "image" | "pdf";
export type TempoLabel = "SLOW" | "MEDIUM" | "FAST";

export interface Score {
  id: string;
  title: string;
  fileURL: string;
  fileType: FileType;
  uploaderUid: string;
  uploaderNickname: string;
  key: string;
  bpm: number;
  tempoLabel: TempoLabel;
  pageCount?: number;
  sharedWith?: string[];
  createdAt: number;
}

export function calcTempoLabel(bpm: number): TempoLabel {
  if (bpm <= 79) return "SLOW";
  if (bpm <= 120) return "MEDIUM";
  return "FAST";
}

export interface SetlistItem {
  scoreId: string;
  title: string;
  key: string;
  bpm: number;
  tempoLabel: TempoLabel;
  order: number;
  memo: string;
}

export interface Setlist {
  id: string;
  title: string;
  ownerUid: string;
  ownerNickname: string;
  items: SetlistItem[];
  sharedWith: string[];
  publicToken: string;
  isPublic: boolean;
  createdAt: number;
  updatedAt: number;
}
